# Recon map: Cade App (Android, org.cade.cadeapp)

Scope: **versión acotada** (decidida 2026-12-06): lector anotado de derecho penal y procesal penal uruguayo + búsqueda. Corpus inicial: Constitución, Código Penal, Código del Proceso Penal (Ley 19.293), CGP y leyes penales especiales que el usuario elija; jurisprudencia de BJN que el usuario vincule. Diferencial frente a IMPO/BJN: notas propias por artículo, enlaces norma↔sentencia curados por el usuario, favoritos, material para docencia (CEJU). Fuera: asistente IA, calculadoras, módulos notarial/salarios, corpus completo.
For: uso propio y docencia (no se publica en stores, no se vende).
Date: 2026-12-06
Terms checked: **no, public sources only.** El usuario no tiene cuenta CADE. Los `.apks` subidos (cadeapp ×2, codigos ×1) **no se abrieron ni se descompilaron**: un clean room no ve el binario del original. El servidor REA (ingeniería inversa) está conectado en esta sesión: no se usó y no debe habilitarse en el proyecto del clon.

## Sources

| # | source | URL | date read | notes |
| --- | --- | --- | --- | --- |
| 1 | Google Play, ficha Cade App | https://play.google.com/store/apps/details?id=org.cade.cadeapp | 2026-12-06 | descripción, 9 capturas (5 legibles en el carrusel, 4 no vistas), 1.000+ instalaciones, sin rating, actualizada 3 jul 2026 |
| 2 | Google Play, ficha CADE Códigos | https://play.google.com/store/apps/details?id=org.cade.codigos | 2026-12-06 | app hermana: códigos offline, búsqueda en texto, calculadoras; 4,4★ (115) |
| 3 | Sitio CADE, home | https://www.cade.com.uy/ | 2026-12-06 | módulos, suscripción, publicaciones |
| 4 | Sitio CADE, Módulo Jurídico | https://www.cade.com.uy/modulo-juridico/ | 2026-12-06 | tipos de documento, ~150.000 docs, 80.000 sentencias, "Historia jurisprudencial", enlaces cruzados |
| — | Help center / changelog / API pública | — | — | no existen públicamente. Brecha principal de esta recon |

Capturas de referencia: `replica/screens/store/play-page.png` (página de Play, 1440 de ancho). Las capturas individuales de Play no se pudieron bajar (host bloqueado por el proxy de la sesión). No hay capturas propias S0x-desktop/mobile porque no hay cuenta: se generan del clon en replica-diff y se comparan contra la ficha.

## Core loop

Encontrar una norma o sentencia (por texto o número), leerla con sus notas de vigencia y saltar por enlaces a las normas que la modifican, citan o reglamentan.

## Screens

Origen: **V** = visto en captura pública; **I** = inferido (no visto, marcar como hipótesis).

