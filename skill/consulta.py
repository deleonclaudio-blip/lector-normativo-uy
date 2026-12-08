#!/usr/bin/env python3
"""Consulta del corpus de normativa penal uruguaya (copia de IMPO). Solo biblioteca estándar.

  python3 consulta.py normas
  python3 consulta.py articulo CPP 266          (también: "CPP 1980" 127, CP 310 bis, ley 19574 5, constitucion 72)
  python3 consulta.py buscar "prisión preventiva" [--norma CPP] [--limite 10]
  python3 consulta.py indice CPP [--nivel 2]
"""
import argparse
import os
import re
import sqlite3
import sys
import unicodedata

DB = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "corpus.db")
MESES = "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split()
NIVEL = {"parte": "Parte", "libro": "Libro", "titulo": "Título", "capitulo": "Capítulo", "seccion": "Sección", "subseccion": "Subsección"}


def fold(s):
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn").lower().strip()


def fecha(iso):
    if not iso:
        return "s/f"
    y, m, d = iso[:10].split("-")
    return f"{int(d)} de {MESES[int(m) - 1]} de {y}"


def num_ley(n):
    return re.sub(r"\B(?=(\d{3})+(?!\d))", ".", n) if n and re.fullmatch(r"\d{4,}", n) else (n or "")


def conectar():
    if not os.path.exists(DB):
        sys.exit(f"No encuentro el corpus en {DB}")
    db = sqlite3.connect(f"file:{DB}?mode=ro", uri=True)
    db.row_factory = sqlite3.Row
    return db


def norma(db, texto):
    """Sigla (CPP, CP, CPP 1980, CNA, CGP, Constitución), número de ley (19574, 19.574, ley 19.574) o parte del título."""
    t = fold(texto).replace(".", "")
    t = re.sub(r"^(ley|decreto[- ]ley)\s*(n[°º]?\s*)?", "", t).strip()
    t = re.sub(r"^cpp\s*(de\s*)?(19)?80$", "cpp 1980", t)
    for d in db.execute("select * from documents"):
        if d["short_title"] and fold(d["short_title"]) == t:
            return d
    if t in ("constitucion", "constitucion de la republica"):
        return db.execute("select * from documents where kind='constitucion'").fetchone()
    d = db.execute("select * from documents where number=?", (t,)).fetchone()
    if d:
        return d
    cands = [d for d in db.execute("select * from documents") if t and t in fold(d["title"])]
    if len(cands) == 1:
        return cands[0]
    lista = ", ".join(sorted({d["short_title"] or num_ley(d["number"]) for d in db.execute("select * from documents")}))
    sys.exit(f"No identifico la norma «{texto}». Usá una sigla o número: {lista}")


def etiqueta(d):
    if d["short_title"]:
        return d["short_title"]
    tipo = {"ley": "Ley", "decreto_ley": "Decreto-Ley", "decreto": "Decreto"}.get(d["kind"])
    return f"{tipo} {num_ley(d['number'])}" if tipo else d["title"]


def instrumento(d):
    # entre el 27/6/1973 y el 15/2/1985 no hubo leyes sino decretos-ley (también los que aprobaron códigos)
    p = d["promulgated_at"] or ""
    return "Decreto-Ley" if "1973-06-27" <= p < "1985-02-15" else "Ley"


def cita(d, art):
    k = d["kind"]
    if k == "constitucion":
        completa, corta = "Constitución de la República", "de la Constitución"
    elif k == "codigo":
        completa = re.sub(r"\s+\d{4}$", "", d["title"]) + (f" ({instrumento(d)} N° {num_ley(d['number'])})" if d["number"] else "")
        corta = f"del {d['short_title']}" if d["short_title"] else f"del {completa}"
    elif k == "ley":
        completa = f"Ley N° {num_ley(d['number'])}"
        corta = f"de la {completa}"
    elif k == "decreto_ley":
        completa = f"Decreto-Ley N° {num_ley(d['number'])}"
        corta = f"del {completa}"
    else:
        completa, corta = d["title"], f"de {d['title']}"
    return f"{completa}, art. {art}", f"art. {art} {corta}"


