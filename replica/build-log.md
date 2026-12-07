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
| S02 resultados (hito 3) | 2026-12-07 | hecho | — | buscar dentro de los resultados = sumar palabras a la consulta (FTS ya exige todas); los filtros viajan en la paginación |
| S07 vínculos | 2026-12-07 | hecho | — | las remisiones de IMPO se calculan con `json_each` sobre las notas guardadas en vez de copiarlas a `links`: no hay nada que resincronizar al reimportar |
| S08 filtros | 2026-12-07 | parcial | filtro por órgano emisor: IMPO no lo trae en el JSON | — |
| S09 explorar | 2026-12-07 | hecho | — | — |
| S11 citar | 2026-12-07 | hecho | — | IMPO agrega el año de vigencia al nombre del código ("Código del Proceso Penal 2017"): se quita para la cita formal |
| Sentencias | 2026-12-07 | parcial | importación desde la BJN (solo carga manual) | **React 19 reinicia el formulario después de cada envío**, incluso si el guardado falla: se perdía el texto pegado y los `<select>` volvían a su opción por defecto aunque fueran controlados. Los formularios con acciones envían ahora con `onSubmit` + `startTransition` (`src/lib/forms.ts`) |
| Tamaño de letra | 2026-12-07 | hecho | — | se aplica con un script en `<head>` antes del primer pintado para que no salte el texto |
| Respaldo y exportación | 2026-12-07 | hecho | — | respaldo con la API de backup de SQLite: copia consistente con la app abierta |

Verificado hito 3: 35 pruebas automáticas; flujo en navegador (citar y copiar, vínculo manual con error y reintento, vínculo inverso, cargar/editar/duplicar/borrar sentencia, filtros, refinar, orden, `ley 19.293 art. 5`, tamaño de letra persistente, exportar notas, menú móvil) sin errores de consola; regresión del hito 2 en verde; 390 y 1440 px sin desborde. El encabezado no entraba en 390 px con seis enlaces: en móvil quedó "Buscar" + "Menú".
| Corpus completo | 2026-12-07 | hecho | disposiciones transitorias de la Constitución (IMPO no las incluye en el JSON); en el CNA, "Medidas privativas / no privativas" quedan al mismo nivel que "III - Medidas socioeducativas" | **La jerarquía de niveles no es universal**: en CP/CPP la sección va dentro del capítulo, en la Constitución al revés. Con el orden fijo, los capítulos de secciones distintas compartían clave y desaparecían del índice (Constitución: 55 encabezados → 94 bien anidados). Ahora el orden se deduce de cada norma. También: subdivisiones "I - …" del CNA, título de la Constitución (IMPO la da en mayúsculas, sin año ni fecha de promulgación: se usa la de publicación para filtros y orden), número de ley con punto de miles, cita "de la Ley N° …" |

Verificado corpus: 14 normas (3.022 secciones); reimportar CP y CPP con el parser nuevo da 0 cambios; 42 pruebas automáticas; navegador: referencias directas a Constitución, CNA y leyes, citas de ley y Constitución, remisiones entre normas (CP art. 360 ← Ley 19.120 art. 1), filtros por año, 390 px sin desborde, sin errores de consola; regresión del hito 3 en verde.
| Corpus ampliado | 2026-12-07 | hecho | — | 14 normas más (seguridad, procedimiento policial, Fiscalía, ejecución penal, LUC): 28 normas, 3.548 artículos. La LUC también anida Sección › Capítulo y salió bien sin tocar el parser. Descartadas: CPP de 1980 (Ley 15.032: IMPO no devuelve datos en esa dirección y además tomaría la sigla "CPP"), leyes puramente modificativas de 2-3 artículos (19.538, 17.677) y la 17.726 (modificaba el CPP de 1980) |
| CPP de 1980 | 2026-12-07 | hecho | — | IMPO lo publica en `codigo-proceso-penal/15032-1980` (en `decretos-ley/15032-1980` está solo el decreto aprobatorio, 1 artículo) y con el mismo nombre que el vigente: se distingue por número (título "Código del Proceso Penal 1980", sigla "CPP 1980"). La cita dice "Decreto-Ley N° 15.032": el instrumento se deduce de la fecha (27/6/1973–15/2/1985). `cpp 80` sigue siendo el art. 80 del vigente; el alias del anterior solo aplica si sigue un artículo |
| Skill para chats de Claude | 2026-12-07 | hecho | — | `npm run skill` arma un zip de 0,8 MB (corpus de 3,3 MB sin datos personales + script en Python estándar). El índice FTS no se guarda: el script lo arma en memoria, así funciona con la carpeta de la skill en solo lectura. Artículos cuyo texto es solo "(*)" (leyes modificativas): se muestra la nota de IMPO |
