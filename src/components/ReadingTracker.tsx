"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { getPosition, hrefOf, popTrail, pushTrail, readTrail, savePosition, settleTrail, type ReadingSpot } from "@/lib/reading";

/** Distancia desde arriba que tapan el encabezado y la barra de búsqueda (igual que scroll-padding-top). */
function topOffset() {
  return parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 120;
}

/** El artículo que se está leyendo: el primero cuyo final queda por debajo de la barra fija. */
function currentArticle(): HTMLElement | null {
  const top = topOffset();
  for (const el of document.querySelectorAll<HTMLElement>("article[id][data-label]")) {
    if (el.getBoundingClientRect().bottom > top + 8) return el;
  }
  return null;
}

/** ¿La página ya no está donde el navegador la deja al abrirla (arriba o en el ancla)? */
function movedBeforeLoad(): boolean {
  const target = document.getElementById(location.hash.slice(1));
  const margin = 24; // al cargar las letras todo se corre unos píxeles: eso no es moverse
  if (!target) return scrollY > margin;
  const max = document.documentElement.scrollHeight - innerHeight;
  const resting = Math.min(max, scrollY + target.getBoundingClientRect().top - topOffset());
  return Math.abs(scrollY - resting) > margin;
}

function scrollToAnchor(anchor: string) {
  if (!anchor) {
    history.replaceState(null, "", location.pathname + location.search);
    return scrollTo({ top: 0 });
  }
  const el = document.getElementById(anchor);
  if (!el) return;
  history.replaceState(null, "", `#${anchor}`);
  el.scrollIntoView({ block: "start" });
}

/**
 * Recuerda dónde se lee cada norma y permite volver tras seguir un enlace.
 * - Al salir de un artículo por un enlace a otra norma (o a otro artículo), apila el lugar: aparece "← Volver a …".
 * - Al reabrir una norma sin ancla, ofrece seguir donde se dejó.
 */
export function ReadingTracker({ documentId, docLabel }: { documentId: string; docLabel: string }) {
  const router = useRouter();
  const search = useSearchParams();
  const [back, setBack] = useState<ReadingSpot | null>(null);
  const [resume, setResume] = useState<ReadingSpot | null>(null);
  const resumeRef = useRef<ReadingSpot | null>(null);

  const spotHere = (): ReadingSpot => {
    const el = currentArticle();
    // todavía en el encabezado: el lugar es la norma entera
    if (!el || el.getBoundingClientRect().top > innerHeight) return { documentId, anchor: "", label: docLabel, at: Date.now() };
    return { documentId, anchor: el.id, label: el.dataset.label ? `${docLabel}, ${el.dataset.label}` : docLabel, at: Date.now() };
  };

  // al abrir: pila de "volver" y oferta de seguir leyendo
  useEffect(() => {
    setBack(settleTrail(sessionStorage, documentId));
    const saved = getPosition(localStorage, documentId);
    const el = saved && document.getElementById(saved.anchor);
    const first = document.querySelector("article[id][data-label]");
    if (saved && el && el !== first && !location.hash && !search.get("q") && el.getBoundingClientRect().top > innerHeight) {
      resumeRef.current = saved;
      setResume(saved);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId]);

  // seguimiento de la posición: solo después de que el usuario se mueve, para no pisar la guardada al cargar.
  // En useLayoutEffect para soltar todo antes de que la página siguiente cambie el desplazamiento.
  useLayoutEffect(() => {
    if (document.querySelectorAll("article[id][data-label]").length < 2) return;
    let frame = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let pending: ReadingSpot | null = null;
    const save = () => {
      clearTimeout(timer);
      if (pending) savePosition(localStorage, pending);
      pending = null;
    };
    const track = () => {
      frame = 0;
      const spot = spotHere();
      if (!spot.anchor) return;
      if (resumeRef.current && spot.anchor === resumeRef.current.anchor) {
        resumeRef.current = null;
        setResume(null);
      }
      pending = spot;
      clearTimeout(timer);
      timer = setTimeout(save, 400);
    };
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(track);
    };
    // al salir no se espera la pausa: lo último que se leyó se guarda ya
    const onLeave = () => {
      if (frame) {
        cancelAnimationFrame(frame);
        track();
      }
      save();
    };
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("pagehide", onLeave);
    // la página se puede mover antes de que este código cargue: ese movimiento también cuenta
    if (movedBeforeLoad()) onScroll();
    return () => {
      removeEventListener("scroll", onScroll);
      removeEventListener("pagehide", onLeave);
      cancelAnimationFrame(frame);
      save();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId]);

  // antes de seguir un enlace a una norma: apilar el lugar actual
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      // en captura: los enlaces de Next cancelan el evento antes de que llegue al documento
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.dataset.trail === "no") return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || !url.pathname.startsWith("/doc/") || url.pathname.endsWith("/indice")) return;
      const spot = spotHere();
      const sameDoc = url.pathname === `/doc/${documentId}`;
      if (sameDoc && url.hash.slice(1) === spot.anchor) return;
      pushTrail(sessionStorage, spot);
      if (sameDoc) setBack(spot);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId, docLabel]);

  function goBack() {
    const spot = popTrail(sessionStorage);
    if (!spot) return setBack(null);
    if (spot.documentId === documentId) {
      scrollToAnchor(spot.anchor);
      setBack(readTrail(sessionStorage).at(-1) ?? null);
    } else {
      router.push(hrefOf(spot));
    }
  }

  function goResume() {
    if (!resume) return;
    scrollToAnchor(resume.anchor);
    resumeRef.current = null;
    setResume(null);
  }

  if (!back && !resume) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-3 z-10 flex justify-center px-3">
      <div className="pointer-events-auto flex max-w-full flex-wrap items-center gap-2 rounded border border-line bg-surface/95 px-3 py-2 shadow-lg backdrop-blur-sm">
        {back && (
          <button type="button" onClick={goBack} data-trail="no" className="font-mono text-xs text-accent transition-colors hover:text-cyan hover:underline">
            ← volver a {back.label}
          </button>
        )}
        {resume && (
          <span className="flex flex-wrap items-center gap-2">
            {back && <span aria-hidden="true" className="font-mono text-xs text-line">|</span>}
            <span className="font-mono text-xs text-ink-muted">seguías en {resume.label.replace(`${docLabel}, `, "")}.</span>
            <button type="button" onClick={goResume} className="font-mono text-xs text-accent transition-colors hover:underline">
              Ir ahí
            </button>
            <button
              type="button"
              aria-label="Cerrar aviso de lectura"
              onClick={() => {
                resumeRef.current = null;
                setResume(null);
              }}
              className="px-1 font-mono text-xs text-ink-muted transition-colors hover:text-accent"
            >
              ✕
            </button>
          </span>
        )}
      </div>
    </div>
  );
}
