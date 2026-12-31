import type Database from "better-sqlite3";
import { dudosos, enmascararCedulas, type TipoCedula } from "./cedulas";

type Sqlite = Database.Database;
interface Cambio {
  tabla: "sections" | "section_history" | "judgments";
  columna: "text" | "summary";
  rowid: number;
  documentId: string;
  texto: string;
  tipos: TipoCedula[];
}
export interface Plan {
  cambios: Cambio[];
  /** otras columnas con números que coinciden: se informan, no se modifican (notas propias, normas, títulos…) */
  soloContar: Record<string, { filas: number; numeros: number }>;
  revisar: { documentId: string; otroFormatoValido: number; formatoInvalido: number; referenciaSinTapar: number }[];
}

const comillas = (s: string) => `"${s.replaceAll('"', '""')}"`;

/** Qué cambiaría en las sentencias. No escribe. Recorre todas las columnas de texto de todas las tablas. */
export function planCedulas(c: Sqlite): Plan {
  const plan: Plan = { cambios: [], soloContar: {}, revisar: [] };
  const sentencias = new Set(c.prepare("select id from documents where kind = 'sentencia'").pluck().all() as string[]);
  const tablas = c.prepare("select name from sqlite_master where type = 'table' and name not like 'sqlite_%' and name not like '%_fts%' and name not like '\\_\\_%' escape '\\'").pluck().all() as string[];
  tablas.sort((a, b) => Number(b === "sections") - Number(a === "sections") || a.localeCompare(b));
  for (const tabla of tablas) {
    const columnas = (c.pragma(`table_info(${comillas(tabla)})`) as { name: string; type: string }[]).filter((x) => /text/i.test(x.type)).map((x) => x.name);
    const doc = columnas.includes("document_id") ? "document_id" : "null";
    for (const col of columnas.filter((x) => x !== "id" && !x.endsWith("_id"))) {
      const filas = c.prepare(`select rowid as rowid, ${doc} as documentId, ${comillas(col)} as texto from ${comillas(tabla)} where ${comillas(col)} glob '*[0-9]*'`);
      for (const f of filas.iterate() as Iterable<{ rowid: number; documentId: string | null; texto: string }>) {
        const { texto, tipos } = enmascararCedulas(f.texto);
        const deSentencia = ((tabla === "sections" || tabla === "section_history") && col === "text") || (tabla === "judgments" && col === "summary");
        const corregible = deSentencia && f.documentId !== null && sentencias.has(f.documentId);
        if (corregible && tabla === "sections") {
          const d = dudosos(texto);
          if (d.otroFormatoValido || d.formatoInvalido || d.referenciaSinTapar) plan.revisar.push({ documentId: f.documentId!, ...d });
        }
        if (!tipos.length) continue;
        if (corregible) plan.cambios.push({ tabla: tabla as Cambio["tabla"], columna: col as Cambio["columna"], rowid: f.rowid, documentId: f.documentId!, texto, tipos });
        else {
          const r = (plan.soloContar[`${tabla}.${col}`] ??= { filas: 0, numeros: 0 });
          r.filas++;
          r.numeros += tipos.length;
        }
      }
    }
  }
  return plan;
}

/** Corrige texto, historial y resumen de las sentencias y rehace el índice, en una sola transacción: si algo falla, no cambia nada. */
export function aplicarCedulas(c: Sqlite, controlar: (plan: Plan) => void = () => {}): Plan {
  return c
    .transaction(() => {
      const plan = planCedulas(c);
      controlar(plan);
      for (const x of plan.cambios) c.prepare(`update ${x.tabla} set ${x.columna} = ? where rowid = ?`).run(x.texto, x.rowid);
      if (plan.cambios.length) c.exec("insert into sections_fts(sections_fts) values ('rebuild')");
      const quedan = planCedulas(c).cambios.length;
      if (quedan) throw new Error(`Quedaron ${quedan} textos sin corregir: no se guardó ningún cambio.`);
      return plan;
    })
    .immediate();
}
