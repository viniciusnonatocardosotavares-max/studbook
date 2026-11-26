require("dotenv").config();

const express = require("express");
const path = require("path");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const Database = require("better-sqlite3");
const { google } = require("googleapis");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const SESSION_SECRET = process.env.SESSION_SECRET || "studbook-development-secret";
const dbDir = path.join(__dirname, "data");
const fs = require("fs");
fs.mkdirSync(dbDir, { recursive: true });

const db = new Database(path.join(dbDir, "studbook.db"));
db.pragma("journal_mode = WAL");

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS study_data (
  user_id INTEGER PRIMARY KEY,
  data_json TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS google_tokens (
  user_id INTEGER PRIMARY KEY,
  tokens_json TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
`);

app.use(express.json({ limit: "10mb" }));
app.use(express.static(path.join(__dirname, "public")));

function signToken(user) {
  return jwt.sign({ id: user.id, email: user.email, name: user.name }, SESSION_SECRET, { expiresIn: "30d" });
}

function auth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Não autenticado." });
  try {
    req.user = jwt.verify(token, SESSION_SECRET);
    next();
  } catch {
    res.status(401).json({ error: "Sessão expirada." });
  }
}

function defaultData() {
  return {
    subjects: [],
    questions: [],
    schedule: [],
    performance: { correct: 0, wrong: 0, answered: 0 },
    essays: [],
    exams: [],
    tasks: [],
    settings: { theme: "light" }
  };
}

function getData(userId) {
  const row = db.prepare("SELECT data_json FROM study_data WHERE user_id = ?").get(userId);
  if (!row) return defaultData();
  try {
    return JSON.parse(row.data_json);
  } catch {
    return defaultData();
  }
}

function saveData(userId, data) {
  db.prepare(`
    INSERT INTO study_data (user_id, data_json, updated_at)
    VALUES (?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(user_id) DO UPDATE SET
      data_json = excluded.data_json,
      updated_at = CURRENT_TIMESTAMP
  `).run(userId, JSON.stringify(data));
}

function googleClient() {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI
  );
}

app.post("/api/auth/register", async (req, res) => {
  const name = String(req.body.name || "").trim();
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");

  if (!name || !email || password.length < 6) {
    return res.status(400).json({ error: "Nome, e-mail e senha de pelo menos 6 caracteres são obrigatórios." });
  }

  const exists = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
  if (exists) return res.status(409).json({ error: "Este e-mail já está cadastrado." });

  const hash = await bcrypt.hash(password, 12);
  const result = db.prepare("INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)").run(name, email, hash);
  const user = { id: result.lastInsertRowid, name, email };
  saveData(user.id, defaultData());

  res.json({ token: signToken(user), user });
});

app.post("/api/auth/login", async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);

  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: "E-mail ou senha incorretos." });
  }

  res.json({
    token: signToken(user),
    user: { id: user.id, name: user.name, email: user.email }
  });
});

app.get("/api/auth/me", auth, (req, res) => {
  res.json({ user: { id: req.user.id, name: req.user.name, email: req.user.email } });
});

app.get("/api/data", auth, (req, res) => {
  res.json({ data: getData(req.user.id) });
});

app.put("/api/data", auth, (req, res) => {
  const data = req.body.data;
  if (!data || typeof data !== "object") return res.status(400).json({ error: "Dados inválidos." });
  saveData(req.user.id, data);
  res.json({ ok: true, data });
});

app.post("/api/data/merge", auth, (req, res) => {
  const incoming = req.body.data;
  if (!incoming || typeof incoming !== "object") return res.status(400).json({ error: "Dados inválidos." });
  const current = getData(req.user.id);
  const merged = {
    ...current,
    ...incoming,
    settings: { ...(current.settings || {}), ...(incoming.settings || {}) }
  };
  saveData(req.user.id, merged);
  res.json({ ok: true, data: merged });
});

app.get("/api/google/connect", auth, (req, res) => {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET || !process.env.GOOGLE_REDIRECT_URI) {
    return res.status(503).json({ error: "Google Drive ainda não foi configurado no servidor." });
  }
  const state = jwt.sign({ id: req.user.id }, SESSION_SECRET, { expiresIn: "10m" });
  const url = googleClient().generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: ["https://www.googleapis.com/auth/drive.file"],
    state
  });
  res.json({ url });
});

app.get("/api/google/callback", async (req, res) => {
  try {
    const payload = jwt.verify(String(req.query.state || ""), SESSION_SECRET);
    const { tokens } = await googleClient().getToken(String(req.query.code || ""));
    db.prepare(`
      INSERT INTO google_tokens (user_id, tokens_json, updated_at)
      VALUES (?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(user_id) DO UPDATE SET
        tokens_json = excluded.tokens_json,
        updated_at = CURRENT_TIMESTAMP
    `).run(payload.id, JSON.stringify(tokens));
    res.redirect("/?google=connected");
  } catch {
    res.redirect("/?google=error");
  }
});

app.get("/api/google/status", auth, (req, res) => {
  const row = db.prepare("SELECT user_id FROM google_tokens WHERE user_id = ?").get(req.user.id);
  res.json({ connected: Boolean(row) });
});

app.post("/api/google/backup", auth, async (req, res) => {
  try {
    const row = db.prepare("SELECT tokens_json FROM google_tokens WHERE user_id = ?").get(req.user.id);
    if (!row) return res.status(400).json({ error: "Conecte o Google Drive primeiro." });

    const client = googleClient();
    client.setCredentials(JSON.parse(row.tokens_json));
    const drive = google.drive({ version: "v3", auth: client });

    const data = getData(req.user.id);
    const content = JSON.stringify({
      exportedAt: new Date().toISOString(),
      user: { id: req.user.id, name: req.user.name, email: req.user.email },
      data
    }, null, 2);

    const fileName = `studbook-backup-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
    const result = await drive.files.create({
      requestBody: { name: fileName, mimeType: "application/json" },
      media: { mimeType: "application/json", body: require("stream").Readable.from([content]) },
      fields: "id,name,webViewLink"
    });

    res.json({ ok: true, file: result.data });
  } catch (error) {
    res.status(500).json({ error: "Não foi possível criar o backup no Google Drive.", detail: error.message });
  }
});

async function callAI(messages) {
  if (!process.env.AI_API_KEY) throw new Error("AI_API_KEY não configurada.");
  const base = (process.env.AI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  const response = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${process.env.AI_API_KEY}`
    },
    body: JSON.stringify({
      model: process.env.AI_MODEL || "gpt-4o-mini",
      messages,
      temperature: 0.2
    })
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || "Falha na API de IA.");
  }

  const json = await response.json();
  return json.choices?.[0]?.message?.content || "";
}

app.post("/api/ai/organize", auth, async (req, res) => {
  try {
    const task = String(req.body.task || "").trim();
    const context = req.body.context || {};
    if (!task) return res.status(400).json({ error: "Digite uma tarefa." });

    const prompt = [
      "Você é o organizador inteligente do Studbook.",
      "Transforme a tarefa do estudante em uma estrutura objetiva.",
      "Responda somente JSON válido, sem markdown, com as chaves: title, description, priority, dueDate, category, steps.",
      "priority deve ser low, medium ou high.",
      "dueDate deve ser YYYY-MM-DD ou null.",
      "steps deve ser uma lista curta de strings.",
      `Tarefa: ${task}`,
      `Contexto do estudante: ${JSON.stringify(context)}`
    ].join("\n");

    const result = await callAI([
      { role: "system", content: "Você organiza tarefas acadêmicas e não inventa informações pessoais." },
      { role: "user", content: prompt }
    ]);

    let parsed;
    try {
      parsed = JSON.parse(result);
    } catch {
      parsed = {
        title: task,
        description: result,
        priority: "medium",
        dueDate: null,
        category: "Estudos",
        steps: []
      };
    }

    res.json({ result: parsed });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/ai/chat", auth, async (req, res) => {
  try {
    const message = String(req.body.message || "").trim();
    if (!message) return res.status(400).json({ error: "Digite uma mensagem." });
    const data = getData(req.user.id);

    const result = await callAI([
      {
        role: "system",
        content: "Você é a IA do Studbook. Ajude o estudante a organizar estudos, matérias, questões, cronogramas, redações, provas e tarefas. Seja direto e prático."
      },
      {
        role: "user",
        content: `Dados atuais do estudante: ${JSON.stringify(data)}\n\nPedido: ${message}`
      }
    ]);

    res.json({ result });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`Studbook rodando em http://localhost:${PORT}`);
});