"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { DemoView, PlanId } from "@/index";
import { ApiError, getState, startScenario } from "../lib/api";
import { turnErrorText } from "../lib/i18n";

interface DemoContext {
  view: DemoView | null;
  setView: (view: DemoView) => void;
  open: boolean;
  setOpen: (open: boolean) => void;
  /** Bumps when a new scenario starts, so the widget clears the old conversation. */
  threadKey: number;
  /** Starts a scenario; returns false (and shows a toast) on failure. */
  start: (name: string, planId?: PlanId) => Promise<boolean>;
  toast: (message: string) => void;
}

const Ctx = createContext<DemoContext | null>(null);

export function useDemo(): DemoContext {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useDemo outside DemoProvider");
  return ctx;
}

export function DemoProvider({ children }: { children: ReactNode }) {
  const [view, setView] = useState<DemoView | null>(null);
  const [open, setOpen] = useState(false);
  const [threadKey, setThreadKey] = useState(0);
  const [toastText, setToastText] = useState("");
  const [toastShown, setToastShown] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const toast = useCallback((message: string) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToastText(message);
    setToastShown(true);
    toastTimer.current = setTimeout(() => setToastShown(false), 3200);
  }, []);

  useEffect(() => {
    getState()
      .then((r) => setView(r.view))
      .catch(() => {});
  }, []);

  const start = useCallback(
    async (name: string, planId?: PlanId) => {
      try {
        const r = await startScenario(name, planId);
        setView(r.view);
        setThreadKey((k) => k + 1);
        return true;
      } catch (e) {
        toast(turnErrorText(e instanceof ApiError ? e.code : ""));
        return false;
      }
    },
    [toast],
  );

  return (
    <Ctx.Provider value={{ view, setView, open, setOpen, threadKey, start, toast }}>
      {children}
      <div className={`toast${toastShown ? " show" : ""}`} role="status" aria-live="polite">
        {toastText}
      </div>
    </Ctx.Provider>
  );
}
