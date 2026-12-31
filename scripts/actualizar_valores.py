#!/usr/bin/env python3
"""Actualiza src/data/valores.json desde las fuentes oficiales, sin intervención de nadie.

- UI: serie diaria del INE (planilla .xls). Guarda el valor de hoy y los próximos 40 días,
  así la app muestra la UI del día aunque la tarea corra una vez por semana.
- BPC: serie del INE (planilla .xlsx). Un valor con vigencia futura va a "proximos".
- UR: tabla de IMPO (impo.com.uy/valores), último mes publicado, con su decreto.
- Salario mínimo: no hay serie oficial descargable; solo pasa a vigente los "proximos" cuya fecha llegó.
- BPS («Valores actuales» y «Tasas»): actualiza el tope de los aportes jubilatorios; compara BPC, salario
  mínimo y UR con los de arriba, y avisa si cambian la BFC, el recargo por mora o las tasas jubilatorias
  (de esos dependen tablas y calculadoras que hay que revisar a mano; ver REFERENCIA_BPS).

Cada valor nuevo se controla contra el anterior (topes de variación y coincidencia de la serie).
Si un control o una fuente falla, ese valor queda como estaba, el problema se anota en valores-errores.txt,
la app muestra qué no se pudo confirmar ("sinConfirmar") y la tarea de GitHub termina en rojo (GitHub avisa por
correo). Lo que pasó los controles se guarda igual. Nada se pisa: lo que deja de regir queda guardado con su fecha.
Pruebas, sin red: python3 scripts/probar_valores.py

Uso: python3 scripts/actualizar_valores.py [ruta del json]
Para probar sin red: VALORES_UI_XLS, VALORES_BPC_XLSX, VALORES_UR_HTML, VALORES_BPS_HTML y VALORES_BPS_TASAS_HTML
con rutas a archivos locales.
"""
import copy
import datetime as dt
import gzip
import html
import json
import os
import re
import sys
import urllib.request
from zoneinfo import ZoneInfo

UI_URL = "https://www5.ine.gub.uy/documents/Estad%C3%ADsticasecon%C3%B3micas/SERIES%20Y%20OTROS/UI/Unidad%20Indexada.xls"
BPC_URL = "https://www5.ine.gub.uy/documents/Estad%C3%ADsticasecon%C3%B3micas/SERIES%20Y%20OTROS/BPC/BPC.xlsx"
UR_URL = "https://www.impo.com.uy/valores"
BPS_URL = "https://www.bps.gub.uy/bps/valores.jsp?contentid=5478"
BPS_FUENTE = "https://www.bps.gub.uy/5478/valores-actuales.html"
BPS_TASAS_URL = "https://www.bps.gub.uy/835/tasas.html"
# Valores del BPS que la app usa fijos en el código. Si la tarea avisa que cambiaron, hay que actualizar
# lo que se indica y después este número.
REFERENCIA_BPS = {
    "bfc": (1847.96, "UNIPERSONAL en src/lib/valores.ts (categorías en BFC)"),
    "mora": (0.80, "MORA_BPS en src/lib/valores.ts"),
    "personal": (15.0, "APORTES (jubilatorio) en src/lib/valores.ts"),
    "patronal": (7.5, "APORTES (jubilatorioPatronal) en src/lib/valores.ts"),
}
MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "setiembre", "octubre", "noviembre", "diciembre"]
DIAS_SERIE_UI = 40

errores: list[str] = []
cambios: list[str] = []


def bajar(url: str, local_env: str) -> bytes:
    local = os.environ.get(local_env)
    if local:
        with open(local, "rb") as f:
            return f.read()
    req = urllib.request.Request(url, headers={"User-Agent": "CADEF-valores/1.0"})
    with urllib.request.urlopen(req, timeout=60) as r:
        datos = r.read()
    # el BPS manda la página comprimida aunque no se le pida
    return gzip.decompress(datos) if datos[:2] == b"\x1f\x8b" else datos


def fmt(n: float, dec: int) -> str:
    s = f"{n:,.{dec}f}"
    return s.replace(",", "X").replace(".", ",").replace("X", ".")


def iso(d: dt.date) -> str:
    return d.isoformat()


