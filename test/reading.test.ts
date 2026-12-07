import { describe, expect, it } from "vitest";
import { forgetPosition, getPosition, hrefOf, listPositions, popTrail, pushTrail, readTrail, savePosition, settleTrail } from "@/lib/reading";

function memory() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    key: (i: number) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
  };
}
const spot = (documentId: string, anchor: string, at = 1) => ({ documentId, anchor, label: `${documentId}, ${anchor}`, at });

describe("posición de lectura", () => {
  it("guarda una por documento, la más reciente primero, con tope", () => {
    const s = memory();
    savePosition(s, spot("cpp", "art-10", 1));
    savePosition(s, spot("cp", "art-310", 2));
    savePosition(s, spot("cpp", "art-266", 3));
    expect(getPosition(s, "cpp")?.anchor).toBe("art-266");
    expect(listPositions(s).map((p) => p.documentId)).toEqual(["cpp", "cp"]);
    for (let i = 0; i < 60; i++) savePosition(s, spot(`d${i}`, "art-1", 10 + i));
    expect(listPositions(s)).toHaveLength(50);
    expect(getPosition(s, "cp")).toBeNull(); // la más vieja se fue
    forgetPosition(s, "d59");
    expect(getPosition(s, "d59")).toBeNull();
    s.setItem("lector:posicion:roto", "{no es json");
    expect(listPositions(s).every((p) => p.documentId !== "roto")).toBe(true);
    expect(hrefOf(spot("cpp", "art-266"))).toBe("/doc/cpp#art-266");
  });
});

describe("volver tras seguir un enlace", () => {
  it("apila, no repite, y se acomoda al volver con Atrás", () => {
    const s = memory();
    pushTrail(s, spot("cpp", "art-266"));
    pushTrail(s, spot("cpp", "art-266")); // doble clic
    pushTrail(s, spot("cp", "art-310"));
    expect(readTrail(s)).toHaveLength(2);
    // abrió la Ley X desde el CP: arriba queda el CP
    expect(settleTrail(s, "ley")?.documentId).toBe("cp");
    // Atrás del navegador hasta el CP: se saca el CP, queda el CPP
    expect(settleTrail(s, "cp")?.documentId).toBe("cpp");
    expect(popTrail(s)?.anchor).toBe("art-266");
    expect(popTrail(s)).toBeNull();
    expect(s.length).toBe(0);
  });
});
