/**
 * In-browser mock of the backend, so every screen works before the Express server exists.
 * Documents live in memory and disappear when you reload the page.
 *
 * - TXT and Markdown files are read for real. Blocks of lines separated by "|" or tabs become tables.
 * - PDF and DOCX files get a built-in sample document (parsing needs the backend).
 * - Answers use simple keyword matching. If nothing matches well enough, the mock says the
 *   answer isn't in your documents, which is the behaviour the real backend should keep.
 */
import { fileExtension } from "../files";
import type { Answer, Citation, DocumentContent, DocumentItem, OverviewPoint, Passage, Session } from "../types";
import type { Api } from "./index";

const SESSION_KEY = "gist.session";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const uid = () => Math.random().toString(36).slice(2, 10);

const docs = new Map<string, DocumentItem>();
const contents = new Map<string, DocumentContent>();

function readSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}
function writeSession(s: Session | null) {
  try {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    /* storage unavailable */
  }
}

export const mockApi: Api = {
  async me() {
    return readSession();
  },
  async login(email, password) {
    await wait(500);
    if (password.length < 8) throw new Error("That email and password don't match. Check them and try again.");
    const s = { name: email.split("@")[0], email };
    writeSession(s);
    return s;
  },
  async signup(name, email) {
    await wait(600);
    const s = { name, email };
    writeSession(s);
    return s;
  },
  async logout() {
    writeSession(null);
  },

  async listDocuments() {
    return [...docs.values()].sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  },

  async uploadDocument(file, { replaceId }, onUpdate) {
    const existing = replaceId ? docs.get(replaceId) : undefined;
    const id = existing?.id ?? uid();
    const version = existing ? existing.version + 1 : 1;
    // The old version stops being searchable the moment a replacement starts.
    contents.delete(id);

    const set = (patch: Partial<DocumentItem>) => {
      const next = { ...(docs.get(id) as DocumentItem), ...patch };
      docs.set(id, next);
      onUpdate(next);
      return next;
    };
    docs.set(id, {
      id,
      name: file.name,
      sizeBytes: file.size,
      version,
      status: "uploading",
      uploadedAt: new Date().toISOString(),
    });
    onUpdate(docs.get(id)!);

    await wait(700);
    set({ status: "reading" });
    let passages: Passage[];
    const ext = fileExtension(file.name);
    if (ext === "txt" || ext === "md") {
      passages = parseText(await file.text());
      if (passages.length === 0) {
        await wait(400);
        return set({ status: "error", error: "This file has no text in it, so there's nothing to search." });
      }
    } else {
      passages = samplePassages(version);
    }
    await wait(900);
    set({ status: "indexing" });
    await wait(900);

    contents.set(id, { documentId: id, version, passages, overview: buildOverview(passages, ext) });
    return set({ status: "ready", pages: Math.max(1, ...passages.map((p) => p.page ?? 1)) });
  },

  async getDocumentContent(id) {
    await wait(150);
    const c = contents.get(id);
    if (!c) throw new Error("This document isn't available. It may have been deleted or replaced.");
    return c;
  },

  async deleteDocument(id) {
    await wait(400);
    docs.delete(id);
    contents.delete(id);
  },

  async ask(question, documentIds) {
    await wait(1100);
    const searchable = [...docs.values()].filter(
      (d) => d.status === "ready" && contents.has(d.id) && (!documentIds || documentIds.includes(d.id)),
    );
    return answerFrom(question, searchable);
  },
};

/* ---------------- Retrieval (keyword stand-in for embeddings) ---------------- */

const STOP = new Set(
  "the a an and or of to in on for is are was were be been what which who whom how when where why does do did with from by at as it its this that these those there their they them our your you we i me my can could should would will about into than then so if not no any all much many more most".split(
    " ",
  ),
);
const terms = (s: string) =>
  [...new Set(s.toLowerCase().match(/[a-z0-9%.]+/g) ?? [])]
    .map((t) => t.replace(/\.$/, ""))
    .filter((t) => t.length > 1 && !STOP.has(t));

function answerFrom(question: string, searchable: DocumentItem[]): Answer {
  const q = terms(question);
  if (q.length === 0 || searchable.length === 0) return notFound();

  const scored = searchable
    .flatMap((doc) => contents.get(doc.id)!.passages.map((p) => ({ doc, p })))
    .map(({ doc, p }) => {
      const words = new Set(terms(p.text));
      const hits = q.filter((t) => words.has(t) || [...words].some((w) => w.startsWith(t) && t.length > 3));
      return { doc, p, score: hits.length / q.length, hits: hits.length };
    })
    .filter((s) => s.hits >= Math.min(2, q.length) && s.score >= 0.4)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2);

  if (scored.length === 0) return notFound();

  const citations: Citation[] = scored.map(({ doc, p }, i) => ({
    n: i + 1,
    documentId: doc.id,
    documentName: doc.name,
    version: doc.version,
    passageId: p.id,
    page: p.page,
    snippet: p.kind === "table" ? `Table: ${p.rows?.[0]?.join(", ")}` : p.text.length > 180 ? `${p.text.slice(0, 180).replace(/\s+\S*$/, "")}…` : p.text,
  }));

  const parts = scored.map(({ p }, i) => `${extract(p, q)} [${i + 1}]`);
  return { grounded: true, text: parts.join(" "), citations };
}

