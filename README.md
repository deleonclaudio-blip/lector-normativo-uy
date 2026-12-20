# lector-normativo-uy

Lector anotado de normativa penal y procesal penal uruguaya, para uso personal. Corre en tu computadora: no hay
cuentas ni servidor público.

## Inicio rápido

```bash
git clone https://github.com/deleonclaudio-blip/lector-normativo-uy.git
cd lector-normativo-uy
npm install
npm run import -- --corpus
npm run dev
```

Abrí http://127.0.0.1:3000. Las próximas veces alcanza con `npm run dev` dentro de la carpeta.

## Requisitos

- Node.js 20 o superior (https://nodejs.org)
- git

## Instalar

```bash
git clone https://github.com/deleonclaudio-blip/lector-normativo-uy.git
cd lector-normativo-uy
npm install
```

## Cargar normas desde IMPO

Pegá la dirección de la norma en IMPO (se puede pasar más de una):

```bash
npm run import -- https://www.impo.com.uy/bases/codigo-proceso-penal-2017/19293-2014 https://www.impo.com.uy/bases/codigo-penal/9155-1933
```

El corpus completo (Constitución, CP, CPP, CPP de 1980, CGP, Código de la Niñez y la Adolescencia y 23 leyes y decretos-ley
penales, procesales y de ejecución, incluida la LUC) está en `corpus.txt`. Para cargarlo o actualizarlo todo:

```bash
npm run import -- --corpus
```

Volver a correr el mismo comando actualiza la norma: nunca borra artículos ni tus notas, y avisa si cambió el texto
de un artículo que tenga notas tuyas. La base queda en `data/lector.db` (respaldala: es un solo archivo).

Para sacar una norma de la base: `npm run delete-norm -- 19.831` (número o sigla). Se niega si tiene notas, favoritos o
vínculos tuyos; si sigue en `corpus.txt`, avisa que el próximo `--corpus` la vuelve a traer.

### ¿Cambió algo en IMPO?

Cada norma muestra «Texto al …»: la última vez que se bajó o se verificó. Pasados 90 días, la lista de normas la marca
«verificar» y la norma lo avisa. Para saber qué cambió sin tocar nada:

```bash
npm run check-updates
```

Consulta cada norma en IMPO (una por segundo; `-- CPP CP` para solo algunas) y lista, por norma, los artículos con
texto o notas de vigencia distintos, los nuevos y los que ya no figuran, y cuáles de esos tienen notas tuyas. No importa
nada: al final imprime el `npm run import` para traer los cambios. A las normas sin cambios les actualiza la fecha.

## Usar

```bash
npm run dev
```

y abrí http://127.0.0.1:3000

Búsqueda: todas las palabras deben aparecer; `"frase exacta"`; `imput*` por prefijo; o directo `cpp 266`,
`cp 310 bis`, `constitucion 72`, `cna 74`, `cpp 1980 art. 127` (o `cpp80 127`; `cpp 80` a secas es el art. 80 del vigente), `ley 19.293`, `ley 19.574 art. 34`. En los resultados: filtros por tipo, norma y años, orden por fecha y
"buscar dentro de estos resultados".

**Ver por norma**: arriba de los resultados, «Ver por artículo / norma». Por norma, cada norma muestra cuántos
artículos coinciden y los 3 más pertinentes; «Ver los N artículos de esta norma» filtra la búsqueda a esa norma. Sirve
para búsquedas amplias («prisión» da 234 artículos en 16 normas: 149 en el CP). Los filtros y «Refinar» conservan la
vista.

En cada artículo: **Citar** (corta, completa, con fuente y fecha, con el texto), notas, favorito y **Vínculos**
(los tuyos, en ambos sentidos, y los artículos cuyas notas de IMPO remiten a este).

**Sentencias**: se cargan en *Sentencias → Cargar sentencia*. Quedan en la búsqueda y se pueden anotar, citar y
vincular con artículos. Dos ayudas, que solo completan el formulario (nada se guarda sin que lo revises):

- **Importar desde un enlace**: pegá el enlace de una sentencia de casación del Poder Judicial
  (`poderjudicial.gub.uy/sentencias-de-casacion/…`) o el de su PDF. La app baja el PDF, lo lee y completa el texto
  (en párrafos, sin números de página), sede, número, fecha, IUE, redactor y materia. Los enlaces de la Base de
  Jurisprudencia Nacional se aceptan, pero la BJN está en mantenimiento desde 2026: la app lo avisa. Solo se aceptan
  enlaces del Poder Judicial, de a uno.
- **Leer un PDF**: lo mismo con un PDF que tengas en la computadora (hasta 15 MB). Un PDF escaneado (imagen, sin
  texto) no se puede leer: la app lo avisa.
- **Completar desde el texto**: con el texto pegado a mano, une los renglones cortados y busca los mismos datos
  (también la fecha en palabras: «veintiséis de febrero de dos mil veintiséis»). No pisa lo que escribiste vos; sí
  corrige lo que había completado sola.

**Código procesal de la causa**: rigen dos CPP, el de 2017 (Ley 19.293) para las causas desde ese año y el de 1980
(Decreto-Ley 15.032) para las anteriores. Cada sentencia indica cuál rige su causa, y eso decide a qué código van las
citas al «CPP» a secas (sin indicar: al de 2017). «Nuevo CPP», «NCPP» y «Ley 19.293» van siempre al de 2017, y «CPP de
1980» o «Decreto-Ley 15.032» al de 1980. Al completar desde el texto o importar, la app sugiere el código por el año del
IUE (cuándo empezó el expediente), si el texto nombra uno de los dos y por el vocabulario del proceso («auto de
procesamiento», «sumario» frente a «formalización», «proceso abreviado»), y dice por qué; es una pista, se confirma a
mano. Una sentencia sin código indicado que cita el «CPP» lo avisa en su ficha. En el texto de las normas, una anterior a
la Ley 19.293 que dice «Código del Proceso Penal» remite al de 1980.

**Citas detectadas**: al abrir una sentencia, las citas a normas del texto («arts. 340 y 341 del Código Penal»,
«art. 360 del C.P.P.», «Ley N° 19.580, art. 5», «arts. 54 a 56 del CP», «del mismo cuerpo legal») se convierten en
enlaces (uno por artículo: en «arts. 266 y 267 del CPP», «arts. 266» y «267 del CPP» llevan cada uno a su artículo) y se listan en *Citas detectadas* para **Vincular** o **Descartar** una por una (o todas juntas). Es una
heurística: nada se vincula sin tu confirmación, y «del mismo cuerpo» se resuelve con la última norma citada, así que
revisalo. Las citas a normas que no están cargadas aparecen aparte.

**Citas en el texto de las normas**: en cada norma, las remisiones del propio texto son enlaces: «artículo 46 de este
Código», «los artículos 266 a 268», «el artículo anterior», «artículo 310 del Código Penal», «Ley N° 19.580». En una lista cada
número es su propio enlace (en un rango, los extremos). A la misma norma te dejan en el artículo; a otra cargada, la abren; las que no están cargadas no son enlace pero lo dicen al pasar
el puntero. En *Vínculos* de cada artículo aparece **Citado en el texto de**: los artículos (de esta norma y de las
demás) que lo citan, sin repetir los que IMPO ya registra en sus notas. No se confirman una por una como en las
sentencias: salen del texto oficial y son miles. Es una heurística (≈ 98 % de aciertos en una muestra); evita citas a
textos que no reconoce («artículo 5 del Estatuto de Roma», «del Código Rural (artículos 39 a 48)»), y dentro de las
comillas de una ley que modifica otra, «este Código» se toma como el código modificado.

**Vigencia**: lo que IMPO anota como derogado se ve sin abrir las notas. Un artículo derogado entero lleva la
etiqueta *derogado* y, en lugar del texto, la línea de IMPO que dice por qué norma («Derogado/s por: Ley Nº 19.549 …
artículo 36», con enlace); si se derogó o suprimió solo una parte (un numeral, un literal, el inciso final), *vigencia
parcial* y esa línea arriba del texto. En el índice, un capítulo o sección con todos sus artículos derogados lo dice. Una
cita en el texto de una norma o de una sentencia que lleva a un artículo derogado muestra *derogado* junto al enlace
(no en la propia cláusula que lo deroga). Los artículos sin texto propio porque solo modifican otra norma muestran a cuál
(«Este artículo dio nueva redacción a: …»). Sale de las notas de IMPO tal como vienen: si IMPO no lo anota, la app no
lo sabe, y el texto de una norma bajada hace tiempo puede estar desactualizado.

**Punto de lectura**: la app recuerda en qué artículo ibas en cada norma. Al reabrirla te ofrece «Seguías en art. 266 ·
Ir ahí», y el inicio muestra *Seguir leyendo*. Si seguís un enlace a otra norma (un vínculo, una nota de IMPO, una cita
de una sentencia), aparece abajo «← Volver a CP, art. 360», que te deja en el mismo artículo; se puede encadenar. Se
guarda en este navegador, no en la base: no va en los respaldos.

**Historia del caso**: en cada sentencia se indica a cuál revisa (*Indicar la instancia anterior*) y se ve la cadena
completa —primera instancia, apelación, casación— desde cualquiera de ellas. Si cargaste otras sentencias con la misma
IUE, se ofrecen con un botón. La instancia («Segunda instancia», «Suprema Corte») se deduce del nombre de la sede y
es orientativa.

## Respaldo y exportación

```bash
npm run backup
```

crea `respaldos/lector-AAAA-MM-DD-HH-MM.db` (copia consistente aunque la app esté abierta). Para restaurar, cerrá la app
y copiá el respaldo sobre `data/lector.db`.

```bash
npm run export-notes -- --con-texto
```

escribe todas tus notas en `export/notas-AAAA-MM-DD.md`, agrupadas por norma y artículo (sin `--con-texto`, solo las
notas). También se descargan desde *Notas*.

## Usarlo en los chats de Claude (skill)

```bash
npm run skill
```

genera `export/normativa-penal-uy.zip`: las normas (sin tus notas, favoritos ni sentencias) y un script de consulta en
Python. Subilo en claude.ai (Configuración → Capacidades → Skills; requiere la ejecución de código activada). Claude
puede leer artículos con sus notas de IMPO, buscar por texto, ver índices y armar citas, siempre indicando la fecha de
corte. Un artículo derogado (entero o en parte) empieza con una línea «VIGENCIA» y se marca en la búsqueda, con la
misma regla que la app. Después de actualizar el corpus, volvé a generarla y subila de nuevo.

## Conector para Claude (sentencias y normas)

La app atiende un conector MCP de solo lectura en `https://lector-normativo-uy.fly.dev/api/mcp`, para que Claude
busque y lea las sentencias y las normas de la base desde cualquier chat. Herramientas: `buscar_sentencias`,
`leer_sentencia`, `buscar_normas`, `leer_articulo`. No expone notas, favoritos ni vínculos propios.

- Está apagado mientras el servidor no tenga el secreto `MCP_TOKEN` (32 caracteres o más, distinto de la contraseña).
- En claude.ai: Configuración → Conectores → Agregar conector personalizado, con esa URL y la clave como
  «API key» enviada en `Authorization: Bearer` (también se acepta `X-API-Key`).
- Para revocarlo: cambiar o borrar `MCP_TOKEN` en Fly.

## Fuente

Normativa: IMPO – Centro de Información Oficial (https://www.impo.com.uy). Datos reutilizados bajo la Licencia de
Datos Abiertos – Uruguay (Decreto 54/017). Versión no oficial: verificá la vigencia en IMPO antes de citar.

## Desarrollo

- `npm test`: pruebas de la lógica (vitest)
- `npm run e2e`: pruebas de punta a punta en el navegador (Playwright + axe). Compila la app y la levanta con una base
  aparte (`.e2e/`) que se reinicia antes de cada prueba; tu base `data/lector.db` no se toca. La primera vez, si no
  tenés Chromium para Playwright: `npx playwright install chromium`. Plan y resultados: `replica/test-plan.md`,
  `replica/bugs.md`.
- `npm run db:generate`: genera migraciones tras cambiar `src/db/schema.ts`
- Diseño y plan: `replica/`
