"use client";
import { useState } from "react";
import Link from "next/link";

type Doc = {
  id: string;
  title: string;
  shortTitle: string | null;
  kind: string;
  vigencia?: string;
};

type TabId = "normas" | "calcular";

// Color palette for document tiles
const PALETTES = {
  red:    { bg: "#1f0808", border: "#ef4444", text: "#f87171" },
  green:  { bg: "#071a07", border: "#22c55e", text: "#4ade80" },
  blue:   { bg: "#07071a", border: "#3b82f6", text: "#60a5fa" },
  gold:   { bg: "#1a1407", border: "#eab308", text: "#facc15" },
  teal:   { bg: "#071818", border: "#14b8a6", text: "#2dd4bf" },
  violet: { bg: "#120718", border: "#a855f7", text: "#c084fc" },
  indigo: { bg: "#07071a", border: "#6366f1", text: "#818cf8" },
  orange: { bg: "#1a0e07", border: "#f97316", text: "#fb923c" },
  cyan:   { bg: "#071820", border: "#38bdf8", text: "#7dd3fc" },
  accent: { bg: "#071a10", border: "#4ade80", text: "#4ade80" },
} as const;

type PaletteKey = keyof typeof PALETTES;

function docPalette(doc: Doc): PaletteKey {
  const id = doc.id.toLowerCase();
  const s = (doc.shortTitle ?? "").toLowerCase();
  if ((id.includes("penal") || s === "cp") && !id.includes("proceso") && !id.includes("militar")) return "red";
  if (id.includes("proceso-penal") || id.includes("proceso_penal") || s === "cpp") return "green";
  if (id.includes("civil") || s === "cc") return "blue";
  if (id.includes("constitu")) return "gold";
  if (id.includes("tribut") || s === "ct") return "teal";
  if (id.includes("comercio") || s === "cco") return "violet";
  if (id.includes("proceso") || s === "cgp" || s === "cpc") return "indigo";
  if (id.includes("trabajo") || id.includes("laboral")) return "orange";
  if (id.includes("militar") || id.includes("militar")) return "cyan";
  return "accent";
}

function DocSVG({ id, color }: { id: string; color: string }) {
  const lower = id.toLowerCase();
  if (lower.includes("penal") && !lower.includes("proceso") && !lower.includes("militar")) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.4" className="w-8 h-8 opacity-80">
        <path d="M12 3v18M12 3l-5 10h10L12 3zM7 21h10" />
        <circle cx="12" cy="3" r="1" fill={color} />
      </svg>
    );
  }
  if (lower.includes("proceso") || lower.includes("cpp")) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.4" className="w-8 h-8 opacity-80">
        <path d="M12 20a8 8 0 100-16 8 8 0 000 16z" />
        <path d="M12 16a4 4 0 100-8 4 4 0 000 8z" />
        <path d="M12 12h.01" strokeWidth="2" />
        <path d="M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
      </svg>
    );
  }
  if (lower.includes("constitu")) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.4" className="w-8 h-8 opacity-80">
        <path d="M3 21h18M5 21V9M19 21V9M12 3l9 6H3l9-6zM8 21v-8M12 21v-8M16 21v-8" />
      </svg>
    );
  }
  if (lower.includes("civil") || lower === "cc") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.4" className="w-8 h-8 opacity-80">
        <path d="M12 2v20M12 2l-6 12h12L12 2zM4 20h16" />
        <circle cx="6" cy="14" r="2" />
        <circle cx="18" cy="14" r="2" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.4" className="w-8 h-8 opacity-80">
      <path d="M4 19.5A2.5 2.5 0 016.5 17H20" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z" />
      <path d="M8 7h8M8 11h5" />
    </svg>
  );
}

