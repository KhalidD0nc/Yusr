"use client";

import { useState } from "react";
import type { Card, PlanSummary } from "@/index";
import { errorText, formatDate, isRtl, planName, STRINGS, type Lang } from "../lib/i18n";

type QuoteState = "idle" | "busy" | "done";

interface Props {
  card: Card;
  lang: Lang;
  /** Only for upgrade_quote cards. */
  quoteState?: QuoteState;
  onConfirm?: (quoteId: string) => void;
}

/** One result card under Yusr's reply. Install data appears only here, never in speech. */
export function ResultCard({ card, lang, quoteState = "idle", onConfirm }: Props) {
  const t = STRINGS[lang];
  const dir = isRtl(lang) ? "rtl" : "ltr";

  switch (card.type) {
    case "plans":
      return (
        <section className="rc" dir={dir}>
          <h4 className="rc-title">{t.plansTitle}</h4>
          <ul className="rc-plans">
            {card.plans.map((p) => (
              <li key={p.id}>
                <div>
                  <strong>{planName(p.id, lang)}</strong>
                  <small>
                    {p.unlimited ? t.unlimited : t.gb(p.dataGb ?? 0)} · {t.days(p.validityDays)}
                  </small>
                </div>
                <span className="rc-price">{t.sar(p.priceSar)}</span>
              </li>
            ))}
          </ul>
        </section>
      );

    case "esim_qr_resent":
      return (
        <section className="rc rc-ok" dir={dir}>
          <h4 className="rc-title">
            <Check /> {t.qrTitle}
          </h4>
          {/* FSI/PDI isolate the email so it reads correctly inside an Arabic sentence. */}
          <p>{t.qrBody(`\u2068${card.maskedEmail}\u2069`)}</p>
          <small className="rc-note">{t.demoNote}</small>
        </section>
      );

    case "manual_activation":
      return (
        <section className="rc" dir={dir}>
          <h4 className="rc-title">{t.manualTitle}</h4>
          <CopyField label={t.smdp} value={card.smdpAddress} lang={lang} />
          <CopyField label={t.activationCode} value={card.matchingId} lang={lang} />
          <CopyField label={t.lpa} value={card.lpaString} lang={lang} small />
          <p className="rc-steps">{t.steps}</p>
          <small className="rc-note">{t.validUntil(formatDate(card.expiresAt, lang))}</small>
        </section>
      );

    case "upgrade_quote":
      return (
        <section className="rc rc-offer" dir={dir}>
          <h4 className="rc-title">{t.quoteTitle}</h4>
          <PlanMove from={card.from} to={card.to} lang={lang} />
          <p className="rc-big">{card.toUnlimited ? t.toUnlimited : t.extraGb(card.extraGb ?? 0)}</p>
          <p>
            {t.pay(card.amountSar)} · <small>{t.sameExpiry}</small>
          </p>
          <button
            type="button"
            className="rc-confirm"
            disabled={quoteState !== "idle"}
            onClick={() => onConfirm?.(card.quoteId)}
          >
            {quoteState === "busy" ? t.confirming : quoteState === "done" ? `✓ ${t.confirmed}` : t.confirm}
          </button>
        </section>
      );

    case "upgrade_confirmed":
      return (
        <section className="rc rc-ok" dir={dir}>
          <h4 className="rc-title">
            <Check /> {t.doneTitle}
          </h4>
          <PlanMove from={card.previousPlan} to={card.plan} lang={lang} />
          <p>{t.doneBody(planName(card.plan.id, lang))}</p>
          <small className="rc-note">{card.replayed ? t.replayed : t.charged(card.amountSar)}</small>
        </section>
      );

    case "action_blocked":
      return (
        <section className="rc rc-blocked" dir={dir}>
          <h4 className="rc-title">{t.blockedTitle}</h4>
          <p>{errorText(card.code, lang)}</p>
        </section>
      );
  }
}

function PlanMove({ from, to, lang }: { from: PlanSummary; to: PlanSummary; lang: Lang }) {
  const t = STRINGS[lang];
  const data = (p: PlanSummary) => (p.unlimited ? "∞" : t.gb(p.dataGb ?? 0));
  return (
    <div className="rc-move">
      <span>
        <strong>{data(from)}</strong>
        <small>{planName(from.id, lang)}</small>
      </span>
      <i aria-hidden>{isRtl(lang) ? "←" : "→"}</i>
      <span className="to">
        <strong>{data(to)}</strong>
        <small>{planName(to.id, lang)}</small>
      </span>
    </div>
  );
}

function CopyField({ label, value, lang, small }: { label: string; value: string; lang: Lang; small?: boolean }) {
  const [copied, setCopied] = useState(false);
  const t = STRINGS[lang];
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // Clipboard API blocked (e.g. http on a phone): select the text instead.
      const el = document.getElementById(`cf-${value}`);
      if (el) window.getSelection()?.selectAllChildren(el);
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };
  return (
    <div className="rc-copy">
      <small>{label}</small>
      <div>
        <code id={`cf-${value}`} dir="ltr" className={small ? "small" : undefined}>
          {value}
        </code>
        <button type="button" onClick={copy}>
          {copied ? `✓ ${t.copied}` : t.copy}
        </button>
      </div>
    </div>
  );
}

function Check() {
  return (
    <span className="rc-check" aria-hidden>
      ✓
    </span>
  );
}
