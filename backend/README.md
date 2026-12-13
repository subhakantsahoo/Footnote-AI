# Chat with your documents (backend)

Express + TypeScript API for the ViralLens take-home. Users upload documents, and questions are answered only from their own documents using RAG.

## Run

Needs Node 20+ and Docker.

```bash
# from the project root: start Qdrant (vector DB), MongoDB (documents) and Valkey (job queue)
docker compose up

# in backend/
cp .env.example .env     # then fill in the keys
npm install
npm run dev              # API + upload worker on http://localhost:4000
```

The upload worker runs inside the API process (`index.ts` imports `worker.ts`), so one command starts both. nodemon restarts it when a file in `src/` changes. Type `rs` to restart by hand (for example after editing `.env`).

### Keys (`.env`)

| Variable | Where to get it |
|---|---|
| `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Clerk Dashboard → API keys. Same Clerk app as the frontend. |
| `GROQ_API_KEY` | https://console.groq.com/keys |
| `GOOGLE_API_KEY` | https://aistudio.google.com/apikey |

The Groq and Google keys are defaults. A user can send their own with the `x-groq-key` and `x-google-key` headers, and then their key is used instead.

## How it works

```
upload ──> multer saves file ──> BullMQ job ──> worker: load PDF ─> split into chunks ─> Gemini embeddings ─> Qdrant
question ─> Gemini embedding ─> Qdrant search (this user only) ─> score check ─> Groq LLM ─> answer
```

1. **Upload** (`POST /upload/pdf`): the file is saved to `uploads/` and a job is added to the queue. The response returns at once.
2. **Worker** (`src/worker.ts`): loads the PDF page by page, splits it into chunks, embeds each chunk with `gemini-embedding-001` (768 numbers) and stores it in Qdrant with `userId` and `documentId`.
3. **Chat** (`POST /chat`): embeds the question, finds the closest chunks of this user, and drops any chunk scoring below 0.6. If none are left, it answers "I couldn't find this in your documents" without calling the LLM. Otherwise it sends the chunks and the question to `openai/gpt-oss-120b` on Groq.

## API

All routes except `/health` need a Clerk session token: `Authorization: Bearer <token>`.
Errors are always `{ "error": "message the user can read" }`.

| Method | Route | Does |
|---|---|---|
| GET | `/health` | `{ ok: true }` |
| GET | `/documents` | Your documents, newest first |
| POST | `/upload/pdf` | Multipart `file`. Returns the new document. |
| GET | `/documents/:id` | One document (the frontend polls this) |
| GET | `/documents/:id/content` | The document's chunks, for the source panel |
| DELETE | `/documents/:id` | Deletes the chunks, the file and the record |
| POST | `/chat` | `{ question, documentIds? }` → `{ grounded, text, citations }` |

## Privacy

- Every chunk in Qdrant stores `userId`, and every search filters by it.
- Document routes return 404 for another user's document, the same as for a missing one.
- Users' own API keys are only used for that request. In the upload job they are deleted from Redis as soon as the job ends.

## Files

```
src/index.ts         Express app and all routes
src/worker.ts        BullMQ worker: parse, chunk, embed, store
src/vectorStore.ts   Qdrant + Gemini embeddings setup
src/documents.ts     Document records in MongoDB (name, status, owner)
```

Uploaded files are deleted by the worker as soon as they're indexed, so `uploads/` only holds files still being processed.

## Not built yet

- Citations and document overviews are empty.
- Uploading a new version (`replaceId`) adds a new document instead of replacing the old one.
- Chunks are whole pages, so tables are not yet kept as separate chunks.
- Only PDF is parsed. DOCX, TXT and MD are not.
