"use client";

import { forwardRef, useImperativeHandle, useRef } from "react";
import { ACCEPT_ATTR } from "@/lib/files";
import { Button } from "../ui";

export interface FilePickerHandle {
  open: () => void;
}

/** Hidden file input that can be opened from anywhere via a ref. */
export const HiddenFileInput = forwardRef<FilePickerHandle, { onFiles: (files: File[]) => void }>(function HiddenFileInput(
  { onFiles },
  ref,
) {
  const input = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => ({ open: () => input.current?.click() }));
  return (
    <input
      ref={input}
      type="file"
      accept={ACCEPT_ATTR}
      className="sr-only"
      tabIndex={-1}
      aria-hidden
      onChange={(e) => {
        const files = Array.from(e.target.files ?? []);
        e.target.value = ""; // allow picking the same file again
        if (files.length) onFiles(files);
      }}
    />
  );
});

/** A button that opens the system file picker. */
export function FilePickerButton({
  onFiles,
  children = "Upload document",
  variant = "primary",
  className = "",
}: {
  onFiles: (files: File[]) => void;
  children?: React.ReactNode;
  variant?: "primary" | "secondary";
  className?: string;
}) {
  const ref = useRef<FilePickerHandle>(null);
  return (
    <>
      <Button variant={variant} className={className} onClick={() => ref.current?.open()}>
        {children}
      </Button>
      <HiddenFileInput ref={ref} onFiles={onFiles} />
    </>
  );
}
