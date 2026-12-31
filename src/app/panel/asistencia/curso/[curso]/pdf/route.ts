import { institucionParaWord } from "@/lib/word/institucion";
import { crearHojaMensual, respuestaPdf } from "@/lib/pdf/asistenciaMensual";
import { hoyEc, inicialDia, mesDe, nombreMes, validaMes } from "@/lib/asistencia/datos";
import { cargarAsistenciaCurso, LETRA } from "@/lib/asistencia/curso";

export const dynamic = "force-dynamic";

/** Reporte mensual de asistencia del curso (para que el tutor lo imprima, firme y entregue). */
export async function GET(req: Request, { params }: { params: Promise<{ curso: string }> }) {
  const { curso: cursoId } = await params;
  const mes = validaMes(new URL(req.url).searchParams.get("mes")) ?? mesDe(hoyEc());
  const d = await cargarAsistenciaCurso(cursoId, mes);
  if (!d) return new Response("No tienes acceso a este curso.", { status: 404 });
  const { inst } = await institucionParaWord(req, d.anio);
  const c = d.curso;
  const bytes = await crearHojaMensual(inst, {
    titulo: "REPORTE MENSUAL DE ASISTENCIA",
    subtitulo: `${nombreMes(mes).toLocaleUpperCase("es-EC")} · AÑO LECTIVO ${d.anio}`,
    datos: [["Curso:", `${c.grado} "${c.paralelo}"${c.especialidad ? ` · ${c.especialidad}` : ""}`], ["Jornada:", c.jornada], ["Tutor/a:", d.nombreTutor || "—"], ["Días de clase del mes:", `${d.diasConClase} registrados`]],
    leyenda: "•  asistió   FI  falta injustificada   FJ  justificada   A  atraso (cuenta como asistido)   ?  por revisar   gris: sin registro   Asis. = días asistidos",
    dias: d.dias.map((x) => ({ inicial: inicialDia(x), numero: String(Number(x.slice(8))) })),
    totales: ["Asis.", "FI", "FJ", "A"],
    filas: d.estudiantes.filter((e) => !e.retirado).map((e) => {
      const t = d.totales(e.id);
      return {
        numero: e.numero, nombre: `${e.apellidos} ${e.nombres}`, totales: [t.dias - t.fi - t.fj, t.fi, t.fj, t.at],
        celdas: d.dias.map((x) => { const r = d.tabla.get(`${e.id}|${x}`)!; return r.estado ? LETRA[r.estado] : null; }),
      };
    }),
    firma: { nombre: d.nombreTutor, cargo: "TUTOR/A DEL CURSO" },
  });
  return respuestaPdf(bytes, `Asistencia_${c.grado}_${c.paralelo}_${mes}.pdf`);
}
