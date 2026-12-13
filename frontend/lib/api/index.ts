import type { Answer, DocumentContent, DocumentItem, Session } from "../types";
import { httpApi } from "./http";
import { mockApi } from "./mock";

export interface Api {
  me(): Promise<Session | null>;
  login(email: string, password: string): Promise<Session>;
  signup(name: string, email: string, password: string): Promise<Session>;
  logout(): Promise<void>;

  listDocuments(): Promise<DocumentItem[]>;
  // With replaceId, the file becomes the next version and the old version stops being searchable.
  uploadDocument(
    file: File,
    options: { replaceId?: string },
    onUpdate: (doc: DocumentItem) => void,
  ): Promise<DocumentItem>;
  getDocumentContent(id: string): Promise<DocumentContent>;
  deleteDocument(id: string): Promise<void>;

  ask(question: string, documentIds?: string[]): Promise<Answer>;
}

export { ApiError } from "./errors";

export const api: Api = process.env.NEXT_PUBLIC_USE_MOCK === "false" ? httpApi : mockApi;
