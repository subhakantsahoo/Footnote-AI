export const MAX_FILE_BYTES = 20 * 1024 * 1024;
export const ACCEPTED_EXTENSIONS = ["pdf", "docx", "txt", "md"];
export const ACCEPT_ATTR = ".pdf,.docx,.txt,.md";

export function fileExtension(name: string) {
  const i = name.lastIndexOf(".");
  return i === -1 ? "" : name.slice(i + 1).toLowerCase();
}

/** Returns a message explaining what's wrong with the file, or null if it can be uploaded. */
export function validateFile(file: File): string | null {
  const ext = fileExtension(file.name);
  if (!ACCEPTED_EXTENSIONS.includes(ext)) {
    return ext
      ? `This file is .${ext}. You can upload PDF, DOCX, TXT and Markdown files.`
      : "This file has no extension. You can upload PDF, DOCX, TXT and Markdown files.";
  }
  if (file.size > MAX_FILE_BYTES) {
    return `This file is ${formatBytes(file.size)}. Files can be up to 20 MB.`;
  }
  if (file.size === 0) return "This file is empty. Upload a file that contains text.";
  return null;
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
