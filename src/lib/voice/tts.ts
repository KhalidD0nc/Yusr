const TTS_MODEL = process.env.ELEVENLABS_TTS_MODEL || "eleven_v4_turbo";
const OUTPUT_FORMAT = "mp3_44100_64";
const TIMEOUT_MS = 10_000;

/**
 * Voice per language, from the ElevenLabs Voice Library: one calm, warm female persona,
 * native speaker per language. Languages not listed fall back to ELEVENLABS_VOICE_ID.
 * Backups are in docs/05-languages.md.
 */
const VOICES: Partial<Record<string, string>> = {
  id: "fUesUKVrbYRcEnWoLXet", // Nesah Paramitha – Warm, Calm and Clear
  ar: "QsV9PCczMIklRM6xLPAS", // Heba Mansuri – Arabic Customer Care (Saudi)
  en: "DODLEQrClDo8wCz460ld", // Lauren – Friendly, Comforting and Soft
  tr: "aEJD8mYP0nuof1XHShVY", // Gozde Arikan – Soft, Warm and Clear
  zh: "tOuLUAIdXShmWH7PEUrU", // Julia – Young, Smooth and Neutral (Mandarin)
};

function voiceFor(lang: string | null): string {
  const voice = (lang && VOICES[lang]) || process.env.ELEVENLABS_VOICE_ID;
  if (!voice) throw new Error("ELEVENLABS_VOICE_ID is not set");
  return voice;
}

/** ElevenLabs TTS. Returns mp3 bytes. */
export async function speak(text: string, lang: string | null): Promise<Buffer> {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) throw new Error("ELEVENLABS_API_KEY is not set");

  const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceFor(lang))}?output_format=${OUTPUT_FORMAT}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "xi-api-key": apiKey, "Content-Type": "application/json", Accept: "audio/mpeg" },
    body: JSON.stringify({
      text,
      model_id: TTS_MODEL,
      // Pins pronunciation to the detected language (ignored by models that don't support it).
      ...(lang ? { language_code: lang } : {}),
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`TTS ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return Buffer.from(await res.arrayBuffer());
}
