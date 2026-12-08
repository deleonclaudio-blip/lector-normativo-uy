# Paridad con el original — 2026-12-07

Uso personal: este informe sirve como lista de faltantes, no para decidir un lanzamiento.

## Parity: 82.1 / 100

> Actualización 2026-12-08, tras separar el órgano de FT07 (FT37, descartado): funciones **96,8**; búsqueda 94,4.
> Actualización 2026-12-07, tras FT24 (importar sentencias): funciones **95,2** (antes 93,7). El puntaje de diseño no
> cambió; el total no se recalculó porque depende de ese número poco fiable.

features 93.7  (28 counted, must-haves 13 of 13 done)
layout   35.6  (3 screens compared)

## By area, weakest first
- búsqueda                      83.3  (4 features)
- navegación                    83.3  (2 features)
- lector                        91.7  (11 features)
- resultados                   100.0  (4 features)
- enlaces                      100.0  (3 features)
- favoritos                    100.0  (2 features)
- citar                        100.0  (1 features)
- general                      100.0  (1 features)

## Missing, in build order
- ~~[should] búsqueda: FT07 Búsqueda avanzada por tipo / número / rango de fechas / órgano~~ (hecho el 2026-12-08; el órgano pasó a FT37, descartado)
- [could] búsqueda: FT23 Modos de búsqueda (simple / profunda / guiada), partial  (simple y guiada (filtros por tipo, norma, años y orden); falta la profunda, que en el original parece del asistente IA (no confirmado))
- [could] lector: FT28 Lectura sin conexión de documentos guardados, partial  (todo el corpus y las notas son locales: funciona sin conexión en la computadora donde corre; no hay versión para el teléfono)
- [could] lector: FT20 Reportar error en un documento, partial  (tipo de nota "Revisar" como lista de pendientes; no se envía a nadie (uso propio))
- [could] navegación: FT21 Pestañas de trabajo múltiples, partial  (varias normas abiertas a la vez con las pestañas del navegador (la pila de «Volver» es por pestaña); no hay barra de pestañas propia)

## Left out on purpose (not scored)
- FT29 Asistente IA con respuestas citadas: fuera del primer corte
- FT30 Asistentes: comparar / resumir / analizar / redactar / transcribir / OCR: fuera del primer corte
- FT31 Calculadoras tributarias y financieras: fuera del primer corte
- FT32 Agenda de procuración por IUE: fuera de alcance; depende de servicios del Poder Judicial
- FT33 Corpus editorial de CADE (consolidación / notas / doctrina / índices): activo propio de CADE: no clonable; el clon arma corpus desde fuentes oficiales
- FT34 Consejos de salarios / módulo notarial / modelos: contenido de CADE
- FT35 Login y suscripción: uso propio: sin cuentas
- FT36 Marca y nombre 'EnCADEnados': marca de CADE

## Screens
- replica/clone-screens/S02-mobile.png      31.1
- replica/clone-screens/S01-mobile.png      32.1
- replica/clone-screens/S03-mobile.png      43.6

## Cómo leer los números

- **Funciones: 93,7.** Es el número que importa: los 13 imprescindibles están hechos. Sin reclasificar, el puntaje
  era 91,3. La diferencia sale de pasar FT21, FT23 y FT28 de `no` a `partial`, cada una con su motivo en
  `features.csv`. Ninguna pasó a `yes`.
- **Diseño: 35,6 («diferente»).** Es poco fiable y en buena parte buscado:
  - **Medición:** del original solo hay miniaturas del carrusel de Google Play, de 132 a 167 px de ancho, recortadas
    de `replica/screens/store/play-page.png`. No hay capturas propias porque no hay cuenta. Además, la proporción es
    distinta: la miniatura es 1:1,76 y el clon 1:2,16, con un 21–23 % de diferencia de alto.
  - **Diseño a propósito:**
    - **S01 inicio:** el original es un selector de modos con asistente de IA y una grilla de «asistentes». El clon
      es un buscador con la lista de normas.
    - **S02 resultados:** el original lista documentos en dos columnas (tipo y fecha). El clon lista artículos con
      el fragmento resaltado.
    - **S03 documento:** el original lleva la barra de herramientas abajo (Buscar, Disminuir, Aumentar, Favorito,
      Índice, Comentar). El clon la lleva fija arriba (buscar y tamaño), con Citar y Favorito en cada artículo.
- **Total 82,1:** promedio ponderado de los dos. Como el número de diseño es poco fiable, el total también.

## Diferencias de comportamiento

| flujo | el original | el clon | decisión |
| --- | --- | --- | --- |
| F01 buscar y leer | resultados por documento; después hay que buscar dentro del documento | resultados por artículo con el fragmento: un clic menos hasta el texto | mantener; vista «por norma» agregada (2026-12-07) |
| F02 ir directo | pasa por la lista de resultados | «cpp 266» abre el artículo | mantener (un paso menos) |
| F03 refinar | «Modificar búsqueda» con órgano | filtros sin órgano | el corpus es de leyes y códigos: el órgano siempre sería el Poder Legislativo |
| F04 cadena normativa | enlaces en las notas; volver al punto de lectura sin confirmar | enlaces de IMPO + vínculos propios + citas detectadas en sentencias; «Volver a …» y «Seguir leyendo» | mantener |
| F05 guardar | favoritos | favoritos + notas propias (nota, docencia, revisar) buscables + exportar a Markdown + respaldo | mantener |
| F06 citar | «Citar documento» | cuatro formatos, por norma y por artículo | mantener |
| Reportar error | lo envía a la editorial | nota «Revisar» como lista propia | mantener (no hay a quién enviarlo) |
| Acceso | cuenta y suscripción | sin cuentas, local | por diseño |
| Fuera del original | — | skill para usar el corpus en chats de Claude; historia del caso por IUE | — |

## Veredicto

**Cumple los criterios del paquete para publicar**: 13 de 13 imprescindibles, funciones 93,7 (mínimo 80) y ningún bug
S1 ni S2 abierto (`replica/bugs.md`). No llega a «mejor que el original» en los términos del paquete, porque
replica-entrepreneur no corrió y no hay filas de mejoras. Para uso propio esa etapa no aporta: se basa en reseñas de
usuarios del original.

## Lo próximo, en orden de utilidad para uso propio

1. ~~Importar una sentencia pegando su enlace~~ (hecho el 2026-12-07: sentencias de casación o su PDF por enlace,
   PDF subido y datos desde el texto pegado; la BJN está en mantenimiento y su ficha nueva queda por validar).
2. ~~Resultados agrupados por norma~~ (hecho el 2026-12-07: «Ver por artículo / norma» en los resultados).
3. ~~Detectar citas también en el texto de las normas~~ (hecho el 2026-12-08: enlaces en el texto y «citado en el texto de»).
4. ~~Botón de favorito con nombre fijo y `aria-pressed`~~ (hecho el 2026-12-08).
5. ~~FT07 órgano~~ (descartado el 2026-12-08: FT07 queda hecho con tipo, número y años; el órgano pasa a FT37 `skip`,
   porque en este corpus coincide con el tipo. Reconsiderar si se cargan decretos de varios órganos).
6. ~~Un enlace por artículo dentro de las listas de citas~~ (hecho el 2026-12-08, en normas y sentencias).

No recomiendo FT21 (barra de pestañas propia) ni una versión para el teléfono (FT28): la primera repite lo que ya
hace el navegador, y la segunda exige un servidor, que contradice la decisión de que todo sea local.
