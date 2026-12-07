"use client";

import { useCallback, useEffect, useImperativeHandle, useRef, useState, type FormEvent } from "react";
import type { Card, DemoView } from "@/index";
import { ApiError, confirmUpgrade, postTurn, type HistoryItem } from "../lib/api";
import { MAX_RECORDING_MS, usePlayer, useRecorder } from "../lib/audio";
import { LANG_NAME, LANGS, planName, SUGGESTIONS, toLang, turnErrorText, type Lang } from "../lib/i18n";
import { useDemo } from "./DemoProvider";
import { ResultCard } from "./ResultCard";
import { VoiceAura, type VoicePhase } from "./VoiceAura";

type Suggestion = keyof typeof SUGGESTIONS;

interface Msg {
  id: number;
  role: "user" | "assistant";
  text: string;
  /** Language of the cards under this message. */
  lang: Lang;
  cards: Card[];
}

const STATUS: Record<VoicePhase, [string, string?]> = {
  idle: ["Tap the mic to talk"],
  starting: ["Opening microphone…", "Allow microphone access if prompted."],
  listening: ["I’m listening…", "Tap the arrow to send."],
  thinking: ["One moment…"],
  speaking: ["Yusr is speaking"],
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
  const { view, setView, open, setOpen, openVoice, startVoiceRef, threadKey, toast } = useDemo();
  const [inCall, setInCall] = useState(false);
  const [phase, setPhase] = useState<VoicePhase>("idle");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [pinned, setPinned] = useState<Lang | null>(null);
  const [detected, setDetected] = useState<string | null>(null);
  const [showChat, setShowChat] = useState(false);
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
  const starting = useRef<{ cancelled: boolean } | null>(null);
  const recTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const composerRef = useRef<HTMLInputElement>(null);
  const wasOpen = useRef(false);
  const chatVisible = showChat || typing;

  useEffect(() => {
    msgsRef.current = msgs;
  }, [msgs]);

  const changeLanguage = useCallback((lang: Lang | null) => {
    pinnedRef.current = lang;
    setPinned(lang);
    setDetected(null);
  }, []);

  const clearRecTimer = () => {
    if (recTimer.current) clearTimeout(recTimer.current);
    recTimer.current = null;
  };

  const cancelRecording = useCallback(() => {
    if (starting.current) starting.current.cancelled = true;
    clearRecTimer();
    recorder.cancel();
  }, [recorder]);

  const resetConversation = useCallback(() => {
    generation.current++;
    cancelRecording();
    player.stop();
    setMsgs([]);
    setQuotes({});
    setPhase("idle");
    setShowChat(false);
    changeLanguage(null);
  }, [cancelRecording, player, changeLanguage]);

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
  }, [chatVisible, msgs, phase]);

  useEffect(() => {
    const justOpened = open && !wasOpen.current;
    if (!open && wasOpen.current) launcherRef.current?.focus();
    wasOpen.current = open;
    if (!open || (!justOpened && !typing)) return;

    // Give the panel time to become focusable and the permission prompt time to release focus.
    const frame = requestAnimationFrame(() => (composerRef.current ?? closeRef.current)?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open, typing]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  // Closing the panel drops an active recording or a pending microphone request.
  useEffect(() => {
    if (!open && (phase === "starting" || phase === "listening")) {
      cancelRecording();
      setPhase("idle");
    }
  }, [open, phase, cancelRecording]);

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
      if (!lang && !pinnedRef.current && res.lang) setDetected(res.lang);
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
    const request = { cancelled: false };
    starting.current = request;
    setPhase("starting");
    setShowChat(false);
    setTyping(false);
    player.stop();
    try {
      const ok = await recorder.start().catch(() => {
        recorder.cancel();
        return false;
      });
      // The browser can grant access after the panel closes or the conversation resets.
      if (request.cancelled) {
        recorder.cancel();
        return;
      }
      if (!ok) {
        setPhase("idle");
        setTyping(true);
        toast("Microphone unavailable. Type your question instead.");
        return;
      }
      setPhase("listening");
      recTimer.current = setTimeout(() => void finishListening(), MAX_RECORDING_MS);
    } finally {
      starting.current = null;
    }
  }

  function onMic() {
    player.unlock();
    if (phase === "listening") void finishListening();
    else if (phase === "idle" || phase === "speaking") void startListening();
  }

  function startCall() {
    setInCall(true);
    setNudge(false);
    if (phase === "idle" || phase === "speaking") onMic();
  }

  useImperativeHandle(startVoiceRef, () => startCall);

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
    if (phase === "starting" || phase === "listening") cancelRecording();
    setInCall(true);
    setNudge(false);
    setShowChat(true);
    void send({ text, lang });
  }

  function toggleChat() {
    setShowChat(!chatVisible);
    if (typing) setTyping(false);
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
  const micLabel = phase === "listening" ? "Send recording" : phase === "speaking" ? "Interrupt" : "Talk";
  const detectedName = detected && ((LANGS as readonly string[]).includes(detected) ? LANG_NAME[detected as Lang] : detected);
  const latestReply = msgs.at(-1);
  const chatLabel = chatVisible
    ? "Hide chat"
    : latestReply?.cards.length
      ? "View result in chat"
      : latestReply?.role === "assistant" && phase === "idle"
        ? "Read reply in chat"
        : "Show chat";

  return (
    <div className="yusr-widget" data-state={open ? "open" : "closed"}>
      {nudge && (
        <div className="yusr-nudge">
          <button
            type="button"
            className="nudge-open"
            onClick={() => {
              setOpen(true);
              setNudge(false);
            }}
          >
            Lost your eSIM QR code?
          </button>
          <button
            type="button"
            className="nudge-close"
            aria-label="Dismiss eSIM QR prompt"
            onClick={() => {
              setNudge(false);
              launcherRef.current?.focus();
            }}
          >
            <CloseIcon />
          </button>
        </div>
      )}

      <button
        ref={launcherRef}
        className="yusr-launcher"
        type="button"
        aria-label={open ? "Close Yusr" : "Start talking to Yusr"}
        aria-expanded={open}
        aria-controls="yusr-panel"
        onClick={() => {
          if (open) setOpen(false);
          else openVoice();
        }}
      >
        {open ? <CloseIcon /> : (
          <svg className="launcher-wave" viewBox="0 0 32 32" aria-hidden="true">
            <g strokeWidth="3.5">
              <path d="M5 12v8" />
              <path d="M12 6v20" />
              <path d="M19 9v14" />
              <path d="M26 13v6" />
            </g>
          </svg>
        )}
      </button>

      <section
        id="yusr-panel"
        className="yusr-panel"
        role="dialog"
        aria-labelledby="yusr-title"
        aria-hidden={!open}
        inert={!open}
        data-call={inCall ? "active" : undefined}
      >
        <header className="yusr-header">
          <div className="yusr-identity">
            <img id="yusr-title" src="/yusr-logo.svg" alt="Yusr · يُسر" width="85" height="24" />
            {!inCall && <small>Yusr voice assistant</small>}
          </div>
          {inCall && <LanguageSelect pinned={pinned} onChange={changeLanguage} detectedName={detectedName} />}
          <button ref={closeRef} className="panel-close" type="button" aria-label="Close" onClick={() => setOpen(false)}>
            <CloseIcon />
          </button>
        </header>

        <KnownContext view={view} />

        {!inCall ? (
          <div className="yusr-body welcome-state">
            <h2>How can I help?</h2>
            <p>Speak naturally in your language.</p>
            <button className="start-voice" type="button" onClick={startCall}>
              <MicIcon />
              Start talking
            </button>
            <div className="welcome-options">
              <Suggestions keys={suggestions} lang={suggestionLang} onPick={(t) => sendText(t, suggestionLang)} />
            </div>
            <button className="type-instead" type="button" onClick={typeInstead}>
              <KeyboardIcon />
              Type your question
            </button>
          </div>
        ) : (
          <div className="yusr-call" data-phase={phase} data-view={chatVisible ? "chat" : "voice"}>
            <div className="call-top">
              <VoiceAura phase={phase} active={open} readLevel={player.readLevel} />
              <div className="call-status" aria-live="polite">
                <strong>{status}</strong>
                {caption && <small>{caption}</small>}
              </div>
              {phase === "listening" && (
                <time className="recording-time" dateTime={`PT${elapsed}S`}>{formatTime(elapsed)}</time>
              )}
            </div>
            <div id="yusr-thread" className="thread" ref={threadRef} hidden={!chatVisible}>
              {msgs.length === 0 && phase !== "thinking" && (
                <Suggestions
                  keys={suggestions}
                  lang={suggestionLang}
                  onPick={(t) => sendText(t, suggestionLang)}
                  label="Try asking"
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
            </div>

            {typing && (
              <form className="composer" onSubmit={onSubmit}>
                <input
                  ref={composerRef}
                  aria-label="Type your question"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Type your question…"
                  dir="auto"
                  maxLength={1000}
                  autoFocus
                />
                <button type="submit" disabled={!draft.trim() || phase === "thinking"} aria-label="Send">
                  <SendIcon />
                </button>
              </form>
            )}

            <div className="voice-controls">
              <div className="secondary-controls">
                <button
                  type="button"
                  className="chat-toggle"
                  aria-label={chatLabel}
                  title={chatLabel}
                  aria-expanded={chatVisible}
                  aria-controls="yusr-thread"
                  onClick={toggleChat}
                >
                  <ChatIcon />
                </button>
                <button
                  type="button"
                  className="keyboard-toggle"
                  aria-label="Type your question"
                  title={typing ? "Hide keyboard" : "Type your question"}
                  aria-pressed={typing}
                  onClick={() => setTyping(!typing)}
                >
                  <KeyboardIcon />
                </button>
              </div>
              <button
                type="button"
                className="mic-button"
                aria-label={micLabel}
                title={micLabel}
                disabled={phase === "starting" || phase === "thinking"}
                onClick={onMic}
              >
                {phase === "listening" ? <SendIcon /> : phase === "speaking" ? <InterruptIcon /> : <MicIcon />}
              </button>
              <button type="button" className="end-call" aria-label="End conversation" title="End conversation" onClick={endCall}>
                <EndIcon />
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
  const verified = view.line || (view.order?.owned && view.order.verification === "verified");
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
      {verified && <span aria-hidden>✓</span>}
      <p dir="ltr">{text}</p>
    </div>
  );
}

function LanguageSelect({
  pinned,
  onChange,
  detectedName,
}: {
  pinned: Lang | null;
  onChange: (lang: Lang | null) => void;
  detectedName: string | null;
}) {
  const label = detectedName ?? (pinned ? LANG_NAME[pinned] : "Auto-detect");
  return (
    <label className="language-select" title={detectedName ? `${detectedName} · Auto-detect` : label}>
      <span aria-live="polite">{label}</span>
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>
      <select
        aria-label={detectedName ? `Language, ${detectedName} detected` : "Language"}
        value={pinned ?? ""}
        onChange={(e) => onChange(e.target.value ? toLang(e.target.value) : null)}
      >
        <option value="">Auto-detect</option>
        {LANGS.map((lang) => (
          <option key={lang} lang={lang} value={lang}>{LANG_NAME[lang]}</option>
        ))}
      </select>
    </label>
  );
}

function Suggestions({
  keys,
  lang,
  onPick,
  label,
}: {
  keys: Suggestion[];
  lang: Lang;
  onPick: (text: string) => void;
  label?: string;
}) {
  return (
    <div className="suggestions">
      {label && <small>{label}</small>}
      {keys.map((k) => (
        <button key={k} type="button" dir={lang === "ar" ? "rtl" : "ltr"} lang={lang} onClick={() => onPick(SUGGESTIONS[k][lang])}>
          <span>{SUGGESTIONS[k][lang]}</span>
          <SendIcon />
        </button>
      ))}
    </div>
  );
}

function MicIcon() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden>
      <rect x="11" y="4" width="10" height="16" rx="5" />
      <path d="M7.5 15.5a8.5 8.5 0 0 0 17 0M16 24v5M11 29h10" />
    </svg>
  );
}

function CloseIcon() {
  return <svg viewBox="0 0 32 32" aria-hidden><path d="m10 10 12 12m0-12L10 22" /></svg>;
}

function InterruptIcon() {
  return <svg viewBox="0 0 32 32" aria-hidden><rect x="9" y="9" width="14" height="14" rx="2" /></svg>;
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

function ChatIcon() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden>
      <path d="M7 6h18a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H13l-6 4v-4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z" />
      <path d="M11 12h10m-10 5h7" />
    </svg>
  );
}
