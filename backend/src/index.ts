import "dotenv/config";
import { clerkMiddleware, getAuth } from "@clerk/express";
import { ChatOpenAI } from "@langchain/openai";
import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import fs from "node:fs";
import { deleteDocument, getDocument, listDocuments, saveDocument, type StoredDocument } from "./documents";
import { getVectorStore } from "./vectorStore";
import { queue } from "./worker"; // also starts the worker in this process

const PORT = Number(process.env.PORT) || 4000;
const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:3000";

for (const name of ["CLERK_PUBLISHABLE_KEY", "CLERK_SECRET_KEY"]) {
  if (!process.env[name]) {
    console.error(`Missing ${name} in backend/.env. Copy it from the Clerk Dashboard (API keys).`);
    process.exit(1);
  }
}

const app = express();

// A plain string destination makes multer create the folder itself.
// The worker deletes each file once it's indexed, so the folder stays small.
const storage = multer.diskStorage({
  destination: "uploads/",
  filename: (_req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, `${uniqueSuffix}-${file.originalname}`);
  },
});

const upload = multer({ storage });


// Never send userId or the file path to the browser.
function toDocumentItem({ userId: _u, filePath: _f, ...item }: StoredDocument) {
  return item;
}

app.use(cors({ origin: FRONTEND_URL, credentials: true }));
app.use(express.json());
// 30 s clock skew: a slightly slow PC clock otherwise rejects fresh tokens (default is 5 s).
app.use(clerkMiddleware({ clockSkewInMs: 30_000 }));

function requireUser(req: Request, res: Response, next: NextFunction) {
  if (!getAuth(req).isAuthenticated) {
    return res.status(401).json({ error: "Please log in again." });
  }
  next();
}

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/documents", requireUser, async (req, res) => {
  const { userId } = getAuth(req);

  const mine = (await listDocuments(String(userId)))
    .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))
    .map(toDocumentItem);

  res.json(mine);
});

// Privacy: another user's document looks the same as a missing one.
async function findMyDocument(req: Request) {
  const doc = await getDocument(String(req.params.id));
  return doc && doc.userId === getAuth(req).userId ? doc : undefined;
}

// The frontend polls this while a document is processing.
app.get("/documents/:id", requireUser, async (req, res) => {
  const doc = await findMyDocument(req);
  if (!doc) return res.status(404).json({ error: "Document not found." });
  res.json(toDocumentItem(doc));
});

// All chunks of one document, for the source panel.
app.get("/documents/:id/content", requireUser, async (req, res) => {
  const doc = await findMyDocument(req);
  if (!doc) return res.status(404).json({ error: "Document not found." });

  const vectorStore = await getVectorStore();
  const { points } = await vectorStore.client.scroll("pdf-docs", {
    filter: { must: [{ key: "metadata.documentId", match: { value: doc.id } }] },
    limit: 1000,
    with_payload: true,
  });

  const passages = points.map((point) => {
    const payload = point.payload as { content: string; metadata: { loc?: { pageNumber?: number } } };
    return { id: String(point.id), page: payload.metadata.loc?.pageNumber, kind: "text", text: payload.content };
  });
  passages.sort((a, b) => (a.page ?? 0) - (b.page ?? 0));

  // Overview comes later.
  res.json({ documentId: doc.id, version: doc.version, passages, overview: [] });
});

// Delete means gone: the Qdrant chunks, the file on disk and the record.
app.delete("/documents/:id", requireUser, async (req, res) => {
  const doc = await findMyDocument(req);
  if (!doc) return res.status(404).json({ error: "Document not found." });

  const vectorStore = await getVectorStore();
  await vectorStore.delete({ filter: { must: [{ key: "metadata.documentId", match: { value: doc.id } }] } });
  fs.rmSync(doc.filePath, { force: true });
  await deleteDocument(doc);

  res.status(204).end();
});

// requireUser runs before multer, so a logged-out request never writes a file.
app.post("/upload/pdf", requireUser, upload.single("file"), async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Please log in again." });
  if (!req.file) {
    return res.status(400).json({ error: "No file uploaded" });
  }
  console.log("Saved upload:", req.file.originalname, "->", req.file.path, "for", userId);

  const doc: StoredDocument = {
    id: req.file.filename,
    name: req.file.originalname,
    sizeBytes: req.file.size,
    version: 1,
    status: "uploading", // the worker moves it to reading -> indexing -> ready
    uploadedAt: new Date().toISOString(),
    userId,
    filePath: req.file.path,
  };
  await saveDocument(doc);

  await queue.add("file-ready", {
    documentId: doc.id,
    userId,
    path: req.file.path,
    googleKey: req.header("x-google-key"), // user's own key for embeddings
  }, { removeOnComplete: true, removeOnFail: true }); // don't keep the key in Redis after the job

  res.status(201).json(toDocumentItem(doc));
});

