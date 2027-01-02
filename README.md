# lector-normativo-uy

Lector anotado de normativa penal y procesal penal uruguaya, con sentencias y calculadoras jurídicas. Es una app personal,
para una sola persona: corre en tu computadora y, si querés, también en un servidor propio con contraseña.

- **Explorar y buscar**: normas de IMPO y sentencias, con filtros, referencias directas (`cpp 266`) y vigencia.
- **Sentencias**: carga a mano, desde un PDF o desde un enlace del Poder Judicial; citas detectadas e historia del caso.
- **Calcular**: calculadoras laborales, tributarias, civiles, inmobiliarias, de deuda y procesales.
- **Notas, favoritos y vínculos** propios sobre cada artículo o sentencia.
- **Importar**: agregar o actualizar una norma pegando su dirección de IMPO.

## Inicio rápido

Hace falta git y Node.js 22 o superior (https://nodejs.org).

```bash
git clone <dirección-del-repositorio> lector-normativo-uy
cd lector-normativo-uy
npm install
npm run import -- --corpus
npm run dev
```

Abrí http://127.0.0.1:3000. Las próximas veces alcanza con `npm run dev` dentro de la carpeta. En tu computadora no pide
contraseña.

## Cargar normas desde IMPO

Desde la app, en *Importar*, o por comando con la dirección de la norma en IMPO (se puede pasar más de una):

```bash
npm run import -- https://www.impo.com.uy/bases/codigo-proceso-penal-2017/19293-2014 https://www.impo.com.uy/bases/codigo-penal/9155-1933
```

El corpus completo (Constitución, CP, CPP, CPP de 1980, CGP, Código de la Niñez y la Adolescencia y 25 leyes y decretos-ley
penales, procesales y de ejecución, incluida la LUC) está en `corpus.txt`. Para cargarlo o actualizarlo todo:

```bash
npm run import -- --corpus
```

Volver a correr el mismo comando actualiza la norma: nunca borra artículos ni tus notas, y avisa si cambió el texto
de un artículo que tenga notas tuyas. Las versiones anteriores del texto se guardan. La base queda en `data/lector.db` (respaldala: es un solo archivo).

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

**Sentencias repetidas**: al guardar y al editar, la app rechaza una sentencia que ya está cargada. «87», «087/23» y «87/2023»
del mismo tribunal son la misma, aunque la sede esté escrita de otra forma; si el número trae año, manda ese y no el de la
fecha. Una definitiva y una interlocutoria con el mismo número son dos: el tipo sale de lo que la sentencia dice de sí misma
(«Vistos para sentencia definitiva») o de la «i» con que la BJN marca las interlocutorias («i87/2023»). Si el texto no lo
dice, la app pide esa «i». Las que ya estaban en la base no se tocan.

**Cédulas**: al guardar una sentencia se tapan los números de cédula que se reconocen en el texto. Es una ayuda, no una
anonimización: los nombres y otros datos quedan como vienen.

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

## Calculadoras

En *Calcular*, por grupo: laboral, tributario, inmobiliario, civil, deuda, procesal y herramientas. Son orientativas; cada
una dice en qué norma se basa y qué no contempla. Si falta un dato no calculan: un campo vacío no es cero.

Hay valores que cambian con el tiempo. Revisalos antes de usar un resultado:

| Valor | Dónde | Cómo se actualiza |
| --- | --- | --- |
| IPC | Reajuste e intereses | `npm run update-ipc` (ver abajo) |
| BPC | Salario, aportes patronales, desempleo, IASS, IRPF independiente y Valores tributarios | Sola, cada lunes: `src/data/valores.json` |
| Tasas de aportes fijadas por ley | Salario, aportes patronales y liquidación de egreso | `src/lib/valores.ts`. No vencen: se muestran con su norma y la fecha de la última revisión |
| Tasa del Fondo de Garantía | Salario y aportes patronales | `src/lib/valores.ts`. La fija la ley y no vence, pero el Poder Ejecutivo puede reducirla o suspenderla: se carga a mano |
| Tabla del BPS | BPS unipersonal | `src/lib/valores.ts` |
| Salario mínimo | Valores tributarios | A mano, en `src/data/valores.json` («proximos»); la tarea de los lunes lo pasa a vigente |
| Tope jubilatorio | Salario, aportes patronales y Valores tributarios | Solo, cada lunes: `src/data/valores.json` |
| Recargo por mora del BPS | Intereses | `src/lib/valores.ts` (la tarea avisa si cambió). Para una fecha sin revisar, la pantalla lo avisa |
| UR y UI | Actualización por UR, honorarios, IRPF fraccionamiento, IRPF inmueble y Reajuste por UI | Solas, cada lunes: `src/data/valores.json`. Se ofrecen con su fecha; no se completan solas |
| Tasa del BSE | Aportes patronales | No se guarda: está en la póliza de cada empresa |

Hay un solo sistema: los datos están en `src/data/valores.json` (y las tablas, en `src/lib/valores.ts`) y todo se lee por
`src/lib/valores.ts`, con las fechas en que rige cada valor, su norma y su enlace. Las calculadoras usan el que corresponde a la
fecha del cálculo. Si no hay uno revisado para esa fecha, avisan y piden escribirlo a mano: no usan el anterior. Cuando un valor
deja de regir, la tarea de los lunes lo guarda en «anteriores»; de la UI guarda también los días pasados. Si una fuente falla,
queda el valor anterior, *Valores tributarios* dice cuál no se pudo confirmar y la tarea termina en rojo (GitHub avisa por correo).

## Días declarados inhábiles

Calcular → Plazos procesales → «Ver y confirmar días inhábiles». Las declaraciones entran **pendientes** y no cambian
ningún cálculo hasta que las confirmes, después de revisar las fechas y el alcance en la resolución. Sin alcance definido
no se puede confirmar. Vienen cargadas las de 2026; las anteriores no están.

La app revisa las noticias y circulares de www.poderjudicial.gub.uy al arrancar y al abrir la calculadora, si pasaron más de
24 horas, o con «Revisar ahora». Lo hace después de responder: el cálculo no espera. La revisión solo crea pendientes, marcadas
«sin cotejar», y avisa si una publicación cambió; nunca confirma, descarta ni modifica una declaración. Reconoce las publicaciones
por el título y el copete. Avisa los números de circular que no aparecen en el listado. Si la app publicada está apagada, revisa
al volver a encenderse.

El registro vive en la base de cada
instalación: lo que confirmes en tu computadora no pasa a la app publicada, ni al revés. No se aplican al cómputo de pena, a la
prescripción ni a la caducidad ante el TCA.

## IPC para reajustes e intereses

```bash
npm run update-ipc
```

baja del INE la serie mensual del IPC (Total País, desde julio de 1937) y actualiza `src/lib/ipc.json`; después hay que
volver a compilar. El INE publica cada mes el índice del mes anterior. Si la planilla cambió de base, le faltan meses o la
variación de diciembre de 2023 a diciembre de 2024 no da 5,49 %, no guarda nada. Las calculadoras de reajuste e intereses
muestran el último mes disponible y avisan cuando el que corresponde no está.

## Publicarla en un servidor propio

El repositorio trae un `Dockerfile` y una configuración de ejemplo para Fly.io (`fly.toml`). Definí como secretos del
servidor, nunca en el repositorio:

- `APP_PASSWORD`: la contraseña de ingreso, de 8 caracteres o más. Usá una larga y al azar: es la defensa principal.
- `AUTH_SECRET`: 32 caracteres o más al azar, para firmar la sesión, que dura 30 días.

Sin los dos, en producción la app queda cerrada. Cambiar cualquiera cierra las sesiones abiertas. La base va en un disco
persistente, en la ruta que indique `DB_PATH`. Es una base aparte de la de tu computadora.

**Intentos de ingreso**: tras 10 contraseñas equivocadas en 15 minutos, esa dirección IP espera (en IPv6, la red /64). Si entre
todas las direcciones pasan de 50, la respuesta a cada contraseña equivocada demora 3 segundos, con hasta 20 en espera a la
vez; la correcta entra siempre sin demora, salvo desde una dirección bloqueada. La IP se toma del encabezado `Fly-Client-IP`:
en otro proveedor hay que adaptarlo, porque sin él todas las visitas cuentan como una sola.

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

La base publicada se respalda desde el propio servidor con `scripts/respaldo-produccion.cjs` (las instrucciones están en el
archivo). La copia semanal encriptada va en un repositorio privado aparte.
Los respaldos y las exportaciones contienen tus notas y sentencias: no los subas al repositorio.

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
- `npm run typecheck`: revisión de tipos
- `npm run db:generate`: genera migraciones tras cambiar `src/db/schema.ts`
- Diseño y plan: `replica/`
