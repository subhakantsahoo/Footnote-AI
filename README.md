# Footnote AI

Chat with your documents. Upload a PDF, ask questions, and get answers that cite the exact passages they came from. If the answer isn't in your documents, it says so instead of guessing.

Built for the ViralLens Full Stack Engineer take-home.

- **Live demo:** _coming soon_
- **Demo video:** _coming soon_

## Run it locally

Needs Node 20+, Docker, and free keys from [Clerk](https://dashboard.clerk.com), [Groq](https://console.groq.com/keys) and [Google AI Studio](https://aistudio.google.com/apikey).

```bash
# 1. Databases: Valkey (job queue), Qdrant (vectors), MongoDB (documents)
docker compose up -d

# 2. Backend (API + upload worker) on http://localhost:4000
cd backend
cp .env.example .env        # fill in Clerk, Groq and Google keys
npm install
npm run dev

# 3. Frontend on http://localhost:3000 (second terminal)
cd frontend
cp .env.example .env.local  # set NEXT_PUBLIC_USE_MOCK=false and the same Clerk keys
npm install
npm run dev
```

More detail: [backend/README.md](backend/README.md) and [frontend/README.md](frontend/README.md).

## How it works

```
Upload:   browser ─> Express (multer) ─> MongoDB record ─> BullMQ job
          worker:  load PDF page by page ─> split into ~800-char chunks ─> Gemini embeddings ─> Qdrant

Question: browser ─> Express ─> embed question ─> Qdrant search (this user only, top 6)
          ─> drop chunks scoring < 0.5 ─> Groq LLM answers from numbered chunks as JSON
          ─> keep only citations to chunks we sent ─> answer + citations
```

| Part | Choice |
|---|---|
| Frontend | Next.js 16, Tailwind 4, TypeScript |
| Login | Clerk (token sent as `Authorization: Bearer` on every request) |
| Backend | Express 5, TypeScript |
| Documents | MongoDB (Mongoose): name, owner, version, status |
| Upload queue | BullMQ on Valkey; the worker runs inside the API process |
| Vectors | Qdrant; every chunk stores `userId` and `documentId` |
| Embeddings | Gemini `gemini-embedding-001`, 768 dimensions |
| Answers | Groq, `openai/gpt-oss-120b` by default |
| Glue | LangChain (PDF loader, text splitter, Qdrant and model clients) |

## How each user need is handled

| Need | What the app does |
|---|---|
| **Trust** | Two checks. (1) If no chunk scores at least 0.5, we answer "couldn't find" without calling the LLM. (2) The LLM must reply `{ grounded, answer, used }`; citations to chunks we didn't send are dropped, and an answer with no valid citation becomes "couldn't find". |
| **Privacy** | Every Qdrant search filters by the Clerk `userId`. Every document route returns 404 for another user's document, the same as for a missing one. |
| **Delete means gone** | Deleting removes the Qdrant chunks, the MongoDB record and the file. Uploaded files are also deleted as soon as they're indexed. |
| **Unknown documents** | The source panel shows all of a document's passages. (Generated overviews are not built yet, see below.) |
| **Versioning** | Not built yet, see below. |
| **Tables** | Partly: PDF tables arrive as text lines and stay readable in ~800-char chunks, but they aren't yet kept as separate table chunks. |

Small extras: greetings and "thanks" get a direct reply without any search, users can bring their own Groq and Google keys and pick the answer model (top-right "API keys"), and the "Search in" picker limits a question to one document.

## Decisions and trade-offs

- **Clerk instead of my own bcrypt + JWT.** Less security code to get wrong in a short take-home. Trade-off: a third-party dependency, and tokens go in a header instead of an httpOnly cookie.
- **BullMQ queue, worker in the same process.** Uploads return at once and processing survives a restart (jobs are stored in Valkey). Running the worker inside the API keeps hosting on one free Render service. Trade-off: heavy uploads share CPU with API requests.
- **MongoDB for documents, Qdrant only for chunks.** The document list and its status don't depend on the vector DB. Trade-off: two stores to keep in step (delete removes from both).
- **Fixed embedding model.** Users may change the answer model, but not the embedding model: stored vectors only match questions embedded by the same model.
- **Score threshold 0.5, not higher.** Measured on a test PDF: the right chunk for "which film is the longest?" scored 0.55, so 0.6 blocked real answers. The low threshold only removes clearly unrelated chunks; the LLM's `grounded` flag and the citation check do the strict part.
- **Plan changes.** [CLAUDE.md](CLAUDE.md) shows the original plan (bcrypt + JWT, no queue, no LangChain). The points above are where the build moved away from it, and why.

## What I didn't build

- **Versioning:** uploading with `replaceId` adds a new document instead of replacing the old one and deleting its chunks.
- **Document overviews:** the overview list is always empty.
- **Table chunks:** tables are not yet parsed into their own chunks with rows.
- **DOCX, TXT, MD:** the frontend accepts them, but the worker only parses PDF, so other files end in an error status.
- **Charts:** questions like "plot ratings by genre" get a text answer.
- **Tests:** no automated tests; flows were tested by hand with a test PDF.
- **One-command start:** `docker compose up` starts the databases only; backend and frontend run with `npm run dev`.

## Biggest risks

1. **Shared free quota.** Users without their own keys use mine. Heavy use can hit Groq or Gemini rate limits, and every user then gets errors.
2. **Threshold tuned on one document.** 0.5 worked on the test PDF; other documents may need a different value.
3. **LLM output format.** If the model returns invalid JSON, the answer becomes "couldn't find". That's safe, but it can hide a correct answer.
4. **Free hosting.** Render's free tier sleeps after 15 minutes. A GitHub Actions job (`.github/workflows/keep-awake.yml`) pings `/health` every 10 minutes, so it stays awake during the review. GitHub can delay scheduled runs, so a rare first request may still take up to a minute. Qdrant's free cluster is suspended after a week without use. Render's disk is also temporary: a restart during processing loses the uploaded file, and that document ends in an error status.
5. **Keys in the browser.** Users' own API keys are stored in `localStorage`, readable by any script on the page if there were an XSS bug.

## AI setup

I built this with Claude Code. The rules it worked under are in [CLAUDE.md](CLAUDE.md): one step at a time, short explanations, simple code, and check library docs instead of guessing.

Every mistake the AI made, and how I caught it, is logged in [NOTES.md](NOTES.md). The clearest example: it suggested the Groq model `llama-3.3-70b-versatile` from memory. Groq had removed it, so the first real chat call failed with `404 model_not_found`. I fixed it by listing the live models from Groq's API and switching to `openai/gpt-oss-120b`. Lesson: check the provider's model list, not the AI's memory.

## The decision I'd defend hardest

**Never show an answer without a valid citation.** The LLM has to name which numbered chunks it used, and the server checks those numbers against the chunks it actually sent. No valid citation means the user sees "I couldn't find this in your documents." This costs some real answers when the model is unsure, but the brief says a wrong answer is worse than no answer, and this rule means an answer with no source behind it never reaches the user. (The model can still misread a chunk it cites, which is why every answer links to the exact passage, so the user can check it.)
