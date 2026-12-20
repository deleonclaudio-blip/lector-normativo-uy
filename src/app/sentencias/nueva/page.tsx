import type { Metadata } from "next";
import Link from "next/link";
import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { documents, sections } from "@/db/schema";
import { JudgmentForm, type JudgmentFormValues } from "@/components/JudgmentForm";
import { getJudgment } from "@/lib/judgments";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Cargar sentencia" };

export default async function NewJudgmentPage({ searchParams }: PageProps<"/sentencias/nueva">) {
  const { id } = await searchParams;
  let values: JudgmentFormValues | undefined;
  if (typeof id === "string" && id) {
    const db = getDb();
    const j = getJudgment(db, id);
    const doc = db.select().from(documents).where(eq(documents.id, id)).get();
    if (!j || !doc) notFound();
    const text = db.select({ text: sections.text }).from(sections).where(and(eq(sections.documentId, id), eq(sections.key, "sentencia"))).get()?.text ?? "";
    values = {
      documentId: id,
      court: j.court,
      judgmentNumber: j.judgmentNumber ?? "",
      decidedAt: j.decidedAt ?? "",
      matter: j.matter ?? "",
      iue: j.iue ?? "",
      cpp: j.cpp ?? "",
      judgmentType: j.judgmentType ?? "",
      summary: j.summary ?? "",
      judges: j.judges ?? "",
      sourceUrl: doc.sourceUrl ?? "",
      text: text.replace(/\n\n/g, "\n"),
    };
  }

  const isEdit = Boolean(values);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 font-mono text-xs">
        <span style={{ color: "var(--color-accent)", opacity: 0.4 }}>//</span>
        <Link
          href={isEdit ? `/doc/${values!.documentId}` : "/sentencias"}
          className="font-bold uppercase tracking-widest transition-colors hover:drop-shadow-[0_0_6px_rgba(var(--accent-c),0.5)]"
          style={{ color: "var(--color-accent)" }}
        >
          {isEdit ? "Sentencia" : "Sentencias"}
        </Link>
        <span className="text-ink-muted opacity-50">/</span>
        <span className="uppercase tracking-widest text-ink-muted">
          {isEdit ? "editar" : "nueva"}
        </span>
      </div>

      {/* Header HUD */}
      <div className="border-b border-line pb-4">
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs opacity-40" style={{ color: "var(--color-accent)" }}>//</span>
          <h1 className="font-mono text-lg font-bold uppercase tracking-widest" style={{ color: "var(--color-accent)" }}>
            {isEdit ? "Editar sentencia" : "Cargar sentencia"}
          </h1>
        </div>
        {!isEdit && (
          <p className="mt-2 font-mono text-xs text-ink-muted leading-relaxed">
            Traé los datos desde un enlace del Poder Judicial o pegá el texto desde el PDF.{" "}
            Queda solo en tu base local: podés anotarla, citarla y vincularla con artículos.
          </p>
        )}
      </div>

      <JudgmentForm values={values} />
    </div>
  );
}
