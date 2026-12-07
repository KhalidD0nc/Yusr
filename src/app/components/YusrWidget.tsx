"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { Card, DemoView } from "@/index";
import { ApiError, confirmUpgrade, postTurn, type HistoryItem } from "../lib/api";
import { MAX_RECORDING_MS, usePlayer, useRecorder } from "../lib/audio";
import { LANG_LABEL, LANG_NAME, LANGS, planName, SUGGESTIONS, toLang, turnErrorText, type Lang } from "../lib/i18n";
import { useDemo } from "./DemoProvider";
import { ResultCard } from "./ResultCard";

type Phase = "idle" | "listening" | "thinking" | "speaking";
type Suggestion = keyof typeof SUGGESTIONS;

interface Msg {
  id: number;
  role: "user" | "assistant";
  text: string;
  /** Language of the cards under this message. */
  lang: Lang;
  cards: Card[];
}

const STATUS: Record<Phase, [string, string]> = {
  idle: ["Tap the mic to talk", "Or type your question."],
  listening: ["I’m listening…", "Tap the mic again when you’re done."],
  thinking: ["One moment…", "Yusr is checking your account."],
  speaking: ["Yusr is speaking", "Tap the mic to interrupt."],
};

let nextId = 1;

function suggestionsFor(view: DemoView | null): Suggestion[] {
  if (view?.line) return ["upgrade"];
  if (view?.order?.owned) return ["resend", "manual"];
  if (view?.order) return ["resend"];
  return ["plans"];
}