# Misma regla que la app (src/lib/vigencia.ts): «Derogado/s por:», «Numeral 3) derogado/s por:»,
# «Inciso final suprimido/s por:» cuentan; «Derogado anteriormente por:» es historia y no cuenta.
VIGENTE_NO = re.compile(r"^(?!.*anteriormente)(?:.*\s)?(?:derogad[oa]s?|suprimid[oa]s?)(?:/s)?\s+por:", re.I)


def vigencia(texto, notas):
    """("vigente" | "derogado" | "parcial", líneas de IMPO que lo dicen)."""
    lineas = [l.strip() for l in (notas or "").split("\n") if VIGENTE_NO.match(l)]
    if not lineas:
        return "vigente", []
    return ("parcial" if (texto or "").strip() else "derogado"), lineas


def url_articulo(d, numero):
    return f"{d['source_url']}/{numero.replace(' ', '_').upper()}" if d["source_url"] else ""


def ruta(db, sec):
    partes, pid = [], sec["parent_id"]
    while pid:
        p = db.execute("select * from sections where id=?", (pid,)).fetchone()
        if not p:
            break
        nombre = f"{NIVEL.get(p['level'], '')} {p['number'] or ''}".strip()
        partes.append(" – ".join(x for x in (nombre, p["heading"]) if x))
        pid = p["parent_id"]
    return " › ".join(reversed(partes))


def cmd_normas(db, a):
    for d in db.execute("select * from documents order by kind='constitucion' desc, kind='codigo' desc, promulgated_at"):
        n = db.execute("select count(*) from sections where doc_id=? and level='articulo'", (d["id"],)).fetchone()[0]
        print(f"{etiqueta(d):<20} {d['title'][:90]}  [{n} arts.; texto al {fecha(d['fetched_at'])}]")


def cmd_articulo(db, a):
    # "articulo ley 19.574 34", "articulo decreto-ley 14294 31": el número de la norma viene después
    if fold(a.norma) in ("ley", "decreto-ley", "decreto ley", "dl", "decreto") and len(a.numero) > 1:
        a.norma, a.numero = a.numero[0], a.numero[1:]
    # "articulo cpp 1980 127": la sigla tiene dos palabras
    elif len(a.numero) > 1 and fold(f"{a.norma} {a.numero[0]}") in {fold(r[0]) for r in db.execute("select short_title from documents where short_title is not null")}:
        a.norma, a.numero = f"{a.norma} {a.numero[0]}", a.numero[1:]
    elif len(a.numero) > 1 and fold(a.norma) == "cpp" and a.numero[0] in ("80", "de"):
        a.norma, a.numero = "cpp 1980", [x for x in a.numero[1:] if x not in ("1980",)]
    d = norma(db, a.norma)
    numero = " ".join(a.numero).lower().replace("-", " ").replace("art.", "").replace("artículo", "").strip()
    numero = re.sub(r"\s+", " ", numero)
    s = db.execute("select * from sections where doc_id=? and level='articulo' and lower(number)=?", (d["id"], numero)).fetchone()
    if not s:
        sys.exit(f"El artículo {numero} no está en {etiqueta(d)} (texto al {fecha(d['fetched_at'])}).")
    completa, corta = cita(d, s["number"])
    print(f"# {etiqueta(d)}, artículo {s['number']}" + (f" · {s['heading']}" if s["heading"] else ""))
    r = ruta(db, s)
    if r:
        print(f"Ubicación: {r}")
    estado, lineas = vigencia(s["text"], s["notes"])
    if estado == "derogado":
        print("VIGENCIA: derogado — " + " ".join(lineas))
    elif estado == "parcial":
        print("VIGENCIA: vigencia parcial (el texto que sigue es lo que queda) — " + " ".join(lineas))
    if s["missing"]:
        print("ATENCIÓN: este artículo ya no figuraba en IMPO en la última actualización.")
    print()
    print(s["text"] or "(Sin texto en la fuente: ver las notas de IMPO.)")
    if s["notes"]:
        print("\nNotas de IMPO:\n" + s["notes"])
    print(f"\nCita: {completa}  |  corta: {corta}")
    print(f"Fuente: {url_articulo(d, s['number'])} — texto según IMPO al {fecha(d['fetched_at'])} (copia local)")


