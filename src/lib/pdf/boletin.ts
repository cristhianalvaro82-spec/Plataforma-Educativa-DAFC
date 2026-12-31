import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import { mostrar, NOTA_MINIMA, type Pesos } from "@/lib/notas/calculo";

/** Datos de un boletín (un estudiante, un periodo). */
export type FilaBoletin = { codigo: string; asignatura: string; valores: (number | null)[] };
export type Boletin = {
  estudiante: { numero: number | null; apellidos: string; nombres: string; cedula: string | null };
  filas: FilaBoletin[];
  promedio: number | null;
};
export type DatosBoletin = {
  institucion: { nombre: string; amie: string; lugar: string };
  curso: string; anio: string; periodo: number; nombrePeriodo: string; pesos: Pesos;
  tutor: string; certificado: string | null; // fecha de certificación ya formateada
  fondo: Uint8Array | null; logo: { datos: Uint8Array; tipo: "png" | "jpg" } | null;
  pie: [string, string][];
};

const AZUL = rgb(1 / 255, 22 / 255, 129 / 255);
const MORADO = rgb(0x4b / 255, 0x4a / 255, 0x8e / 255);
const ROJO = rgb(225 / 255, 1 / 255, 8 / 255);
const GRIS = rgb(0.35, 0.35, 0.35);
const CLARO = rgb(0.93, 0.945, 0.98);
const BORDE = rgb(0.72, 0.77, 0.92);
const A4: [number, number] = [595.28, 841.89];
// La imagen de fondo mide 999 × 1414 px y cubre toda la página.
const px = (v: number) => (v / 999) * A4[0];
const py = (v: number) => A4[1] - (v / 1414) * A4[1];

function centrado(p: PDFPage, texto: string, y: number, f: PDFFont, size: number, color = AZUL, cx = A4[0] / 2) {
  p.drawText(texto, { x: cx - f.widthOfTextAtSize(texto, size) / 2, y, size, font: f, color });
}

/** Recorta un texto para que quepa en un ancho (añade "…"). */
function cabe(texto: string, f: PDFFont, size: number, ancho: number) {
  if (f.widthOfTextAtSize(texto, size) <= ancho) return texto;
  let t = texto;
  while (t.length > 1 && f.widthOfTextAtSize(t + "…", size) > ancho) t = t.slice(0, -1);
  return t + "…";
}

