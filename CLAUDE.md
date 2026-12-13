# CLAUDE.md

Context and rules for AI coding tools working in this repo. Read this file fully before doing anything.

## Who I am and how to work with me

- I'm Subhakanta, applying for the Full Stack Engineer role at ViralLens. This repo is my take-home assignment.
- I'm a professional MERN developer. I'm new to RAG. I know basic LLM concepts and basic agents. I haven't mastered LangChain, LangGraph or orchestration.
- I need to explain every part of this project in my interview, so:
  - Work one step at a time. Wait for me to say "next" before starting the next step.
  - After each step, explain in 3–5 short lines what you did and why.
  - Keep every response short. Use simple words.
  - Prefer simple, readable code over clever code. No over-engineering.
- If you're unsure about a library's current API or model name, say so and check the docs instead of guessing.

## The assignment

"Chat With Your Documents": users sign up, upload their own documents, and ask questions about them. The app answers using RAG. The full brief is in `docs/assignment.pdf`. Read it if anything below is unclear.

**Deadline:** Sunday, 13 December 2026, evening (IST), by replying to the recruiter's email.

### Required stack (fixed by the brief)

- TypeScript everywhere
- Next.js + Tailwind CSS frontend
- Express backend
- Everything else is my choice. AI coding tools are expected.

### User needs: each one must work

1. **Trust:** every answer shows its sources (citations). If the answer isn't in the documents, say so. Never guess. A wrong answer is worse than no answer.
2. **Privacy:** each user sees only their own documents, chunks and answers.
3. **Versioning:** when a newer version of a file is uploaded, the old version must never be used for answers again.
4. **Long PDFs with tables:** parsing must keep tables readable.
5. **Unknown documents:** users often don't know what's inside a document, so each document gets an overview.
6. **Delete means gone:** deleting removes the file, its chunks and its embeddings.

### What to submit

- GitHub repo with real commit history (commit after every step, with clear messages)
- A deployed URL, or one command that starts everything (`docker compose up`)
- README: how to run it, how it works, decisions and trade-offs, what I didn't build, biggest risks
- My AI setup (this CLAUDE.md) plus one example where the AI was wrong and how I caught it. Log these in `NOTES.md` as they happen.
- A short demo video, plus the one decision I'd defend hardest

## Repo layout

```
frontend/          ALREADY BUILT. Next.js 16 + Tailwind 4 + TS. Don't redesign it.
backend/           Express + TS. To build.
docs/assignment.pdf
docker-compose.yml
README.md
NOTES.md           Running log of AI mistakes and how we caught them
CLAUDE.md
```

## Frontend (already done)

- Pages: `/login`, `/signup`, `/dashboard` (document list, chat with citations, source panel with highlighted passages, overview per document, versioning dialog, delete dialog).
- `frontend/lib/types.ts`: all data shapes. The backend must return exactly these.
- `frontend/lib/api/http.ts`: the real API client and the endpoint list. The backend must match it exactly.
- `frontend/lib/api/mock.ts`: in-browser fake backend. The real backend should behave the same way.
- Switch to the real backend with `frontend/.env.local`:
  ```
  NEXT_PUBLIC_USE_MOCK=false
  NEXT_PUBLIC_API_URL=http://localhost:4000
  ```
- Design: cool paper background, blue-black ink, Schibsted Grotesk (UI) and Literata (reading text), highlighter yellow `#FFE45C` used only for source highlights. Keep this look if you touch the UI.

## Backend stack (decided)

| Part | Choice | Why |
|---|---|---|
| Server | Express + TypeScript on Node | Required. Express is the web server, so no Nginx is needed. |
| Database | MongoDB + Mongoose | I already know it |
| Vector DB | Qdrant (Docker locally, Qdrant Cloud when deployed) | Simple, free, payload filters for privacy |
| LLM | Groq (`groq-sdk`), Llama 3.3 70B or the current best free model | Free and fast |
| Embeddings | Gemini via `@google/genai` (check the current embedding model name and vector size) | Free. Groq doesn't offer embeddings. |
| PDF parsing | `unpdf` or `pdf-parse`, page by page | Keep page numbers |
| DOCX parsing | `mammoth` | |
| Uploads | `multer` | |
| Validation | `zod` | |
| Auth | `bcrypt` + JWT in an httpOnly cookie | No token in the browser |
| Not used | LangGraph, agents, BullMQ/Redis | Keep it simple. Process uploads in the background in the same process. |

