"use client";

import { useEffect, useState } from "react";
import { suggestJudgmentsAction } from "@/app/actions";
import type { JudgmentSuggestion } from "@/lib/judgments";

/** Pide sugerencias al servidor mientras se escribe, con una pausa: nunca se baja la lista entera. */
export function useJudgmentSuggestions(text: string, opts: { exclude?: string; until?: string | null; enabled?: boolean } = {}) {
  const [items, setItems] = useState<JudgmentSuggestion[]>([]);
  const { exclude, until, enabled = true } = opts;
  useEffect(() => {
    const q = text.replace(/^sentencia:\s*/i, "").trim();
    if (!enabled || q.length < 2) {
      setItems([]);
      return;
    }
    let live = true;
    const t = setTimeout(() => {
      suggestJudgmentsAction(q, { exclude, until })
        .then((r) => live && setItems(r))
        .catch(() => live && setItems([]));
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [text, exclude, until, enabled]);
  return items;
}
