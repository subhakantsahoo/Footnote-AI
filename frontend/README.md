# Gist: chat with your documents (frontend)

Next.js 16 + Tailwind CSS 4 + TypeScript. Built for the ViralLens take-home.

## Run

```bash
npm install
npm run dev        # http://localhost:3000
```

By default it runs on an in-browser mock, so every screen works without a backend:

- Login: any email, password of 8+ characters (shorter shows the error state).
- TXT/Markdown files are read for real. Lines with `|` become tables.
- PDF/DOCX files load a sample report. Upload the same file again and pick "Replace" to see version 2 change the answers.
- Mock data resets when you reload.

To use the Express backend, create `.env.local`:

```
NEXT_PUBLIC_USE_MOCK=false
NEXT_PUBLIC_API_URL=http://localhost:4000
```

## How the UI covers the brief

| User need | What the UI does |
|---|---|
| See where each answer came from | Numbered citations in every answer. Selecting one opens the document with the passage highlighted. |
| Wrong answer is worse than none | When the backend returns `grounded: false`, the UI says the answer isn't in the documents. No guessing. |
| Documents are private | Cookie-based auth. Every request sends credentials. The backend must check ownership on every route. |
| Newer versions | Uploading a file with an existing name offers "Replace with new version". Old citations are marked as replaced. |
| Long PDFs with tables | Passages can be tables and are shown as tables. |
| Don't know what's in a document | Each document has an overview whose points link to their source passages. |
| Delete means gone | Delete explains what gets removed. Citations to deleted documents are marked as deleted. |

## Backend contract

Everything goes through `lib/api/index.ts`. Endpoints are listed at the top of `lib/api/http.ts`, and the data shapes are in `lib/types.ts`. The key one:

```
POST /chat { question, documentIds? } -> { grounded, text, citations[] }
```

`text` contains `[1]`, `[2]` markers, and each citation points to a `passageId` (one of your stored chunks).

## Structure

```
app/(auth)/login, signup     auth pages
app/dashboard/page.tsx       state: documents, chat, dialogs
components/dashboard/        Chat, SourcePanel, DocumentList, Dropzone, FilePicker
components/ui.tsx            Button, Field, Dialog, Menu, Toast
lib/api/                     index (interface), mock, http (Express client)
lib/types.ts                 shared types (copy these into the backend)
```
