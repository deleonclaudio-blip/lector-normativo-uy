import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { readDownloadRecord } from "@/lib/download";
import { statSync, statfsSync } from "node:fs";
import path from "node:path";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Respaldo" };

const nf = new Intl.NumberFormat("es-UY", { maximumFractionDigits: 0 });
const DAY = 24 * 60 * 60 * 1000;

export default function BackupPage() {
  const db = getDb();
  const rec = readDownloadRecord(db);
  const counts = db.$client
    .prepare(
      "select (select count(*) from judgments) sentencias, (select count(*) from notes) notas, (select count(*) from links) vinculos, (select count(*) from favorites) favoritos",
    )
    .get() as { sentencias: number; notas: number; vinculos: number; favoritos: number };
  // tamaño de la base y lugar libre en su disco (en el servidor, el volumen de 1 GB)
  const file = db.$client.name;
  const mb = (b: number) => nf.format(b / 1024 / 1024);
  let disk: { db: number; free: number; total: number } | null = null;
  try {
    const st = statfsSync(path.dirname(file));
    const wal = (() => {
      try {
        return statSync(`${file}-wal`).size;
      } catch {
        return 0;
      }
    })();
    disk = { db: statSync(file).size + wal, free: st.bavail * st.bsize, total: st.blocks * st.bsize };
  } catch {
    disk = null;
  }
  const tight = disk !== null && disk.free < disk.db * 0.6;
  const days = rec.lastAt ? Math.floor((Date.now() - rec.lastAt) / DAY) : null;
  const old = days === null || days > 30;

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">
          ← inicio
        </Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)" }}>
          Respaldo
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-1 leading-relaxed">
          Baja a tu computadora una copia completa de CADEF: normas, {nf.format(counts.sentencias)} sentencias, {nf.format(counts.notas)}{" "}
          nota(s), {nf.format(counts.vinculos)} vínculo(s) y {nf.format(counts.favoritos)} favorito(s). Lo irrecuperable es tu trabajo
          (notas, vínculos, correcciones): guardá la copia fuera de la computadora también (Drive, OneDrive o un pendrive).
        </p>
      </div>

      <p role="status" className={`rounded border px-4 py-3 font-mono text-xs ${old ? "border-accent bg-accent-soft text-ink" : "border-line bg-surface text-ink-muted"}`}>
        {rec.lastAt
          ? `Última descarga: ${new Date(rec.lastAt).toLocaleString("es-UY", { timeZone: "America/Montevideo" })} (hace ${days} día(s)).`
          : "Todavía no bajaste ningún respaldo desde acá."}
        {old ? " Conviene bajar uno ahora." : ""}
      </p>

      {disk && (
        <p className={`rounded border px-4 py-3 font-mono text-xs ${tight ? "border-accent bg-accent-soft text-ink" : "border-line bg-surface text-ink-muted"}`}>
          La base ocupa {mb(disk.db)} MB; quedan {mb(disk.free)} MB libres de {mb(disk.total)} MB en su disco.
          {tight ? " Queda poco lugar: avisale a Claude para agrandar el disco antes de que se llene." : ""}
        </p>
      )}

      <div className="space-y-2">
        <a
          href="/respaldo/descargar"
          download
          className="inline-block rounded border px-3 py-1.5 font-mono text-xs font-semibold uppercase tracking-wide transition-colors hover:bg-accent hover:text-paper"
          style={{ borderColor: "var(--color-accent)", color: "var(--color-accent)" }}
        >
          Descargar respaldo
        </a>
        <p className="font-mono text-xs text-ink-muted leading-relaxed">
          Tarda uno o dos minutos en empezar (primero arma y comprueba la copia) y baja un archivo «.db.gz» de unos cientos de MB.
          No hace falta abrirlo: guardalo tal cual. Si algún día lo necesitás, se restaura sobre el servidor.
        </p>
      </div>
    </div>
  );
}
