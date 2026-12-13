import "dotenv/config";
import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";
import fs from "node:fs";
import { PDFLoader } from "@langchain/community/document_loaders/fs/pdf";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { setStatus } from "./documents";
import { getVectorStore } from "./vectorStore";

// One Redis connection for the queue and the worker. REDIS_URL on deploy, local Valkey otherwise.
// BullMQ needs maxRetriesPerRequest: null for workers.
const connection = new Redis(process.env.REDIS_URL || "redis://localhost:6379", { maxRetriesPerRequest: null });

// index.ts adds jobs to this queue. The worker below runs in the same process (free on Render).
export const queue = new Queue("file-upload-queue", { connection });

new Worker(
  "file-upload-queue",
  async (job) => {
    console.log("Job:", job.data);
    /*
    Path: job.data.path
    read the pdf from path,
    chunk the pdf,
    call the embedding model (Gemini) for every chunk,
    store the chunk in qdrant db
    */
    try {
      await setStatus(job.data.documentId, "reading");
      const loader = new PDFLoader(job.data.path);
      const docs = await loader.load();
      console.log("docs", docs);

      // Splits on blank lines, then single lines, then sentences, until each chunk is ~800 characters.
      // (CharacterTextSplitter only split on blank lines, so one chunk was a whole page.)
      const splitter = new RecursiveCharacterTextSplitter({
        chunkSize: 800,
        chunkOverlap: 100, // repeat a little text between chunks so a fact on the border isn't cut
      });
      // splitDocuments (not splitText) keeps each chunk's page number in metadata.
      const chunks = await splitter.splitDocuments(docs);
      console.log("chunks", chunks.length, chunks[0]);

      // Privacy: every chunk remembers its owner, so searches can filter by user.
      for (const chunk of chunks) {
        chunk.metadata.userId = job.data.userId;
        chunk.metadata.documentId = job.data.documentId;
      }

      await setStatus(job.data.documentId, "indexing");
      const vectorStore = await getVectorStore(job.data.googleKey);
      await vectorStore.addDocuments(chunks);
      console.log("All chunks added to Qdrant collection 'pdf-docs'");
      await setStatus(job.data.documentId, "ready");
    } catch (err) {
      // The frontend shows this message on the document.
      await setStatus(job.data.documentId, "error", "We couldn't read this file. Try uploading it again.");
      throw err; // BullMQ marks the job as failed and logs it
    } finally {
      // The chunks are in Qdrant now, so the uploaded file isn't needed anymore.
      fs.rmSync(job.data.path, { force: true });
    }
  },
  { connection },
);