| ID | screen | route / how to reach | purpose | key components | states seen | screenshots |
| --- | --- | --- | --- | --- | --- | --- |
| S01 | Inicio / buscador (V) | apertura; pestaña "Inicio" | punto de entrada único: consulta libre + modos | barra de pestañas con "+" (multi-pestaña), saludo personalizado, selector de modo (Búsqueda, Búsqueda profunda, Asistente IA, Búsqueda guiada, Explorar la base de datos), caja de consulta con adjuntar / micrófono / enviar, grilla "Asistentes para tu trabajo" | filled | store |
| S02 | Resultados (V) | S01 → buscar | lista de documentos que coinciden | botón "Modificar búsqueda", contador "N resultados", "Buscar DENTRO de los resultados", tabla tipo de documento / fecha, orden por fecha | filled | store |
| S03 | Lector de documento (V) | S02 → fila; enlace interno | leer la norma completa | título + número, contador "EnCADEnados N" (documentos vinculados), "Reportar error", "Citar documento", NOTAS de vigencia, enlaces inline a otras normas, menú ≡, barra inferior: Buscar, Disminuir, Aumentar, Favorito, Índice, Comentar | filled | store |
| S04 | Respuesta del asistente (V) | S01 en modo Asistente IA | respuesta redactada con citas a documentos | burbuja de respuesta con enlaces, caja "Pregunta lo que quieras" | filled | store (fuera de alcance) |
| S05 | Calculadoras (V) | pestaña / menú | catálogo de calculadoras | tarjetas por categoría, badge "Nuevo", buscador | filled | store (fuera de alcance) |
| S06 | Índice del documento (I) | S03 → Índice | saltar a libro/título/capítulo/artículo | árbol plegable | — | — |
| S07 | Documentos vinculados (I) | S03 → EnCADEnados | ver qué normas/sentencias citan o modifican este doc | lista agrupada por tipo de vínculo | — | — |
| S08 | Búsqueda guiada / avanzada (I) | S01 → Búsqueda guiada; S02 → Modificar búsqueda | filtrar por tipo, número, año, fecha, órgano | formulario con selects y rangos de fecha | — | — |
| S09 | Explorar la base (I) | S01 → Explorar | navegar por tipo → año → documento | lista jerárquica | — | — |
| S10 | Favoritos (I) | S03 → Favorito; menú | volver a documentos guardados | lista, quitar | empty (a construir) | — |
| S11 | Citar documento (I) | S03 → Citar documento | copiar cita formal | modal con texto de cita + copiar | — | — |
| S12 | Buscar en documento (I) | S03 → Buscar | encontrar término dentro del texto | barra con anterior/siguiente y contador | — | — |
| S13 | Login / suscripción (I) | apertura sin sesión | la app es de clientes CADE (el saludo "¿Qué estás buscando, X?" implica cuenta) | email/contraseña | — | — (en el clon: sin login, uso propio) |

Estados que hay que construir aunque no se hayan visto: resultados vacíos, sin conexión, documento no encontrado, carga larga de documentos grandes (códigos de 500+ artículos), móvil.

## Flows

```
F01 Encontrar una norma por texto y leer el artículo
    S01 -> S02 -> S03 (-> S06 o S12 para llegar al artículo)
    happy path clicks: 3 + escribir la consulta
    edge: 0 resultados, demasiados resultados, término con tildes/sin tildes, plural

F02 Ir directo a una norma por número ("ley 19293", "CPP art 266")
    S01 -> S03
    happy path clicks: 1 + escribir (en el original pasa por S02: ver S02 captura "Código Proceso Penal Ley No. 19.293" primero en la lista)
    edge: número ambiguo (ley vs decreto con mismo número), formato "19.293" vs "19293"

F03 Refinar resultados
    S02 -> buscar dentro / ordenar por fecha / S08 modificar búsqueda -> S02
    happy path clicks: 2
    edge: filtros que dejan 0 resultados

F04 Seguir la cadena normativa
    S03 -> enlace inline o S07 -> S03 (otro doc) -> volver
    happy path clicks: 2
    edge: enlace a norma que no está en la base, ciclos, volver al punto exacto de lectura

F05 Guardar y retomar
    S03 -> Favorito ; más tarde S10 -> S03
    happy path clicks: 1 + 2
    edge: documento actualizado desde que se guardó

F06 Citar para un escrito o una clase
    S03 -> S11 -> copiar
    happy path clicks: 2
```

## Components

| component | variants | states | used on |
| --- | --- | --- | --- |
| Tab bar (pestañas de trabajo) | inicio, documento, herramienta | activa, inactiva, cerrar, nueva (+) | todas |
| Caja de consulta | simple, con adjuntos/voz | vacía, escribiendo, enviando | S01, S04 |
| Selector de modo | chip/segmentado | seleccionado | S01 |
| Fila de resultado | norma, sentencia | default, presionada, visitada | S02, S07, S10 |
| Contador de resultados + buscar dentro | — | vacío, con filtro | S02 |
| Encabezado de documento | norma, código, sentencia | con/ sin notas | S03 |
| Nota de vigencia | modificación, derogación, nota editorial | — | S03 |
| Enlace normativo inline | interno, externo (IMPO) | default, visitado, roto | S03 |
| Barra de herramientas del lector | — | favorito on/off, fuente min/max | S03 |
| Badge contador (EnCADEnados) | — | 0, N | S03 |
| Árbol de índice | — | plegado, desplegado, actual | S06, S09 |
| Modal | cita, reportar error | abierto, copiado | S11 |
| Formulario de filtros | select, rango de fechas, número | válido, inválido | S08 |
| Toast | éxito, error | — | S03, S11 |
| Empty state | sin resultados, sin favoritos, sin conexión | — | S02, S10 |