# ---------- UI ----------
def leer_ui() -> dict[str, float]:
    import xlrd

    libro = xlrd.open_workbook(file_contents=bajar(UI_URL, "VALORES_UI_XLS"))
    hoja = libro.sheet_by_index(0)
    serie: dict[str, float] = {}
    for r in range(hoja.nrows):
        if hoja.cell_type(r, 0) != xlrd.XL_CELL_DATE or hoja.cell_type(r, 1) != xlrd.XL_CELL_NUMBER:
            continue
        f = xlrd.xldate_as_datetime(hoja.cell_value(r, 0), libro.datemode).date()
        serie[iso(f)] = round(hoja.cell_value(r, 1), 4)
    return serie


def actualizar_ui(v: dict, hoy: dt.date) -> None:
    try:
        serie = leer_ui()
    except Exception as e:  # noqa: BLE001
        return errores.append(f"UI: no pude bajar o abrir la planilla del INE ({e})")
    if len(serie) < 1000:
        return errores.append(f"UI: la planilla del INE trajo {len(serie)} filas; esperaba miles")
    ui = v["ui"]
    # la serie tiene que coincidir con todos los días que ya teníamos
    guardados = {**ui.get("serie", {}), ui["fecha"]: ui["valor"]}
    for f, valor in sorted(guardados.items()):
        if f not in serie or abs(serie[f] - valor) > 0.00005:
            return errores.append(f"UI: la serie del INE da {serie.get(f)} para el {f} y la app tenía {valor}; no cambio nada")
    hasta_hoy = [f for f in serie if f <= iso(hoy)]
    if not hasta_hoy:
        return errores.append("UI: la serie no llega a hoy")
    fecha = max(hasta_hoy)
    if (hoy - dt.date.fromisoformat(fecha)).days > 10:
        return errores.append(f"UI: el último valor del INE es del {fecha}; la planilla parece atrasada")
    nuevo = serie[fecha]
    # controles: dentro del rango, y paso diario chico en toda la ventana que se guarda
    if not 5 <= nuevo <= 15:
        return errores.append(f"UI: {nuevo} fuera de rango")
    # desde el primer día guardado: los días pasados no se pierden
    ventana = sorted(f for f in serie if min(guardados) <= f <= iso(hoy + dt.timedelta(days=DIAS_SERIE_UI)))
    for a, b in zip(ventana, ventana[1:]):
        if abs(serie[b] / serie[a] - 1) > 0.005:
            return errores.append(f"UI: salto raro en la serie entre {a} y {b}")
    if nuevo != ui["valor"]:
        cambios.append(f"UI {fmt(ui['valor'], 4)} → {fmt(nuevo, 4)} (INE {fecha})")
    ui.update(valor=nuevo, fecha=fecha, norma="INE, valor diario", fuente=UI_URL)
    ui["serie"] = {f: serie[f] for f in ventana if f != fecha}


# ---------- BPC ----------
def fecha_bpc(texto: str) -> dt.date | None:
    m = re.match(r"\s*1\s*°?\s*de\s+([a-záéíóú]+)\s*/\s*(\d{4})", str(texto), re.I)
    if not m:
        return None
    mes = m.group(1).lower().replace("septiembre", "setiembre")
    return dt.date(int(m.group(2)), MESES.index(mes) + 1, 1) if mes in MESES else None


def actualizar_bpc(v: dict, hoy: dt.date) -> None:
    import io

    import openpyxl

    try:
        hoja = openpyxl.load_workbook(io.BytesIO(bajar(BPC_URL, "VALORES_BPC_XLSX")), data_only=True).active
    except Exception as e:  # noqa: BLE001
        return errores.append(f"BPC: no pude bajar o abrir la planilla del INE ({e})")
    filas = []
    for fila in hoja.iter_rows(values_only=True):
        f = fecha_bpc(fila[0]) if fila and fila[0] else None
        if f and isinstance(fila[1], (int, float)):
            filas.append((f, int(round(fila[1]))))
    if len(filas) < 10:
        return errores.append(f"BPC: la planilla del INE trajo {len(filas)} filas")
    filas.sort()
    bpc = v["bpc"]
    # la serie tiene que tener el valor que ya teníamos
    actual = dict(filas).get(dt.date.fromisoformat(bpc["desde"]))
    if actual != bpc["valor"]:
        return errores.append(f"BPC: la serie del INE da {actual} desde {bpc['desde']} y la app tenía {bpc['valor']}; no cambio nada")
    for f, valor in filas:
        if iso(f) <= bpc["desde"] or any(p["desde"] == iso(f) for p in bpc.get("proximos", [])):
            continue
        if abs(valor / bpc["valor"] - 1) > 0.15 or not 4000 <= valor <= 20000:
            errores.append(f"BPC: {valor} desde {iso(f)} cambia demasiado respecto de {bpc['valor']}; no lo cargo")
            continue
        nuevo = {"valor": valor, "desde": iso(f), "norma": "Decreto anual del Poder Ejecutivo (serie oficial del INE)", "fuente": BPC_URL}
        bpc.setdefault("proximos", []).append(nuevo)
        cambios.append(f"BPC {fmt(valor, 0)} desde {f.strftime('%d/%m/%Y')} (INE)")


