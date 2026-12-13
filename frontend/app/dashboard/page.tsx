"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Chat, citationState } from "@/components/dashboard/Chat";
import { DocumentList } from "@/components/dashboard/DocumentList";
import { Dropzone } from "@/components/dashboard/Dropzone";
import { FilePickerButton, HiddenFileInput, type FilePickerHandle } from "@/components/dashboard/FilePicker";
import { SourcePanel } from "@/components/dashboard/SourcePanel";
import { Button, Dialog, Logo, Toast } from "@/components/ui";
import { api } from "@/lib/api";
import { sameName, validateFile } from "@/lib/files";
import type { ChatMessage, Citation, DocumentContent, DocumentItem, Session } from "@/lib/types";

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const errorText = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback);

export default function DashboardPage() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [contents, setContents] = useState<Record<string, DocumentContent>>({});
  const [contentErrors, setContentErrors] = useState<Record<string, string>>({});
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [scope, setScope] = useState("all");

  const [panelDocId, setPanelDocId] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ ids: string[]; key: string | null }>({ ids: [], key: null });
  const [navOpen, setNavOpen] = useState(false);

  const [rejectMessage, setRejectMessage] = useState<string | null>(null);
  const [versionPrompt, setVersionPrompt] = useState<{ file: File; existing: DocumentItem } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DocumentItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const clearToast = useCallback(() => setToast(null), []);

  const versionInput = useRef<FilePickerHandle>(null);
  const versionTarget = useRef<DocumentItem | null>(null);

  /* ---------- Load ---------- */

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const s = await api.me();
        if (cancelled) return;
        if (!s) return router.replace("/login");
        setSession(s);
        setDocs(await api.listDocuments());
      } catch {
        if (!cancelled) router.replace("/login");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  const ready = docs.filter((d) => d.status === "ready");
  const effectiveScope = scope === "all" || ready.some((d) => d.id === scope) ? scope : "all";
  const panelDoc = docs.find((d) => d.id === panelDocId && d.status === "ready") ?? null;

  /* ---------- Documents ---------- */

  const upsert = useCallback((doc: DocumentItem) => {
    setDocs((ds) => (ds.some((d) => d.id === doc.id) ? ds.map((d) => (d.id === doc.id ? doc : d)) : [doc, ...ds]));
  }, []);

  function forgetContent(id: string) {
    setContents(({ [id]: _, ...rest }) => rest);
    setContentErrors(({ [id]: _, ...rest }) => rest);
    if (panelDocId === id) closePanel();
  }

  async function startUpload(file: File, replaceId?: string) {
    if (replaceId) forgetContent(replaceId);
    try {
      const done = await api.uploadDocument(file, { replaceId }, upsert);
      if (done.status === "ready" && replaceId) setToast(`Now answering from version ${done.version} of ${done.name}`);
    } catch (err) {
      setRejectMessage(errorText(err, "The upload didn't finish. Try again."));
    }
  }

  function handleFiles(files: File[]) {
    const file = files[0];
    if (!file) return;
    const problem = validateFile(file);
    if (problem) return setRejectMessage(problem);
    const existing = docs.find((d) => d.status === "ready" && sameName(d.name, file.name));
    if (existing) return setVersionPrompt({ file, existing });
    startUpload(file);
  }

  function handleVersionFile(files: File[]) {
    const target = versionTarget.current;
    const file = files[0];
    versionTarget.current = null;
    if (!target || !file) return;
    const problem = validateFile(file);
    if (problem) return setRejectMessage(problem);
    startUpload(file, target.id);
  }

  async function confirmDelete() {
    const doc = deleteTarget;
    if (!doc) return;
    setDeleting(true);
    try {
      await api.deleteDocument(doc.id);
      setDocs((ds) => ds.filter((d) => d.id !== doc.id));
      forgetContent(doc.id);
      setToast(`Deleted ${doc.name}`);
      setDeleteTarget(null);
    } catch (err) {
      setToast(errorText(err, `Couldn't delete ${doc.name}. Try again.`));
    } finally {
      setDeleting(false);
    }
  }

  /* ---------- Source panel ---------- */

  async function ensureContent(doc: DocumentItem) {
    const have = contents[doc.id];
    if (have && have.version === doc.version) return;
    try {
      const c = await api.getDocumentContent(doc.id);
      setContents((cs) => ({ ...cs, [doc.id]: c }));
    } catch (err) {
      setContentErrors((es) => ({ ...es, [doc.id]: errorText(err, "Couldn't open this document.") }));
    }
  }

  function openDoc(doc: DocumentItem, ids: string[] = [], key: string | null = null) {
    setPanelDocId(doc.id);
    setFocus({ ids, key });
    setNavOpen(false);
    ensureContent(doc);
  }

  function closePanel() {
    setPanelDocId(null);
    setFocus({ ids: [], key: null });
  }

  function openCitation(c: Citation, key: string) {
    if (citationState(c, docs) !== "ok") return;
    const doc = docs.find((d) => d.id === c.documentId);
    if (doc) openDoc(doc, [c.passageId], key);
  }

  /* ---------- Chat ---------- */

  async function runAnswer(assistantId: string, question: string, scopeIds?: string[]) {
    try {
      const a = await api.ask(question, scopeIds);
      setMessages((ms) =>
        ms.map((m) =>
          m.id === assistantId ? { ...m, pending: false, text: a.text, citations: a.citations, grounded: a.grounded } : m,
        ),
      );
    } catch (err) {
      setMessages((ms) =>
        ms.map((m) => (m.id === assistantId ? { ...m, pending: false, error: errorText(err, "Try again.") } : m)),
      );
    }
  }

  function ask(question: string) {
    const scopeIds = effectiveScope === "all" ? undefined : [effectiveScope];
    const scopeLabel =
      effectiveScope === "all"
        ? `Searched all documents (${ready.length})`
        : `Searched ${ready.find((d) => d.id === effectiveScope)?.name}`;
    const userMsg: ChatMessage = { id: newId(), role: "user", text: question, citations: [], scopeLabel, scopeIds };
    const assistantMsg: ChatMessage = { id: newId(), role: "assistant", text: "", citations: [], pending: true };
    setMessages((ms) => [...ms, userMsg, assistantMsg]);
    runAnswer(assistantMsg.id, question, scopeIds);
  }

  function retry(assistantId: string) {
    const i = messages.findIndex((m) => m.id === assistantId);
    const q = messages[i - 1];
    if (!q) return;
    setMessages((ms) => ms.map((m) => (m.id === assistantId ? { ...m, pending: true, error: undefined } : m)));
    runAnswer(assistantId, q.text, q.scopeIds);
  }

  if (!session) return null;

  /* ---------- Layout ---------- */

  const nav = (
    <>
      <div className="flex items-center justify-between px-3 lg:mb-3">
        <h2 className="text-sm font-semibold">Your documents</h2>
        <Button variant="quiet" className="h-8 px-2 lg:hidden" onClick={() => setNavOpen(false)}>
          Close
        </Button>
      </div>
      <div className="mt-2 lg:mt-0">
        <DocumentList
          docs={docs}
          openId={panelDocId}
          onOpen={(d) => openDoc(d)}
          onNewVersion={(d) => {
            versionTarget.current = d;
            versionInput.current?.open();
          }}
          onDelete={setDeleteTarget}
        />
      </div>
      <FilePickerButton onFiles={handleFiles} variant="secondary" className="mt-4 w-full">
        Upload document
      </FilePickerButton>
      <p className="mt-4 px-3 text-xs leading-relaxed text-graphite">Only you can see these documents.</p>
    </>
  );

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-rule bg-sheet px-4 sm:px-6">
        <div className="flex items-center gap-2">
          <Button variant="secondary" className="h-9 px-3 lg:hidden" onClick={() => setNavOpen(true)}>
            Documents{docs.length ? ` (${docs.length})` : ""}
          </Button>
          <Logo href="/dashboard" />
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden text-sm text-graphite sm:inline">{session.email}</span>
          <Button
            variant="quiet"
            className="h-9 px-3"
            onClick={async () => {
              await api.logout().catch(() => undefined);
              router.push("/login");
            }}
          >
            Log out
          </Button>
        </div>
      </header>

      <div
        className={`relative min-h-0 flex-1 lg:grid ${
          panelDoc ? "lg:grid-cols-[260px_minmax(0,1fr)_minmax(380px,44%)]" : "lg:grid-cols-[260px_minmax(0,1fr)]"
        }`}
      >
        {/* Documents: sidebar on desktop, drawer on mobile */}
        <nav aria-label="Your documents" className="hidden min-h-0 overflow-y-auto border-r border-rule bg-paper p-4 lg:block">
          {nav}
        </nav>
        {navOpen && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <div className="absolute inset-0 bg-ink/40" onClick={() => setNavOpen(false)} aria-hidden />
            <nav
              aria-label="Your documents"
              className="absolute inset-y-0 left-0 w-[86%] max-w-xs overflow-y-auto border-r border-rule bg-paper p-4 shadow-xl"
            >
              {nav}
            </nav>
          </div>
        )}

        <main className="h-full min-h-0 bg-paper">
          {docs.length === 0 ? (
            <Dropzone onFiles={handleFiles} />
          ) : (
            <Chat
              messages={messages}
              docs={docs}
              scope={effectiveScope}
              onScopeChange={setScope}
              onAsk={ask}
              onRetry={retry}
              onOpenCitation={openCitation}
              activeKey={focus.key}
            />
          )}
        </main>

        {panelDoc && (
          <div className="fixed inset-x-0 bottom-0 top-14 z-30 border-l border-rule lg:static lg:z-auto lg:min-h-0">
            <SourcePanel
              doc={panelDoc}
              content={contents[panelDoc.id]?.version === panelDoc.version ? contents[panelDoc.id] : undefined}
              error={contentErrors[panelDoc.id]}
              highlightIds={focus.ids}
              highlightKey={focus.key}
              onHighlight={(ids, key) => setFocus({ ids, key: key || null })}
              onClose={closePanel}
            />
          </div>
        )}
      </div>

      <HiddenFileInput ref={versionInput} onFiles={handleVersionFile} />

      <Dialog
        open={!!rejectMessage}
        onClose={() => setRejectMessage(null)}
        title="Can't upload this file"
        actions={<Button onClick={() => setRejectMessage(null)}>OK</Button>}
      >
        {rejectMessage}
      </Dialog>

      <Dialog
        open={!!versionPrompt}
        onClose={() => setVersionPrompt(null)}
        title={`Replace ${versionPrompt?.existing.name}?`}
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                const p = versionPrompt;
                setVersionPrompt(null);
                if (p) startUpload(p.file);
              }}
            >
              Keep both
            </Button>
            <Button
              onClick={() => {
                const p = versionPrompt;
                setVersionPrompt(null);
                if (p) startUpload(p.file, p.existing.id);
              }}
            >
              Replace with new version
            </Button>
          </>
        }
      >
        A document with this name is already uploaded. If you replace it, this file becomes version{" "}
        {(versionPrompt?.existing.version ?? 0) + 1}, the old version is deleted, and answers only come from the new one.
      </Dialog>

      <Dialog
        open={!!deleteTarget}
        onClose={() => !deleting && setDeleteTarget(null)}
        title={deleteTarget?.status === "error" ? `Remove ${deleteTarget?.name}?` : `Delete ${deleteTarget?.name}?`}
        actions={
          <>
            <Button variant="secondary" disabled={deleting} onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" disabled={deleting} onClick={confirmDelete}>
              {deleting ? "Deleting…" : "Delete document"}
            </Button>
          </>
        }
      >
        This permanently deletes the file, the text taken from it and its search index. It won&apos;t be used in any
        future answers, and sources from it in this chat will be marked as deleted. This can&apos;t be undone.
      </Dialog>

      <Toast message={toast} onDone={clearToast} />
    </div>
  );
}
