"use client";
import { useEffect } from "react";

export function ArticleKeyNav() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName ?? "").toLowerCase();
      if (["input", "textarea", "select"].includes(tag)) return;
      if (e.key !== "j" && e.key !== "k") return;
      e.preventDefault();

      const articles = Array.from(document.querySelectorAll<HTMLElement>("article[id][data-label]"));
      if (!articles.length) return;

      const offset =
        parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 120;
      let cur = 0;
      for (let i = 0; i < articles.length; i++) {
        if (articles[i].getBoundingClientRect().top <= offset + 8) cur = i;
      }

      const next = Math.max(0, Math.min(articles.length - 1, cur + (e.key === "j" ? 1 : -1)));
      const target = articles[next];
      if (target) {
        history.replaceState(null, "", `#${target.id}`);
        target.scrollIntoView({ block: "start" });
      }
    };

    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  return null;
}
