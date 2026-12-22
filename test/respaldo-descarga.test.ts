import { mkdtempSync, existsSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import Database from "better-sqlite3";
import { describe, expect, it } from "vitest";
import { openDb } from "@/db/client";
import { migrateDb } from "@/db/migrate";
import { saveJudgment } from "@/lib/judgments";
import { BackupBusy, backupDownload, readDownloadRecord } from "@/lib/download";

describe("respaldo para descargar", () => {
  it("baja una copia completa y comprimida, borra la temporal y anota la fecha", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "cadef-test-"));
    const tmp = mkdtempSync(path.join(tmpdir(), "cadef-tmp-"));
    const db = openDb(path.join(dir, "lector.db"));
    migrateDb(db);
    saveJudgment(db, { court: "SCJ", judgmentNumber: "1/2024", decidedAt: "2024-01-01", text: "Texto." });
    const { stream, name } = await backupDownload(db, tmp);
    expect(name).toMatch(/^cadef-respaldo-\d{4}-\d{2}-\d{2}\.db\.gz$/);
    // mientras se arma o se manda, no se arma otra
    await expect(backupDownload(db, tmp)).rejects.toBeInstanceOf(BackupBusy);
    const gz = Buffer.from(await new Response(stream).arrayBuffer());
    await new Promise((r) => setTimeout(r, 50));
    const out = path.join(dir, "restaurado.db");
    writeFileSync(out, gunzipSync(gz));
    const copy = new Database(out, { readonly: true });
    expect(copy.pragma("integrity_check", { simple: true })).toBe("ok");
    expect(copy.prepare("select count(*) from judgments").pluck().get()).toBe(1);
    copy.close();
    expect(readdirSync(tmp)).toEqual([]);
    expect(readDownloadRecord(db).lastAt).toBeGreaterThan(0);
    expect(existsSync(path.join(dir, "respaldo-descargado.json"))).toBe(true);
  });
});
