# Bitácora

> Honest material for your next therapy session.

An open-source voice notebook for people who want to arrive to their psychologist with organized thoughts. You record short audios during the week, the app transcribes them privately, and before your session it generates a structured report with verbatim quotes and observable patterns.

**Bitácora does not diagnose, does not interpret, does not give emotional advice.** It counts, groups, surfaces your own words, and suggests open questions. Your therapist does the clinical work.

## Status

Early development — this repository currently contains scaffolding only. The product follows a detailed design handoff (to be imported in a follow-up commit).

## Core principles (non-negotiable)

1. Does not replace your therapist.
2. Informed consent in onboarding.
3. Radical transparency — AI system prompts are public and versioned.
4. Bring Your Own Key (BYOK) — the app never holds API keys for users.
5. Your data stays on your device, encrypted locally. No backend.
6. Always exportable — PDF, plain text, JSON.
7. No emotional gamification — no streaks, no points, no mood emojis.
8. Crisis detection — if the user mentions self-harm, the app shows crisis resources and stops trying to "help" conversationally.
9. Public audit — changes to the AI system prompt require review by an advisory psychologist.
10. AGPL-3.0 — if you fork it commercially, you open your changes.

## Stack

- Next.js 16 · React 19 · TypeScript
- Tailwind CSS 4
- PWA, installable from any modern browser
- No backend. Local-only storage, Web Crypto encryption (to be added)
- Multi-provider AI: OpenAI, Anthropic, OpenRouter (BYOK)

## Running locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## License

[AGPL-3.0](LICENSE). See file for full text.
