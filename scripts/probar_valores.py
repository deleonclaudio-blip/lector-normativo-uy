#!/usr/bin/env python3
"""Pruebas de actualizar_valores.py sin red, con fuentes inventadas. No toca src/data/valores.json.
Uso: python3 scripts/probar_valores.py   (necesita openpyxl)"""
import datetime as dt
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))
import actualizar_valores as a  # noqa: E402

F = "https://www.impo.com.uy/x"
BASE = {
    "revisado": "2026-12-28",
    "bpc": {"valor": 6864, "desde": "2026-01-01", "norma": "D", "fuente": F},
    "smn": {"valor": 25383, "desde": "2026-07-01", "norma": "D", "fuente": F, "proximos": [{"valor": 26300, "desde": "2027-01-01", "norma": "E", "fuente": F}, {"valor": 27150, "desde": "2027-07-01", "norma": "E", "fuente": F}]},
    "ui": {"valor": 6.7441, "fecha": "2026-12-28", "norma": "INE", "fuente": F, "serie": {"2026-12-29": 6.7447, "2026-12-30": 6.7454}},
    "ur": {"valor": 1948.97, "mes": "2026-11", "norma": "Decreto 299/026", "fuente": F},
    "topeJub": {"valor": 288836, "desde": "2026-01-01", "norma": "L", "fuente": F},
}


def serie_ui() -> dict:
    s, dia = {}, dt.date(2023, 1, 1)
    while dia <= dt.date(2027, 2, 5):
        s[dia.isoformat()] = round(6.7441 + 0.00065 * (dia - dt.date(2026, 12, 28)).days, 4)
        dia += dt.timedelta(days=1)
    return {**s, "2026-12-28": 6.7441, "2026-12-29": 6.7447, "2026-12-30": 6.7454}


