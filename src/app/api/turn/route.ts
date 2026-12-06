import { NextResponse } from "next/server";
import { AgentError, runAgent, type HistoryMessage } from "@/lib/agent/agent";
import { getDemoSession } from "@/lib/session";
import { transcribe } from "@/lib/voice/stt";
import { speak } from "@/lib/voice/tts";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_AUDIO_BYTES = 10 * 1024 * 1024;
const MAX_HISTORY = 10;
const MAX_HISTORY_CHARS = 2000;

type TurnError = "NO_AUDIO" | "AUDIO_TOO_LARGE" | "STT_FAILED" | "NO_SPEECH" | "AGENT_FAILED";

function error(code: TurnError, status: number) {
  return NextResponse.json({ error: code }, { status });
}

/** Browser-held history: last N plain-text messages. Anything malformed is dropped. */
function parseHistory(raw: FormDataEntryValue | null): HistoryMessage[] {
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
 * Voice-only turn.
 * Request: multipart/form-data { audio: Blob, history?: JSON [{ role, content }] }
 * Response: { transcript, reply, lang, cards[], audio: base64 mp3 | null }
 */
export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!(audio instanceof Blob) || audio.size === 0) return error("NO_AUDIO", 400);
  if (audio.size > MAX_AUDIO_BYTES) return error("AUDIO_TOO_LARGE", 413);

  const history = parseHistory(form!.get("history"));
  const session = await getDemoSession();

  let transcript;
  try {
    transcript = await transcribe(audio);
  } catch (e) {
    console.error("[turn] stt", e);
    return error("STT_FAILED", 502);
  }
  if (!transcript.text) return error("NO_SPEECH", 422);

  let turn;
  try {
    turn = await runAgent({ userText: transcript.text, lang: transcript.lang, history, state: session.state });
  } catch (e) {
    console.error("[turn] agent", e instanceof AgentError ? e.message : e);
    return error("AGENT_FAILED", 502); // state not saved
  }
  await session.save(turn.state);

  // Voice never blocks a reply: on TTS failure the text and cards still go out.
  const mp3 = await speak(turn.reply, transcript.lang).catch((e) => {
    console.error("[turn] tts", e);
    return null;
  });

  return NextResponse.json({
    transcript: transcript.text,
    reply: turn.reply,
    lang: transcript.lang,
    cards: turn.cards,
    audio: mp3 ? mp3.toString("base64") : null,
  });
}