# ---------- UR ----------
def actualizar_ur(v: dict, hoy: dt.date) -> None:
    try:
        pagina = bajar(UR_URL, "VALORES_UR_HTML").decode("latin-1")
    except Exception as e:  # noqa: BLE001
        return errores.append(f"UR: no pude bajar la tabla de IMPO ({e})")
    meses_ur: dict[str, tuple[float, str]] = {}
    for tabla in re.findall(r"<table[^>]*>(.*?)</table>", pagina, re.S | re.I):
        anio = re.search(r"<caption>\s*A\S*O\s+(\d{4})", tabla, re.I)
        if not anio:
            continue
        for fila in re.findall(r"<tr[^>]*>(.*?)</tr>", tabla, re.S | re.I):
            celdas = [html.unescape(re.sub(r"<[^>]+>", " ", c)).strip() for c in re.findall(r"<td[^>]*>(.*?)</td>", fila, re.S | re.I)]
            if len(celdas) < 5:
                continue
            mes = celdas[0].strip().lower()
            m = re.search(r"([\d.]+,\d{2})", celdas[1])
            dec = re.search(r"(\d+)\s*/\s*(\d{3})", celdas[4])
            if mes in MESES and m and dec:
                meses_ur[f"{anio.group(1)}-{MESES.index(mes) + 1:02d}"] = (float(m.group(1).replace(".", "").replace(",", ".")), f"Decreto {dec.group(1)}/{dec.group(2)}")
    if not meses_ur:
        return errores.append("UR: no encontré valores en la tabla de IMPO (¿cambió el formato?)")
    ur = v["ur"]
    actual = meses_ur.get(ur["mes"])
    if not actual or abs(actual[0] - ur["valor"]) > 0.005:
        return errores.append(f"UR: IMPO da {actual and actual[0]} para {ur['mes']} y la app tenía {ur['valor']}; no cambio nada")
    # todos los meses nuevos, en orden: si se publicaron dos juntos, ninguno se saltea
    for mes in sorted(m for m in meses_ur if m > ur["mes"]):
        valor, norma = meses_ur[mes]
        meses = (int(mes[:4]) - int(ur["mes"][:4])) * 12 + int(mes[5:]) - int(ur["mes"][5:])
        if mes > iso(hoy)[:7] or abs(valor / ur["valor"] - 1) > 0.03 * meses or not 1500 <= valor <= 5000:
            return errores.append(f"UR: {valor} para {mes} no es razonable después de {ur['valor']} ({ur['mes']}); no lo cargo")
        cambios.append(f"UR {fmt(ur['valor'], 2)} → {fmt(valor, 2)} ({mes}, {norma})")
        archivar(ur)
        ur.update(valor=valor, mes=mes, norma=norma, fuente=UR_URL)


# ---------- BPS ----------
def numero_bps(texto: str) -> float | None:
    m = re.search(r"(\d[\d.]*(?:,\d+)?)", texto)
    return float(m.group(1).replace(".", "").replace(",", ".")) if m else None


def filas_bps(pagina: str) -> list[list[str]]:
    filas = []
    for tr in re.findall(r"(?is)<tr.*?</tr>", pagina):
        celdas = [re.sub(r"\s+", " ", html.unescape(re.sub(r"(?s)<[^>]+>", " ", c))).strip() for c in re.findall(r"(?is)<t[dh][^>]*>(.*?)</t[dh]>", tr)]
        if any(celdas):
            filas.append(celdas)
    return filas


