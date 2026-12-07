import { NextResponse } from "next/server";
import { AgentError, runAgent } from "@/lib/agent/agent";
import { getDemoSession } from "@/lib/session";
import { parseTurnRequest, TURN_ERROR_STATUS, type TurnError } from "@/lib/turn";
import { buildView } from "@/lib/view";
import { transcribe } from "@/lib/voice/stt";
import { speak } from "@/lib/voice/tts";

export const runtime = "nodejs";
export const maxDuration = 60;

function error(code: TurnError) {
  return NextResponse.json({ error: code }, { status: TURN_ERROR_STATUS[code] });
}

/**
 * One voice or typed turn.
 * Request: multipart/form-data { audio?: Blob, text?: string, lang?: string, history?: JSON [{ role, content }] }
 * Response: { transcript, reply, lang, cards[], audio: base64 mp3 | null, view }
 */
export async function POST(req: Request) {
  const parsed = parseTurnRequest(await req.formData().catch(() => null));
  if (!parsed.ok) return error(parsed.error);
  const input = parsed.input;

  const session = await getDemoSession();

  let userText: string;
  let lang: string | null;
  if (input.kind === "text") {
    userText = input.text;
    lang = input.lang;
  } else {
    let transcript;
    try {
      transcript = await transcribe(input.audio, input.pinnedLang);
    } catch (e) {
      console.error("[turn] stt", e);
      return error("STT_FAILED");
    }
    if (!transcript.text) return error("NO_SPEECH");
    userText = transcript.text;
    lang = input.pinnedLang ?? transcript.lang;
  }

  let turn;
  try {
    turn = await runAgent({ userText, lang, history: input.history, state: session.state });
  } catch (e) {
    console.error("[turn] agent", e instanceof AgentError ? e.message : e);
    return error("AGENT_FAILED"); // state not saved
  }
  await session.save(turn.state);

  // Voice never blocks a reply: on TTS failure the text and cards still go out.
  const mp3 = await speak(turn.reply, lang).catch((e) => {
    console.error("[turn] tts", e);
    return null;
  });

  return NextResponse.json({
    transcript: userText,
    reply: turn.reply,
    lang,
    cards: turn.cards,
    audio: mp3 ? mp3.toString("base64") : null,
    view: buildView(turn.state),
  });
}
