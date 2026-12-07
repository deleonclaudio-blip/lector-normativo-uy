# Architecture: lector-normativo-uy (reconstrucción de las funciones centrales de Cade App)

Alcance: versión acotada, **un solo usuario**, local, sin cuentas ni servidor público.
Corpus: Constitución, CP, CPP (Ley 19.293), CPP de 1980 (Decreto-Ley 15.032, sigla "CPP 1980"), CGP, Código de la Niñez y la Adolescencia y leyes penales, procesales y de ejecución (DL 14.294 y 14.470; leyes 14.068, 16.099, 16.707, 17.060, 17.514, 17.684, 17.815, 17.897, 17.951, 18.026, 18.315, 18.561, 19.120, 19.172, 19.247, 19.446, 19.483, 19.574, 19.580, 19.643, 19.889), importados de IMPO (lista en `corpus.txt`); sentencias de BJN que se vinculen a mano.

## Stack

| layer | choice | why |
| --- | --- | --- |
| web | Next.js (App Router) + TypeScript, corriendo en la computadora del usuario (`npm run dev` / `npm start`) | interfaz web rica sin publicar nada; si algún día se publica, es el mismo código |
| styling | Tailwind, con los tokens que escribe replica-design | estándar, rápido |
| mobile | ninguna por ahora | uso personal en escritorio. Si hace falta el celular: ver "Camino a móvil" abajo |
| database | **SQLite** (un archivo `data/lector.db`) con FTS5 | un usuario no necesita Postgres; respaldo = copiar un archivo; FTS5 resuelve tildes y frases (probado) |
| ORM / schema source of truth | Drizzle (`src/db/schema.ts`) + `src/db/fts.sql` para FTS5 | Drizzle no modela tablas virtuales: el SQL de FTS se aplica después de las migraciones |
| auth | **ninguna** | escucha solo en `127.0.0.1`; nadie más llega. Swap del default (Supabase Auth) porque no hay usuarios |
| payments | ninguno | uso propio |
| email | ninguno | — |
| jobs | ninguno; la importación es un comando manual `npm run import -- <url-impo>` | se actualiza cuando el usuario decide, y ve el informe de cambios |
| files | ninguno | — |
| hosting | local | swap de Vercel: no hay público |

**Camino a móvil (cuando haga falta, ~1 día):** desplegar el mismo código en Vercel con la base en Turso (SQLite gestionado, mismo dialecto) y un middleware con contraseña única. No se diseña ahora.

## Contenido y licencia

- **Normativa:** IMPO, Datos Abiertos (desde 2018). Cualquier URL de norma + `?json=true` devuelve JSON; por artículo: `.../19293-2014/1?json=true`. Licencia de Datos Abiertos – Uruguay (Decreto 54/017): uso libre **con atribución**. Fuente: https://www.impo.com.uy/datos-abiertos/ (leído 2026-12-06).
  - Campos vistos: `tipoNorma, nroNorma, anioNorma, nombreNorma, leyenda, urlTodaLaNorma, fechaPromulgacion (dd/mm/aaaa), fechaPublicacion, referenciasNorma, tituloArticulo (jerarquía libro/título/capítulo en texto), nombreArticulo, textoArticulo, notasArticulo`.
  - Codificación ISO-8859-1 y saltos de línea crudos dentro de strings (JSON inválido estricto): el importador decodifica Latin-1 y escapa los saltos antes de parsear.
  - Pendiente de verificar en el hito 1: forma del JSON de "toda la norma" (si trae todos los artículos o hay que pedirlos uno por uno). Si es uno por uno: secuencial, 1 por segundo, solo las normas elegidas. Nunca un crawler.
  - Atribución visible en cada documento: "Fuente: IMPO – Centro de Información Oficial. Licencia de Datos Abiertos – Uruguay (Decreto 54/017)." + enlace + fecha de corte.