// Models the user may pick (same list as frontend KeysDialog). The first one is the default.
const LLM_MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"];

app.post("/chat", requireUser, async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Please log in again." });
  const userQuery = req.body?.question; // body is undefined if the request isn't JSON
  if (typeof userQuery !== "string" || !userQuery.trim()) {
    return res.status(400).json({ error: "Ask a question." });
  }

  // Greetings: reply directly. No search, no LLM call.
  if (/^(hi+|hello|hey|hola|namaste|good (morning|afternoon|evening))[\s!.]*$/i.test(userQuery.trim())) {
    return res.json({
      grounded: true,
      text: "Hello! Ask me anything about your documents, and I'll answer with the sources.",
      citations: [],
    });
  }

  // Thanks: same idea, reply directly.
  if (/^(thanks?|thank you|thx|ty)( (so much|a lot))?[\s!.]*$/i.test(userQuery.trim())) {
    return res.json({ grounded: true, text: "You're welcome! Ask me anything else about your documents.", citations: [] });
  }

  // The user's own keys from the request. If missing, ours from .env are used.
  const groqKey = req.header("x-groq-key") || process.env.GROQ_API_KEY;
  const pickedModel = req.header("x-llm-model") ?? "";
  const model = LLM_MODELS.includes(pickedModel) ? pickedModel : LLM_MODELS[0];
  const vectorStore = await getVectorStore(req.header("x-google-key"));

  // Privacy: only search this user's chunks.
  const must = [{ key: "metadata.userId", match: { value: userId } as Record<string, unknown> }];
  // Scope: if the user picked documents, search only those.
  if (Array.isArray(req.body?.documentIds)) {
    must.push({ key: "metadata.documentId", match: { any: req.body.documentIds } });
  }

  // Each item is [chunk, score].
  const scored = await vectorStore.similaritySearchWithScore(userQuery, 6, { must });
  console.log("scored--0>",scored)
  // Guardrail: drop only clearly unrelated chunks (below 0.5). If none are left, don't call the LLM.
  // Borderline chunks go to the LLM, and the prompt tells it to say "I don't know" if the answer isn't there.
  const result = scored.filter((item) => item[1] >= 0.5).map((item) => item[0]);
  console.log("result--0>",result)
  if (result.length === 0) {
    return res.json({ grounded: false, text: "I couldn't find this in your documents.", citations: [] });
  }

  // Number each chunk so the LLM can cite it as [1], [2]...
  const context = result.map((doc, i) => `[${i + 1}] ${doc.pageContent}`).join("\n\n");
  console.log("Context for LLM:", context);
  const SYSTEM_PROMPT = `You answer questions using ONLY the numbered sources below. Never use outside knowledge. Never guess.
After each fact, add its source number in brackets, like [1] or [2].
If the sources don't contain the answer, set "grounded" to false.
Reply with JSON only: { "grounded": true or false, "answer": "text with [n] markers", "used": [source numbers you cited] }

Sources:
${context}`;

  // OpenAI-style client, but pointed at Groq, using the user's key.
  const llm = new ChatOpenAI({
    model,
    apiKey: groqKey,
    configuration: { baseURL: "https://api.groq.com/openai/v1" },
  });

  // System message = rules + context. Human message = the question.
  const response = await llm.invoke([
    ["system", SYSTEM_PROMPT],
    ["human", userQuery],
  ]);

  // Read the LLM's JSON. If it isn't valid JSON, treat it as "not found".
  let reply: { grounded?: boolean; answer?: string; used?: number[] } = {};
  try {
    const raw = String(response.content);
    reply = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
  } catch {}

  // Trust: keep only citations to chunks we actually sent. No valid citation = not grounded.
  const used = [...new Set(reply.used ?? [])].filter((n) => result[n - 1]);
  if (!reply.grounded || used.length === 0) {
    return res.json({ grounded: false, text: "I couldn't find this in your documents.", citations: [] });
  }

  // Citation shape from frontend/lib/types.ts. n matches the [n] marker in the answer.
  const citations = await Promise.all(used.map(async (n) => {
    const doc = result[n - 1];
    const stored = await getDocument(doc.metadata.documentId);
    return {
      n,
      documentId: doc.metadata.documentId,
      documentName: stored?.name ?? "Deleted document",
      version: doc.metadata.version ?? 1,
      passageId: doc.id,
      page: doc.metadata.loc?.pageNumber,
      snippet: doc.pageContent.slice(0, 200),
    };
  }));

  return res.json({ grounded: true, text: reply.answer, citations });
});

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  res.status(500).json({ error: "Something went wrong on our side. Try again." });
});

app.listen(PORT, () => {
  console.log(`Backend running on http://localhost:${PORT}`);
});
