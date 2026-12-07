import type { HistoryMessage } from "@/lib/agent/agent";
import { guessLangFromText, normalizeLang } from "@/lib/voice/lang";

/** Under Vercel's 4.5 MB request body limit, so an oversized clip gets AUDIO_TOO_LARGE, not a platform error. */
export const MAX_AUDIO_BYTES = 4 * 1024 * 1024;
export const MAX_TEXT_CHARS = 1000;
const MAX_HISTORY = 10;
const MAX_HISTORY_CHARS = 2000;

export type TurnError =
  | "NO_AUDIO"
  | "AUDIO_TOO_LARGE"
  | "TEXT_TOO_LONG"
  | "STT_FAILED"
  | "NO_SPEECH"
  | "AGENT_FAILED";

export const TURN_ERROR_STATUS: Record<TurnError, number> = {
  NO_AUDIO: 400,
  AUDIO_TOO_LARGE: 413,
  TEXT_TOO_LONG: 413,
  NO_SPEECH: 422,
  STT_FAILED: 502,
  AGENT_FAILED: 502,
};

export type TurnInput =
  | { kind: "audio"; audio: Blob; history: HistoryMessage[]; pinnedLang: string | null }
  | { kind: "text"; text: string; history: HistoryMessage[]; lang: string | null };

/** Browser-held history: last N plain-text messages. Anything malformed is dropped. */
export function parseHistory(raw: FormDataEntryValue | null): HistoryMessage[] {
  if (typeof raw !== "string" || raw === "") return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  const clean = parsed
    .filter(
      (m): m is HistoryMessage =>
        !!m &&
        (m.role === "user" || m.role === "assistant") &&
        typeof m.content === "string" &&
        m.content.trim() !== "",
    )
    .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_HISTORY_CHARS) }))
    .slice(-MAX_HISTORY);

  // The conversation must start with a user message.
  while (clean[0]?.role === "assistant") clean.shift();
  return clean;
}

/**
 * multipart/form-data { audio?: Blob, text?: string, lang?: string, history?: JSON }
 * Text wins when both are sent: it is the fallback for when the mic fails.
 * `lang` is the UI's pinned language; for text without it, the script decides when it can.
 */
export function parseTurnRequest(form: FormData | null): { ok: true; input: TurnInput } | { ok: false; error: TurnError } {
  if (!form) return { ok: false, error: "NO_AUDIO" };

  const history = parseHistory(form.get("history"));
  const rawLang = form.get("lang");
  const pinnedLang = typeof rawLang === "string" ? normalizeLang(rawLang) : null;

  const rawText = form.get("text");
  const text = typeof rawText === "string" ? rawText.trim() : "";
  if (text) {
    if (text.length > MAX_TEXT_CHARS) return { ok: false, error: "TEXT_TOO_LONG" };
    return { ok: true, input: { kind: "text", text, history, lang: pinnedLang ?? guessLangFromText(text) } };
  }

  const audio = form.get("audio");
  if (!(audio instanceof Blob) || audio.size === 0) return { ok: false, error: "NO_AUDIO" };
  if (audio.size > MAX_AUDIO_BYTES) return { ok: false, error: "AUDIO_TOO_LARGE" };
  return { ok: true, input: { kind: "audio", audio, history, pinnedLang } };
}