function formatTime(s: number) {
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function YusrWidget() {
  const { view, setView, open, setOpen, threadKey, toast } = useDemo();
  const [inCall, setInCall] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [pinned, setPinned] = useState<Lang | null>(null);
  const [detected, setDetected] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState("");
  const [nudge, setNudge] = useState(true);
  const [quotes, setQuotes] = useState<Record<string, "busy" | "done">>({});
  const [elapsed, setElapsed] = useState(0);

  const recorder = useRecorder();
  const player = usePlayer();
  const msgsRef = useRef<Msg[]>([]);
  const pinnedRef = useRef<Lang | null>(null);
  /** Bumped on reset/end so late responses from an old conversation are dropped. */
  const generation = useRef(0);
  const starting = useRef(false);
  const recTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const threadRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    msgsRef.current = msgs;
  }, [msgs]);
  useEffect(() => {
    pinnedRef.current = pinned;
  }, [pinned]);

  const clearRecTimer = () => {
    if (recTimer.current) clearTimeout(recTimer.current);
    recTimer.current = null;
  };

  const resetConversation = useCallback(() => {
    generation.current++;
    clearRecTimer();
    recorder.cancel();
    player.stop();
    setMsgs([]);
    setQuotes({});
    setPhase("idle");
    setDetected(null);
  }, [recorder, player]);

  // A judge button or a plan purchase started a new scenario: the old conversation no longer applies.
  useEffect(() => {
    if (threadKey > 0) resetConversation();
  }, [threadKey, resetConversation]);

  // Call timer.
  useEffect(() => {
    if (!inCall) return;
    const startedAt = Date.now();
    setElapsed(0);
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - startedAt) / 1000)), 1000);
    return () => clearInterval(id);
  }, [inCall]);

  // Keep the latest message in view.
  useEffect(() => {
    const el = threadRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs, phase]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [setOpen]);

  // Closing the panel drops a recording in progress.
  useEffect(() => {
    if (!open && phase === "listening") {
      clearRecTimer();
      recorder.cancel();
      setPhase("idle");
    }
  }, [open, phase, recorder]);

  const history = (): HistoryItem[] =>
    msgsRef.current
      .filter((m) => m.text)
      .map((m) => ({ role: m.role, content: m.text }))
      .slice(-10);

  async function send(input: { audio?: Blob; text?: string; lang?: Lang | null }) {
    const gen = generation.current;
    const hist = history();
    const lang = input.lang ?? pinnedRef.current;
    if (input.text) {
      const text = input.text;
      setMsgs((m) => [...m, { id: nextId++, role: "user", text, lang: toLang(lang), cards: [] }]);
    }
    setPhase("thinking");

    try {
      const res = await postTurn({ audio: input.audio, text: input.text, lang, history: hist });
      if (gen !== generation.current) return;
      const replyLang = toLang(res.lang ?? lang);
      setMsgs((m) => [
        ...m,
        ...(input.audio ? [{ id: nextId++, role: "user" as const, text: res.transcript, lang: replyLang, cards: [] }] : []),
        { id: nextId++, role: "assistant", text: res.reply, lang: replyLang, cards: res.cards },
      ]);
      setDetected(res.lang);
      setView(res.view);

      if (res.audio) {
        const playing = await player.play(res.audio, () => setPhase((p) => (p === "speaking" ? "idle" : p)));
        if (gen !== generation.current) return;
        setPhase(playing ? "speaking" : "idle");
      } else {
        setPhase("idle");
      }
    } catch (e) {
      if (gen !== generation.current) return;
      setPhase("idle");
      toast(turnErrorText(e instanceof ApiError ? e.code : ""));
    }
  }

  async function finishListening() {
    clearRecTimer();
    const blob = await recorder.stop();
    if (!blob) {
      setPhase("idle");
      return;
    }
    await send({ audio: blob });
  }

  async function startListening() {
    if (starting.current) return;
    starting.current = true;
    player.stop();
    try {
      const ok = await recorder.start();
      if (!ok) {
        setPhase("idle");
        setTyping(true);
        toast("Microphone unavailable. Type your question instead.");
        return;
      }
      setPhase("listening");
      recTimer.current = setTimeout(() => void finishListening(), MAX_RECORDING_MS);
    } finally {
      starting.current = false;
    }
  }

  function onMic() {
    player.unlock();
    if (phase === "listening") void finishListening();
    else if (phase === "idle" || phase === "speaking") void startListening();
  }

  function startCall() {
    player.unlock();
    setInCall(true);
    setNudge(false);
    void startListening();
  }

  function typeInstead() {
    player.unlock();
    setInCall(true);
    setNudge(false);
    setTyping(true);
  }

  function endCall() {
    resetConversation();
    setInCall(false);
    setTyping(false);
    setDraft("");
    toast("Conversation ended");
  }

  function sendText(text: string, lang: Lang | null) {
    if (!text || phase === "thinking") return;
    player.unlock();
    player.stop();
    if (phase === "listening") {
      clearRecTimer();
      recorder.cancel();
    }
    setInCall(true);
    setNudge(false);
    void send({ text, lang });
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    sendText(text, pinned);
  }

  async function onConfirm(quoteId: string, lang: Lang) {
    player.unlock();
    setQuotes((q) => ({ ...q, [quoteId]: "busy" }));
    try {
      const res = await confirmUpgrade(quoteId);
      setView(res.view);
      setQuotes((q) => ({ ...q, [quoteId]: "done" }));
      setMsgs((m) => [...m, { id: nextId++, role: "assistant", text: "", lang, cards: [res.card] }]);
    } catch (e) {
      setQuotes((q) => {
        const next = { ...q };
        delete next[quoteId];
        return next;
      });
      const body = e instanceof ApiError ? e.body : null;
      if (body?.view) setView(body.view as DemoView);
      const card = body?.card as Card | null | undefined;
      if (card) setMsgs((m) => [...m, { id: nextId++, role: "assistant", text: "", lang, cards: [card] }]);
      else toast(turnErrorText(e instanceof ApiError ? e.code : ""));
    }
  }

  const suggestionLang: Lang = pinned ?? "en";
  const suggestions = suggestionsFor(view);
  const [status, caption] = STATUS[phase];
  const langLabel = pinned
    ? `${LANG_NAME[pinned]} (set)`
    : detected
      ? `${(LANGS as readonly string[]).includes(detected) ? LANG_NAME[detected as Lang] : detected} (detected)`
      : "Auto-detect";

  return (
    <div className="yusr-widget" data-state={open ? "open" : "closed"}>
      {nudge && (
        <div className="yusr-nudge" onClick={() => setOpen(true)}>
          <span className="nudge-spark">✦</span>
          <div>
            <strong>Lost your eSIM QR code?</strong>
            <small>Ask Yusr, in your language</small>
          </div>
          <button
            type="button"
            className="nudge-close"
            aria-label="Close"
            onClick={(e) => {
              e.stopPropagation();
              setNudge(false);
            }}
          >
            ×
          </button>
        </div>
      )}

      <button
        className="yusr-launcher"
        type="button"
        aria-label={open ? "Close Yusr" : "Open Yusr assistant"}
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
          setNudge(false);
        }}
      >
        <span className="pulse p1" />
        <span className="pulse p2" />
        <MicIcon className="mic-icon" />
        <span className="close-launcher">×</span>
        <i className="online" />
      </button>

      <section
        className="yusr-panel"
        role="dialog"
        aria-labelledby="yusr-title"
        aria-hidden={!open}
        inert={!open}
        data-call={inCall ? "active" : undefined}
      >
        <header className="yusr-header">
          <div className="yusr-mark">
            <span>Y</span>
            <i />
          </div>
          <div>
            <strong id="yusr-title">Yusr · يُسر</strong>
            <small>Soob voice assistant</small>
          </div>
          <button className="panel-close" type="button" aria-label="Close" onClick={() => setOpen(false)}>
            ×
          </button>
        </header>

        <KnownContext view={view} />

        {!inCall ? (
          <div className="yusr-body welcome-state">
            <div className="orb-wrap">
              <span className="orb-ring r1" />
              <span className="orb-ring r2" />
              <div className="voice-orb small">
                <i className="mist m1" />
                <i className="mist m2" />
              </div>
            </div>
            <h2>How can I help?</h2>
            <p>Speak naturally, in your language.</p>
            <LangChips pinned={pinned} onPin={setPinned} />
            <button className="start-voice" type="button" onClick={startCall}>
              <MicIcon />
              Start talking
            </button>
            <button className="type-instead" type="button" onClick={typeInstead}>
              or type your question
            </button>
            <Suggestions keys={suggestions} lang={suggestionLang} onPick={(t) => sendText(t, suggestionLang)} />
          </div>
        ) : (
          <div className="yusr-call" data-phase={phase}>
            <div className="call-top">
              <div className="voice-orb mini">
                <i className="mist m1" />
                <i className="mist m2" />
              </div>
              <div className="call-status" aria-live="polite">
                <strong>{status}</strong>
                <small>{caption}</small>
              </div>
              <div className="live-status">
                <span />
                <time>{formatTime(elapsed)}</time>
              </div>
            </div>
            <div className="call-lang">
              <small>{langLabel}</small>
              <LangChips pinned={pinned} onPin={setPinned} compact />
            </div>

            <div className="thread" ref={threadRef}>
              {msgs.length === 0 && phase !== "thinking" && (
                <Suggestions
                  keys={suggestions}
                  lang={suggestionLang}
                  onPick={(t) => sendText(t, suggestionLang)}
                  label="Try saying"
                />
              )}
              {msgs.map((m) => (
                <div key={m.id} className={`msg ${m.role}`}>
                  {m.text && (
                    <p className="bubble" dir="auto">
                      {m.text}
                    </p>
                  )}
                  {m.cards.map((card, i) => (
                    <ResultCard
                      key={i}
                      card={card}
                      lang={m.lang}
                      quoteState={card.type === "upgrade_quote" ? (quotes[card.quoteId] ?? "idle") : undefined}
                      onConfirm={(id) => void onConfirm(id, m.lang)}
                    />
                  ))}
                </div>
              ))}
              {phase === "thinking" && (
                <div className="msg assistant">
                  <p className="bubble dots" aria-label="Yusr is thinking">
                    <i />
                    <i />
                    <i />
                  </p>
                </div>
              )}
            </div>

            {typing && (
              <form className="composer" onSubmit={onSubmit}>
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Type your question…"
                  dir="auto"
                  maxLength={1000}
                  autoFocus
                />
                <button type="submit" disabled={!draft.trim() || phase === "thinking"} aria-label="Send">
                  ➤
                </button>
              </form>
            )}

            <div className="voice-controls">
              <button type="button" aria-pressed={typing} onClick={() => setTyping(!typing)}>
                <span>
                  <KeyboardIcon />
                </span>
                <small>Type</small>
              </button>
              <button
                type="button"
                className="mic-button"
                data-phase={phase}
                disabled={phase === "thinking"}
                onClick={onMic}
                aria-label={phase === "listening" ? "Send" : "Talk"}
              >
                <span>{phase === "listening" ? <SendIcon /> : <MicIcon />}</span>
                <small>{phase === "listening" ? "Send" : phase === "speaking" ? "Interrupt" : "Talk"}</small>
              </button>
              <button className="end-voice" type="button" onClick={endCall}>
                <span>
                  <EndIcon />
                </span>
                <small>End</small>
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

/** "Yusr already knows": the session context, so the customer never repeats their order or number. */
function KnownContext({ view }: { view: DemoView | null }) {
  if (!view || (!view.line && !view.order)) return null;
  let text: string;
  if (view.line) {
    const p = view.line.plan;
    text = `Line ${view.line.msisdnMasked} · ${planName(p.id, "en")} ${p.unlimited ? "unlimited" : `${p.dataGb} GB`}`;
  } else if (view.order?.owned) {
    const o = view.order;
    text = `eSIM order · ${planName(o.plan.id, "en")} · ${o.verification === "verified" ? "verified" : "verification pending"}`;
  } else {
    text = "An eSIM order that isn’t linked to this account";
  }
  return (
    <div className="known">
      <span aria-hidden>✓</span>
      <div>
        <small>Yusr already knows</small>
        <strong dir="ltr">{text}</strong>
      </div>
    </div>
  );
}

function LangChips({
  pinned,
  onPin,
  compact,
}: {
  pinned: Lang | null;
  onPin: (l: Lang | null) => void;
  compact?: boolean;
}) {
  return (
    <div className={`lang-chips${compact ? " compact" : ""}`} role="group" aria-label="Language">
      <button type="button" aria-pressed={pinned === null} onClick={() => onPin(null)}>
        Auto
      </button>
      {LANGS.map((l) => (
        <button key={l} type="button" lang={l} aria-pressed={pinned === l} onClick={() => onPin(l)}>
          {LANG_LABEL[l]}
        </button>
      ))}
    </div>
  );
}

function Suggestions({
  keys,
  lang,
  onPick,
  label = "Or try",
}: {
  keys: Suggestion[];
  lang: Lang;
  onPick: (text: string) => void;
  label?: string;
}) {
  return (
    <div className="suggestions">
      <small>{label}</small>
      {keys.map((k) => (
        <button key={k} type="button" dir="auto" lang={lang} onClick={() => onPick(SUGGESTIONS[k][lang])}>
          “{SUGGESTIONS[k][lang]}”
        </button>
      ))}
    </div>
  );
}

function MicIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden>
      <rect x="11" y="4" width="10" height="16" rx="5" />
      <path d="M7.5 15.5a8.5 8.5 0 0 0 17 0M16 24v5M11 29h10" />
    </svg>
  );
}

function SendIcon() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden>
      <path d="M6 16h18M17 9l7 7-7 7" />
    </svg>
  );
}

function EndIcon() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden>
      <path d="M6 19c5-5 15-5 20 0l-4 5-4-3h-4l-4 3z" />
    </svg>
  );
}

function KeyboardIcon() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden>
      <path d="M5 8h22v16H5zM9 12h2m3 0h2m3 0h2m-12 4h2m3 0h2m3 0h2M10 20h12" />
    </svg>
  );
}
