---
name: normativa-penal-uy
description: "Corpus local de normativa penal y procesal uruguaya copiado de IMPO ({{NORMAS}} normas: Constitución, CP, CPP 2017 y CPP 1980, CGP, CNA, LUC y leyes penales, procesales y de ejecución), con búsqueda de texto completo. Usar para leer el texto exacto de un artículo con sus notas de redacción, buscar qué normas tratan un tema, ver el índice de un código o armar la cita formal. Texto al {{CORTE}}."
---

# Normativa penal uruguaya — corpus local

Copia del texto de IMPO al **{{CORTE}}**, consultable sin internet con un script de Python
(solo biblioteca estándar). Necesita la ejecución de código habilitada.

## Cómo consultar

Usar siempre el script; no leer `data/corpus.db` a mano ni citar de memoria. El script
está en `scripts/consulta.py`, dentro de la carpeta de esta skill:

```bash
python3 <carpeta de la skill>/scripts/consulta.py normas
python3 <carpeta de la skill>/scripts/consulta.py articulo CPP 266
python3 <carpeta de la skill>/scripts/consulta.py articulo "CPP 1980" 127
python3 <carpeta de la skill>/scripts/consulta.py articulo CP 310 bis
python3 <carpeta de la skill>/scripts/consulta.py articulo ley 19574 34
python3 <carpeta de la skill>/scripts/consulta.py buscar "prisión preventiva" --norma CPP --limite 15
python3 <carpeta de la skill>/scripts/consulta.py indice CP --nivel 2
```

- `buscar`: todas las palabras deben aparecer (sin importar tildes); `"frase exacta"`;
  `imput*` por prefijo. Devuelve fragmentos: **antes de citar, abrir el artículo con `articulo`**.
- `articulo` empieza con una línea **VIGENCIA** si IMPO lo da por derogado (entero o en parte),
  y muestra ubicación (libro › título › capítulo), texto, **notas de IMPO**
  (redacción dada por, derogaciones, reglamentación), la cita formal y la URL del artículo en IMPO.
- Siglas: {{SIGLAS}}. Las leyes, por número: `ley 19574`, `19.889`, `decreto-ley 14294`.

## Reglas al usarlo

1. **Fecha de corte.** Todo texto sale de una copia al {{CORTE}}. Al citarlo, indicarlo:
   "(texto según IMPO al {{CORTE}})". Esta copia no acredita reformas posteriores a esa fecha.
2. **Protocolo de verificación.** Si hay otra skill que exige verificar en IMPO antes de citar
   (p. ej. `derecho-uruguayo`), ese protocolo sigue mandando: si hay herramienta web, abrir la
   URL que imprime `articulo` y confirmar; si no la hay, citar con la fecha de corte y no
   presentar el texto como vigente hoy.
3. **Notas de IMPO.** Leerlas siempre: dicen qué ley dio la redacción actual (la LUC, Ley 19.889,
   modificó muchos artículos) y si el artículo fue derogado. Un artículo sin texto suele ser de una
   ley modificativa: la nota indica dónde quedó el texto. Si `articulo` dice «VIGENCIA: derogado», no
   citarlo como vigente; «vigencia parcial» quiere decir que se derogó un inciso o numeral y el texto
   mostrado es lo que queda. `buscar` marca esos resultados con [derogado] o [vigencia parcial].
4. **CPP 1980 y CPP 2017 son normas distintas.** "CPP" es la Ley 19.293 (vigente desde el
   01/11/2017). "CPP 1980" es el Decreto-Ley 15.032, que sigue aplicándose a las causas tramitadas
   bajo ese régimen. Si la consulta no dice cuál, preguntar o mostrar ambos.
5. **Lo que no está.** Normas fuera de la lista de `normas`: decirlo y no completar de memoria.
   La Constitución no trae las disposiciones transitorias (IMPO no las publica en sus datos abiertos).

## Fuente

IMPO – Centro de Información Oficial (https://www.impo.com.uy). Datos reutilizados bajo la Licencia
de Datos Abiertos – Uruguay (Decreto 54/017). Versión no oficial.
