import { describe, expect, it } from "vitest";
import { detectCitations, targetKey } from "@/lib/citations";

// Formas reales de sentencias de la BJN que el detector no veía (medición del 23/12/2026, 60 sentencias).
const found = (text: string) => detectCitations("Según el art. 2 del CPP. " + text).slice(1).map((c) => `${targetKey(c.target)} [${c.articles.join(",")}]`);

describe("formas de citar en las sentencias", () => {
  it.each([
    ["art. 336 del C. Penal", "c:CP [336]"],
    ["artículo 46 numeral 11 CPU", "c:CP [46]"],
    ["artículos 81 Bis CPP", "c:CPP [81 bis]"],
    ["arts. 125, 126, 252 y cc. CPP", "c:CPP [125,126,252]"],
    ["arts. 174, 251 ss. y cc. CPP", "c:CPP [174,251]"],
    ["arts. 366 y ss del NCPP", "c:CPP [366]"],
    ["art. 46 Nº 13 C. Penal", "c:CP [46]"],
    ["art. 48 nal 1 C. Penal", "c:CP [48]"],
    ["art. 239 No. 1 de la Constitución de la República", "c:Constitución [239]"],
    ["artículo 270 inciso 1o. del Código General del Proceso", "c:CGP [270]"],
    ["artículo 270 inciso segundo del Código del Proceso Penal", "c:CPP [270]"],
    ["art. 1o. de la Ley No. 18.831", "l:18831 [1]"],
    ["art. 1º de la Ley N.º 18.831", "l:18831 [1]"],
    ["artículo 141 inciso 2o, ley 17.296", "l:17296 [141]"],
    ["art. 25 del Decreto- Ley No. 14.071", "l:14071 [25]"],
    ["artículo 358, 359, 361 y en particular el 365 del Código del Proceso Penal", "c:CPP [358,359,361,365]"],
    ["artículos 245 y 270 (incisos primero a tercero) del Código del Proceso Penal", "c:CPP [245,270]"],
    ["artículo 255 del Código de Procedimiento Penal", "c:CPP [255]"],
    ["art. 255 eiusdem", "c:CPP [255]"],
    ["artículo 227, literal A, del mismo cuerpo normativo", "c:CPP [227]"],
    ["arts. 5 o 6 del CP", "c:CP [5,6]"],
  ])("%s", (text, want) => {
    expect(found(text)).toEqual([want]);
  });

  it("no toma códigos extranjeros", () => {
    for (const t of ["el estado de emoción violenta (artículo 81 C. Penal de la Nación)", "art. 80 del Código Penal argentino", "art. 138 del Código Penal de España"])
      expect(found(t), t).toEqual([]);
  });
});
