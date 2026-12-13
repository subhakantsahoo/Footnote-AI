"use client";

import { formatBytes } from "@/lib/files";
import type { DocumentItem } from "@/lib/types";
import { Menu, focusRing } from "../ui";

const STATUS_TEXT: Record<DocumentItem["status"], string> = {
  uploading: "Uploading…",
  reading: "Reading pages…",
  indexing: "Preparing for questions…",
  ready: "",
  error: "",
};

export function DocumentList({
  docs,
  openId,
  onOpen,
  onNewVersion,
  onDelete,
}: {
  docs: DocumentItem[];
  openId: string | null;
  onOpen: (doc: DocumentItem) => void;
  onNewVersion: (doc: DocumentItem) => void;
  onDelete: (doc: DocumentItem) => void;
}) {
  if (docs.length === 0) {
    return <p className="px-3 text-sm leading-relaxed text-graphite">Documents you upload will appear here.</p>;
  }

  return (
    <ul className="space-y-1">
      {docs.map((doc) => {
        const ready = doc.status === "ready";
        const busy = !ready && doc.status !== "error";
        const meta = ready
          ? [doc.version > 1 && `Version ${doc.version}`, doc.pages && `${doc.pages} ${doc.pages === 1 ? "page" : "pages"}`, formatBytes(doc.sizeBytes)]
              .filter(Boolean)
              .join(", ")
          : STATUS_TEXT[doc.status];
        const selected = doc.id === openId;

        return (
          <li
            key={doc.id}
            className={`group flex items-start gap-1 rounded-control pr-1 transition-colors ${
              selected ? "bg-sheet shadow-[inset_0_0_0_1px_var(--color-rule)]" : "hover:bg-shade"
            }`}
          >
            <button
              type="button"
              disabled={!ready}
              onClick={() => onOpen(doc)}
              aria-current={selected ? "true" : undefined}
              className={`min-w-0 flex-1 rounded-control px-3 py-2.5 text-left disabled:cursor-default ${focusRing}`}
            >
              <span className="block truncate text-sm font-medium">{doc.name}</span>
              {doc.status === "error" ? (
                <span className="mt-0.5 block text-xs leading-snug text-danger">{doc.error}</span>
              ) : (
                <span className="mt-0.5 flex items-center gap-1.5 text-xs text-graphite">
                  {busy && <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-action" />}
                  {meta}
                </span>
              )}
            </button>
            {!busy && (
              <div className="pt-1.5">
                <Menu
                  label={`Options for ${doc.name}`}
                  items={[
                    ...(ready ? [{ label: "Upload new version", onSelect: () => onNewVersion(doc) }] : []),
                    { label: doc.status === "error" ? "Remove" : "Delete document", onSelect: () => onDelete(doc), danger: true },
                  ]}
                />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
