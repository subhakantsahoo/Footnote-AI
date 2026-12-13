"use client";

import { useEffect, useRef, useState } from "react";
import type { ChatMessage, Citation, DocumentItem } from "@/lib/types";
import { Button, focusRing } from "../ui";

export type CitationState = "ok" | "deleted" | "replaced";

export function citationState(c: Citation, docs: DocumentItem[]): CitationState {
  const doc = docs.find((d) => d.id === c.documentId);
  if (!doc) return "deleted";
  if (doc.version !== c.version) return "replaced";
  return "ok";
}

export function Chat({
  messages,
  docs,
  scope,
  onScopeChange,
  onAsk,
  onRetry,
  onOpenCitation,
  activeKey,
}: {
  messages: ChatMessage[];
  docs: DocumentItem[];
  scope: string;
  onScopeChange: (scope: string) => void;
  onAsk: (question: string) => void;
  onRetry: (assistantId: string) => void;
  onOpenCitation: (c: Citation, key: string) => void;
  activeKey: string | null;
}) {
  const ready = docs.filter((d) => d.status === "ready");
  const processing = docs.some((d) => d.status !== "ready" && d.status !== "error");
  const endRef = useRef<HTMLDivElement>(null);
  const busy = messages.some((m) => m.pending);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, messages[messages.length - 1]?.pending]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[720px] px-5 py-8 sm:px-8 lg:py-12">
          {messages.length === 0 ? (
            <EmptyThread readyCount={ready.length} processing={processing} />
          ) : (
            <ol className="space-y-10">
              {pairs(messages).map(([q, a]) => (
                <li key={q.id} className="border-b border-rule pb-10 last:border-b-0">
                  <h3 className="text-[17px] font-semibold leading-snug">{q.text}</h3>
                  <p className="mt-1 text-xs text-graphite">{q.scopeLabel}</p>
                  {a && (
                    <AnswerBlock
                      message={a}
                      docs={docs}
                      activeKey={activeKey}
                      onOpenCitation={onOpenCitation}
                      onRetry={() => onRetry(a.id)}
                    />
                  )}
                </li>
              ))}
            </ol>
          )}
          <div ref={endRef} />
        </div>
      </div>

      <Composer
        disabled={ready.length === 0}
        busy={busy}
        ready={ready}
        scope={scope}
        onScopeChange={onScopeChange}
        onAsk={onAsk}
      />
    </div>
  );
}

function pairs(messages: ChatMessage[]) {
  const out: [ChatMessage, ChatMessage | undefined][] = [];
  messages.forEach((m, i) => {
    if (m.role === "user") out.push([m, messages[i + 1]?.role === "assistant" ? messages[i + 1] : undefined]);
  });
  return out;
}

function EmptyThread({ readyCount, processing }: { readyCount: number; processing: boolean }) {
  return (
    <div className="pt-6 sm:pt-16">
      <h2 className="text-2xl font-semibold tracking-tight">Ask a question about your documents</h2>
      <div className="mt-4 max-w-[60ch] space-y-3 leading-relaxed text-graphite">
        <p>
          Answers come only from what your documents say, with a numbered source for each point. Select a source to see the
          exact passage. If the answer isn&apos;t in your documents, you&apos;ll be told instead of getting a guess.
        </p>
        <p>Not sure what&apos;s in a document? Open it from the list to read an overview.</p>
        {readyCount === 0 && processing && (
          <p className="text-ink">Your document is still being prepared. You can ask questions as soon as it&apos;s ready.</p>
        )}
      </div>
    </div>
  );
}

