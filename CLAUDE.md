# Yusr (يُسر)

Multilingual voice agent inside a telecom operator's app. It helps Hajj and Umrah visitors pick an eSIM plan, resend the eSIM QR code, install the eSIM manually, and upgrade their line's plan. Built for Telethon 2026, track 02 (customer service). The visual style is inspired by Virgin Mobile KSA and the plans come from Telotim's dummy data. **Everything is simulated**: orders, emails, lines and upgrades.

- **Judging: Tuesday 8 Dec 2026.** Favor small, safe changes that are easy to demo over refactors.
- Product docs live in `docs/` and are written in Arabic (Saudi register). Read them before changing behavior:
  `01-overview` architecture, `02-mock-tools` plans and tools, `03-demo-flow` demo script and judge buttons, `04-build-plan` checklist and acceptance cases, `05-languages` languages, test phrases and voices.

## Stack and commands

One Next.js 16 app (App Router, React 19, TypeScript strict with `noUncheckedIndexedAccess`), deployed on Vercel. The `@/*` path alias maps to `src/*`.

```bash
npm run dev        # next dev
npm run typecheck  # tsc --noEmit
npm test           # vitest run (tests/**/*.test.ts)
npm run build
```

Env vars (see `.env.example`; never commit `.env`):
`SESSION_SECRET` (32+ chars), `OPENROUTER_API_KEY`, `AGENT_MODEL` (`terra` default | `sonnet` | `haiku` | full slug), `AGENT_FALLBACK_MODEL` (`haiku`), `AGENT_EFFORT` (`low`), `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID` (fallback voice), optional `ELEVENLABS_STT_MODEL` (`scribe_v2`) and `ELEVENLABS_TTS_MODEL` (`eleven_v4_turbo`).

## `ui/` is a read-only design reference

- Never edit, move, delete, or format anything under `ui/`.
- Never import from `ui/` or serve it from the app. It is a static mock: `app.js` fakes the call flow with a `setTimeout`, never records audio, renders no result cards, and the page hardcodes "112 plans" (the real catalog has 3).
- Use it as the visual spec only, and port its markup and styles into React components under `src/app/`. Its `window.SoobVoiceWidget` API (`open`, `start`, `end`, `setStatus`, `setDetectedLanguage`, `on("callstart" | "callend" | "mutechange" | ...)`) shows the intended widget behavior.

## Layout and the frontend/backend boundary

```
src/
  app/
    page.tsx, layout.tsx, globals.css   frontend, ported from ui/ (LTR English page, Soob brand)
    components/  DemoProvider (view, widget open, toasts), YusrWidget, ResultCard, DemoAside (account + judge buttons), PlanGrid
    lib/         api.ts (HTTP client), audio.ts (tap-to-talk recorder, Web Audio player), i18n.ts (card strings in 5 languages)
    api/turn/route.ts                   POST voice or typed turn
    api/upgrade/confirm/route.ts        POST confirm upgrade
    api/scenario/route.ts               POST start a scenario (judge buttons, reset)
    api/state/route.ts                  GET the public view of the session
  lib/                                  backend only
    agent/      agent.ts (OpenRouter tool loop), prompt.ts (system prompt)
    catalog/    plans.json + Plan/PlanId types
    domain/     types, errors (ERROR_CODES), fixtures (scenarios), checks, ids
    tools/      list-plans, resend-esim-qr, get-manual-activation, quote-upgrade, runner, cards
    upgrade/    confirm.ts (logic for the confirm endpoint)
    voice/      stt.ts (Scribe), tts.ts (ElevenLabs, per-language voices), lang.ts
    session.ts  iron-session cookie holding DemoState
    turn.ts     /api/turn request parsing (audio or text, pinned lang, history)
    view.ts     buildView: DemoView for the UI (no install data, masked email)
  index.ts      public exports (types, catalog, runTool, confirmUpgrade, buildView)
tests/          vitest: acceptance, agent, guardrails, api (routes with an in-memory session), boundary (client imports)
```

- Client components talk to the backend only through the HTTP API. They must not import from `src/lib/agent`, `src/lib/voice`, `src/lib/session`, or `src/lib/tools/runner`.
- Shared types (`Card`, `PlanSummary`, `Plan`, `ErrorCode`, and so on) can be imported from `src/index.ts` with `import type` only.
- Do not split into separate frontend and backend services. Demo state lives in a same-origin `httpOnly` cookie, so a split would need CORS and cross-site cookies.

## Request flow

**`POST /api/turn`** (`runtime = "nodejs"`, `maxDuration = 60`)
- Request: `multipart/form-data` with `audio` (Blob, max 4 MB, under Vercel's 4.5 MB body limit; a 30 s recording is under 0.5 MB) or `text` (max 1000 chars; wins if both are sent), optional `lang` (the UI's pinned language), and optional `history` (JSON `[{ role, content }]`; the browser keeps the history, and the server keeps the last 10 messages, each truncated to 2000 chars).
- Pipeline: Scribe STT (detects the language; a pinned `lang` is sent as `language_code` and wins) → `runAgent` (OpenRouter, at most 4 tool rounds, 20 s timeout per call) → save the session → TTS in that language. Typed text skips STT; its language is the pinned `lang`, else `guessLangFromText` (Arabic, Chinese and Turkish only), else null.
- Response: `{ transcript, reply, lang, cards[], audio: base64 mp3 | null, view }`. A TTS failure still returns the text and cards with `audio: null`.
- Errors: `{ error }` with `NO_AUDIO` 400 (no audio and no text), `AUDIO_TOO_LARGE` 413, `TEXT_TOO_LONG` 413, `NO_SPEECH` 422, `STT_FAILED` 502, `AGENT_FAILED` 502. The state is not saved when the agent fails.
- iOS Safari records `audio/mp4`; `stt.ts` maps MIME types to file extensions.

