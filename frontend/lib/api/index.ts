/**
 * The one place the UI talks to the backend.
 *
 * By default the app uses an in-browser mock so you can click through every screen.
 * Set NEXT_PUBLIC_USE_MOCK=false and NEXT_PUBLIC_API_URL=http://localhost:4000
 * in .env.local to use your Express backend instead (see lib/api/http.ts for the endpoints).
 */
import type { Answer, DocumentContent, DocumentItem, Session } from "../types";
import { httpApi } from "./http";
import { mockApi } from "./mock";

export interface Api {
  me(): Promise<Session | null>;
  login(email: string, password: string): Promise<Session>;
  signup(name: string, email: string, password: string): Promise<Session>;
  logout(): Promise<void>;

  listDocuments(): Promise<DocumentItem[]>;
  /**
   * Uploads a file and resolves once it's processed (ready or error).
   * With replaceId, the file becomes the next version of that document and the old version stops being searchable.
   * onUpdate is called each time the status changes.
   */
  uploadDocument(
    file: File,
    options: { replaceId?: string },
    onUpdate: (doc: DocumentItem) => void,
  ): Promise<DocumentItem>;
  getDocumentContent(id: string): Promise<DocumentContent>;
  /** Deletes the file, its extracted text and its search index entries. */
  deleteDocument(id: string): Promise<void>;

  /** Answers only from the user's documents. documentIds limits the search; undefined searches all. */
  ask(question: string, documentIds?: string[]): Promise<Answer>;
}

export { ApiError } from "./errors";

export const api: Api = process.env.NEXT_PUBLIC_USE_MOCK === "false" ? httpApi : mockApi;
