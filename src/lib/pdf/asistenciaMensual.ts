import { PDFDocument, rgb } from "pdf-lib";
import type { DatosInstitucion } from "@/lib/word/membrete";
import { A4, AZUL, BORDE, CLARO, GRIS, NEGRO, ROJO, cabe, centrado, prepararMembrete } from "./membrete";

const BLANCO = rgb(1, 1, 1);
const SOMBRA = rgb(0.9, 0.9, 0.9);
const AMBAR = rgb(0.7, 0.42, 0);

/** celda: "" asistió, "FI", "FJ", "A" (atraso), null sin clase (gris), " " en blanco (hoja vacía). */
export type FilaMensual = { numero: number | null; nombre: string; celdas: (string | null)[]; totales?: number[] };
export type HojaMensual = {
  titulo: string; subtitulo: string;
  datos: [string, string][]; // etiqueta, valor (de a dos por línea)
  leyenda: string;
  dias: { inicial: string; numero: string; hora?: string }[];
  totales?: string[];
  filas: FilaMensual[];
  firma: { nombre: string; cargo: string };
};

export async function crearHojaMensual(inst: DatosInstitucion, h: HojaMensual): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${h.titulo} · ${h.subtitulo}`);
  const { normal, negrita, pagina } = await prepararMembrete(pdf, inst);
  const x0 = 38, ancho = A4[0] - 76, wN = 16, wTot = h.totales ? 20 : 0, wNom = 150;
  const nTot = h.totales?.length ?? 0;
  const wDia = (ancho - wN - wNom - wTot * nTot) / Math.max(1, h.dias.length);

  let i = 0;
  for (;;) {
    const { p, arriba, abajo } = pagina();
    const celda = (x: number, w: number, yy: number, alto: number, t = "", f = normal, s = 7, centro = true, color = NEGRO, fondo?: ReturnType<typeof rgb>) => {
      p.drawRectangle({ x, y: yy - alto, width: w, height: alto, borderColor: BORDE, borderWidth: 0.5, color: fondo });
      if (t.trim()) {
        const tt = cabe(t, f, s, w - 2);
        p.drawText(tt, { x: centro ? x + (w - f.widthOfTextAtSize(tt, s)) / 2 : x + 3, y: yy - alto / 2 - s / 2.8, size: s, font: f, color });
      }
    };
    let y = arriba + 18;
    centrado(p, h.titulo, y, negrita, 13); y -= 15;
    centrado(p, h.subtitulo, y, negrita, 9, GRIS); y -= 20;
    for (let k = 0; k < h.datos.length; k += 2) {
      for (let m = 0; m < 2 && k + m < h.datos.length; m++) {
        const [et, val] = h.datos[k + m];
        const x = x0 + m * 270;
        p.drawText(et, { x, y, size: 8.5, font: negrita, color: GRIS });
        p.drawText(cabe(val, normal, 9, (h.datos.length === k + 1 ? 500 : 250) - negrita.widthOfTextAtSize(et, 8.5)), { x: x + negrita.widthOfTextAtSize(et, 8.5) + 4, y, size: 9, font: normal, color: NEGRO });
      }
      y -= 13;
    }
    p.drawText(h.leyenda, { x: x0, y, size: 7, font: normal, color: GRIS }); y -= 9;

    const hEnc = 30;
    celda(x0, wN, y, hEnc, "N.º", negrita, 6.5, true, BLANCO, AZUL);
    celda(x0 + wN, wNom, y, hEnc, "Apellidos y nombres", negrita, 7, false, BLANCO, AZUL);
    h.dias.forEach((d, k) => {
      const x = x0 + wN + wNom + k * wDia;
      p.drawRectangle({ x, y: y - hEnc, width: wDia, height: hEnc, borderColor: BORDE, borderWidth: 0.5, color: AZUL });
      centrado(p, d.inicial, y - 8, normal, 5.5, BLANCO, x + wDia / 2);
      centrado(p, d.numero, y - 17, negrita, 7, BLANCO, x + wDia / 2);
      if (d.hora) centrado(p, d.hora, y - 26, normal, 5.5, BLANCO, x + wDia / 2);
    });
    h.totales?.forEach((t, k) => celda(x0 + wN + wNom + h.dias.length * wDia + k * wTot, wTot, y, hEnc, t, negrita, 6.5, true, BLANCO, AZUL));
    y -= hEnc;

    const alto = 12.5, limite = abajo + 45;
    while (i < h.filas.length && y - alto >= limite) {
      const r = h.filas[i];
      const fondo = i % 2 ? CLARO : undefined;
      celda(x0, wN, y, alto, String(r.numero ?? i + 1), normal, 6.5, true, NEGRO, fondo);
      celda(x0 + wN, wNom, y, alto, r.nombre, normal, 6.5, false, NEGRO, fondo);
      r.celdas.forEach((v, k) => {
        const x = x0 + wN + wNom + k * wDia;
        if (v === null) return celda(x, wDia, y, alto, "", normal, 7, true, NEGRO, SOMBRA);
        if (v === "FI") return celda(x, wDia, y, alto, "FI", negrita, 5.5, true, ROJO, fondo);
        if (v === "FJ") return celda(x, wDia, y, alto, "FJ", negrita, 5.5, true, AZUL, fondo);
        if (v === "A") return celda(x, wDia, y, alto, "A", negrita, 7, true, AMBAR, fondo);
        if (v === "?") return celda(x, wDia, y, alto, "?", negrita, 7, true, rgb(0.45, 0.2, 0.6), fondo);
        celda(x, wDia, y, alto, v === "" ? "•" : "", normal, 7, true, GRIS, fondo);
      });
      r.totales?.forEach((v, k) => celda(x0 + wN + wNom + h.dias.length * wDia + k * wTot, wTot, y, alto, String(v), negrita, 7, true, NEGRO, fondo));
      y -= alto; i++;
    }
    if (i >= h.filas.length) {
      y = Math.max(y - 40, abajo + 22);
      p.drawLine({ start: { x: A4[0] / 2 - 95, y }, end: { x: A4[0] / 2 + 95, y }, thickness: 0.7, color: NEGRO });
      if (h.firma.nombre) centrado(p, cabe(h.firma.nombre, negrita, 8.5, 200), y - 11, negrita, 8.5, NEGRO);
      centrado(p, h.firma.cargo, y - (h.firma.nombre ? 21 : 11), normal, 7.5, GRIS);
      break;
    }
  }
  return pdf.save();
}

export function respuestaPdf(bytes: Uint8Array, nombre: string) {
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${nombre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9._-]+/g, "_")}"`,
      "Cache-Control": "no-store",
    },
  });
}