const CALCS: Array<{ href: string; label: string; sub: string; palette: PaletteKey }> = [
  { href: "/calcular/liquidacion",       label: "Liquidación",           sub: "egreso laboral",       palette: "orange" },
  { href: "/calcular/salario",           label: "Salario líquido",        sub: "BPS · IRPF",           palette: "green" },
  { href: "/calcular/multas-no-registro",label: "Trabajo no registrado",  sub: "Ley 18.099",           palette: "red" },
  { href: "/calcular/honorarios",        label: "Honorarios",             sub: "arancelario",          palette: "violet" },
  { href: "/calcular/itp",               label: "ITP",                    sub: "compraventa inmueble", palette: "blue" },
  { href: "/calcular/sucesion",          label: "Sucesión",               sub: "legítima",             palette: "indigo" },
  { href: "/calcular/comision",          label: "Comisión",               sub: "inmobiliaria",         palette: "teal" },
  { href: "/calcular/irpf-inmueble",     label: "IRPF inmueble",          sub: "venta",                palette: "gold" },
  { href: "/calcular/irpf-independiente",label: "IRPF independiente",     sub: "anticipo mensual",   palette: "orange" },
  { href: "/calcular/iass",              label: "IASS",                   sub: "jubilaciones",         palette: "violet" },
  { href: "/calcular/patrimonio",        label: "Patrimonio",             sub: "IP persona física",    palette: "cyan" },
  { href: "/calcular/alquiler",          label: "Reajuste alquiler",      sub: "Ley 14.219",           palette: "green" },
  { href: "/calcular/valores",           label: "Valores tributarios",    sub: "BPC · UI · SMN",       palette: "accent" },
  { href: "/calcular/intereses",         label: "Intereses moratorios",   sub: "mora simple/compuesto",  palette: "red" },
  { href: "/calcular/reajuste",          label: "Reajuste IPC / UI",      sub: "actualización histórica", palette: "cyan" },
  { href: "/calcular/plazos",            label: "Plazos procesales",      sub: "CGP · CPP · Laboral",    palette: "indigo" },
  { href: "/calcular/irpf-cat1",         label: "IRPF Cat. I",            sub: "dividendos · intereses",  palette: "gold" },
  { href: "/calcular/aportes-patronales",label: "Aportes patronales",     sub: "costo empleador total",  palette: "orange" },
  { href: "/calcular/horas-extra",       label: "Horas extra",            sub: "Ley 15.996",             palette: "orange" },
  { href: "/calcular/desempleo",         label: "Desempleo",              sub: "BPS subsidio",           palette: "blue" },
  { href: "/calcular/bps-autonomo",      label: "BPS unipersonal",        sub: "tabla oficial BPS",        palette: "teal" },
  { href: "/calcular/irae",              label: "IRAE",                   sub: "25% / mínimo patrimonio",palette: "cyan" },
  { href: "/calcular/prescripcion",      label: "Prescripción",           sub: "civil · laboral · penal",palette: "red" },
  { href: "/calcular/computo-pena",      label: "Cómputo de pena",        sub: "1/3 · 1/2 · 2/3",       palette: "indigo" },
  { href: "/calcular/pension-alimenticia",label: "Pensión alim.",         sub: "CNA arts. 48-59",        palette: "violet" },
  { href: "/calcular/gananciales",       label: "Gananciales",            sub: "sociedad conyugal",      palette: "gold" },
  { href: "/calcular/actualizacion-dl14500", label: "Actual. D.L. 14.500", sub: "UI · ajuste obligaciones",palette: "teal" },
  { href: "/calcular/actualizacion-ur",      label: "Actual. por UR",       sub: "ajuste salarial",         palette: "green" },
  { href: "/calcular/usufructo",             label: "Usufructo",            sub: "nuda prop. · DGI/ITP",    palette: "violet" },
  { href: "/calcular/donacion-inoficiosa",   label: "Don. inoficiosa",      sub: "Ley 20.021",              palette: "red" },
  { href: "/calcular/subrogacion-real",      label: "Subrogación real",     sub: "soc. conyugal",           palette: "orange" },
  { href: "/calcular/milesimas-ph",          label: "Milésimas PH",         sub: "prop. horizontal",        palette: "blue" },
  { href: "/calcular/irpf-fraccionamiento",  label: "IRPF fraccion.",       sub: "prorrateo superficie",    palette: "gold" },
  { href: "/calcular/honorarios-automotor",  label: "Hon. automotor",       sub: "arancel AEU",             palette: "cyan" },
  { href: "/calcular/transcriptor",          label: "Transcriptor",          sub: "voz a texto",             palette: "accent" },
];

