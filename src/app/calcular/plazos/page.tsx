import type { Metadata } from "next";
import { after } from "next/server";
import { getDb } from "@/db/client";
import { listDeclaraciones } from "@/lib/declaraciones";
import { estadoPortal, revisadoTexto, revisarSiHaceFalta } from "@/lib/revision";
import { Calculadora } from "./Calculadora";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Plazos procesales" };

export default function PlazosPage() {
  const db = getDb();
  // después de responder: el cálculo no espera al portal
  after(() => revisarSiHaceFalta(db).catch((err) => console.error("Revisión del portal:", err)));
  const revision = estadoPortal(db).map((e) => ({ texto: revisadoTexto(e), problema: e.problema }));
  return <Calculadora declaraciones={listDeclaraciones(db).filter((d) => d.estado !== "descartado")} revision={revision} />;
}
