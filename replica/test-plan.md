# Plan de pruebas: Lector normativo

Fecha: 2026-12-07 · Entorno: local, app compilada (`next build && next start`), base aparte `.e2e/lector.db` con CPP y CP
de muestra (`test/fixtures`), `E2E=1`. Se reinicia antes de cada prueba (`POST /api/test/reset`).

Correr: `npm run e2e` (compila y levanta el servidor solo) · `npm test` (lógica, vitest).

Cada prueba automática falla además si hay errores de consola, errores de página o respuestas 5xx, y revisa
accesibilidad con axe (WCAG 2.1 A y AA) en las pantallas que recorre.

No aplican (uso personal, un solo usuario, sin servidor ni cuentas): sesión vencida, datos de otro usuario, pagos,
correo, OAuth, zona horaria del visitante (las fechas son civiles, sin hora). Red lenta / sin conexión: todo es local.

| caso | flujo | tipo | pasos | esperado | auto | resultado |
| --- | --- | --- | --- | --- | --- | --- |
| F01-H1 | buscar y leer | feliz | inicio → «imparciales» → resultado → artículo | 1 resultado; abre CPP art. 2 en pantalla; sin fallas de a11y | e2e | ok |
| F01-E1 | | borde: sin tildes | buscar «victima» | encuentra «víctima» | e2e | ok |
| F01-E2 | | borde: cero resultados | buscar «zzxqw» | mensaje de ningún resultado | e2e | ok |
| F01-E3 | | borde: vacía, símbolos FTS, 2.000 caracteres | `q=`, `"*() OR NEAR`, «pena »×400 | sin error 500 | e2e | ok |
| F01-E4 | | buscar en la norma | «víctima» en la barra del documento | coincidencias resaltadas | e2e | ok |
| F01-E5 | | borde: 390 px | todas las pantallas | sin desborde horizontal | e2e | ok |
| F02-H1 | ir directo | feliz | «cpp 266» | abre el artículo con ancla | e2e | ok |
| F02-H2 | | variantes | «CP art. 310 bis», «cp artículo 310-bis», «Ley 19.293 art. 81», «ley 19293», «19.293» | destino correcto | e2e | ok |
| F02-N1 | | negativo: no cargado | «cpp 999», «ley 19.580» | aviso + resultados por texto | e2e | ok |
| F02-N2 | | negativo: documento inexistente | `/doc/no-existe` | 404 con página propia | e2e | ok |
| F03-H1 | refinar | feliz | filtrar por norma CP | solo resultados del CP; «Quitar filtros» | e2e | ok |
| F03-H2 | | buscar dentro | «pena» + «homicidio» | consulta sumada; aparece Homicidio | e2e | ok |
| F03-E1 | | borde: filtro sin resultados | desde 2030 | cero resultados, se puede quitar el filtro | e2e | ok |
| F03-N1 | | negativo: parámetros basura | años no numéricos, orden y página inválidos | sin 500 | e2e | ok |
| F04-H1 | cadena normativa | feliz | vincular CPP 266 → CP 310 (doble clic), seguirlo, «Volver» | 1 vínculo; visible en ambos lados; vuelve al art. 266 | e2e | ok |
| F04-N1 | | negativo: destino no cargado | «ley 19.580 art. 5» | error claro, lo escrito se conserva, 0 vínculos | e2e | ok |
| F04-N2 | | negativo: consigo mismo; quitar | «cp 2» desde CP 2; crear y quitar | error; quitar deja 0 | e2e | ok |
| F05-H1 | guardar y retomar | feliz | favorito de artículo → Favoritos → volver | 1 favorito, `aria-pressed`, vuelve al artículo | e2e | ok |
| F05-H2 | | borde: tildes, emoji, 2.800 caracteres, doble clic | nota de docencia | 1 nota; se ve en Mis notas y en la búsqueda | e2e | ok |
| F05-N1 | | negativo: nota en blanco | solo espacios | no se guarda | e2e | ok |
| F05-M1 | | borde: norma actualizada desde que se anotó | reimportar con cambios | la nota sigue; artículo marcado si desaparece | vitest (hito 2) | ok |
| F06-H1 | citar | feliz | Citar → Copiar → Esc | portapapeles con «art. 266» y la norma; diálogo cierra | e2e | ok |
| F07-H1 | sentencias | feliz | cargar con citas; descartar 1; vincular las otras | 2 vínculos, 1 descarte; panel sigue abierto; «Citado por» en el art. 266 | e2e | ok (tras BUG-002) |
| F07-N1 | | negativo: texto en blanco; doble envío | | error, campos conservados; 1 sentencia | e2e | ok |
| F07-H2 | | historia por IUE | 2 sentencias misma IUE → «Es la instancia anterior» | cadena de 2 desde ambas | e2e | ok |
| F07-N2 | | borrar con confirmación | cancelar y aceptar | cancelar no borra; aceptar borra y vuelve a la lista | e2e | ok |
| F08-H1 | punto de lectura | feliz | leer hasta art. 266 → inicio → reabrir | «Seguir leyendo»; aviso «Seguías en»; «Ir ahí» | e2e | ok |
| F08-E1 | | teclado | Tab hasta «Ir ahí» y Enter | llega en menos de 60 Tab | e2e | ok |
| A11Y-1 | todas | a11y | 9 pantallas + documento + índice, escritorio y 390 px | WCAG A/AA sin fallas, sin desborde | e2e | ok (tras BUG-001 y BUG-003) |
| A11Y-2 | | menú móvil con teclado | foco en «Menú» + Enter | se abre, cumple | e2e | ok |
| A11Y-3 | | índice con teclado | plegar / desplegar Libro I | no navega; `aria-expanded` cambia | e2e | ok |
| SEG-1 | rutas de prueba | seguridad | sin `E2E=1`, o con la base real | 404: nunca se puede vaciar `data/lector.db` | vitest | ok |
| M-1 | importar de IMPO | manual | `npm run import -- --corpus` | sin cambios en reimportación | manual (hecho en corpus) | ok |
| M-2 | skill | manual | `npm run skill` y usarla en un chat | consultas responden | manual (hecho) | ok |

Resultado: 31 pruebas de punta a punta y 59 de lógica, todas en verde; tres corridas seguidas sin fallas intermitentes.
