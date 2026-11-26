const state = {
  token: localStorage.getItem("studbook_token") || "",
  user: JSON.parse(localStorage.getItem("studbook_user") || "null"),
  data: JSON.parse(localStorage.getItem("studbook_data") || "null") || {
    subjects: [],
    questions: [],
    schedule: [],
    performance: { correct: 0, wrong: 0, answered: 0 },
    essays: [],
    exams: [],
    tasks: [],
    settings: { theme: "light" }
  },
  page: "subjects",
  authMode: "login"
};

const page = document.getElementById("page");
const authModal = document.getElementById("authModal");
const accountMenu = document.getElementById("accountMenu");
const toast = document.getElementById("toast");

function saveLocal() {
  localStorage.setItem("studbook_data", JSON.stringify(state.data));
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.remove("hidden");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.add("hidden"), 2800);
}

async function api(url, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  const response = await fetch(url, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Erro na operação.");
  return data;
}

async function syncServer() {
  saveLocal();
  if (!state.token) return;
  await api("/api/data", {
    method: "PUT",
    body: JSON.stringify({ data: state.data })
  });
}

async function loadServerData() {
  if (!state.token) return;
  const result = await api("/api/data");
  state.data = result.data;
  saveLocal();
}

function percentage() {
  const p = state.data.performance || { correct: 0, answered: 0 };
  return p.answered ? Math.round((p.correct / p.answered) * 100) : 0;
}

function updateProgress() {
  const value = percentage();
  document.getElementById("sideProgress").textContent = `${value}%`;
  document.getElementById("sideProgressBar").style.width = `${value}%`;
}

function setPage(name) {
  state.page = name;
  document.querySelectorAll(".nav-item").forEach(button => {
    button.classList.toggle("active", button.dataset.page === name);
  });
  render();
}

function render() {
  updateProgress();
  const views = {
    subjects: renderSubjects,
    questions: renderQuestions,
    schedule: renderSchedule,
    performance: renderPerformance,
    essays: renderEssays,
    exams: renderExams,
    tasks: renderTasks,
    ai: renderAI
  };
  page.innerHTML = views[state.page]();
  bindPageEvents();
}

function shell(eyebrow, title, subtitle, content) {
  return `<div class="eyebrow">${eyebrow}</div><h1>${title}</h1><p class="page-subtitle">${subtitle}</p>${content}`;
}

function renderSubjects() {
  const subjects = state.data.subjects;
  return shell("01 / BASE", "Matérias e conteúdos", "Organize o que precisa estudar e divida cada disciplina em tópicos.", `
    <div class="card form-card">
      <h2>Adicione uma matéria</h2>
      <p class="muted">Comece pela disciplina e liste os conteúdos que você quer estudar.</p>
      <form id="subjectForm" class="form-grid">
        <div class="field"><label>Nome da matéria</label><input id="subjectName" placeholder="Ex.: Matemática" required></div>
        <div class="field"><label>Tópicos separados por vírgula</label><input id="subjectTopics" placeholder="Ex.: Funções, geometria, probabilidade"></div>
        <button class="primary" type="submit">＋ Adicionar</button>
      </form>
    </div>
    <div class="section-title"><h2>Suas matérias</h2><span class="muted">${subjects.length} matérias</span></div>
    <div class="card subject-grid">
      ${subjects.length ? subjects.map((s, i) => `
        <article class="subject">
          <button class="delete" data-delete-subject="${i}">×</button>
          <h3>${escapeHtml(s.name)}</h3>
          <ul>${(s.topics || []).map(t => `<li>${escapeHtml(t)}</li>`).join("") || "<li>Nenhum tópico cadastrado</li>"}</ul>
        </article>
      `).join("") : `<div class="empty" style="grid-column:1/-1">Adicione sua primeira matéria para começar.</div>`}
    </div>
  `);
}

function renderQuestions() {
  return shell("02 / PRÁTICA", "Banco de questões", "Pratique seus conhecimentos e acompanhe seus acertos.", `
    <div class="card form-card">
      <h2>Cadastrar nova questão</h2>
      <form id="questionForm" class="form-grid">
        <div class="field"><label>Matéria</label><input id="qSubject" placeholder="Ex.: Matemática" required></div>
        <div class="field"><label>Questão</label><input id="qText" placeholder="Digite o enunciado" required></div>
        <button class="primary" type="submit">＋ Adicionar</button>
      </form>
    </div>
    <div class="section-title"><h2>Questões disponíveis</h2><span class="muted">${state.data.questions.length} questões</span></div>
    ${state.data.questions.length ? state.data.questions.map((q, i) => `
      <article class="card question">
        <span class="tag">${escapeHtml(q.subject)}</span>
        <h3>${escapeHtml(q.text)}</h3>
        <div class="answers">
          ${(q.options || ["Resposta correta", "Resposta incorreta"]).map((a, j) => `<button class="answer" data-answer="${i}" data-correct="${j === 0}">${String.fromCharCode(65+j)} &nbsp; ${escapeHtml(a)}</button>`).join("")}
        </div>
      </article>
    `).join("") : `<div class="card empty">Cadastre uma questão para começar a praticar.</div>`}
  `);
}

function renderSchedule() {
  const grouped = [...state.data.schedule].sort((a,b) => a.date.localeCompare(b.date));
  return shell("03 / ROTINA", "Cronograma de estudos", "Distribua suas matérias ao longo dos dias e organize sua rotina.", `
    <div class="card form-card">
      <h2>Um espaço para cada matéria</h2>
      <form id="scheduleForm" class="form-grid">
        <div class="field"><label>Nome da matéria</label><input id="scheduleSubject" placeholder="Ex.: Biologia" required></div>
        <div class="field"><label>Data do estudo</label><input id="scheduleDate" type="date" required></div>
        <button class="primary" type="submit">＋ Adicionar</button>
      </form>
    </div>
    <div class="section-title"><h2>Estudos programados</h2><span class="muted">${grouped.length} registros</span></div>
    <div class="timeline">
      ${grouped.length ? grouped.map((s, i) => {
        const d = new Date(`${s.date}T12:00:00`);
        return `<div class="timeline-item">
          <div class="date-badge">${String(d.getDate()).padStart(2,"0")}<small>${d.toLocaleDateString("pt-BR",{weekday:"short"}).replace(".","").toUpperCase()}</small></div>
          <div class="card schedule-card"><strong>${escapeHtml(s.subject)}</strong><div class="muted">${d.toLocaleDateString("pt-BR")}</div><button class="delete" data-delete-schedule="${state.data.schedule.indexOf(s)}">×</button></div>
        </div>`;
      }).join("") : `<div class="card empty">Nenhum estudo programado.</div>`}
    </div>
  `);
}

function renderPerformance() {
  const p = state.data.performance;
  const value = percentage();
  return shell("04 / EVOLUÇÃO", "Acertos e erros", "Veja seu aproveitamento e reconheça o que já aprendeu.", `
    <div class="card performance-main">
      <div class="ring"><div><strong>${value}%</strong><span>de aproveitamento</span></div></div>
      <div><h2>Responda questões para ver seu aproveitamento.</h2><p class="muted">Seu aproveitamento considera todas as questões respondidas.</p><hr><p class="muted">${p.correct} acertos em ${p.answered} questões respondidas</p></div>
    </div>
    <div class="stats">
      <div class="card stat"><span>Acertos</span><strong>${p.correct}</strong><span class="muted">${p.answered ? Math.round(p.correct/p.answered*100) : 0}% das respostas</span></div>
      <div class="card stat"><span>Erros</span><strong>${p.wrong}</strong><span class="muted">${p.answered ? Math.round(p.wrong/p.answered*100) : 0}% das respostas</span></div>
      <div class="card stat"><span>Total respondido</span><strong>${p.answered}</strong><span class="muted">Sua base de prática</span></div>
    </div>
    <div class="section-title"><h2>Histórico</h2><button class="danger" id="resetPerformance">↻ Zerar histórico</button></div>
  `);
}

function renderEssays() {
  return shell("05 / ESCRITA", "Correção de redação", "Escreva, salve seus textos e prepare avaliações.", `
    <div class="essay-layout">
      <div class="card essay-card">
        <h2>Sua redação</h2>
        <p class="muted">Escreva ou cole o texto que deseja avaliar.</p>
        <div class="field"><textarea id="essayText" placeholder="Comece sua redação aqui..."></textarea></div>
        <div class="word-count"><span id="wordCount">0 palavras</span><span>Texto dissertativo</span></div>
        <button class="primary full" id="saveEssay">✦ Salvar redação</button>
      </div>
      <div class="card photo-card">
        <h2>Redação salva</h2>
        <p class="muted">Suas redações ficam no banco local e podem ser sincronizadas com sua conta.</p>
        ${state.data.essays.length ? state.data.essays.map((e,i)=>`<div class="task" style="padding:12px 0"><div><strong>${new Date(e.createdAt).toLocaleDateString("pt-BR")}</strong><div class="muted">${e.text.split(/\s+/).length} palavras</div></div><button class="danger" data-delete-essay="${i}">Excluir</button></div>`).join("") : "<div class='empty'>Nenhuma redação salva.</div>"}
      </div>
    </div>
  `);
}

function renderExams() {
  return shell("06 / CALENDÁRIO", "Provas e inscrições", "Organize suas provas e acompanhe o status de cada inscrição.", `
    <div class="card form-card">
      <h2>Adicione uma prova ou concurso</h2>
      <form id="examForm" class="form-grid">
        <div class="field"><label>Nome da prova ou concurso</label><input id="examName" placeholder="Ex.: ENEM 2026" required></div>
        <div class="field"><label>Data da prova</label><input id="examDate" type="date" required></div>
        <div class="field"><label>Status da inscrição</label><select id="examStatus"><option>Não inscrito</option><option>Inscrição aberta</option><option>Inscrição confirmada</option><option>Encerrada</option></select></div>
        <button class="primary" type="submit">＋ Adicionar</button>
      </form>
    </div>
    <div class="section-title"><h2>Suas próximas provas</h2><span class="muted">${state.data.exams.length} provas</span></div>
    <div class="exam-list">${state.data.exams.length ? [...state.data.exams].sort((a,b)=>a.date.localeCompare(b.date)).map((e,i)=>{
      const idx = state.data.exams.indexOf(e);
      const d = new Date(`${e.date}T12:00:00`);
      return `<article class="card exam"><div class="exam-info"><div class="muted">${d.toLocaleDateString("pt-BR")}</div><h3>${escapeHtml(e.name)}</h3></div><div class="task-actions"><select data-exam-status="${idx}"><option ${e.status==="Não inscrito"?"selected":""}>Não inscrito</option><option ${e.status==="Inscrição aberta"?"selected":""}>Inscrição aberta</option><option ${e.status==="Inscrição confirmada"?"selected":""}>Inscrição confirmada</option><option ${e.status==="Encerrada"?"selected":""}>Encerrada</option></select><button class="danger" data-delete-exam="${idx}">×</button></div></article>`;
    }).join("") : `<div class="card empty">Nenhuma prova cadastrada.</div>`}</div>
  `);
}

function renderTasks() {
  const tasks = state.data.tasks;
  return shell("07 / ORGANIZAÇÃO", "Tarefas", "Organize sua rotina e use a IA para transformar ideias em ações.", `
    <div class="card form-card">
      <h2>Nova tarefa</h2>
      <form id="taskForm" class="form-grid">
        <div class="field"><label>Tarefa</label><input id="taskTitle" placeholder="Ex.: estudar química para a prova" required></div>
        <div class="field"><label>Prazo</label><input id="taskDate" type="date"></div>
        <button class="primary" type="submit">＋ Adicionar</button>
      </form>
      <button class="text-button" id="organizeTaskButton">✦ Organizar uma tarefa com IA</button>
    </div>
    <div class="section-title"><h2>Minhas tarefas</h2><span class="muted">${tasks.length} tarefas</span></div>
    <div class="task-list">${tasks.length ? tasks.map((t,i)=>`
      <article class="card task ${t.done?"done":""}">
        <div class="task-info"><label><input class="check" type="checkbox" data-task-check="${i}" ${t.done?"checked":""}> ${escapeHtml(t.title)}</label><h3>${escapeHtml(t.description || "")}</h3><div class="muted">${t.dueDate ? `Prazo: ${new Date(`${t.dueDate}T12:00:00`).toLocaleDateString("pt-BR")}` : "Sem prazo"} · ${escapeHtml(t.category || "Estudos")}</div></div>
        <div class="task-actions"><span class="tag">${escapeHtml(t.priority || "medium")}</span><button class="danger" data-delete-task="${i}">Excluir</button></div>
      </article>
    `).join("") : `<div class="card empty">Nenhuma tarefa cadastrada.</div>`}</div>
  `);
}

function renderAI() {
  return shell("08 / INTELIGÊNCIA", "IA Studbook", "Converse com a IA e peça ajuda para organizar seus estudos.", `
    <div class="ai-layout">
      <div class="card ai-chat">
        <div id="chatMessages" class="chat-messages">
          <div class="bubble ai">Olá! Posso ajudar a organizar matérias, tarefas, cronogramas e provas.</div>
        </div>
        <form id="chatForm" class="chat-form"><input id="chatInput" placeholder="Peça algo para a IA..." required><button class="primary">Enviar</button></form>
      </div>
      <div class="card task-ai">
        <h2>Organizar tarefa</h2>
        <p class="muted">A IA transforma uma tarefa simples em título, prioridade, prazo e etapas.</p>
        <div class="field"><label>O que você precisa fazer?</label><textarea id="aiTask" placeholder="Ex.: preciso estudar matemática e biologia antes de sexta"></textarea></div>
        <button class="primary full" id="aiOrganize">✦ Organizar com IA</button>
        <div id="aiResult" style="margin-top:16px"></div>
      </div>
    </div>
  `);
}

function bindPageEvents() {
  const subjectForm = document.getElementById("subjectForm");
  if (subjectForm) subjectForm.addEventListener("submit", async e => {
    e.preventDefault();
    const name = document.getElementById("subjectName").value.trim();
    const topics = document.getElementById("subjectTopics").value.split(",").map(x=>x.trim()).filter(Boolean);
    state.data.subjects.push({ name, topics });
    await syncAndRefresh();
  });

  document.querySelectorAll("[data-delete-subject]").forEach(b => b.onclick = async () => {
    state.data.subjects.splice(Number(b.dataset.deleteSubject), 1);
    await syncAndRefresh();
  });

  const questionForm = document.getElementById("questionForm");
  if (questionForm) questionForm.addEventListener("submit", async e => {
    e.preventDefault();
    state.data.questions.push({ subject: document.getElementById("qSubject").value.trim(), text: document.getElementById("qText").value.trim(), options: ["Resposta correta", "Resposta incorreta"] });
    await syncAndRefresh();
  });

  document.querySelectorAll("[data-answer]").forEach(b => b.onclick = async () => {
    const correct = b.dataset.correct === "true";
    state.data.performance.answered++;
    correct ? state.data.performance.correct++ : state.data.performance.wrong++;
    showToast(correct ? "Resposta correta!" : "Resposta incorreta.");
    await syncAndRefresh();
  });

  const scheduleForm = document.getElementById("scheduleForm");
  if (scheduleForm) scheduleForm.addEventListener("submit", async e => {
    e.preventDefault();
    state.data.schedule.push({ subject: document.getElementById("scheduleSubject").value.trim(), date: document.getElementById("scheduleDate").value });
    await syncAndRefresh();
  });

  document.querySelectorAll("[data-delete-schedule]").forEach(b => b.onclick = async () => {
    state.data.schedule.splice(Number(b.dataset.deleteSchedule), 1);
    await syncAndRefresh();
  });

  const resetPerformance = document.getElementById("resetPerformance");
  if (resetPerformance) resetPerformance.onclick = async () => {
    state.data.performance = { correct: 0, wrong: 0, answered: 0 };
    await syncAndRefresh();
  };

  const essayText = document.getElementById("essayText");
  if (essayText) {
    essayText.oninput = () => document.getElementById("wordCount").textContent = `${essayText.value.trim() ? essayText.value.trim().split(/\s+/).length : 0} palavras`;
    document.getElementById("saveEssay").onclick = async () => {
      if (!essayText.value.trim()) return showToast("Escreva sua redação primeiro.");
      state.data.essays.unshift({ text: essayText.value.trim(), createdAt: new Date().toISOString() });
      await syncAndRefresh();
    };
  }

  document.querySelectorAll("[data-delete-essay]").forEach(b => b.onclick = async () => {
    state.data.essays.splice(Number(b.dataset.deleteEssay), 1);
    await syncAndRefresh();
  });

  const examForm = document.getElementById("examForm");
  if (examForm) examForm.addEventListener("submit", async e => {
    e.preventDefault();
    state.data.exams.push({ name: document.getElementById("examName").value.trim(), date: document.getElementById("examDate").value, status: document.getElementById("examStatus").value });
    await syncAndRefresh();
  });

  document.querySelectorAll("[data-delete-exam]").forEach(b => b.onclick = async () => {
    state.data.exams.splice(Number(b.dataset.deleteExam), 1);
    await syncAndRefresh();
  });

  document.querySelectorAll("[data-exam-status]").forEach(s => s.onchange = async () => {
    state.data.exams[Number(s.dataset.examStatus)].status = s.value;
    await syncServer();
    showToast("Status atualizado.");
  });

  const taskForm = document.getElementById("taskForm");
  if (taskForm) taskForm.addEventListener("submit", async e => {
    e.preventDefault();
    state.data.tasks.push({ title: document.getElementById("taskTitle").value.trim(), description: "", dueDate: document.getElementById("taskDate").value || null, priority: "medium", category: "Estudos", done: false });
    await syncAndRefresh();
  });

  document.querySelectorAll("[data-task-check]").forEach(c => c.onchange = async () => {
    state.data.tasks[Number(c.dataset.taskCheck)].done = c.checked;
    await syncAndRefresh();
  });

  document.querySelectorAll("[data-delete-task]").forEach(b => b.onclick = async () => {
    state.data.tasks.splice(Number(b.dataset.deleteTask), 1);
    await syncAndRefresh();
  });

  const organizeTaskButton = document.getElementById("organizeTaskButton");
  if (organizeTaskButton) organizeTaskButton.onclick = () => setPage("ai");

  const chatForm = document.getElementById("chatForm");
  if (chatForm) chatForm.addEventListener("submit", async e => {
    e.preventDefault();
    const input = document.getElementById("chatInput");
    const messages = document.getElementById("chatMessages");
    const text = input.value.trim();
    if (!text) return;
    messages.insertAdjacentHTML("beforeend", `<div class="bubble user">${escapeHtml(text)}</div>`);
    input.value = "";
    try {
      const result = await api("/api/ai/chat", { method: "POST", body: JSON.stringify({ message: text }) });
      messages.insertAdjacentHTML("beforeend", `<div class="bubble ai">${escapeHtml(result.result)}</div>`);
    } catch (error) {
      messages.insertAdjacentHTML("beforeend", `<div class="bubble ai">Não consegui usar a IA agora: ${escapeHtml(error.message)}</div>`);
    }
  });

  const aiOrganize = document.getElementById("aiOrganize");
  if (aiOrganize) aiOrganize.onclick = organizeTaskWithAI;
}

async function organizeTaskWithAI() {
  const input = document.getElementById("aiTask");
  const resultBox = document.getElementById("aiResult");
  const task = input.value.trim();
  if (!task) return showToast("Digite uma tarefa.");
  try {
    const result = await api("/api/ai/organize", {
      method: "POST",
      body: JSON.stringify({
        task,
        context: {
          subjects: state.data.subjects.map(s => s.name),
          exams: state.data.exams,
          schedule: state.data.schedule
        }
      })
    });
    const r = result.result;
    resultBox.innerHTML = `<div class="card" style="padding:16px;background:#f8f6fc"><strong>${escapeHtml(r.title || task)}</strong><p class="muted">${escapeHtml(r.description || "")}</p><p><span class="tag">${escapeHtml(r.priority || "medium")}</span> ${r.dueDate ? `Prazo: ${escapeHtml(r.dueDate)}` : ""}</p>${(r.steps || []).map(s=>`<div>☐ ${escapeHtml(s)}</div>`).join("")}<button class="primary full" style="margin-top:15px" id="addAIResult">Adicionar às tarefas</button></div>`;
    document.getElementById("addAIResult").onclick = async () => {
      state.data.tasks.push({ title: r.title || task, description: r.description || "", dueDate: r.dueDate || null, priority: r.priority || "medium", category: r.category || "Estudos", steps: r.steps || [], done: false });
      await syncAndRefresh();
      showToast("Tarefa adicionada.");
    };
  } catch (error) {
    resultBox.innerHTML = `<p class="auth-message">${escapeHtml(error.message)}</p>`;
  }
}

async function syncAndRefresh() {
  try {
    await syncServer();
    render();
  } catch (error) {
    showToast(error.message);
    render();
  }
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#039;" }[char]));
}

function openAuth(mode = "login") {
  state.authMode = mode;
  authModal.classList.remove("hidden");
  document.getElementById("authTitle").textContent = mode === "login" ? "Entrar no Studbook" : "Criar conta";
  document.getElementById("authSubtitle").textContent = mode === "login" ? "Acesse seus estudos em qualquer dispositivo." : "Crie sua conta para sincronizar seus estudos.";
  document.getElementById("nameField").classList.toggle("hidden", mode === "login");
  document.getElementById("authSubmit").textContent = mode === "login" ? "Entrar" : "Criar conta";
  document.getElementById("toggleAuth").textContent = mode === "login" ? "Criar uma conta" : "Já tenho uma conta";
  document.getElementById("authMessage").textContent = "";
}

document.querySelectorAll(".nav-item").forEach(button => button.addEventListener("click", () => setPage(button.dataset.page)));
document.getElementById("accountButton").onclick = () => accountMenu.classList.toggle("hidden");
document.getElementById("loginAction").onclick = () => { accountMenu.classList.add("hidden"); openAuth("login"); };
document.getElementById("logoutAction").onclick = () => {
  state.token = "";
  state.user = null;
  localStorage.removeItem("studbook_token");
  localStorage.removeItem("studbook_user");
  updateAccount();
  showToast("Você saiu da conta.");
};
document.getElementById("closeAuth").onclick = () => authModal.classList.add("hidden");
document.getElementById("toggleAuth").onclick = () => openAuth(state.authMode === "login" ? "register" : "login");

document.getElementById("authForm").addEventListener("submit", async e => {
  e.preventDefault();
  const message = document.getElementById("authMessage");
  try {
    const payload = {
      name: document.getElementById("authName").value.trim(),
      email: document.getElementById("authEmail").value.trim(),
      password: document.getElementById("authPassword").value
    };
    const result = await api(state.authMode === "login" ? "/api/auth/login" : "/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    state.token = result.token;
    state.user = result.user;
    localStorage.setItem("studbook_token", state.token);
    localStorage.setItem("studbook_user", JSON.stringify(state.user));
    await loadServerData();
    authModal.classList.add("hidden");
    updateAccount();
    render();
    showToast("Conta conectada.");
  } catch (error) {
    message.textContent = error.message;
  }
});

document.getElementById("driveButton").onclick = async () => {
  if (!state.token) return openAuth("login");
  try {
    const status = await api("/api/google/status");
    if (status.connected) {
      const backup = await api("/api/google/backup", { method: "POST" });
      showToast(`Backup criado: ${backup.file.name}`);
    } else {
      const result = await api("/api/google/connect");
      window.location.href = result.url;
    }
  } catch (error) {
    showToast(error.message);
  }
};

function updateAccount() {
  const button = document.getElementById("accountButton");
  const info = document.getElementById("accountInfo");
  const login = document.getElementById("loginAction");
  const logout = document.getElementById("logoutAction");
  if (state.user) {
    button.textContent = state.user.name.split(" ")[0];
    info.textContent = `${state.user.name} · ${state.user.email}`;
    login.classList.add("hidden");
    logout.classList.remove("hidden");
  } else {
    button.textContent = "Entrar";
    info.textContent = "Não conectado";
    login.classList.remove("hidden");
    logout.classList.add("hidden");
  }
}

(async function init() {
  updateAccount();
  if (state.token) {
    try {
      const me = await api("/api/auth/me");
      state.user = me.user;
      localStorage.setItem("studbook_user", JSON.stringify(state.user));
      await loadServerData();
    } catch {
      state.token = "";
      state.user = null;
      localStorage.removeItem("studbook_token");
      localStorage.removeItem("studbook_user");
    }
  }
  render();
})();