/** Genera un PDF con un boletín por página (en la hoja membretada oficial). */
export async function crearBoletines(d: DatosBoletin, boletines: Boletin[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Boletín de calificaciones · ${d.curso} · ${d.nombrePeriodo}`);
  pdf.setCreator(d.institucion.nombre);
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const negrita = await pdf.embedFont(StandardFonts.HelveticaBold);
  let fondo: PDFImage | null = null, logo: PDFImage | null = null;
  try { if (d.fondo) fondo = await pdf.embedPng(d.fondo); } catch { fondo = null; }
  try { if (d.logo) logo = d.logo.tipo === "png" ? await pdf.embedPng(d.logo.datos) : await pdf.embedJpg(d.logo.datos); } catch { logo = null; }

  const anual = d.periodo === 4;
  const columnas = anual
    ? ["1.er trim.", "2.º trim.", "3.er trim.", "Promedio final"]
    : [`Formativa (${d.pesos.insumos} %)`, `Sumativa (${d.pesos.proyecto + d.pesos.examen} %)`, "Nota del trimestre"];

  for (const b of boletines) {
    const p = pdf.addPage(A4);
    if (fondo) p.drawImage(fondo, { x: 0, y: 0, width: A4[0], height: A4[1] });
    // Logo de la U.E. en la esquina derecha, sobre "Ministerio de Educación, Deporte y Cultura".
    if (logo) {
      const alto = 44, ancho = alto * (logo.width / logo.height);
      p.drawImage(logo, { x: px(851) - ancho / 2, y: py(20) - alto, width: ancho, height: alto });
    }
    // Bloque de la institución, centrado entre los dos logos.
    let y = py(84);
    centrado(p, "UNIDAD EDUCATIVA", y, negrita, 8.5); y -= 13;
    centrado(p, `“${d.institucion.nombre.replace(/^\s*(unidad educativa|u\.\s*e\.)\s*/i, "").replace(/["“”]/g, "").trim().toLocaleUpperCase("es-EC")}”`, y, negrita, 11); y -= 12;
    if (d.institucion.amie) { centrado(p, `AMIE ${d.institucion.amie}`, y, negrita, 7.5, MORADO); y -= 10; }
    centrado(p, d.institucion.lugar, y, normal, 6.5, MORADO);

    // Título y datos del estudiante.
    y = py(250);
    centrado(p, "BOLETÍN DE CALIFICACIONES", y, negrita, 14); y -= 16;
    centrado(p, `${d.nombrePeriodo.toUpperCase()} · AÑO LECTIVO ${d.anio}`, y, negrita, 9.5, GRIS); y -= 26;
    const x0 = 70, ancho = A4[0] - 140;
    const dato = (et: string, val: string, x: number, yy: number) => {
      p.drawText(et, { x, y: yy, size: 8.5, font: negrita, color: GRIS });
      p.drawText(val, { x: x + negrita.widthOfTextAtSize(et, 8.5) + 4, y: yy, size: 9.5, font: normal, color: rgb(0, 0, 0) });
    };
    dato("Estudiante:", cabe(`${b.estudiante.apellidos} ${b.estudiante.nombres}`, normal, 9.5, 300), x0, y);
    dato("N.º:", String(b.estudiante.numero ?? ""), x0 + ancho - 60, y); y -= 15;
    dato("Cédula:", b.estudiante.cedula ?? "—", x0, y);
    dato("Curso:", cabe(d.curso, normal, 9.5, 250), x0 + 170, y); y -= 22;

    // Tabla de asignaturas.
    const wCod = 38, wVal = anual ? 62 : 82, wAsig = ancho - wCod - wVal * columnas.length;
    const fila = (yy: number, alto: number, celdas: { t: string; f: PDFFont; s: number; c?: ReturnType<typeof rgb>; centro?: boolean }[], fondoFila?: ReturnType<typeof rgb>) => {
      let x = x0;
      const anchos = [wCod, wAsig, ...columnas.map(() => wVal)];
      celdas.forEach((c, i) => {
        const w = anchos[i];
        p.drawRectangle({ x, y: yy - alto, width: w, height: alto, borderColor: BORDE, borderWidth: 0.6, color: fondoFila });
        const t = cabe(c.t, c.f, c.s, w - 8);
        const tx = c.centro ? x + (w - c.f.widthOfTextAtSize(t, c.s)) / 2 : x + 5;
        p.drawText(t, { x: tx, y: yy - alto / 2 - c.s / 2.8, size: c.s, font: c.f, color: c.c ?? rgb(0, 0, 0) });
        x += w;
      });
    };
    const enc = [{ t: "Cód.", f: negrita, s: 8, c: rgb(1, 1, 1), centro: true }, { t: "Asignatura", f: negrita, s: 8, c: rgb(1, 1, 1) },
      ...columnas.map((t) => ({ t, f: negrita, s: anual ? 7.5 : 7.5, c: rgb(1, 1, 1), centro: true }))];
    fila(y, 20, enc, AZUL); y -= 20;
    // En un trimestre, formativa y sumativa son parciales (no se comparan con 7): solo la nota va en rojo.
    const nota = (n: number | null, fuerte = false, colorear = true) => ({
      t: n == null ? "—" : mostrar(n), f: fuerte ? negrita : normal, s: 9, centro: true, c: colorear && n != null && n < NOTA_MINIMA ? ROJO : undefined,
    });
    b.filas.forEach((r, i) => {
      const ultima = columnas.length - 1;
      fila(y, 17, [{ t: r.codigo, f: normal, s: 8.5, centro: true }, { t: r.asignatura, f: normal, s: 8.5 },
        ...r.valores.map((v, k) => nota(v, k === ultima, anual || k === ultima))], i % 2 ? CLARO : undefined);
      y -= 17;
    });
    // Promedio general.
    {
      const w = ancho - wVal;
      p.drawRectangle({ x: x0, y: y - 20, width: w, height: 20, borderColor: BORDE, borderWidth: 0.6, color: CLARO });
      p.drawText("PROMEDIO GENERAL", { x: x0 + w - negrita.widthOfTextAtSize("PROMEDIO GENERAL", 9) - 8, y: y - 13.5, size: 9, font: negrita, color: AZUL });
      p.drawRectangle({ x: x0 + w, y: y - 20, width: wVal, height: 20, borderColor: BORDE, borderWidth: 0.6, color: CLARO });
      const t = b.promedio == null ? "—" : mostrar(b.promedio);
      p.drawText(t, { x: x0 + w + (wVal - negrita.widthOfTextAtSize(t, 10)) / 2, y: y - 14, size: 10, font: negrita, color: b.promedio != null && b.promedio < NOTA_MINIMA ? ROJO : AZUL });
      y -= 32;
    }
    p.drawText("Escala de 1,00 a 10,00 con dos decimales, sin redondeo. La nota mínima para aprobar es 7,00.", { x: x0, y, size: 7.5, font: normal, color: GRIS });
    y -= 11;
    if (d.certificado) {
      p.drawText(`Notas certificadas por el tutor del curso el ${d.certificado}.`, { x: x0, y, size: 7.5, font: normal, color: GRIS });
    } else {
      p.drawText("Notas aún no certificadas por el tutor del curso.", { x: x0, y, size: 7.5, font: negrita, color: ROJO });
    }

    // Firmas a mano: tutor y representante.
    const yf = Math.min(y - 85, py(1150));
    const firma = (cx: number, nombre: string, cargo: string) => {
      p.drawLine({ start: { x: cx - 95, y: yf }, end: { x: cx + 95, y: yf }, thickness: 0.7, color: rgb(0, 0, 0) });
      if (nombre) centrado(p, cabe(nombre, negrita, 8.5, 200), yf - 12, negrita, 8.5, rgb(0, 0, 0), cx);
      centrado(p, cargo, yf - (nombre ? 23 : 12), normal, 8, GRIS, cx);
    };
    firma(x0 + ancho * 0.25, d.tutor, "TUTOR/A DEL CURSO");
    firma(x0 + ancho * 0.75, "", "REPRESENTANTE LEGAL");

    // Pie de la hoja oficial (dirección del Ministerio).
    let yp = py(1312);
    for (const [et, val] of d.pie) {
      const xe = px(140);
      if (et) p.drawText(et, { x: xe, y: yp, size: 6.5, font: negrita, color: MORADO });
      p.drawText(val, { x: xe + (et ? negrita.widthOfTextAtSize(et, 6.5) + 3 : 0), y: yp, size: 6.5, font: normal, color: MORADO });
      yp -= 9;
    }
  }
  return pdf.save();
}
