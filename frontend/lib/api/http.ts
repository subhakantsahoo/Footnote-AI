/**
 * Client for the Express backend. Auth uses an httpOnly session cookie set by the server,
 * so every request sends credentials and the browser never sees a token.
 *
 * Endpoints this client expects (JSON unless noted):
 *
 *   POST   /auth/signup            { name, email, password }  -> Session   (sets cookie)
 *   POST   /auth/login             { email, password }        -> Session   (sets cookie)
 *   POST   /auth/logout                                       -> 204       (clears cookie)
 *   GET    /auth/me                                           -> Session, or 401
 *
 *   GET    /documents                                         -> DocumentItem[]
 *   POST   /documents              multipart: file, replaceId? -> DocumentItem (status "uploading")
 *   GET    /documents/:id                                     -> DocumentItem (poll for status)
 *   GET    /documents/:id/content                             -> DocumentContent
 *   DELETE /documents/:id                                     -> 204
 *
 *   POST   /chat                   { question, documentIds? } -> Answer
 *
 * Errors: any non-2xx response with body { error: "message for the user" }.
 * Every document route must check the document belongs to the signed-in user.
 */
import type { Answer, DocumentContent, DocumentItem, Session } from "../types";
import { ApiError } from "./errors";
import type { Api } from "./index";

const BASE = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000").replace(/\/$/, "");
const POLL_MS = 1500;

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const isForm = init.body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      ...init,
      credentials: "include",
      headers: isForm ? init.headers : { "Content-Type": "application/json", ...init.headers },
    });
  } catch {
    throw new ApiError("Can't reach the server. Check your connection and try again.", 0);
  }
  if (!res.ok) {
    let message = `Something went wrong (error ${res.status}). Try again.`;
    try {
      const body = await res.json();
      if (typeof body?.error === "string") message = body.error;
    } catch {
      /* no JSON body */
    }
    throw new ApiError(message, res.status);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const httpApi: Api = {
  async me() {
    try {
      return await request<Session>("/auth/me");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return null;
      throw err;
    }
  },
  login: (email, password) => request<Session>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  signup: (name, email, password) =>
    request<Session>("/auth/signup", { method: "POST", body: JSON.stringify({ name, email, password }) }),
  logout: () => request<void>("/auth/logout", { method: "POST" }),

  listDocuments: () => request<DocumentItem[]>("/documents"),

  async uploadDocument(file, { replaceId }, onUpdate) {
    const form = new FormData();
    form.append("file", file);
    if (replaceId) form.append("replaceId", replaceId);
    let doc = await request<DocumentItem>("/documents", { method: "POST", body: form });
    onUpdate(doc);
    while (doc.status !== "ready" && doc.status !== "error") {
      await wait(POLL_MS);
      const next = await request<DocumentItem>(`/documents/${doc.id}`);
      if (next.status !== doc.status) onUpdate(next);
      doc = next;
    }
    return doc;
  },

  getDocumentContent: (id) => request<DocumentContent>(`/documents/${id}/content`),
  deleteDocument: (id) => request<void>(`/documents/${id}`, { method: "DELETE" }),

  ask: (question, documentIds) =>
    request<Answer>("/chat", { method: "POST", body: JSON.stringify({ question, documentIds }) }),
};