function AnswerBlock({
  message,
  docs,
  activeKey,
  onOpenCitation,
  onRetry,
}: {
  message: ChatMessage;
  docs: DocumentItem[];
  activeKey: string | null;
  onOpenCitation: (c: Citation, key: string) => void;
  onRetry: () => void;
}) {
  if (message.pending) {
    return (
      <p className="mt-5 flex items-center gap-2 text-graphite" aria-live="polite">
        <span aria-hidden className="size-2 animate-pulse rounded-full bg-action" />
        Searching your documents…
      </p>
    );
  }

  if (message.error) {
    return (
      <div className="mt-5" role="alert">
        <p className="text-danger">Couldn&apos;t get an answer. {message.error}</p>
        <Button variant="secondary" className="mt-3 h-9" onClick={onRetry}>
          Try again
        </Button>
      </div>
    );
  }

  if (message.grounded === false) {
    return (
      <div className="mt-5 border-l-2 border-graphite/40 pl-4">
        <p className="font-read text-[17px] leading-[1.7]">{message.text}</p>
        <p className="mt-2 text-sm leading-relaxed text-graphite">
          Answers only come from what your documents say, so there&apos;s no guessing. Try different wording, or check that the
          document with this information is uploaded and included in your search.
        </p>
      </div>
    );
  }

  const keyFor = (c: Citation) => `${message.id}:${c.n}`;

  return (
    <div className="mt-5">
      <p className="font-read text-[17px] leading-[1.75]">
        {message.text.split(/(\[\d+\])/).map((part, i) => {
          const m = part.match(/^\[(\d+)\]$/);
          const c = m && message.citations.find((x) => x.n === Number(m[1]));
          if (!c) return <span key={i}>{part}</span>;
          return (
            <CitationChip
              key={i}
              c={c}
              state={citationState(c, docs)}
              active={activeKey === keyFor(c)}
              onClick={() => onOpenCitation(c, keyFor(c))}
            />
          );
        })}
      </p>

      {message.citations.length > 0 && (
        <div className="mt-5">
          <h4 className="text-sm font-semibold">Sources</h4>
          <ol className="mt-2 space-y-1">
            {message.citations.map((c) => {
              const state = citationState(c, docs);
              const active = activeKey === keyFor(c);
              return (
                <li key={c.n}>
                  <button
                    type="button"
                    disabled={state !== "ok"}
                    onClick={() => onOpenCitation(c, keyFor(c))}
                    aria-pressed={active}
                    className={`flex w-full gap-3 rounded-control px-2 py-2 text-left transition-colors disabled:cursor-not-allowed ${focusRing} ${
                      active ? "bg-action-tint" : state === "ok" ? "hover:bg-shade" : ""
                    }`}
                  >
                    <ChipLabel n={c.n} active={active} muted={state !== "ok"} />
                    <span className="min-w-0 flex-1">
                      <span className={`block text-sm font-medium ${state !== "ok" ? "text-graphite" : ""}`}>
                        {c.documentName}
                        {c.page ? `, page ${c.page}` : ""}
                      </span>
                      {state === "ok" ? (
                        <span className="mt-0.5 line-clamp-2 block font-read text-sm leading-relaxed text-graphite">
                          {c.snippet}
                        </span>
                      ) : (
                        <span className="mt-0.5 block text-xs text-graphite">
                          {state === "deleted"
                            ? "This document has been deleted."
                            : `From version ${c.version}, which has been replaced. Ask again to get an answer from the newest version.`}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </div>
  );
}

function ChipLabel({ n, active, muted }: { n: number; active?: boolean; muted?: boolean }) {
  return (
    <span
      aria-hidden
      className={`inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-[3px] px-1 font-ui text-[11px] font-semibold ${
        active ? "bg-highlight text-ink ring-1 ring-ink/20" : muted ? "bg-shade text-graphite line-through" : "bg-shade text-ink"
      }`}
    >
      {n}
    </span>
  );
}

function CitationChip({
  c,
  state,
  active,
  onClick,
}: {
  c: Citation;
  state: CitationState;
  active: boolean;
  onClick: () => void;
}) {
  const where = `${c.documentName}${c.page ? `, page ${c.page}` : ""}`;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={state !== "ok"}
      aria-label={`Source ${c.n}: ${where}${state === "deleted" ? " (deleted)" : state === "replaced" ? " (old version)" : ""}`}
      title={where}
      className={`mx-0.5 inline-flex align-[0.12em] hover:brightness-95 disabled:cursor-not-allowed ${focusRing} rounded-[3px]`}
    >
      <ChipLabel n={c.n} active={active} muted={state !== "ok"} />
    </button>
  );
}

function Composer({
  disabled,
  busy,
  ready,
  scope,
  onScopeChange,
  onAsk,
}: {
  disabled: boolean;
  busy: boolean;
  ready: DocumentItem[];
  scope: string;
  onScopeChange: (s: string) => void;
  onAsk: (q: string) => void;
}) {
  const [text, setText] = useState("");
  const area = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [text]);

  function submit() {
    const q = text.trim();
    if (!q || disabled || busy) return;
    onAsk(q);
    setText("");
  }

  return (
    <div className="shrink-0 border-t border-rule bg-sheet">
      <form
        className="mx-auto max-w-[720px] px-5 py-4 sm:px-8"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <label htmlFor="question" className="sr-only">
          Your question
        </label>
        <div className={`rounded-control border bg-sheet has-[textarea:focus]:outline-2 has-[textarea:focus]:outline-offset-2 has-[textarea:focus]:outline-action ${disabled ? "border-rule bg-paper" : "border-graphite/40"}`}>
          <textarea
            id="question"
            ref={area}
            rows={1}
            value={text}
            disabled={disabled}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit();
              }
            }}
            placeholder={disabled ? "Upload a document to start asking questions" : "Ask a question about your documents"}
            className="block w-full resize-none bg-transparent px-3.5 pt-3 text-[15px] leading-relaxed text-ink placeholder:text-graphite/70 focus:outline-none disabled:cursor-not-allowed"
          />
          <div className="flex items-center justify-between gap-3 px-2 pb-2 pt-1">
            <div className="flex min-w-0 items-center gap-1.5 pl-1.5 text-xs text-graphite">
              <span className="shrink-0">Search in</span>
              <ScopePicker
                value={scope}
                disabled={disabled}
                onChange={onScopeChange}
                options={[
                  { value: "all", label: `All documents (${ready.length})` },
                  ...ready.map((d) => ({ value: d.id, label: d.name })),
                ]}
              />
            </div>
            <Button type="submit" className="h-9 shrink-0" disabled={disabled || busy || !text.trim()}>
              Ask
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}

// Custom dropdown: a native <select> list can't be styled. Opens upward because the chat box is at the bottom.
function ScopePicker({
  value,
  options,
  disabled,
  onChange,
}: {
  value: string;
  options: { value: string; label: string }[];
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const current = options.find((o) => o.value === value) ?? options[0];

  // Close on a click outside or on Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative min-w-0">
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`flex max-w-[14rem] items-center gap-1 rounded-[4px] px-1.5 py-1 font-medium text-ink hover:bg-shade disabled:cursor-not-allowed disabled:opacity-60 ${focusRing}`}
      >
        <span className="truncate">{current.label}</span>
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`}>
          <path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      </button>
      {open && (
        <ul
          role="listbox"
          className="absolute bottom-full left-0 z-30 mb-1.5 max-h-64 w-64 overflow-y-auto rounded-control border border-rule bg-sheet py-1 shadow-[0_12px_32px_-12px_rgb(28_35_51/0.3)]"
        >
          {options.map((o) => (
            <li key={o.value} role="option" aria-selected={o.value === value}>
              <button
                type="button"
                onClick={() => {
                  onChange(o.value);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-paper focus-visible:bg-paper focus-visible:outline-none ${
                  o.value === value ? "font-medium text-ink" : "text-graphite"
                }`}
              >
                <span className="truncate">{o.label}</span>
                {o.value === value && (
                  <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden className="shrink-0 text-action">
                    <path d="M2.5 6.5 5 9l4.5-6" fill="none" stroke="currentColor" strokeWidth="1.6" />
                  </svg>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
