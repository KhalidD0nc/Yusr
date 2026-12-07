"use client";

import { useState, type ReactNode } from "react";
import type { Plan } from "@/index";
import { planName } from "../lib/i18n";
import { useDemo } from "./DemoProvider";

/** The three Umrah plans (Telotim dummy data, shown under Virgin Mobile). "Get this eSIM" starts a verified demo order for that plan. */
export function PlanGrid({ plans }: { plans: readonly Plan[] }) {
  const { view, start, setOpen, toast } = useDemo();
  const [busy, setBusy] = useState<string | null>(null);
  const current = view?.line?.plan.id ?? (view?.order?.owned ? view.order.plan.id : null);

  async function buy(plan: Plan) {
    setBusy(plan.id);
    const ok = await start("ready_order", plan.id);
    setBusy(null);
    if (ok) toast(`Demo order ready: ${planName(plan.id, "en")} eSIM, verified. Ask Yusr if you need help installing it.`);
  }

  return (
    <div className="plan-grid">
      {plans.map((p) => {
        const mine = p.id === current;
        return (
          <article key={p.id} className={`plan-card${mine ? " featured" : ""}`}>
            {mine && <span className="top-pick">Your plan</span>}
            <div className="provider-row">
              <div>
                <img className="provider-logo" src="/virgin.png" alt="" aria-hidden />
                <span>Virgin Mobile</span>
              </div>
              <span className="plan-type">eSIM</span>
            </div>
            <div className="card-title">
              <h3>
                {planName(p.id, "en")}
                <small lang="ar">{p.displayName}</small>
              </h3>
            </div>
            <div className="price-row">
              <div>
                <strong>{p.priceSar}</strong>
                <span>SAR</span>
                <small>VAT included</small>
              </div>
            </div>
            <div className="duration">{p.validityDays} days</div>
            <div className="features">
              <div>
                <span className="feature-symbol">◔</span>
                <strong>{p.unlimited ? "Unlimited" : `${p.dataGb} GB`}</strong>
                <small>Data</small>
              </div>
              <div>
                <span className="feature-symbol">☎</span>
                <strong>{p.localMinutes || p.flexMinutes}</strong>
                <small>{p.localMinutes ? "Local min" : "Intl min"}</small>
              </div>
              <div>
                <span className="feature-symbol">◌</span>
                <strong>{p.sms}</strong>
                <small>SMS</small>
              </div>
            </div>
            {(p.socialGb > 0 || p.flexCountries.length > 0) && (
              <div className="social">
                <span>∞</span>
                <div>
                  <strong>{p.socialGb > 0 ? `+${p.socialGb} GB social` : "Calls home"}</strong>
                  {p.flexCountries.length > 0 && <small>Calls home to {p.flexCountries.join(" · ")}</small>}
                </div>
              </div>
            )}
            <div className="card-actions">
              <button
                type="button"
                className="details"
                disabled={busy !== null}
                aria-busy={busy === p.id}
                onClick={() => void buy(p)}
              >
                {busy === p.id ? "Ordering…" : mine ? "Order again" : "Get this eSIM"}
              </button>
              <button type="button" className="compare" onClick={() => setOpen(true)}>
                Ask Yusr
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}

export function OpenYusrButton({ className, children }: { className?: string; children: ReactNode }) {
  const { setOpen } = useDemo();
  return (
    <button type="button" className={className} onClick={() => setOpen(true)}>
      {children}
    </button>
  );
}
