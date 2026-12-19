import type { DB } from "@/db/client";
import { and, like, ne } from "drizzle-orm";
import { documents } from "@/db/schema";

const IMPO = "https://www.impo.com.uy";

/** Ruta de IMPO de cada documento cargado → su id local. */
export function loadedDocumentPaths(db: DB): Map<string, string> {
  const map = new Map<string, string>();
  // solo las normas de IMPO: no recorrer las miles de sentencias
  const rows = db
    .select({ id: documents.id, url: documents.sourceUrl })
    .from(documents)
    .where(and(ne(documents.kind, "sentencia"), like(documents.sourceUrl, `${IMPO}/%`)))
    .all();
  for (const d of rows) {
    if (d.url?.startsWith(IMPO)) map.set(new URL(d.url).pathname, d.id);
  }
  return map;
}

export interface ResolvedLink {
  href: string;
  internal: boolean;
}

/** "/bases/codigo-proceso-penal-2017/19293-2014/81_BIS" → lector local si la norma está cargada; si no, IMPO. */
export function resolveImpoHref(href: string, loaded: Map<string, string>): ResolvedLink {
  const m = href.match(/^(\/bases\/[^/?#]+\/[^/?#]+)(?:\/([^/?#]+))?/);
  const docId = m ? loaded.get(m[1]) : undefined;
  if (m && docId) {
    const art = m[2] ? `#art-${m[2].toLowerCase().replace(/[^a-z0-9]+/g, "-")}` : "";
    return { href: `/doc/${docId}${art}`, internal: true };
  }
  return { href: IMPO + href, internal: false };
}