def fts_query(texto):
    partes = []
    for m in re.finditer(r'"([^"]+)"|(\S+)', texto):
        if m.group(1):
            f = re.sub(r"[^\w\s]", " ", m.group(1)).strip()
            if f:
                partes.append(f'"{f}"')
        else:
            w = m.group(2)
            pref = w.endswith("*")
            w = re.sub(r"[^\w]", "", w)
            if w:
                partes.append(f'"{w}"' + ("*" if pref else ""))
    return " ".join(partes)


def cmd_buscar(db, a):
    q = fts_query(a.texto)
    if not q:
        sys.exit("Escribí al menos una palabra.")
    db.execute("create virtual table temp.fts using fts5(heading, text, notes, tokenize='unicode61 remove_diacritics 2')")
    db.execute("insert into temp.fts(rowid, heading, text, notes) select id, coalesce(heading,''), coalesce(text,''), coalesce(notes,'') from sections where level='articulo'")
    where, params = "fts match ?", [q]
    if a.norma:
        where += " and s.doc_id=?"
        params.append(norma(db, a.norma)["id"])
    total = db.execute(f"select count(*) from temp.fts join sections s on s.id=fts.rowid where {where}", params).fetchone()[0]
    rows = db.execute(
        f"""select s.*, snippet(fts, 1, '«', '»', '…', 30) as frag from temp.fts join sections s on s.id=fts.rowid
            where {where} order by bm25(fts, 5.0, 1.0, 0.3) limit ?""",
        params + [a.limite],
    ).fetchall()
    print(f"{total} artículos contienen todas las palabras" + (f" (muestro {len(rows)})" if total > len(rows) else "") + ".\n")
    for s in rows:
        d = db.execute("select * from documents where id=?", (s["doc_id"],)).fetchone()
        estado, _ = vigencia(s["text"], s["notes"])
        marca = {"derogado": " [derogado]", "parcial": " [vigencia parcial]"}.get(estado, "")
        print(f"- {etiqueta(d)} art. {s['number']}{marca}" + (f" · {s['heading']}" if s["heading"] else ""))
        frag = s["frag"].strip()
        if "«" not in frag:  # la coincidencia está en el epígrafe o en las notas: mostrar el comienzo del texto
            body = (s["text"] or "").replace("(*)", "").strip()
            frag = (body or f"[sin texto; nota de IMPO:] {s['notes'] or ''}").strip()[:200]
        print(f"  {' '.join(frag.split())}")
    if rows:
        print("\nLeé el artículo completo con: consulta.py articulo <norma> <número>")


def cmd_indice(db, a):
    d = norma(db, a.norma)
    secs = db.execute("select * from sections where doc_id=? order by position", (d["id"],)).fetchall()
    depth = {}
    first = {}
    for s in secs:
        depth[s["id"]] = depth.get(s["parent_id"], -1) + 1 if s["parent_id"] else 0
    cur = []
    for s in secs:
        if s["level"] == "articulo":
            for h in cur:
                first.setdefault(h, s["number"])
            cur = []
        else:
            cur.append(s["id"])
    print(f"# Índice: {d['title']} (texto al {fecha(d['fetched_at'])})")
    for s in secs:
        if s["level"] in ("articulo", "disposicion") or depth[s["id"]] >= a.nivel:
            continue
        nombre = f"{NIVEL.get(s['level'], '')} {s['number'] or ''}".strip()
        titulo = " – ".join(x for x in (nombre, s["heading"]) if x)
        print(f"{'  ' * depth[s['id']]}{titulo}" + (f"  (desde art. {first[s['id']]})" if s["id"] in first else ""))


def main():
    p = argparse.ArgumentParser(description="Corpus de normativa penal uruguaya (IMPO)")
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("normas")
    pa = sub.add_parser("articulo")
    pa.add_argument("norma")
    pa.add_argument("numero", nargs="+")
    pb = sub.add_parser("buscar")
    pb.add_argument("texto")
    pb.add_argument("--norma")
    pb.add_argument("--limite", type=int, default=10)
    pi = sub.add_parser("indice")
    pi.add_argument("norma")
    pi.add_argument("--nivel", type=int, default=3)
    a = p.parse_args()
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    db = conectar()
    {"normas": cmd_normas, "articulo": cmd_articulo, "buscar": cmd_buscar, "indice": cmd_indice}[a.cmd](db, a)


if __name__ == "__main__":
    main()