## API contract (must match frontend/lib/api/http.ts)

```
POST   /auth/signup          {name,email,password} -> Session (sets cookie)
POST   /auth/login           {email,password}      -> Session (sets cookie)
POST   /auth/logout                                -> 204 (clears cookie)
GET    /auth/me                                    -> Session, or 401

GET    /documents                                  -> DocumentItem[]
POST   /documents            multipart: file, replaceId? -> DocumentItem (status "uploading"), then process async
GET    /documents/:id                              -> DocumentItem (frontend polls: uploading -> reading -> indexing -> ready | error)
GET    /documents/:id/content                      -> DocumentContent { documentId, version, passages, overview }
DELETE /documents/:id                              -> 204

POST   /chat                 {question, documentIds?} -> Answer { grounded, text with [1] [2] markers, citations[] }
```

- Errors: any non-2xx response with body `{ "error": "message the user can read" }`.
- CORS: allow `http://localhost:3000` with credentials. In production, cookies need `SameSite=None; Secure`, because Vercel and Render are different sites.
- Accepted files: PDF, DOCX, TXT, MD, up to 20 MB.

## How each user need is handled (rules to implement)

1. **Trust**
   - Retrieve the top ~6 chunks, filtered by user and scope.
   - If no chunk passes a similarity threshold, return `grounded: false` without calling the LLM.
   - Ask the LLM for JSON `{ grounded, answer, used: [chunk numbers] }`, answering only from the given chunks.
   - Validate the reply: drop citations to chunks we didn't send. If no valid citations remain, return `grounded: false`.
2. **Privacy**
   - Every Qdrant point stores `userId`, and every search filters by it.
   - Every document route checks ownership and returns 404 if the document isn't the user's.
3. **Versioning**
   - `POST /documents` with `replaceId` increments `version`.
   - Delete the old version's Qdrant points before indexing the new one.
   - Citations carry `version`, so the frontend marks old citations as replaced.
4. **Tables**
   - Parse page by page and keep page numbers.
   - Each table becomes its own chunk (never split across chunks), with `kind: "table"` and `rows: string[][]`.
5. **Overview**
   - After indexing, generate 3–5 overview points with the LLM. Each point cites its chunk ids (`sourceIds`).
6. **Delete**
   - Remove the file on disk, the Mongo record and all Qdrant points for that document.

Qdrant payload per chunk: `userId, documentId, version, passageId, page, kind, text, rows`.

## Build order (one step at a time)

0. Read the repo: list the folder structure (skip node_modules, .next, .git), then read `frontend/lib/types.ts`, `frontend/lib/api/http.ts`, `frontend/lib/api/mock.ts`, `frontend/app/dashboard/page.tsx` and `frontend/README.md`. Summarize what's built and what's missing. Don't write code yet.
1. Backend scaffold: Express + TS, env config, health route, Mongo connection, `docker-compose.yml` (mongo, qdrant, backend, frontend)
2. Auth: signup, login, logout, me, with an httpOnly cookie
3. Upload, parse, chunk (pages and tables), save the document, status updates
4. Embeddings and Qdrant indexing (create the collection on startup)
5. `/chat`: retrieval, the grounding rules and citations
6. Overview, versioning, delete
7. Connect the frontend (`NEXT_PUBLIC_USE_MOCK=false`) and test every flow end to end
8. README: run, how it works, decisions and trade-offs, what's not built, risks
9. Deploy: frontend on Vercel, backend on Render, MongoDB Atlas, Qdrant Cloud (all free tiers)

## Rules

- Commit after every step with a clear message. If you can't run git, give me the commands.
- Secrets only in `.env`, plus a `.env.example`. Never commit keys.
- Small, readable files, with simple names.
- Log any AI mistake and how we caught it in `NOTES.md` as it happens.
- Don't change the frontend design. Only change frontend code if the contract needs it, and tell me why.