## Inferred data model

```
Document   id, kind (constitucion | codigo | texto_ordenado | ley | decreto_ley | decreto |
           resolucion | acordada_scj | sentencia), number, title, short_title,
           promulgated_at, published_at, issuer, status (vigente | modificada | derogada | historica),
           source_url, body (estructura), updated_at
           evidence: S02 columnas tipo/fecha, S03 encabezado "Ley No. 19.293", Módulo Jurídico (lista de tipos)
           confidence: high

Section    id, document_id, parent_id, level (libro | titulo | capitulo | seccion | articulo),
           number, heading, text, position
           evidence: S03 "Índice", lectura por artículo en CADE Códigos
           confidence: medium

Annotation id, document_id, section_id?, kind (nota_vigencia | modificacion | derogacion | editorial), text
           evidence: S03 "NOTA 1 / NOTA 2" sobre vigencia
           confidence: high (el texto de las notas de CADE es editorial suyo: no se copia, se escribe propio)

Link       id, from_document_id, from_section_id?, to_document_id, to_section_id?,
           relation (cita | modifica | deroga | reglamenta | aprueba | instancia_anterior | instancia_posterior)
           evidence: enlaces inline en S03, "EnCADEnados 14984", "Historia jurisprudencial" (sitio)
           confidence: high (existencia) / guess (tipos de relación)

Judgment   document_id, court, chamber/turno, judgment_number, decided_at, matter, iue, judges
           evidence: Módulo Jurídico (SCJ, TCA, TAC, TAT, TAP, TAF, juzgados), BJN pública
           confidence: medium

Favorite   id, user_id, document_id, section_id?, created_at          confidence: high (botón Favorito)
Comment    id, user_id, document_id, section_id?, text, created_at     confidence: guess (botón "Comentar": ¿nota privada o reporte a CADE?)
SavedQuery id, user_id, query, filters, created_at                    confidence: guess
```

Relationships: Document 1-n Section; Document 1-n Annotation; Document n-n Document vía Link; Document 1-1 Judgment (si kind = sentencia); User 1-n Favorite / Comment.

## Feature matrix

See `features.csv`. Must: 13, should: 9, could: 6 (en alcance); skip: 8.

## Out of scope (cannot or should not be cloned)

- **El corpus de CADE**: textos consolidados, notas de vigencia, enlaces curados, doctrina, índices bibliográficos, informativos. Es su activo; el clon arma su propio corpus.
- **Fuente del corpus del clon**: texto oficial de IMPO (normativa) y BJN (jurisprudencia). Pendiente para replica-architect: revisar las condiciones de uso de IMPO y BJN y si ofrecen descarga o formato estructurado. La ingesta masiva sin permiso no entra; para uso propio alcanza empezar con un set chico (Constitución, CP, CPP, CGP, CC) cargado a mano o documento a documento.
- **Consolidación y notas de vigencia**: son trabajo editorial continuo. Riesgo real para un docente/magistrado: un texto no actualizado. Cada documento del clon debe mostrar fecha de corte y enlace a IMPO.
- Asistente IA, calculadoras, Agenda de Procuración (consulta de expedientes del Poder Judicial), módulos notarial y consejos de salarios: fuera de este corte.
- Marca, logo, nombre "EnCADEnados", colores: no se usan.

## Size

Screens 10 en alcance (S01–S03, S06–S12), flows 6, entities 6–8.
Hard parts:
1. **Parseo de normas en estructura** (libro/título/artículo) y numeración irregular (art. 266 bis, artículos derogados).
2. **Grafo de enlaces**: detectar citas ("Ley N° 19.293", "art. 266 del CPP") y resolverlas al documento correcto.
3. **Búsqueda en español jurídico**: tildes, plurales, números con punto, frase exacta, relevancia (Postgres FTS con `unaccent` alcanza para empezar).

Size: **S–M** para la versión acotada (corpus de ~5–10 normas); **M** para el lector + búsqueda con un corpus chico. La app es trivial al lado del contenido: el costo real y continuo es mantener el corpus actualizado.
