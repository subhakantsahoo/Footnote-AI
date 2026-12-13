import { GoogleGenerativeAIEmbeddings } from "@langchain/google-genai";
import { QdrantVectorStore } from "@langchain/qdrant";

// googleKey: the user's own Google key. If missing, use ours from .env.
export async function getVectorStore(googleKey?: string) {
  // Same model for storing chunks and for searching questions, so the numbers can be compared.
  const embeddings = new GoogleGenerativeAIEmbeddings({
    model: "gemini-embedding-001",
    apiKey: googleKey || process.env.GOOGLE_API_KEY,
    outputDimensionality: 768,
  });

  const vectorStore = new QdrantVectorStore(embeddings, {
    url: process.env.QDRANT_URL || "http://localhost:6333",
    collectionName: "pdf-docs",
  });
  await vectorStore.ensureCollection(); // creates the collection on first use

  // Qdrant Cloud only filters on indexed fields. Creating an index that already exists is fine.
  for (const field of ["metadata.userId", "metadata.documentId"]) {
    await vectorStore.client.createPayloadIndex("pdf-docs", { field_name: field, field_schema: "keyword", wait: true });
  }
  return vectorStore;
}
