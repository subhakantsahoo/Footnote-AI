import mongoose from "mongoose";

// Document records live in MongoDB, so they survive restarts.
// The API and the worker both import this file, so both connect.
// Mongoose waits for the connection before running queries, so no need to await here.
mongoose.connect(process.env.MONGODB_URI || "mongodb://localhost:27030/ragdocs");

export type StoredDocument = {
  id: string;
  name: string;
  sizeBytes: number;
  version: number;
  status: "uploading" | "reading" | "indexing" | "ready" | "error";
  error?: string;
  uploadedAt: string;
  userId: string;
  filePath: string;
};

const DocumentModel = mongoose.model(
  "Document",
  new mongoose.Schema(
    {
      _id: String, // our own id (the stored file name), also used as documentId in Qdrant
      name: String,
      sizeBytes: Number,
      version: Number,
      status: String,
      error: String,
      uploadedAt: String,
      userId: { type: String, index: true }, // every list query filters by user
      filePath: String,
    },
    { versionKey: false },
  ),
);

// Mongo calls the id "_id". The rest of the code (and the frontend) uses "id".
function toStored(raw: { _id?: unknown } | null): StoredDocument | undefined {
  if (!raw) return undefined;
  const { _id, ...rest } = raw;
  return { id: String(_id), ...rest } as StoredDocument;
}

export async function saveDocument(doc: StoredDocument) {
  const { id, ...rest } = doc;
  await DocumentModel.create({ _id: id, ...rest });
}

export async function getDocument(id: string) {
  return toStored(await DocumentModel.findById(id).lean());
}

export async function listDocuments(userId: string) {
  const rows = await DocumentModel.find({ userId }).sort({ uploadedAt: -1 }).lean();
  return rows.map((row) => toStored(row)!);
}

// The worker calls this as it goes: reading -> indexing -> ready (or error).
export async function setStatus(id: string, status: StoredDocument["status"], error?: string) {
  await DocumentModel.updateOne({ _id: id }, { status, error });
}

export async function deleteDocument(doc: StoredDocument) {
  await DocumentModel.deleteOne({ _id: doc.id });
}
