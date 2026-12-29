"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CountUp } from "./CountUp";

interface Stat {
  label: string;
  value: number;
  /** si está, la tarjeta lleva a esa lista */
  href?: string;
}

export function StatsBar({ stats }: { stats: Stat[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          obs.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className="grid gap-2"
      style={{
        // tantas columnas como recuadros (hasta 5); en el celular, hasta 3 por fila
        gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${stats.length > 3 ? "6.5rem" : "5rem"}), 1fr))`,
        opacity: visible ? 1 : 0,
        transform: visible ? "translateY(0)" : "translateY(12px)",
        transition: "opacity 0.45s ease-out, transform 0.45s ease-out",
      }}
    >
      {stats.map((s, i) => {
        // el que no lleva a ninguna página es solo un dato: sin borde ni efecto al pasar el mouse
        const Box = s.href ? Link : "div";
        return (
        <Box
          key={s.label}
          href={s.href as string}
          className={
            s.href
              ? "calc-card border-glow-pulse group block rounded border border-line bg-surface px-3 py-2.5 text-center hover:border-accent hover:bg-accent-soft"
              : "block rounded border border-transparent px-3 py-2.5 text-center"
          }
          style={{
            boxShadow: "inset 0 0 0 1px rgba(var(--accent-c),0.04)",
            transitionDelay: visible ? `${i * 60}ms` : "0ms",
          }}
        >
          <p
            className="font-mono text-lg font-bold tabular-nums leading-none transition-all group-hover:drop-shadow-[0_0_10px_rgba(var(--accent-c),0.7)]"
            style={s.href ? { color: "var(--color-accent)", textShadow: "0 0 10px rgba(var(--accent-c),0.45)" } : { color: "var(--color-ink)" }}
          >
            <CountUp value={s.value} run={visible} />
          </p>
          <p className="mt-1 font-mono text-xs uppercase tracking-widest text-ink-muted transition-colors group-hover:text-accent">
            {s.label}
          </p>
        </Box>
        );
      })}
    </div>
  );
}
