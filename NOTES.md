# NOTES

Running log of AI mistakes and how we caught them.

| Date | What the AI got wrong | How we caught it | Fix |
|---|---|---|---|
| 2026-12-13 | Installed `bullmq` 6 and assumed it bundles `ioredis`, like older versions. In v6 `ioredis` is an optional peer package, so `new Queue()` threw at startup. | `npm run dev` crashed with "BullMQ could not load the optional 'ioredis' package". | `npm i ioredis`. Lesson: check the installed major version's docs, not memory. |
| 2026-12-14 | Picked a similarity threshold of 0.65 for the "not in your documents" guardrail without measuring. The correct chunk for "Who directed Glass Harbour?" scored 0.644, so every answer came back "not found". | Logged the scores: right chunk 0.644, unrelated chunk 0.574. | Lowered to 0.6 for now. Real cause: one chunk = one whole page (4 films), which dilutes scores. Fix chunking, then re-measure. Lesson: measure thresholds on real data. |
| 2026-12-14 | Suggested the Groq model `llama-3.3-70b-versatile` from memory. Groq had removed it. | `/chat` failed with `404 model_not_found`. | Listed live models with `GET https://api.groq.com/openai/v1/models` and switched to `openai/gpt-oss-120b`. Lesson: check the provider's model list, not memory. |
