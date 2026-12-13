"use client";

import { useState } from "react";
import { Button, Dialog, Field } from "@/components/ui";

// Must match LLM_MODELS in backend/src/index.ts. The first one is the default.
const MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"];

// Optional: the user's own keys and model, saved in this browser only.
// Empty = the app's default keys are used. http.ts sends these as headers.
export function KeysDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [groqKey, setGroqKey] = useState(() => localStorage.getItem("groqKey") ?? "");
  const [googleKey, setGoogleKey] = useState(() => localStorage.getItem("googleKey") ?? "");
  const [model, setModel] = useState(() => localStorage.getItem("llmModel") ?? MODELS[0]);

  function save() {
    localStorage.setItem("groqKey", groqKey.trim());
    localStorage.setItem("googleKey", googleKey.trim());
    localStorage.setItem("llmModel", model);
    onClose();
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="API keys"
      actions={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save}>Save</Button>
        </>
      }
    >
      <p>Optional. Leave a key empty to use the app&apos;s default key. Keys are saved only in this browser.</p>
      <div className="mt-4 space-y-4 text-ink">
        <Field
          id="groq-key"
          label="Groq API key (answers)"
          type="password"
          placeholder="gsk_..."
          value={groqKey}
          onChange={(e) => setGroqKey(e.target.value)}
        />
        <div>
          <label htmlFor="llm-model" className="block text-sm font-medium">
            Answer model
          </label>
          <select
            id="llm-model"
            value={model}
            onChange={(e) => setModel(e.target.value)}
            className="mt-1.5 h-11 w-full rounded-control border border-rule bg-sheet px-3 text-[15px] text-ink"
          >
            {MODELS.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </div>
        <Field
          id="google-key"
          label="Google API key (search)"
          type="password"
          placeholder="AIza..."
          hint="The search model is fixed (gemini-embedding-001), so stored documents stay searchable."
          value={googleKey}
          onChange={(e) => setGoogleKey(e.target.value)}
        />
      </div>
    </Dialog>
  );
}
