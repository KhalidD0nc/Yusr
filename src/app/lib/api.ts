import type { Card, DemoView, PlanId, ScenarioName } from "@/index";

/** Client-side HTTP calls. The only way the UI talks to the backend. */

export interface TurnResponse {
  transcript: string;
  reply: string;
  lang: string | null;
  cards: Card[];
  /** base64 mp3, or null when TTS failed. */
  audio: string | null;
  view: DemoView;
}

export interface HistoryItem {
  role: "user" | "assistant";
  content: string;
}

export class ApiError extends Error {
  constructor(
    readonly code: string,
    readonly body: Record<string, unknown> | null = null,
  ) {
    super(code);
  }
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, cache: "no-store" });
  } catch {
    throw new ApiError("NETWORK");
  }
  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok) throw new ApiError(typeof body?.error === "string" ? body.error : `HTTP_${res.status}`, body);
  return body as T;
}

const postJson = (url: string, body: unknown) =>
  call(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export function postTurn(input: {
  audio?: Blob;
  text?: string;
  lang?: string | null;
  history: HistoryItem[];
}): Promise<TurnResponse> {
  const form = new FormData();
  if (input.text) form.append("text", input.text);
  if (input.audio) form.append("audio", input.audio, "turn");
  if (input.lang) form.append("lang", input.lang);
  form.append("history", JSON.stringify(input.history));
  return call<TurnResponse>("/api/turn", { method: "POST", body: form, signal: AbortSignal.timeout(65_000) });
}

export function confirmUpgrade(quoteId: string) {
  return postJson("/api/upgrade/confirm", { quoteId }) as Promise<{
    card: Extract<Card, { type: "upgrade_confirmed" }>;
    replayed: boolean;
    view: DemoView;
  }>;
}

export function startScenario(name: string, planId?: PlanId) {
  return postJson("/api/scenario", planId ? { name, planId } : { name }) as Promise<{
    scenario: ScenarioName;
    view: DemoView;
  }>;
}

export function getState() {
  return call<{ view: DemoView }>("/api/state");
}
