# Studbook

Projeto completo do Studbook com:

- Interface inspirada no layout enviado
- Login e cadastro
- Banco SQLite por usuário
- Persistência local no navegador com localStorage
- Sincronização dos dados com o banco do servidor
- Backup em arquivo JSON no Google Drive
- Integração com APIs de IA compatíveis com OpenAI Chat Completions
- IA para organizar tarefas
- Matérias
- Banco de questões
- Cronograma
- Desempenho
- Redações
- Provas
- Tarefas

## Instalação

1. Instale Node.js 18 ou superior.
2. Abra o terminal dentro da pasta do projeto.
3. Execute:

npm install

4. Copie `.env.example` para `.env`.
5. Preencha `SESSION_SECRET`.
6. Para usar IA, informe `AI_API_KEY`, `AI_BASE_URL` e `AI_MODEL`.
7. Para Google Drive, crie credenciais OAuth 2.0 no Google Cloud Console e informe:
   - GOOGLE_CLIENT_ID
   - GOOGLE_CLIENT_SECRET
   - GOOGLE_REDIRECT_URI

O redirect precisa apontar para:

http://localhost:3000/api/google/callback

## Executar

npm start

Depois abra:

http://localhost:3000

## Produção

Use HTTPS, uma SESSION_SECRET forte, variáveis de ambiente protegidas e um banco persistente. Não coloque chaves de IA ou credenciais do Google no JavaScript do navegador.

## Persistência

Sem login, os dados ficam no navegador.

Com login, os dados continuam no navegador e também são sincronizados com o SQLite do servidor.

O botão Google Drive cria um backup JSON na conta Google autorizada.
