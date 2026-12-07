"use client";

import { useState } from "react";
import type { DemoView } from "@/index";
import { arabicPlanName, formatDate, planName } from "../lib/i18n";
import { useDemo } from "./DemoProvider";

const SCENARIOS = [
  { name: "resend", title: "Resend my QR code", hint: "Verified order with a valid QR code", toast: "Demo ready: a verified 8 GB eSIM order." },
  { name: "manual", title: "Install manually", hint: "Same order, ready to install", toast: "Demo ready: an eSIM order ready to install." },
  { name: "upgrade", title: "Upgrade my plan", hint: "Active line on the 8 GB plan", toast: "Demo ready: an active line on 8 GB." },
] as const;

const EDGE_CASES = [
  { name: "pending_verification", title: "Verification pending", toast: "Demo ready: identity check not finished." },
  { name: "expired_activation", title: "Install data expired", toast: "Demo ready: install details expired." },
  { name: "foreign_order", title: "Order on another account", toast: "Demo ready: an order linked to someone else." },
] as const;

/** Left column: the account Yusr sees, and the judge buttons (docs/03-demo-flow.md). */
export function DemoAside() {
  const { view, start, setOpen, toast } = useDemo();
  const [busy, setBusy] = useState<string | null>(null);

  async function run(name: string, message: string, openYusr = true) {
    setBusy(name);
    const ok = await start(name);
    setBusy(null);
    if (!ok) return;
    toast(message);
    if (openYusr) setOpen(true);
  }

  return (
    <aside className="demo-aside" aria-label="Demo account and scenarios">
      <section>
        <h2>My account</h2>
        <Account view={view} />
      </section>

      <section>
        <h3>Try a scenario</h3>
        <p>Each button starts a fresh demo account. Then talk to Yusr, or type.</p>
        {SCENARIOS.map((s) => (
          <button
            key={s.name}
            type="button"
            className="judge-btn"
            aria-busy={busy === s.name}
            disabled={busy !== null}
            onClick={() => void run(s.name, s.toast)}
          >
            <strong>{s.title}</strong>
            <small>{s.hint}</small>
          </button>
        ))}
        <details className="edge">
          <summary>Edge cases</summary>
          {EDGE_CASES.map((s) => (
            <button
              key={s.name}
              type="button"
              aria-busy={busy === s.name}
              disabled={busy !== null}
              onClick={() => void run(s.name, s.toast)}
            >
              {s.title}
            </button>
          ))}
        </details>
        <button type="button" className="reset-btn" disabled={busy !== null} onClick={() => void run("empty", "Demo reset.", false)}>
          Reset demo
        </button>
      </section>

      <p className="demo-note">Demo: plans, orders, emails and upgrades are simulated.</p>
    </aside>
  );
}

function Account({ view }: { view: DemoView | null }) {
  if (!view) return <p className="acct-empty">Loading…</p>;

  if (view.line) {
    const { plan, msisdnMasked, expiresAt } = view.line;
    return (
      <div className="acct">
        <small className="acct-label">Active line</small>
        <strong dir="ltr">{msisdnMasked}</strong>
        {/* key: remounts on a plan change, which replays the highlight animation. */}
        <div className="acct-plan" key={plan.id}>
          <span className="big">{plan.unlimited ? "∞" : `${plan.dataGb} GB`}</span>
          <div>
            <strong>{planName(plan.id, "en")}</strong>
            <small lang="ar">{arabicPlanName(plan.id)}</small>
          </div>
        </div>
        <small className="acct-meta">Expires {formatDate(expiresAt, "en")}</small>
      </div>
    );
  }

  if (view.order) {
    if (!view.order.owned) {
      return <p className="acct-empty">An eSIM order is linked here, but it belongs to another account.</p>;
    }
    const o = view.order;
    return (
      <div className="acct">
        <small className="acct-label">eSIM order</small>
        <strong dir="ltr">{o.ref}</strong>
        <div className="acct-plan" key={o.plan.id}>
          <span className="big">{o.plan.unlimited ? "∞" : `${o.plan.dataGb} GB`}</span>
          <div>
            <strong>{planName(o.plan.id, "en")}</strong>
            <small lang="ar">{arabicPlanName(o.plan.id)}</small>
          </div>
        </div>
        <div className="pills">
          {o.verification === "verified" ? (
            <span className="pill ok">✓ Verified</span>
          ) : (
            <span className="pill warn">Verification pending</span>
          )}
          {o.installBlockedBy === null ? (
            <span className="pill ok">Ready to install</span>
          ) : o.installBlockedBy === "ACTIVATION_EXPIRED" ? (
            <span className="pill warn">Install data expired</span>
          ) : null}
        </div>
        <small className="acct-meta" dir="ltr">
          QR code email: {o.maskedEmail}
        </small>
      </div>
    );
  }

  return <p className="acct-empty">No eSIM yet. Pick a plan, or start a scenario below.</p>;
}