class Valores(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.addCleanup(self.dir.cleanup)
        self.d = Path(self.dir.name)
        self.ui, self.bpc = serie_ui(), {2026: 6864}
        self.ur = {2026: {"noviembre": ("1.948,97", "299/026")}}
        self.bps = {"cols": ("Diciembre", "Enero"), "BPC": ("6.864,00", "6.864,00"), "SMN": ("25.383,00", "26.300,00"), "tope": ("288.836", "288.836"), "bfc": "1.847,96"}
        self.rotas: set[str] = set()

    def bajar(self, url, env):
        if env in self.rotas:
            raise OSError("sin conexión")
        if env == "VALORES_UR_HTML":
            return "".join(f"<table><caption>AÑO {y}</caption>" + "".join(f"<tr><td>{m}</td><td>$ {n}</td><td></td><td></td><td>{d}</td></tr>" for m, (n, d) in ms.items()) + "</table>" for y, ms in sorted(self.ur.items(), reverse=True)).encode("latin-1")
        if env == "VALORES_BPS_TASAS_HTML":
            return b"<tr><td>Aporte jubilatorio</td><td>15%</td><td>7,5%</td></tr>"
        if env == "VALORES_BPS_HTML":
            b = self.bps
            filas = [("Indicador", *b["cols"]), ("Base de Prestaciones y Contribuciones", *b["BPC"]), ("Salario mínimo nacional", *b["SMN"]), ("Topes Art. 7 Ley 16.713 - C", *b["tope"]),
                     ("Unidad Reajustable", "", ""), ("Base Ficta de Contribución", b["bfc"], b["bfc"]), ("Recargo por mora", "0,80%", "0,80%")]
            return "".join("<tr>" + "".join(f"<td>{c}</td>" for c in f) + "</tr>" for f in filas).encode()
        import io

        import openpyxl

        libro = openpyxl.Workbook()
        for y in range(2010, 2026):
            libro.active.append([f"1° de enero/{y}", 2000 + 300 * (y - 2010)])
        for y, n in self.bpc.items():
            libro.active.append([f"1° de enero/{y}", n])
        s = io.BytesIO()
        libro.save(s)
        return s.getvalue()

    def leer_ui(self):
        if "VALORES_UI_XLS" in self.rotas:
            raise OSError("sin conexión")
        return self.ui

    def correr(self, hoy, v=None):
        a.errores.clear()
        a.cambios.clear()
        ruta = self.d / "v.json"
        ruta.write_text(json.dumps(v or BASE), encoding="utf-8")
        antes = os.getcwd()
        os.chdir(self.d)
        try:
            with mock.patch.object(a, "bajar", self.bajar), mock.patch.object(a, "leer_ui", self.leer_ui), mock.patch.dict(os.environ, VALORES_HOY=hoy), mock.patch.object(sys, "argv", ["x", str(ruta)]), mock.patch("builtins.print"):
                codigo = a.main()
        finally:
            os.chdir(antes)
        return codigo, json.loads(ruta.read_text(encoding="utf-8"))

    def test_4_de_enero_sin_bpc_2027(self):
        codigo, v = self.correr("2027-01-04")
        self.assertEqual((codigo, a.errores), (0, []))
        self.assertEqual(v["bpc"], BASE["bpc"])  # queda la de 2026, que la app no usa en 2027
        self.assertIsNone(a.vigente_en(v["bpc"], "2027-01-04"))
        self.assertEqual((v["smn"]["valor"], v["smn"]["desde"]), (26300, "2027-01-01"))
        self.assertEqual([x["valor"] for x in v["smn"]["anteriores"]], [25383])
        self.assertEqual([x["valor"] for x in v["smn"]["proximos"]], [27150])

    def test_semanas_seguidas_no_dan_falsas_alarmas_ni_pierden_nada(self):
        enero = dict(self.bps)
        self.bps.update(cols=("Noviembre", "Diciembre"), SMN=("25.383,00", "25.383,00"))
        codigo, v = self.correr("2026-12-31")
        self.assertEqual((codigo, a.errores), (0, []))
        self.bps = enero
        for hoy in ("2027-01-04", "2027-01-11"):
            codigo, v = self.correr(hoy, v)
            self.assertEqual((codigo, a.errores), (0, []), hoy)
        self.bpc[2027] = 7200
        self.ur[2027] = {"enero": ("1.960,00", "9/027")}
        self.ur[2026]["diciembre"] = ("1.955,00", "3/027")
        self.bps.update(BPC=("6.864,00", "7.200,00"), tope=("288.836", "302.000"))
        for hoy in ("2027-01-25", "2027-01-31"):
            codigo, v = self.correr(hoy, v)
            self.assertEqual((codigo, a.errores), (0, []), hoy)
        self.assertEqual((v["bpc"]["valor"], v["bpc"]["desde"], v["bpc"]["anteriores"][0]["valor"]), (7200, "2027-01-01", 6864))
        self.assertEqual((v["topeJub"]["valor"], v["topeJub"]["desde"], v["topeJub"]["anteriores"][0]["valor"]), (302000, "2027-01-01", 288836))
        self.assertEqual((v["ur"]["mes"], [(x["mes"], x["valor"]) for x in v["ur"]["anteriores"]]), ("2027-01", [("2026-11", 1948.97), ("2026-12", 1955.0)]))
        dias = {**v["ui"]["serie"], v["ui"]["fecha"]: v["ui"]["valor"]}
        self.assertEqual([dias[d] for d in ("2026-12-28", "2026-12-29", "2026-12-30")], [6.7441, 6.7447, 6.7454])
        self.assertEqual(len(dias), 4 + 31 + 5)  # del 28/12 al 5/2, sin huecos
        self.assertEqual([a.vigente_en(v["bpc"], d) for d in ("2026-12-31", "2027-01-01")], [6864, 7200])
        self.assertEqual([a.vigente_en(v["smn"], d) for d in ("2026-12-31", "2027-01-01")], [25383, 26300])

    def test_si_falla_una_fuente_queda_el_anterior_con_aviso_y_lo_demas_sigue(self):
        self.ur[2026]["diciembre"] = ("1.955,00", "3/027")
        for env, clave, nombre in (("VALORES_UI_XLS", "ui", "UI"), ("VALORES_BPC_XLSX", "bpc", "BPC"), ("VALORES_UR_HTML", "ur", "UR"), ("VALORES_BPS_HTML", "topeJub", "BPS"), ("VALORES_BPS_TASAS_HTML", "topeJub", "BPS")):
            with self.subTest(env):
                self.rotas = {env}
                codigo, v = self.correr("2027-01-04")
                self.assertEqual((codigo, v["sinConfirmar"], v[clave]), (1, [nombre], BASE[clave]))
                self.assertEqual(v["smn"]["valor"], 26300)
                if clave != "ur":
                    self.assertEqual(v["ur"]["mes"], "2026-12")
        self.rotas = set()
        codigo, v = self.correr("2027-01-04", v)
        self.assertEqual((codigo, "sinConfirmar" in v), (0, False))  # al volver la fuente se va el aviso

    def test_una_pagina_con_forma_rara_no_frena_a_las_demas(self):
        self.ur[2026]["diciembre"] = ("1.955,00", "3/027")
        with mock.patch.object(a, "actualizar_bpc", side_effect=ValueError("x")):
            codigo, v = self.correr("2027-01-04")
        self.assertEqual((codigo, v["sinConfirmar"], v["bpc"], v["ur"]["mes"]), (1, ["BPC"], BASE["bpc"], "2026-12"))

    def test_valores_raros_no_entran(self):
        self.bpc[2027] = 9000
        self.ur[2026]["diciembre"] = ("2.955,00", "3/027")
        self.ui["2026-12-29"] = 6.9
        self.bps["tope"] = ("288.836", "400.000")
        codigo, v = self.correr("2027-01-04")
        self.assertEqual(codigo, 1)
        self.assertEqual({k: v[k] for k in ("bpc", "ur", "ui", "topeJub")}, {k: BASE[k] for k in ("bpc", "ur", "ui", "topeJub")})
        self.assertEqual(v["sinConfirmar"], ["UI", "BPC", "UR", "BPS"])

    def test_el_bps_ya_tiene_la_bpc_nueva_y_el_ine_no(self):
        self.bps["BPC"] = ("6.864,00", "7.200,00")
        codigo, v = self.correr("2027-01-11")
        self.assertEqual((codigo, v["bpc"], v["sinConfirmar"]), (1, BASE["bpc"], ["BPS"]))


if __name__ == "__main__":
    unittest.main()
