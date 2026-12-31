// Lee la planilla «IPC gral y variaciones» del INE. Solo la usan scripts/update-ipc.ts y las pruebas.
import { inflateRawSync } from "node:zlib";

/** Contenido de un archivo dentro de un .xlsx (que es un ZIP), por el directorio central. */
export function unzipEntry(zip: Buffer, name: string): string {
  const end = zip.lastIndexOf(Buffer.from("PK\x05\x06", "latin1"));
  if (end < 0) throw new Error("El archivo del INE no es un .xlsx.");
  let p = zip.readUInt32LE(end + 16);
  for (let i = zip.readUInt16LE(end + 10); i > 0; i--) {
    const nameLen = zip.readUInt16LE(p + 28);
    if (zip.toString("utf8", p + 46, p + 46 + nameLen) === name) {
      const local = zip.readUInt32LE(p + 42);
      const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
      const data = zip.subarray(start, start + zip.readUInt32LE(p + 20));
      return (zip.readUInt16LE(p + 10) === 0 ? data : inflateRawSync(data)).toString("utf8");
    }
    p += 46 + nameLen + zip.readUInt16LE(p + 30) + zip.readUInt16LE(p + 32);
  }
  throw new Error(`Falta ${name} en la planilla del INE: puede haber cambiado de formato.`);
}

/** Meses («AAAA-MM») e índices de la hoja: columna A, la fecha; columna B, el índice general. */
export function parseIpcSheet(xml: string): { mes: string; indice: number }[] {
  const out: { mes: string; indice: number }[] = [];
  for (const [, row] of xml.matchAll(/<row [^>]*>([\s\S]*?)<\/row>/g)) {
    // `[^>/]`: una celda vacía se cierra sola (<c r="B12"/>) y no debe tomar el valor de la siguiente
    const cell = (col: string) => {
      const m = row.match(new RegExp(`<c r="${col}\\d+"([^>/]*)>(?:(?!</c>)[\\s\\S])*?<v>([^<]*)</v>`));
      return m && !/t="s"/.test(m[1]) ? Number(m[2]) : NaN;
    };
    const fecha = cell("A");
    const indice = cell("B");
    if (!(fecha > 0) || !(indice > 0)) continue; // títulos, renglones vacíos y la fuente al pie
    out.push({ mes: new Date(Date.UTC(1899, 11, 30) + fecha * 86400000).toISOString().slice(0, 7), indice });
  }
  return out;
}

/** Frena si la serie no es la esperada: meses salteados, repetidos o una variación conocida que no da. */
export function validarIpc(serie: { mes: string; indice: number }[]) {
  if (serie[0]?.mes !== "1937-07") throw new Error("La serie del INE no empieza en julio de 1937.");
  serie.forEach(({ mes }, i) => {
    const esperado = new Date(Date.UTC(1937, 6 + i, 1)).toISOString().slice(0, 7);
    if (mes !== esperado) throw new Error(`En la serie del INE se esperaba ${esperado} y está ${mes}.`);
  });
  const de = (m: string) => serie.find((s) => s.mes === m)?.indice ?? NaN;
  const control = ((de("2024-12") / de("2023-12") - 1) * 100).toFixed(2);
  if (control !== "5.49") throw new Error(`Control: diciembre de 2023 a diciembre de 2024 da ${control}% y tiene que dar 5.49%.`);
}
