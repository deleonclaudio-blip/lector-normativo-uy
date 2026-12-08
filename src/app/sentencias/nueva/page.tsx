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
      judges: j.judges ?? "",
      sourceUrl: doc.sourceUrl ?? "",
      text: text.replace(/\n\n/g, "\n"),
    };
  }
  return (
    <div className="mx-auto max-w-reading space-y-4">
      <p className="text-sm">
        <Link href={values ? `/doc/${values.documentId}` : "/sentencias"} className="text-accent underline">
          ← Volver
        </Link>
      </p>
      <h1 className="font-serif text-2xl font-semibold">{values ? "Editar sentencia" : "Cargar sentencia"}</h1>
      {!values && (
        <p className="text-sm text-ink-muted">
          Traé los datos desde un enlace del Poder Judicial o pegá el texto desde el PDF. Queda solo en tu base local: podés
          anotarla, citarla y vincularla con artículos.
        </p>
      )}
      <JudgmentForm values={values} />
    </div>
  );
}
