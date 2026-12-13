import type { Answer, DocumentContent, DocumentItem, Session } from "../types";
import { ApiError } from "./errors";
import type { Api } from "./index";

const BASE = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000").replace(/\/$/, "");
const POLL_MS = 1500;
const JSON_HEADERS = { "Content-Type": "application/json" };
const OFFLINE = "Can't reach the server. Check your connection and try again.";

function offline(): never {
  throw new ApiError(OFFLINE, 0);
}

async function read<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new ApiError(body?.error ?? `Something went wrong (error ${res.status}). Try again.`, res.status);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

declare global {
  interface Window {
    Clerk?: { session?: { getToken(): Promise<string | null> } | null };
  }
}

// Clerk tokens last ~60 s, so get a fresh one per request (Clerk caches it).
// Also sends the user's own API keys and model, if they set them in "API keys".
async function auth(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};
  const token = await window.Clerk?.session?.getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const groqKey = localStorage.getItem("groqKey");
  const googleKey = localStorage.getItem("googleKey");
  const model = localStorage.getItem("llmModel");
  if (groqKey) headers["x-groq-key"] = groqKey;
  if (googleKey) headers["x-google-key"] = googleKey;
  if (model) headers["x-llm-model"] = model;
  return headers;
}

export const httpApi: Api = {
  async me() {
    const res = await fetch(`${BASE}/auth/me`, { credentials: "include" }).catch(offline);
    if (res.status === 401) return null;
    return read<Session>(res);
  },

  async login(email, password) {
    const res = await fetch(`${BASE}/auth/login`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ email, password }),
      credentials: "include",
    }).catch(offline);
    return read<Session>(res);
  },

  async signup(name, email, password) {
    const res = await fetch(`${BASE}/auth/signup`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ name, email, password }),
      credentials: "include",
    }).catch(offline);
    return read<Session>(res);
  },

  async logout() {
    const res = await fetch(`${BASE}/auth/logout`, { method: "POST", credentials: "include" }).catch(offline);
    return read<void>(res);
  },

  async listDocuments() {
    const res = await fetch(`${BASE}/documents`, { headers: await auth(), credentials: "include" }).catch(offline);
    return read<DocumentItem[]>(res);
  },

  async uploadDocument(file, { replaceId }, onUpdate) {
    const form = new FormData();
    form.append("file", file);
    if (replaceId) form.append("replaceId", replaceId);

    // No Content-Type: the browser sets the multipart boundary for FormData.
    const res = await fetch(`${BASE}/upload/pdf`, {
      method: "POST",
      headers: await auth(),
      body: form,
      credentials: "include",
    }).catch(offline);
    let doc = await read<DocumentItem>(res);
    onUpdate(doc);

    while (doc.status !== "ready" && doc.status !== "error") {
      await wait(POLL_MS);
      const pollRes = await fetch(`${BASE}/documents/${doc.id}`, {
        headers: await auth(),
        credentials: "include",
      }).catch(offline);
      const next = await read<DocumentItem>(pollRes);
      if (next.status !== doc.status) onUpdate(next);
      doc = next;
    }
    return doc;
  },

  async getDocumentContent(id) {
    const res = await fetch(`${BASE}/documents/${id}/content`, {
      headers: await auth(),
      credentials: "include",
    }).catch(offline);
    return read<DocumentContent>(res);
  },

  async deleteDocument(id) {
    const res = await fetch(`${BASE}/documents/${id}`, {
      method: "DELETE",
      headers: await auth(),
      credentials: "include",
    }).catch(offline);
    return read<void>(res);
  },

  async ask(question, documentIds) {
    const res = await fetch(`${BASE}/chat`, {
      method: "POST",
      headers: { ...JSON_HEADERS, ...(await auth()) },
      body: JSON.stringify({ question, documentIds }),
      credentials: "include",
    }).catch(offline);
    return read<Answer>(res);
  },
};
