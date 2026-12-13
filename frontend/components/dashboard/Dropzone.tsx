"use client";

import { useState } from "react";
import { FilePickerButton } from "./FilePicker";

/** First-run state: no documents yet. */
export function Dropzone({ onFiles }: { onFiles: (files: File[]) => void }) {
  const [over, setOver] = useState(false);

  return (
    <div className="flex h-full items-center justify-center p-6 sm:p-10">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const files = Array.from(e.dataTransfer.files);
          if (files.length) onFiles(files);
        }}
        className={`flex w-full max-w-md flex-col items-center rounded-sheet border-2 border-dashed px-8 py-14 text-center transition-colors ${
          over ? "border-action bg-action-tint" : "border-rule bg-sheet"
        }`}
      >
        <BlankPage />
        <h2 className="mt-8 text-xl font-semibold tracking-tight">
          {over ? "Drop to upload" : "Upload a document to start asking questions"}
        </h2>
        <p className="mt-2 max-w-xs text-sm leading-relaxed text-graphite">
          PDF, DOCX, TXT or Markdown, up to 20 MB. Only you can see your documents and the answers drawn from them.
        </p>
        <FilePickerButton onFiles={onFiles} className="mt-6" />
      </div>
    </div>
  );
}

function BlankPage() {
  return (
    <svg width="56" height="68" viewBox="0 0 56 68" fill="none" aria-hidden>
      <path d="M1 3a2 2 0 0 1 2-2h36l16 16v48a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V3Z" fill="#fff" stroke="#5B6475" strokeWidth="1.5" />
      <path d="M39 1v14a2 2 0 0 0 2 2h14" stroke="#5B6475" strokeWidth="1.5" />
      <rect x="10" y="28" width="30" height="6" fill="#FFE45C" />
      <path d="M10 31h30M10 42h36M10 50h24" stroke="#5B6475" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
