# Build log

| ID | fecha | estado | qué falta | más difícil de lo esperado |
| --- | --- | --- | --- | --- |
| importador IMPO | 2026-12-07 | hecho | vínculos desde las notas de IMPO (hito 2); imágenes de 2 artículos del CPP se ignoran | CPP repite la ruta libro/título/capítulo en cada artículo y CP la da solo cuando cambia, con y sin tildes; "(*)" es marca de nota, no epígrafe; Latin-1 |
| S01 inicio | 2026-12-07 | hecho | modos de búsqueda (FT23, could) | — |
| S02 resultados | 2026-12-07 | parcial | buscar dentro de resultados, orden por fecha, filtros (hito 3) | relevancia: bm25 pondera epígrafe ×5; sin stemming en español (se compensa con prefijo `*`) |
| S03 lector | 2026-12-07 | parcial | índice navegable, buscar en el documento, tamaño de letra, favoritos, notas propias (hito 2) | — |

Verificado: CPP (411 artículos, 125 títulos) y CP (423 artículos, 103 títulos) importados desde IMPO; reimportación sin cambios falsos; 12 pruebas automáticas; sin errores de consola; 390 y 1440 px sin desborde horizontal; flujo buscar → abrir resultado completo con teclado.
