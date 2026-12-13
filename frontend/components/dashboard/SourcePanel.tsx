"use client";

import { useEffect } from "react";
import type { DocumentContent, DocumentItem, Passage } from "@/lib/types";
import { Button, focusRing } from "../ui";

/**
 * Shows one document: an overview of what's in it, then its full text.
 * Passages in `highlightIds` are marked with the highlighter and scrolled into view.
 */
export function SourcePanel({
  doc,
  content,
  error,
  highlightIds,
  highlightKey,
  onHighlight,
  onClose,
}: {
  doc: DocumentItem;
  content: DocumentContent | undefined;
  error?: string;
  highlightIds: string[];
  highlightKey: string | null;
  onHighlight: (ids: string[], key: string) => void;
  onClose: () => void;
}) {
  const active = new Set(highlightIds);

  useEffect(() => {
    if (!content || highlightIds.length === 0) return;
    const el = document.getElementById(`passage-${highlightIds[0]}`);
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    requestAnimationFrame(() => el.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" }));
    // highlightKey changes on every new selection, even for the same passage.
  }, [content, highlightKey]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section aria-label={`Document: ${doc.name}`} className="flex h-full min-h-0 flex-col bg-shade">
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-rule bg-sheet px-5 py-3">
        <div className="min-w-0">
          <h2 className="truncate font-semibold">{doc.name}</h2>
          <p className="text-xs text-graphite">
            {doc.version > 1 ? `Version ${doc.version}, ` : ""}
            {doc.pages} {doc.pages === 1 ? "page" : "pages"}
          </p>
        </div>
        <Button variant="quiet" className="h-8 shrink-0 px-3" onClick={onClose}>
          Close
        </Button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        {error ? (
          <p role="alert" className="text-danger">
            {error}
          </p>
        ) : !content ? (
          <p className="text-graphite">Opening document…</p>
        ) : (
          <>
            <div className="rounded-sheet border border-rule bg-sheet px-5 py-5">
              <h3 className="text-sm font-semibold">What&apos;s in this document</h3>
              <ul className="mt-3 space-y-1">
                {content.overview.map((o) => {
                  const on = highlightKey === `overview:${o.id}`;
                  return (
                    <li key={o.id}>
                      <button
                        type="button"
                        aria-pressed={on}
                        onClick={() => onHighlight(on ? [] : o.sourceIds, on ? "" : `overview:${o.id}`)}
                        className={`relative block w-full rounded-control py-2 pl-4 pr-2 text-left text-[15px] leading-relaxed transition-colors ${focusRing} ${
                          on ? "bg-action-tint" : "hover:bg-paper"
                        }`}
                      >
                        <span
                          aria-hidden
                          className={`absolute inset-y-2 left-0 w-[3px] rounded-full ${on ? "bg-highlight ring-1 ring-ink/20" : "bg-rule"}`}
                        />
                        <span className="font-read">{o.text}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            <article className="mt-4 rounded-sheet border border-rule bg-sheet px-5 py-8 sm:px-8">
              <h3 className="text-sm text-graphite">Full text</h3>
              <div className="mt-5 font-read text-[16px] leading-[1.75]">
                {content.passages.map((p, i) => (
                  <div key={p.id}>
                    {i > 0 && p.page && p.page !== content.passages[i - 1].page && (
                      <p className="my-7 border-t border-dashed border-rule pt-2 text-right font-ui text-xs text-graphite">
                        Page {p.page}
                      </p>
                    )}
                    <PassageView p={p} active={active.has(p.id)} />
                  </div>
                ))}
              </div>
            </article>
          </>
        )}
      </div>
    </section>
  );
}

function PassageView({ p, active }: { p: Passage; active: boolean }) {
  if (p.kind === "table" && p.rows?.length) {
    const [head, ...body] = p.rows;
    return (
      <div
        id={`passage-${p.id}`}
        className={`mb-5 scroll-my-24 overflow-x-auto rounded-[2px] font-ui transition-[background-color,box-shadow] duration-300 ${
          active ? "bg-highlight/70 shadow-[0_0_0_6px_rgb(255_228_92/0.7)]" : ""
        }`}
      >
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr>
              {head.map((h, i) => (
                <th key={i} scope="col" className="border-b border-ink/30 px-2 py-1.5 font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {body.map((row, r) => (
              <tr key={r}>
                {row.map((cell, c) => (
                  <td key={c} className="border-b border-rule px-2 py-1.5 tabular-nums">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  return (
    <p id={`passage-${p.id}`} className="mb-5 scroll-my-24">
      <span className="mark" data-active={active}>
        {p.text}
      </span>
    </p>
  );
}
