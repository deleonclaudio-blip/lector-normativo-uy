// Nota de origen que exige la Licencia de Datos Abiertos – Uruguay (Decreto 54/017), con la que IMPO publica
// sus bases: proveedor, licencia, conjunto de datos usado y mención de los cambios hechos.

export const IMPO_LICENSE_NAME = "Licencia de Datos Abiertos – Uruguay";
export const IMPO_LICENSE_URL = "https://www.impo.com.uy/wp_impo/wp-content/uploads/2018/06/licencia-de-datos-abiertos.pdf";

/** Lo que CADEF cambia respecto del original (la licencia pide mencionarlo). */
export const IMPO_CHANGES =
  "CADEF reorganizó el texto por artículos y le agregó enlaces, marcas de vigencia y citas detectadas; puede diferir en el formato del original";

/** Nota de origen en texto plano, para exportaciones, impresión y el conector. */
export function impoSourceNote(sourceUrl: string | null | undefined): string {
  return `Fuente: IMPO – Centro de Información Oficial, base de normas${sourceUrl ? ` (${sourceUrl})` : ""}, bajo la ${IMPO_LICENSE_NAME} (${IMPO_LICENSE_URL}). ${IMPO_CHANGES}.`;
}
