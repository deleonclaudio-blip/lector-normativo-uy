# Build log

| ID | fecha | estado | qué falta | más difícil de lo esperado |
| --- | --- | --- | --- | --- |
| importador IMPO | 2026-12-07 | hecho | vínculos desde las notas de IMPO (hito 2); imágenes de 2 artículos del CPP se ignoran | CPP repite la ruta libro/título/capítulo en cada artículo y CP la da solo cuando cambia, con y sin tildes; "(*)" es marca de nota, no epígrafe; Latin-1 |
| S01 inicio | 2026-12-07 | hecho | modos de búsqueda (FT23, could) | — |
| S02 resultados | 2026-12-07 | parcial | buscar dentro de resultados, orden por fecha, filtros (hito 3) | relevancia: bm25 pondera epígrafe ×5; sin stemming en español (se compensa con prefijo `*`) |
| S03 lector | 2026-12-07 | parcial | índice navegable, buscar en el documento, tamaño de letra, favoritos, notas propias (hito 2) | — |

Verificado: CPP (411 artículos, 125 títulos) y CP (423 artículos, 103 títulos) importados desde IMPO; reimportación sin cambios falsos; 12 pruebas automáticas; sin errores de consola; 390 y 1440 px sin desborde horizontal; flujo buscar → abrir resultado completo con teclado.
| S03 lector (hito 2) | 2026-12-07 | hecho | — | barra fija de búsqueda: hubo que ajustar `scroll-padding-top` para que el salto a un artículo no quede tapado |
| S06 índice | 2026-12-07 | hecho | — | **IMPO arrastra divisiones**: CPP arts. 101-105 traen el "Capítulo II" del Título III dentro del Título IV, y arts. 79-81 traen "Sección II · De la defensa" dentro de "Capítulo IV · La víctima". Primera regla (mismo nombre bajo otro padre) dio 16 falsos positivos en el CP; quedó una regla estrecha (idéntico al del artículo anterior + cambió un nivel superior + no es el primero) que solo detecta esos dos casos |
| S10 favoritos | 2026-12-07 | hecho | — | — |
| S12 buscar en la norma | 2026-12-07 | hecho | — | resaltado sin tildes conservando el texto original (mapa carácter a carácter) |
| Mis notas | 2026-12-07 | hecho | exportar a Markdown (hito 3) | — |
| Enlaces de notas IMPO | 2026-12-07 | hecho | tabla `links` y pantalla de vinculados (FT14, hito 3) | los enlaces se guardan aparte del texto para no ensuciar la búsqueda |

Verificado hito 2: 22 pruebas automáticas; flujo en navegador (crear, editar y borrar nota; favorito; índice; buscar en la norma; seguir enlace interno y externo) sin errores de consola; 390 y 1440 px sin desborde.
