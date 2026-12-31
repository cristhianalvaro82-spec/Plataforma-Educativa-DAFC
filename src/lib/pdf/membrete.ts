import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import type { DatosInstitucion } from "@/lib/word/membrete";

/** Hoja membretada oficial para documentos PDF (mismo diseño que los Word). */
export const A4: [number, number] = [595.28, 841.89];
export const AZUL = rgb(1 / 255, 22 / 255, 129 / 255);
export const MORADO = rgb(0x4b / 255, 0x4a / 255, 0x8e / 255);
export const ROJO = rgb(225 / 255, 1 / 255, 8 / 255);
export const GRIS = rgb(0.35, 0.35, 0.35);
export const CLARO = rgb(0.93, 0.945, 0.98);
export const BORDE = rgb(0.72, 0.77, 0.92);
export const NEGRO = rgb(0, 0, 0);
// La imagen de fondo mide 999 × 1414 px y cubre toda la página.
export const px = (v: number) => (v / 999) * A4[0];
export const py = (v: number) => A4[1] - (v / 1414) * A4[1];

export function centrado(p: PDFPage, texto: string, y: number, f: PDFFont, size: number, color = AZUL, cx = A4[0] / 2) {
  p.drawText(texto, { x: cx - f.widthOfTextAtSize(texto, size) / 2, y, size, font: f, color });
}

/** Recorta un texto para que quepa en un ancho (añade "…"). */
export function cabe(texto: string, f: PDFFont, size: number, ancho: number) {
  if (f.widthOfTextAtSize(texto, size) <= ancho) return texto;
  let t = texto;
  while (t.length > 1 && f.widthOfTextAtSize(t + "…", size) > ancho) t = t.slice(0, -1);
  return t + "…";
}

/** Prepara fuentes e imágenes y devuelve una función que crea páginas ya membretadas. */
export async function prepararMembrete(pdf: PDFDocument, inst: DatosInstitucion) {
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const negrita = await pdf.embedFont(StandardFonts.HelveticaBold);
  let fondo: PDFImage | null = null, logo: PDFImage | null = null;
  try { if (inst.oficial) fondo = await pdf.embedPng(new Uint8Array(inst.oficial.fondo)); } catch { fondo = null; }
  try {
    if (inst.logo) logo = inst.logo.tipo === "png" ? await pdf.embedPng(new Uint8Array(inst.logo.datos)) : await pdf.embedJpg(new Uint8Array(inst.logo.datos));
  } catch { logo = null; }
  const lugar = [inst.canton, inst.provincia].every(Boolean)
    ? `${inst.canton} – ${inst.provincia} - Ecuador`.toLocaleUpperCase("es-EC") : inst.oficial?.lugar ?? "";
  const nombre = inst.nombre.replace(/^\s*(unidad educativa|u\.\s*e\.)\s*/i, "").replace(/["“”]/g, "").trim().toLocaleUpperCase("es-EC");

  /** Nueva página con el membrete. Devuelve la página y el alto (y) donde empieza el contenido y donde termina. */
  const pagina = () => {
    const p = pdf.addPage(A4);
    if (fondo) p.drawImage(fondo, { x: 0, y: 0, width: A4[0], height: A4[1] });
    if (logo) {
      const alto = 44, ancho = alto * (logo.width / logo.height);
      p.drawImage(logo, { x: px(851) - ancho / 2, y: py(20) - alto, width: ancho, height: alto });
    }
    let y = py(84);
    centrado(p, "UNIDAD EDUCATIVA", y, negrita, 8.5); y -= 13;
    centrado(p, `“${nombre}”`, y, negrita, 11); y -= 12;
    if (inst.codigoAmie) { centrado(p, `AMIE ${inst.codigoAmie}`, y, negrita, 7.5, MORADO); y -= 10; }
    centrado(p, lugar, y, normal, 6.5, MORADO);
    let yp = py(1312);
    for (const [et, val] of inst.oficial?.pie ?? []) {
      const xe = px(140);
      if (et) p.drawText(et, { x: xe, y: yp, size: 6.5, font: negrita, color: MORADO });
      p.drawText(val, { x: xe + (et ? negrita.widthOfTextAtSize(et, 6.5) + 3 : 0), y: yp, size: 6.5, font: normal, color: MORADO });
      yp -= 9;
    }
    return { p, arriba: py(215), abajo: py(1225) };
  };
  return { normal, negrita, pagina };
}
