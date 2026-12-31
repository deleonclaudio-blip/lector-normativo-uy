// Uso: npm run update-ipc   → baja del INE la serie mensual del IPC y actualiza src/lib/ipc.json
// El INE publica cada mes el índice del mes anterior. Después hay que volver a compilar la app.
import { writeFileSync } from "node:fs";
import path from "node:path";
import { parseIpcSheet, unzipEntry, validarIpc } from "../src/lib/ineXlsx";

const PAGINA = "https://www.gub.uy/instituto-nacional-estadistica/datos-y-estadisticas/estadisticas/series-historicas-ipc-base-octubre-2022100";
const PLANILLA =
  "https://www5.ine.gub.uy/documents/Estad%C3%ADsticasecon%C3%B3micas/SERIES%20Y%20OTROS/IPC/Base%20Octubre%202022=100/IPC%20gral%20y%20variaciones_base%202022.xlsx";

async function main() {
  const res = await fetch(PLANILLA, { headers: { "User-Agent": "lector-normativo-uy (uso personal)" }, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`El INE respondió ${res.status}.`);
  const zip = Buffer.from(await res.arrayBuffer());
  if (!unzipEntry(zip, "xl/sharedStrings.xml").includes("Base Octubre 2022 = 100")) throw new Error("La planilla del INE cambió de base: revisar antes de actualizar.");
  const serie = parseIpcSheet(unzipEntry(zip, "xl/worksheets/sheet1.xml"));
  validarIpc(serie);
  const datos = {
    fuente: "Instituto Nacional de Estadística (INE), Índice de Precios del Consumo, Total País, índice general",
    base: "octubre de 2022 = 100",
    pagina: PAGINA,
    planilla: PLANILLA,
    copiado: new Date().toLocaleDateString("sv-SE", { timeZone: "America/Montevideo" }),
    desde: serie[0].mes,
    indices: serie.map((s) => Number(s.indice.toPrecision(12))),
  };
  writeFileSync(path.resolve(import.meta.dirname, "../src/lib/ipc.json"), `${JSON.stringify(datos)}\n`);
  console.log(`IPC: ${serie.length} meses, de ${serie[0].mes} a ${serie.at(-1)!.mes} (${serie.at(-1)!.indice.toFixed(2)}).`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