- **Alternativa ya procesada:** `legalize-dev/legalize-uy` (GitHub) tiene la normativa de IMPO en Markdown, misma licencia, pero sin las notas de IMPO y sin garantía de actualización. Sirve como respaldo, no como fuente principal.
- **Jurisprudencia:** BJN, carga manual de las sentencias que el usuario quiera vincular (copiar texto + datos). Condiciones de uso de BJN: **no verificadas**; para uso personal de sentencias públicas el riesgo es bajo, pero no hay importación automática.
- **Notas de IMPO** (`notasArticulo`) se guardan aparte (`sections.source_notes`) y se muestran como de IMPO. Las notas del usuario van en `notes`. Nunca se mezclan.

## Schema

Tables: 7 (+ 2 índices FTS5). Access rules: ninguna en la base; el servidor escucha solo en localhost, porque hay un único usuario.
Source of truth: `src/db/schema.ts` (Drizzle) + `src/db/fts.sql`.
`replica/schema.sql` se **genera** con drizzle-kit en el hito 1, solo para lectura.

| tabla | qué guarda | claves y reglas |
| --- | --- | --- |
| documents | una norma o sentencia | `kind` con check; único (kind, number, year); `fetched_at` = fecha de corte |
| sections | libro/título/capítulo/artículo, en árbol | `parent_id` propio; único (document_id, position); índice (document_id, number); `source_state` |
| judgments | datos propios de una sentencia (1-1 con documents) | índice (court, decided_at) |
| notes | **las notas del usuario** (nota, docencia, revisar) | FK `restrict`: no se puede borrar un artículo o documento que tenga notas |
| links | vínculos norma↔norma y norma↔sentencia | `relation` y `origin` con check; único (from_section, to_section, relation) |
| favorites | documentos o artículos guardados | único (document_id, section_id) |
| import_runs | cada importación y qué cambió | da la fecha de corte y el historial |

Convenciones: ids UUID como texto; instantes en UTC como ms (`timestamp_ms`); fechas civiles de normas como texto ISO `AAAA-MM-DD` (una fecha de promulgación no es un instante); `updated_at` lo fija Drizzle (`$onUpdate`); `PRAGMA foreign_keys = ON` en cada conexión (SQLite lo trae apagado).

Hard constraints (en la base, no en la UI):

- **Una reimportación nunca destruye trabajo del usuario.** Los artículos se actualizan por (documento, número); los que desaparecen de la fuente quedan `missing_in_source`, no se borran. Las FK `restrict` de notes/links/favorites lo garantizan aunque el importador tenga un bug.
- Un documento no se duplica: único (kind, number, year).
- Un vínculo no se duplica: único (from_section, to_section, relation).

## API

Route handlers y server actions de Next.js, solo locales.

| flow | method path | does | who | input | output |
| --- | --- | --- | --- | --- | --- |
| F01 | GET `/buscar?q=&kind=&desde=&hasta=&orden=` | búsqueda FTS5 en artículos (y notas, si `notas=1`) | local | texto, filtros | resultados con fragmento resaltado, total |
| F02 | GET `/buscar?q=ley 19293` | si la consulta parece "tipo + número" (o "CPP art 266"), redirige al documento/artículo | local | texto | redirect |
| F01 | GET `/doc/[id]` | lector: encabezado, fecha de corte, atribución, texto | local | — | página |
| F01 | GET `/doc/[id]#art-266` | salta a un artículo | local | — | página |
| F01 | GET `/doc/[id]/indice` | árbol del documento | local | — | página |
| F04 | GET `/doc/[id]/vinculos` | vínculos entrantes y salientes | local | — | lista |
| F04 | action `createLink` | vincula artículo↔artículo o artículo↔sentencia | local | from, to, relation, comment | link |
| F04 | action `deleteLink` | borra un vínculo manual | local | id | ok |
| F05 | action `toggleFavorite` | agrega o quita favorito | local | documentId, sectionId? | estado |
| F05 | GET `/favoritos` | lista | local | — | lista |
| — | action `saveNote` / `deleteNote` | nota propia por artículo | local | documentId, sectionId, kind, body | nota |
| — | GET `/notas?kind=` | todas las notas, filtradas (p. ej. "docencia", "revisar") | local | kind | lista |
| F06 | GET `/doc/[id]/cita?art=` | texto de cita formal para copiar | local | — | texto |
| — | GET `/explorar?kind=&year=` | navegar el corpus | local | — | lista |
| — | GET `/sentencias/nueva` + action `createJudgment` | carga manual de una sentencia de BJN | local | datos + texto | documento |
| — | CLI `npm run import -- <url>` | importa o actualiza una norma de IMPO e informa agregados/cambiados/faltantes | usuario | URL IMPO | informe + import_runs |
| — | CLI `npm run backup` | copia `data/lector.db` con fecha | usuario | — | archivo |
| — | CLI `npm run export-notes` | exporta las notas a Markdown | usuario | — | carpeta |