function CalcSVG({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.4" className="w-8 h-8 opacity-80">
      <rect x="4" y="2" width="16" height="20" rx="2" />
      <rect x="7" y="5" width="10" height="4" rx="1" />
      <path d="M7 13h2M11 13h2M15 13h2M7 17h2M11 17h2M15 17h2" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function VigDot({ vigencia }: { vigencia?: string }) {
  if (!vigencia || vigencia === "vigente") return null;
  const color = vigencia === "derogado" ? "var(--color-vig-derogado)" : "var(--color-vig-parcial)";
  const title = vigencia === "derogado" ? "Derogado" : "Parcialmente derogado";
  return (
    <span
      title={title}
      style={{
        position: "absolute",
        top: 8,
        right: 8,
        width: 7,
        height: 7,
        borderRadius: "50%",
        background: color,
        boxShadow: `0 0 4px ${color}`,
        display: "block",
      }}
    />
  );
}

function Tile({
  href,
  palette,
  abbrev,
  label,
  sub,
  icon,
  vigencia,
}: {
  href: string;
  palette: PaletteKey;
  abbrev?: string;
  label: string;
  sub?: string;
  icon: React.ReactNode;
  vigencia?: string;
}) {
  const p = PALETTES[palette];
  const [hovered, setHovered] = useState(false);
  return (
    <Link
      href={href}
      className="relative flex flex-row items-center gap-3 rounded-xl px-4 py-3 transition-transform hover:scale-[1.02] active:scale-[0.98]"
      style={{
        background: p.bg,
        border: `1px solid ${hovered ? p.border + "cc" : p.border + "40"}`,
        boxShadow: hovered
          ? `inset 0 0 25px ${p.border}20, 0 0 18px ${p.border}18`
          : `inset 0 0 15px ${p.border}0a`,
        transition: "border-color 0.15s, box-shadow 0.15s, transform 0.1s",
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <VigDot vigencia={vigencia} />
      <div className="shrink-0">{icon}</div>
      <div className="min-w-0 space-y-0.5">
        {abbrev && (
          <p className="font-mono text-lg font-bold leading-tight truncate" style={{ color: p.text }}>
            {abbrev}
          </p>
        )}
        <p
          className="font-mono text-xs font-semibold uppercase tracking-wide leading-tight truncate"
          style={{ color: abbrev ? p.text + "cc" : p.text }}
        >
          {label}
        </p>
        {sub && (
          <p className="font-mono text-xs leading-tight truncate" style={{ color: p.text, opacity: 0.8 }}>
            {sub}
          </p>
        )}
      </div>
    </Link>
  );
}

export function HomeTabsView({ docs }: { docs: Doc[] }) {
  const [tab, setTab] = useState<TabId>("normas");

  return (
    <div className="space-y-4">
      {/* Tab bar */}
      {/* Dos pestañas: las dos se ven como botones, no solo la elegida */}
      <div role="tablist" aria-label="Qué mostrar" className="flex gap-2 border-b border-line pb-3">
        {(["normas", "calcular"] as TabId[]).map((t) => {
          const on = tab === t;
          return (
            <button
              key={t}
              type="button"
              role="tab"
              id={`tab-${t}`}
              aria-selected={on}
              aria-controls={`panel-${t}`}
              onClick={() => setTab(t)}
              className={`rounded-full border px-4 py-1.5 font-mono text-xs uppercase tracking-widest transition-all ${
                on ? "border-accent bg-accent-soft text-accent shadow-[0_0_12px_rgba(var(--accent-c),0.25)]" : "border-line text-ink-muted hover:border-accent/60 hover:text-accent"
              }`}
            >
              {t === "normas" ? `Normas (${docs.length})` : `Calculadoras (${CALCS.length})`}
            </button>
          );
        })}
      </div>

      {/* Normas */}
      {tab === "normas" && (
        <div role="tabpanel" id="panel-normas" aria-labelledby="tab-normas">
        {docs.length === 0 ? (
          <div className="rounded border border-line bg-surface p-5 font-mono text-xs">
            <p className="mb-1" style={{ color: "var(--color-accent)" }}>// Sin normas cargadas</p>
            <p className="text-ink-muted">Importá el corpus desde la terminal:</p>
            <code className="block mt-2 opacity-70 break-all" style={{ color: "var(--color-accent)" }}>
              npm run import -- --corpus
            </code>
          </div>
        ) : (
          <div className="stagger-list grid grid-cols-1 gap-3 sm:grid-cols-2">
            {docs.map((doc) => {
              const pk = docPalette(doc);
              return (
                <Tile
                  key={doc.id}
                  href={`/doc/${doc.id}`}
                  palette={pk}
                  abbrev={doc.shortTitle ?? undefined}
                  label={
                    doc.shortTitle
                      ? doc.title.replace(new RegExp(doc.shortTitle, "i"), "").replace(/[–—·\-:]/g, "").trim() || doc.title
                      : doc.title
                  }
                  icon={<DocSVG id={doc.id} color={PALETTES[pk].border} />}
                  vigencia={doc.vigencia}
                />
              );
            })}
          </div>
        )}
        </div>
      )}

      {/* Calcular */}
      {tab === "calcular" && (
        <div role="tabpanel" id="panel-calcular" aria-labelledby="tab-calcular" className="stagger-list grid grid-cols-1 gap-3 sm:grid-cols-2">
          {CALCS.map((c) => (
            <Tile
              key={c.href}
              href={c.href}
              palette={c.palette}
              label={c.label}
              sub={c.sub}
              icon={<CalcSVG color={PALETTES[c.palette].border} />}
            />
          ))}
        </div>
      )}
    </div>
  );
}
