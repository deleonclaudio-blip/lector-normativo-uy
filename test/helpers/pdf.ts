/** PDF mínimo para pruebas: renglones en Helvetica con su posición (x, y en puntos). Sin dependencias. */
export interface PdfLine {
  x: number;
  y: number;
  text: string;
}

// WinAnsi: las comillas tipográficas y la raya no están en latin1
const WIN: Record<string, string> = { "“": "\x93", "”": "\x94", "–": "\x96", "—": "\x97" };
const esc = (s: string) => s.replace(/[\\()]/g, (c) => "\\" + c).replace(/[“”–—]/g, (c) => WIN[c]);

export function makePdf(pages: PdfLine[][]): Uint8Array {
  const objs: string[] = [];
  const add = (body: string) => objs.push(body) ;
  add("<< /Type /Catalog /Pages 2 0 R >>");
  add(""); // páginas, se completa abajo
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const kids: number[] = [];
  for (const lines of pages) {
    const content = lines.map((l) => `BT /F1 11 Tf ${l.x} ${l.y} Td (${esc(l.text)}) Tj ET`).join("\n");
    add(`<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}\nendstream`);
    const contentId = objs.length;
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentId} 0 R >>`);
    kids.push(objs.length);
  }
  objs[1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] /Count ${kids.length} >>`;
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objs.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out, "latin1"));
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, "latin1");
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) out += `${String(o).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(out, "latin1"));
}

/** Página con sangría de párrafo: cada párrafo es una lista de renglones; el primero va corrido. */
export function paragraphsPage(paras: string[][], { left = 72, indent = 108, top = 780, leading = 14 } = {}): PdfLine[] {
  const out: PdfLine[] = [];
  let y = top;
  for (const p of paras) {
    p.forEach((text, i) => {
      out.push({ x: i === 0 ? indent : left, y, text });
      y -= leading;
    });
  }
  return out;
}
