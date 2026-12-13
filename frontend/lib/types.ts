export type DocStatus = "uploading" | "reading" | "indexing" | "ready" | "error";

export interface Session {
  name: string;
  email: string;
}

/** A document the signed-in user uploaded. Only ever returned to its owner. */
export interface DocumentItem {
  id: string;
  name: string;
  sizeBytes: number;
  /** Starts at 1. Uploading a new version replaces the old one; only the latest is searchable. */
  version: number;
  pages?: number;
  status: DocStatus;
  /** Shown to the user when status is "error". */
  error?: string;
  uploadedAt: string;
}

/**
 * A chunk of a document: one retrieved unit in the RAG index.
 * Tables are kept as tables so the UI can show them the way they appear in the PDF.
 */
export interface Passage {
  id: string;
  page?: number;
  kind: "text" | "table";
  /** Plain text of the chunk. For tables, a flattened version used for search. */
  text: string;
  /** For tables: the first row is the header. */
  rows?: string[][];
}

/** One line of a document's overview, linked to the passages it came from. */
export interface OverviewPoint {
  id: string;
  text: string;
  sourceIds: string[];
}

export interface DocumentContent {
  documentId: string;
  version: number;
  passages: Passage[];
  overview: OverviewPoint[];
}

/** A source behind an answer. `n` matches the [n] marker in the answer text. */
export interface Citation {
  n: number;
  documentId: string;
  documentName: string;
  version: number;
  passageId: string;
  page?: number;
  snippet: string;
}

export interface Answer {
  /** false means the documents don't contain the answer. The UI says so instead of guessing. */
  grounded: boolean;
  /** Answer text with [n] markers for citations. */
  text: string;
  citations: Citation[];
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  citations: Citation[];
  grounded?: boolean;
  pending?: boolean;
  error?: string;
  /** For user messages: what was searched, e.g. "All documents". */
  scopeLabel?: string;
  /** For user messages: the document ids searched, or undefined for all. */
  scopeIds?: string[];
}