def vigente_en(x: dict, dia: str) -> float | None:
    """El valor que la app usa ese día, con la misma regla que serieDe en src/lib/valores.ts: ninguno pasa del 31/12."""
    rigen = [p for p in [*x.get("anteriores", []), x, *x.get("proximos", [])] if p["desde"] <= dia]
    return rigen[-1]["valor"] if rigen and rigen[-1]["desde"][:4] == dia[:4] else None


def actualizar_bps(v: dict, hoy: dt.date) -> None:
    try:
        filas = filas_bps(bajar(BPS_URL, "VALORES_BPS_HTML").decode("utf-8", "replace"))
    except Exception as e:  # noqa: BLE001
        return errores.append(f"BPS: no pude bajar «Valores actuales» ({e})")
    cab = next((f for f in filas if f and f[0].lower().startswith("indicador")), None)
    if not cab or len(cab) < 2:
        return errores.append("BPS: no encontré la tabla de «Valores actuales» (¿cambió la página?)")
    # mes de cada columna: el BPS muestra el mes anterior y el actual, sin año
    columnas = []
    for nombre in cab[1:]:
        n = nombre.strip().lower().replace("septiembre", "setiembre")
        if n not in MESES:
            return errores.append(f"BPS: columna «{nombre}» que no es un mes")
        m = MESES.index(n) + 1
        columnas.append(f"{hoy.year - (1 if m > hoy.month else 0)}-{m:02d}")
    tabla = {f[0]: f[1:] for f in filas if f is not cab}

    def serie(patron: str) -> list[tuple[str, float]]:
        fila = next((vals for k, vals in tabla.items() if re.match(patron, k, re.I)), None)
        if fila is None:
            errores.append(f"BPS: falta la fila «{patron}» en «Valores actuales» (¿cambió la página?)")
            return []
        return [(mes, n) for mes, c in zip(columnas, fila) if (n := numero_bps(c)) is not None]

    # tope de los aportes jubilatorios: el que cambia lo carga la tarea
    tope = v["topeJub"]
    for mes, valor in serie(r"Topes Art.*16\.?713.*- *C\b"):
        # igual al que la app usa ese mes, o al del año pasado que el BPS todavía no cambió
        if valor in (vigente_en(tope, f"{mes}-01"), tope["valor"]):
            continue
        desde = f"{mes}-01"
        if desde <= tope["desde"]:
            errores.append(f"BPS: el tope de {mes} es {fmt(valor, 0)} y la app tiene {fmt(tope['valor'], 0)} desde {tope['desde']}; no cambio nada")
        elif abs(valor / tope["valor"] - 1) > 0.15 or not 150000 <= valor <= 800000:
            errores.append(f"BPS: tope {fmt(valor, 0)} en {mes} cambia demasiado respecto de {fmt(tope['valor'], 0)}; no lo cargo")
        else:
            cambios.append(f"Tope jubilatorio {fmt(tope['valor'], 0)} → {fmt(valor, 0)} (BPS, desde {mes})")
            archivar(tope)
            tope.update(valor=int(valor) if valor == int(valor) else valor, desde=desde, fuente=BPS_FUENTE)
        break

    # doble control de lo que llega del INE y de IMPO
    for clave, prefijo in (("bpc", "Base de Prestaciones y Contribuciones"), ("smn", "Salario m.nimo nacional")):
        for mes, valor in serie(prefijo):
            app = vigente_en(v[clave], f"{mes}-01")
            if app is None:
                if valor != v[clave]["valor"]:
                    errores.append(f"BPS: {clave.upper()} de {mes} es {fmt(valor, 0)} y la app todavía no tiene la de ese año; revisar")
            elif abs(valor - app) > 0.5:
                errores.append(f"BPS: {clave.upper()} de {mes} es {fmt(valor, 0)} y la app tiene {fmt(app, 0)}; revisar")
    for mes, valor in serie("Unidad Reajustable"):
        if mes == v["ur"]["mes"] and abs(valor - v["ur"]["valor"]) > 0.005:
            errores.append(f"BPS: la UR de {mes} es {fmt(valor, 2)} y la app tiene {fmt(v['ur']['valor'], 2)}; revisar")

    # valores fijos en el código: solo se avisa
    def comparar(clave: str, valor: float, donde: str) -> None:
        ref, que = REFERENCIA_BPS[clave]
        if abs(valor - ref) > 0.0001:
            errores.append(f"BPS: {donde} pasó de {fmt(ref, 2)} a {fmt(valor, 2)}; hay que actualizar {que}")

    for mes, valor in serie("Base Ficta de Contribuci")[-1:]:
        comparar("bfc", valor, f"la BFC ({mes})")
    for mes, valor in serie("Recargo por mora")[-1:]:
        comparar("mora", valor, f"el recargo por mora mensual ({mes})")

    try:
        tasas = filas_bps(bajar(BPS_TASAS_URL, "VALORES_BPS_TASAS_HTML").decode("utf-8", "replace"))
    except Exception as e:  # noqa: BLE001
        return errores.append(f"BPS: no pude bajar «Tasas» ({e})")
    fila = next((f for f in tasas if f and f[0].lower().startswith("aporte jubilatorio") and len(f) >= 3), None)
    if not fila or numero_bps(fila[1]) is None or numero_bps(fila[2]) is None:
        return errores.append("BPS: no encontré la fila «Aporte jubilatorio» en «Tasas» (¿cambió la página?)")
    comparar("personal", numero_bps(fila[1]), "la tasa jubilatoria personal")
    comparar("patronal", numero_bps(fila[2]), "la tasa jubilatoria patronal")


