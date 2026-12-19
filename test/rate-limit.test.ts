import { beforeEach, describe, expect, it } from "vitest";
import { createLimiter, resetImportLimits, takeImportSlot } from "@/lib/rateLimit";

describe("createLimiter", () => {
  it("deja pasar hasta el límite y avisa cuánto esperar", () => {
    const l = createLimiter({ limit: 2, windowMs: 1000 });
    l.record("a", 0);
    expect(l.wait("a", 10)).toBe(0);
    l.record("a", 100);
    expect(l.wait("a", 200)).toBe(800);
    expect(l.wait("b", 200)).toBe(0);
  });

  it("libera el lugar cuando pasa la ventana", () => {
    const l = createLimiter({ limit: 1, windowMs: 1000 });
    l.record("a", 0);
    expect(l.wait("a", 999)).toBe(1);
    expect(l.wait("a", 1000)).toBe(0);
  });
});

describe("takeImportSlot", () => {
  beforeEach(resetImportLimits);

  it("corta a un visitante después de 20 en 10 minutos", () => {
    for (let i = 0; i < 20; i++) expect(takeImportSlot("1.1.1.1", i)).toBeNull();
    expect(takeImportSlot("1.1.1.1", 20)).toMatch(/Probá de nuevo en 10 minutos/);
    expect(takeImportSlot("2.2.2.2", 20)).toBeNull();
  });

  it("el tope general frena aunque cambie la dirección", () => {
    for (let i = 0; i < 60; i++) expect(takeImportSlot(`ip-${i}`, i)).toBeNull();
    expect(takeImportSlot("otra", 60)).toMatch(/Demasiadas importaciones/);
  });

  it("un intento rechazado no gasta turno", () => {
    for (let i = 0; i < 20; i++) takeImportSlot("a", 0);
    takeImportSlot("a", 1);
    expect(takeImportSlot("a", 10 * 60_000 + 1)).toBeNull();
  });
});