function extract(p: Passage, q: string[]): string {
  if (p.kind === "table" && p.rows && p.rows.length > 1) {
    const [header, ...body] = p.rows;
    const best = body
      .map((row) => ({ row, n: q.filter((t) => row.join(" ").toLowerCase().includes(t)).length }))
      .sort((a, b) => b.n - a.n)[0].row;
    const cells = header.slice(1).map((h, i) => `${h.toLowerCase()} ${best[i + 1]}`);
    return `The table on page ${p.page ?? 1} shows ${best[0]} with ${cells.join(", ")}.`;
  }
  const sentences = p.text.match(/[^.!?]+[.!?]+/g) ?? [p.text];
  return sentences
    .map((s) => ({ s: s.trim(), n: q.filter((t) => s.toLowerCase().includes(t)).length }))
    .sort((a, b) => b.n - a.n)[0].s;
}

const notFound = (): Answer => ({
  grounded: false,
  text: "I couldn't find this in your documents.",
  citations: [],
});

/* ---------------- Parsing ---------------- */

function parseText(text: string): Passage[] {
  const blocks = text
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);
  return blocks.map((block, i) => {
    const lines = block.split("\n").filter((l) => !/^\s*\|?\s*:?-{3,}/.test(l));
    const isTable = lines.length >= 2 && lines.every((l) => l.includes("|") || l.includes("\t"));
    const page = Math.floor(i / 5) + 1;
    if (isTable) {
      const rows = lines.map((l) =>
        l
          .replace(/^\s*\||\|\s*$/g, "")
          .split(/\||\t/)
          .map((c) => c.trim()),
      );
      return { id: `p${i + 1}`, page, kind: "table", rows, text: rows.map((r) => r.join(" ")).join(". ") };
    }
    return { id: `p${i + 1}`, page, kind: "text", text: block.replace(/^#+\s*/, "").replace(/\s+/g, " ") };
  });
}

function buildOverview(passages: Passage[], ext: string): OverviewPoint[] {
  if (ext !== "txt" && ext !== "md") return SAMPLE_OVERVIEW;
  const text = passages.filter((p) => p.kind === "text");
  const count = Math.min(4, text.length);
  return Array.from({ length: count }, (_, i) => {
    const p = text[Math.floor((i * text.length) / count)];
    return { id: `o${i + 1}`, text: p.text.match(/^.*?[.!?](\s|$)/)?.[0].trim() ?? p.text, sourceIds: [p.id] };
  });
}

/* ---------------- Sample document for PDF and DOCX ---------------- */

function samplePassages(version: number): Passage[] {
  // Version 2+ changes the dispatch figures so you can see answers follow the newest version.
  const dispatch = version > 1 ? "19 hours" : "22 hours";
  const passages: Passage[] = [
    {
      id: "p1",
      page: 1,
      kind: "text",
      text: "This review covers operations at the Northfield warehouse from July to September. It was prepared for the leadership team ahead of the annual planning meeting and draws on order data, staffing records and the customer support log.",
    },
    {
      id: "p2",
      page: 1,
      kind: "text",
      text: "Orders shipped rose to 48,200 for the quarter, up 14% on the previous quarter. Most of the growth came from repeat business customers, who now account for just over half of all orders by value.",
    },
    {
      id: "p3",
      page: 1,
      kind: "text",
      text: `The average time from order to dispatch fell from 31 hours to ${dispatch}. The improvement followed the move to two picking shifts in August, which removed the overnight backlog.`,
    },
    {
      id: "p4",
      page: 2,
      kind: "table",
      rows: [
        ["Month", "Orders", "Dispatch time", "Returns"],
        ["July", "15,100", "29 hours", "3.2%"],
        ["August", "16,000", "24 hours", "3.0%"],
        ["September", "17,100", version > 1 ? "19 hours" : "22 hours", "3.1%"],
      ],
      text: "",
    },
    {
      id: "p5",
      page: 2,
      kind: "text",
      text: "Operating costs were 6% higher than budget. The overrun was driven almost entirely by overtime pay during the shift change, when new hires were still being trained.",
    },
    {
      id: "p6",
      page: 3,
      kind: "text",
      text: "Hiring for the remaining two warehouse roles has been paused until January. The team will reassess after the holiday peak.",
    },
    {
      id: "p7",
      page: 3,
      kind: "text",
      text: "The main risk for the next quarter is carrier capacity during the holiday period. Two of the three carriers have warned of reduced collection slots in December, and the team is negotiating a backup agreement with a regional courier.",
    },
    {
      id: "p8",
      page: 4,
      kind: "text",
      text: "The review recommends keeping the two-shift model, approving the backup courier agreement before the end of October, and adding more frequent tracking emails to reduce support tickets.",
    },
  ];
  return passages.map((p) => (p.rows ? { ...p, text: p.rows.map((r) => r.join(" ")).join(". ") } : p));
}

const SAMPLE_OVERVIEW: OverviewPoint[] = [
  { id: "o1", text: "A quarterly operations review of the Northfield warehouse, July to September.", sourceIds: ["p1"] },
  { id: "o2", text: "Orders grew 14% and dispatch got faster after a move to two shifts.", sourceIds: ["p2", "p3"] },
  { id: "o3", text: "Includes a month-by-month table of orders, dispatch time and returns.", sourceIds: ["p4"] },
  { id: "o4", text: "Flags December carrier capacity as the main risk and makes three recommendations.", sourceIds: ["p7", "p8"] },
];