# ---------- vigencias ----------
def archivar(x: dict) -> None:
    """El valor que deja de regir pasa a "anteriores": la app calcula también para fechas pasadas."""
    x.setdefault("anteriores", []).append({k: x[k] for k in ("valor", "desde", "mes", "norma", "fuente") if k in x})


def promover(v: dict, hoy: dt.date) -> None:
    for clave in ("bpc", "smn"):
        x = v[clave]
        prox = sorted(x.get("proximos", []), key=lambda p: p["desde"])
        while prox and prox[0]["desde"] <= iso(hoy):
            p = prox.pop(0)
            cambios.append(f"{clave.upper()} pasa a {fmt(p['valor'], 0)} (rige desde {p['desde']})")
            archivar(x)
            for k in ("valor", "desde", "norma", "fuente"):
                x[k] = p[k]
        if prox:
            x["proximos"] = prox
        else:
            x.pop("proximos", None)


def main() -> int:
    ruta = sys.argv[1] if len(sys.argv) > 1 else "src/data/valores.json"
    hoy = dt.datetime.now(ZoneInfo("America/Montevideo")).date()
    if os.environ.get("VALORES_HOY"):
        hoy = dt.date.fromisoformat(os.environ["VALORES_HOY"])
    with open(ruta, encoding="utf-8") as f:
        v = json.load(f)
    # primero lo que ya estaba fijado: el control del BPS compara contra lo que rige hoy
    promover(v, hoy)
    for nombre, paso in (("UI", actualizar_ui), ("BPC", actualizar_bpc), ("UR", actualizar_ur), ("BPS", actualizar_bps)):
        antes, n = copy.deepcopy(v), len(cambios)
        try:
            paso(v, hoy)
        except Exception as e:  # noqa: BLE001 — una fuente rota no frena a las demás ni deja un valor a medias
            v.clear()
            v.update(antes)
            del cambios[n:]
            errores.append(f"{nombre}: la página o planilla no tiene la forma esperada ({type(e).__name__}: {e})")
    promover(v, hoy)  # y lo nuevo que ya rige
    v["revisado"] = iso(hoy)
    v.pop("sinConfirmar", None)
    if errores:
        v["sinConfirmar"] = list(dict.fromkeys(e.split(":")[0] for e in errores))
    with open(ruta, "w", encoding="utf-8") as f:
        json.dump(v, f, ensure_ascii=False, indent=2)
        f.write("\n")
    with open("valores-cambios.txt", "w", encoding="utf-8") as f:
        f.write("\n".join(cambios) + ("\n" if cambios else ""))
    with open("valores-errores.txt", "w", encoding="utf-8") as f:
        f.write("\n".join(errores) + ("\n" if errores else ""))
    print("Cambios:", *(cambios or ["ninguno"]), sep="\n  ")
    if errores:
        print("PROBLEMAS:", *errores, sep="\n  ", file=sys.stderr)
    return 1 if errores else 0


if __name__ == "__main__":
    sys.exit(main())
