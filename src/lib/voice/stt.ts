import { normalizeLang } from "./lang";

const STT_URL = "https://api.elevenlabs.io/v1/speech-to-text";
const STT_MODEL = process.env.ELEVENLABS_STT_MODEL || "scribe_v2";
const TIMEOUT_MS = 10_000;

export interface Transcript {
  text: string;
  /** Canonical short code ("id", "ar", "en"), or null if Scribe couldn't tell. */
  lang: string | null;
  langProbability: number;
}

const EXT_BY_MIME: Record<string, string> = {
  "audio/webm": "webm",
  "audio/mp4": "m4a", // iOS Safari MediaRecorder
  "audio/mpeg": "mp3",
  "audio/ogg": "ogg",
  "audio/wav": "wav",
};

/**
 * ElevenLabs Scribe. Sends the recording as-is; no transcoding.
 * `langHint` comes from the UI's language buttons and stops misdetection on short phrases.
 */
export async function transcribe(audio: Blob, langHint: string | null = null): Promise<Transcript> {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) throw new Error("ELEVENLABS_API_KEY is not set");

  const mime = audio.type.split(";")[0] ?? "";
  const form = new FormData();
  form.append("file", audio, `turn.${EXT_BY_MIME[mime] ?? "webm"}`);
  form.append("model_id", STT_MODEL);
  form.append("tag_audio_events", "false");
  if (langHint) form.append("language_code", langHint);

  const res = await fetch(STT_URL, {
    method: "POST",
    headers: { "xi-api-key": apiKey },
    body: form,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`STT ${res.status}: ${(await res.text()).slice(0, 300)}`);

  const body = (await res.json()) as { text?: string; language_code?: string; language_probability?: number };
  return {
    text: (body.text ?? "").trim(),
    lang: normalizeLang(body.language_code),
    langProbability: body.language_probability ?? 0,
  };
}
