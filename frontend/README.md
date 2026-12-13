# Chat with your documents (frontend)

Next.js 16 + Tailwind CSS 4 + TypeScript, with Clerk for login. Built for the ViralLens take-home.

## Run

```bash
cp .env.example .env.local   # then fill in the Clerk keys
npm install
npm run dev                  # http://localhost:3000
```

### `.env.local`

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_USE_MOCK` | `true`: in-browser mock backend. `false`: the Express backend. |
| `NEXT_PUBLIC_API_URL` | `http://localhost:4000` |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Clerk Dashboard → API keys. Must be the same Clerk app as `backend/.env`, or the backend rejects the tokens. |

To use the real backend, set `NEXT_PUBLIC_USE_MOCK=false` and start the backend (see `../backend/README.md`).

### Mock mode

With `NEXT_PUBLIC_USE_MOCK=true` every screen works without a backend (login still uses Clerk):

- TXT/Markdown files are read for real. Lines with `|` become tables.
- PDF/DOCX files load a sample report. Upload the same file again and pick "Replace" to see version 2 change the answers.
- Mock data resets when you reload.

## Login

Clerk's `<SignIn>` and `<SignUp>` components are on `/login` and `/signup`, and `proxy.ts` runs Clerk's middleware. Every API call gets a fresh Clerk session token and sends it as `Authorization: Bearer <token>` (see `auth()` in `lib/api/http.ts`). Tokens last about 60 seconds, and Clerk refreshes them.

## How the UI covers the brief

| User need | What the UI does |
|---|---|
| See where each answer came from | Numbered citations in every answer. Selecting one opens the document with the passage highlighted. |
| Wrong answer is worse than none | When the backend returns `grounded: false`, the UI says the answer isn't in the documents. No guessing. |
| Documents are private | Every request carries the user's Clerk token. The backend checks ownership on every route. |
| Newer versions | Uploading a file with an existing name offers "Replace with new version". Old citations are marked as replaced. |
| Long PDFs with tables | Passages can be tables and are shown as tables. |
| Don't know what's in a document | Each document has an overview whose points link to their source passages. |
| Delete means gone | Delete explains what gets removed. Citations to deleted documents are marked as deleted. |

## Backend contract

Everything goes through `lib/api/index.ts`. Each call is a plain `fetch()` in `lib/api/http.ts`, and the data shapes are in `lib/types.ts`. The key one:

```
POST /chat { question, documentIds? } -> { grounded, text, citations[] }
```

`text` contains `[1]`, `[2]` markers, and each citation points to a `passageId` (one of the stored chunks).

## Structure

```
app/(auth)/login, signup     Clerk sign-in and sign-up pages
app/dashboard/page.tsx       state: documents, chat, dialogs
components/dashboard/        Chat, SourcePanel, DocumentList, Dropzone, FilePicker
components/ui.tsx            Button, Field, Dialog, Menu, Toast
lib/api/                     index (interface), mock, http (Express client)
lib/types.ts                 shared types
proxy.ts                     Clerk middleware
```

## Design

Cool paper background, blue-black ink, Schibsted Grotesk for the UI and Literata for reading text. Highlighter yellow `#FFE45C` is used only for source highlights.
