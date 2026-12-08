# Bugs

Encontrados en la revisión de calidad del 2026-12-07 (Chromium 1440 px y 390 px). Solo lo reproducido.

| id | sev | título | estado |
| --- | --- | --- | --- |
| BUG-001 | S3 | A−/A+: el nombre accesible no incluye el texto visible | corregido |
| BUG-002 | S3 | Citas detectadas: el panel se cierra al vincular la última | corregido |
| BUG-003 | S3 | Índice: enlace dentro del desplegable (controles anidados) | corregido |

Sin S1 ni S2.

### BUG-001: A−/A+ con nombre accesible distinto del texto visible

- Severidad: S3 · Flujo: lector (F01) · Pantalla: S03 documento
- Pasos: abrir cualquier norma; inspeccionar los botones de tamaño de letra (o pasar axe).
- Esperado: el nombre accesible contiene «A−» / «A+» (WCAG 2.5.3, «Label in Name»), para que el control por voz los encuentre diciendo lo que se ve.
- Real: `aria-label="Achicar texto"` reemplaza al texto visible.
- Evidencia: axe `label-content-name-mismatch` (serious) en F01-H1, F04-H1, F05-H2, F06-H1, F07-H1/H2.
- Arreglo: texto visible + aclaración solo para lectores («A− (achicar texto)»).

### BUG-002: el panel de citas se cierra al confirmar la última pendiente

- Severidad: S3 · Flujo: F07 · Pantalla: S03 sentencia
- Pasos: cargar una sentencia con citas; «Vincular las N» (o vincular la última una por una).
- Esperado: el panel queda abierto y muestra «Ya vinculadas».
- Real: se pliega solo: su apertura dependía de que hubiera pendientes y el servidor lo vuelve a pintar tras la acción. Parece que no pasó nada.
- Evidencia: F07-H1 (no encontraba el título «Ya vinculadas»).
- Arreglo: `Disclosure`, un desplegable que decide su apertura solo al montarse y después respeta lo que hizo el usuario.

### BUG-003: índice de la norma con enlaces dentro de los desplegables

- Severidad: S3 · Flujo: F01 (llegar al artículo por el índice) · Pantalla: S06 índice
- Pasos: abrir el índice de una norma; recorrerlo con teclado o lector de pantalla.
- Esperado: un control para plegar y otro para ir a la división.
- Real: el enlace estaba dentro del `<summary>`: un control interactivo dentro de otro. Según el navegador y el lector, Enter navega o despliega, y se anuncia de forma confusa.
- Evidencia: axe `nested-interactive` (serious), A11Y-1.
- Arreglo: botón propio con `aria-expanded` / `aria-controls` («Plegar Libro I») y el enlace al lado. Prueba A11Y-3.

### BUG-004: la búsqueda fallaba (error 500) si coincidía un artículo sin texto propio

- Severidad: S2 · Flujo: buscar (F01, F03) · Pantalla: S02 resultados
- Pasos: buscar «artículo» (o «ley», o «pena» hasta la página donde aparece el artículo afectado) en la base real.
- Esperado: la lista de resultados.
- Real: error del servidor. Los artículos que en IMPO solo traen una nota (177 en la base) no tienen texto; el fragmento
  de la búsqueda salía nulo y la página fallaba al pintarlo. En la base real: 176 coincidencias para «artículo», 103
  para «ley», 1 para «pena».
- Evidencia: encontrado al probar la vista por norma (F03-H3); reproducido en la vista por artículo antes del arreglo.
  Las pruebas no lo vieron antes porque ninguna buscaba una palabra que caiga en esos artículos.
- Arreglo: si el texto no tiene fragmento, se toma de la columna que coincidió (nota o título); el componente tolera
  un fragmento vacío. Prueba de regresión en `test/hito3.test.ts`.

## Para revisar (no reproducido como falla)

- ~~Favorito: el botón cambiaba de nombre («Guardar…» / «Quitar…») y además usaba `aria-pressed`.~~ Arreglado el 2026-12-08: nombre fijo «Marcar … como favorito» y el estado solo en `aria-pressed` (F05-H1 lo verifica).
- Sin probar con un lector de pantalla real (NVDA/VoiceOver): axe cubre reglas, no la experiencia.
- Solo Chromium: Firefox y Safari no están instalados en este entorno.