Webhooks in/out: ninguno. Jobs: ninguno.
Test-only routes (solo con `E2E=1`, 404 si no): `POST /api/test/reset` (base vacía + fixture con 2 normas cortas), `GET /api/test/counts`.

## The parts that bite

- **Actualizaciones de normas vs. notas propias:** el riesgo número uno. Resuelto con upsert por número de artículo, `missing_in_source` y FK `restrict`. El informe de importación lista los artículos con notas cuyo texto cambió, para revisarlas.
- **Vigencia:** el lector muestra siempre fecha de corte y la leyenda de IMPO. Nada en la app afirma que un texto está vigente.
- **Parseo de jerarquía:** `tituloArticulo` trae libro/título/capítulo como texto libre; hay que partirlo con reglas y probarlo con CP y CPP completos. Artículos "bis/ter", numeración repetida en disposiciones transitorias.
- **Codificación:** Latin-1 → UTF-8; JSON con saltos crudos.
- **Rate limits de IMPO:** sin límite publicado; importar de a un pedido por segundo, solo normas elegidas, con caché local del JSON crudo.
- **Search:** FTS5 `unicode61 remove_diacritics 2` (probado: "aplicaran" encuentra "aplicarán"; frases exactas; actualiza en edición). Falta: plurales/raíces (no hay stemming en español en FTS5; se compensa con prefijos `pena*`) y relevancia con bm25 ponderando epígrafe > texto.
- **Detección de citas** ("art. 266 del CPP", "Ley Nº 19.293"): heurística con regex, propone vínculos `detectado` que el usuario confirma. No se automatiza a ciegas.
- **Respaldo:** un solo archivo con años de notas. `npm run backup` + exportación a Markdown; recomendable que la carpeta `data/` esté dentro de un directorio sincronizado (Drive/OneDrive). `data/` va al `.gitignore`.
- **Offline:** natural: todo es local.

(No aplican: zonas horarias, idempotencia de webhooks, realtime, email, multi-tenancy, borrado GDPR.)

## Build order

| milestone | features (FT-IDs) | screens (S-IDs) | tables | routes |
| --- | --- | --- | --- | --- |
| 1. Vertical slice: importar el CPP de IMPO, buscar, leer un artículo | FT01, FT08, FT26 | S01, S02, S03 | documents, sections, import_runs, FTS | CLI import, `/buscar`, `/doc/[id]` |
| 2. Must-haves | FT02, FT03, FT04, FT09, FT10, FT12, FT13, FT16, FT17, FT27 + notas propias | S06, S10, S12 + estados vacíos | notes, links, favorites | `/doc/[id]/indice`, favoritos, notas, saveNote, toggleFavorite |
| 3. Should-haves | FT05, FT06, FT07, FT11, FT14, FT15, FT18, FT22, FT24 | S07, S08, S09, S11 | judgments | vínculos, cita, explorar, sentencias/nueva, backup, export-notes |
| 4. Could-haves | FT19, FT20, FT21, FT23, FT25, FT28 | — | — | detección de citas |
| 5. Fixes from replica-entrepreneur | (lo agrega replica-entrepreneur) | | | |

Nota: las notas propias (`notes`) no son una fila de `features.csv` porque Cade App no las tiene así; son el diferencial de esta versión y entran en el hito 2.