**`POST /api/upgrade/confirm`**: JSON `{ quoteId }` → `confirmUpgrade(state, quoteId)` → save → `{ card, replayed, view }`. Idempotent: a repeat returns the recorded result with `replayed: true` and doesn't save. Errors: `{ error, card, view }` with `INVALID_INPUT` 400, `QUOTE_NOT_FOUND` 404, `LINE_NOT_ACTIVE` 409, `QUOTE_STALE` 409.

**`POST /api/scenario`**: JSON `{ name }` (an alias from `SCENARIO_ALIASES` or a scenario name, via `resolveScenario`) → `buildScenario` → save → `{ scenario, view }`. Unknown name: `INVALID_INPUT` 400.

**`GET /api/state`**: `{ view }`, `Cache-Control: no-store`. Doesn't save.

`DemoView` (`lib/view.ts`) is `{ scenario, order, line }`. It feeds the current-plan card and the "Yusr already knows" strip. An order owned by another session is `{ owned: false }` with no details; an owned order has `installBlockedBy: ErrorCode | null`. `tests/api.test.ts` checks it never contains install data or the full email.

## Invariants (tests in `tests/guardrails.test.ts` enforce these)

- **Install data never reaches the model.** The SM-DP+ address, matching ID and LPA string appear only in `Card`s for the UI. Tool `agentResult`s, the system prompt, and spoken replies must never contain them.
- **The model cannot change a plan.** `quote_upgrade` only creates an offer, and its agent result has no quote id. Only the user's "Confirm upgrade" button, through `/api/upgrade/confirm`, applies an upgrade.
- **Order checks run in a fixed order** (`checkOrderForInstall`): order exists → owned by this session → verification complete → install data not expired. Ownership is checked before anything that reveals order details.
- **Tools and `confirmUpgrade` never mutate their input state.** They return a new state, which the caller persists with `session.save(...)`.
- The agent never asks for an order number, phone number or email; it gets them from the session. Prices and plan names always come from tool results.
- The state must stay small enough for a cookie (under 3 KB, which a test checks).
- One error vocabulary, `ERROR_CODES` in `domain/errors.ts`, is shared by tools, cards, the confirm endpoint and the prompt. The agent sees only the code, and the UI maps the code to a localized message.

## Domain

Plans (7-day eSIM, prices include VAT): `TEL-UM-ARR-05` عمرة وصول 8 GB 39 SAR (tier 1), `TEL-UM-FLEX-03` عمرة فليكس 15 GB 54 SAR (tier 2), `TEL-UM-OPEN-05` عمرة نت مفتوح unlimited 89 SAR (tier 3). An upgrade costs the price difference (8 → 15 GB is +7 GB for 15 SAR) and keeps the original expiry.

Agent tools: `list_plans`, `resend_esim_qr`, `get_manual_activation`, `quote_upgrade`.

Card types (`tools/cards.ts`): `plans`, `esim_qr_resent`, `manual_activation`, `upgrade_quote`, `upgrade_confirmed`, `action_blocked { action, code }`.

Scenarios (`domain/fixtures.ts`): `empty` (the default for a new session), `ready_order`, `pending_verification`, `expired_activation`, `foreign_order`, `active_line_8gb`. Each build mints a new session id, so old quotes can't be replayed. Judge buttons use `SCENARIO_ALIASES`: `resend` and `manual` start `ready_order`, and `upgrade` starts `active_line_8gb`.

## Languages

Five demo languages: Indonesian `id` (main demo story), Arabic `ar` (the UI must support RTL), English `en`, Turkish `tr`, Chinese `zh`. The agent replies in the language Scribe detects. Per-language ElevenLabs voices are in `voice/tts.ts`, and backups and test phrases are in `docs/05-languages.md`. Replies are spoken aloud, so they must be one to three short sentences with no markdown, IDs or codes.

## Frontend notes

- Tap to talk: the mic opens per recording and is released after it, because an open mic on iOS routes playback to the quiet earpiece. Replies play through Web Audio, unlocked by `player.unlock()` inside a tap.
- Result cards follow the reply's language (`lib/i18n.ts`, RTL for `ar`); page chrome stays English. Plan names are Arabic in `ar` and Latin elsewhere, matching what the agent says.
- "Get this eSIM" on a plan starts `ready_order` with that `planId`. The judge buttons call `/api/scenario` and clear the conversation.
- `tests/boundary.test.ts` fails if `src/app/components` or `src/app/lib` imports backend modules or imports from `@/` without `import type`.
