import ExcelJS from "exceljs";
import { cargarClase, nombreCurso } from "@/lib/notas/datos";
import { notaTrimestre, promedioInsumos } from "@/lib/notas/calculo";

export const dynamic = "force-dynamic";

/** Excel de un trimestre: lista del curso con las notas actuales, listo para completar y subir. */
export async function GET(req: Request, { params }: { params: Promise<{ clase: string }> }) {
  const { clase: claseId } = await params;
  const t = Number(new URL(req.url).searchParams.get("t")) || 1;
  const d = await cargarClase(claseId);
  if (!d || ![1, 2, 3].includes(t)) return new Response("No encontrado", { status: 404 });
  const { clase, estudiantes, porTrim, nombresInsumos, pesos } = d;
  const cols = Math.max(d.numInsumos[t], 5);

  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet(`Trimestre ${t}`, { views: [{ state: "frozen", ySplit: 3, xSplit: 3 }] });
  hoja.addRow([`${clase.asignatura} · ${nombreCurso(clase.curso)}${clase.curso.especialidad ? ` · ${clase.curso.especialidad}` : ""} · Trimestre ${t}`]);
  hoja.addRow([`Nota = promedio de insumos ${pesos.insumos} % + proyecto ${pesos.proyecto} % + examen ${pesos.examen} %. Escribe notas de 0 a 10. No cambies las tres primeras columnas.`]);
  hoja.getRow(1).font = { bold: true, size: 13, color: { argb: "FF011681" } };
  hoja.getRow(2).font = { italic: true, size: 9, color: { argb: "FF555555" } };
  const enc = ["N.º", "Cédula", "Apellidos y nombres",
    ...Array.from({ length: cols }, (_, i) => (nombresInsumos[t][i] ? `Insumo ${i + 1}: ${nombresInsumos[t][i]}` : `Insumo ${i + 1}`)),
    "Proyecto", "Examen", "Promedio insumos (referencia)", "Nota trimestre (referencia)"];
  hoja.addRow(enc);
  const f3 = hoja.getRow(3);
  f3.height = 30;
  enc.forEach((h, i) => {
    const c = f3.getCell(i + 1);
    const ref = h.includes("referencia");
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: ref ? "FF8A8A8A" : i >= 3 + cols ? "FFE10108" : i >= 3 ? "FF1E3067" : "FF011681" } };
    c.font = { bold: true, color: { argb: "FFFFFFFF" } };
    c.alignment = { wrapText: true, vertical: "middle", horizontal: i >= 3 ? "center" : "left" };
    hoja.getColumn(i + 1).width = i === 2 ? 40 : i === 1 ? 13 : i === 0 ? 5 : ref ? 14 : 11;
  });
  hoja.getColumn(2).numFmt = "@";
  for (const e of estudiantes) {
    const n = porTrim[t][e.id];
    const ins = Array.from({ length: cols }, (_, i) => n?.insumos[i] ?? null);
    hoja.addRow([e.numero, e.cedula ?? "", `${e.apellidos} ${e.nombres}`, ...ins, n?.proyecto ?? null, n?.examen ?? null,
      n ? promedioInsumos(n.insumos) : null, n ? notaTrimestre(n, pesos) : null]);
  }
  for (let c = 4; c <= enc.length; c++) hoja.getColumn(c).numFmt = "0.00";

  const buf = await libro.xlsx.writeBuffer();
  const nombre = `Notas ${clase.asignatura} ${clase.curso.grado} ${clase.curso.paralelo} T${t}`
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w .-]/g, "");
  return new Response(buf, {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="${nombre}.xlsx"`,
    },
  });
}
