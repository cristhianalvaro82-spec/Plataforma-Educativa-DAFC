import { cargarCurso, NOMBRE_PERIODO } from "@/lib/notas/curso";
import { institucionParaWord } from "@/lib/word/institucion";
import { crearBoletines, type Boletin } from "@/lib/pdf/boletin";

export const dynamic = "force-dynamic";

const archivo = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "");

/** Boletín de calificaciones en PDF: de un estudiante (?e=) o de todo el curso, un estudiante por página. */
export async function GET(req: Request, { params }: { params: Promise<{ curso: string }> }) {
  const { curso: cursoId } = await params;
  const url = new URL(req.url);
  const periodo = [1, 2, 3, 4].includes(Number(url.searchParams.get("p"))) ? Number(url.searchParams.get("p")) : 1;
  const soloEst = url.searchParams.get("e");
  const d = await cargarCurso(cursoId);
  if (!d) return new Response("No tienes acceso a este curso.", { status: 404 });
  const { inst } = await institucionParaWord(req, d.anio);
  const lista = d.estudiantes.filter((e) => (soloEst ? e.id === soloEst : !e.retirado));
  if (!lista.length) return new Response("No hay estudiantes para este boletín.", { status: 404 });

  const boletines: Boletin[] = lista.map((e) => ({
    estudiante: e,
    filas: d.materias.map((m, i) => ({
      codigo: String(m.codigo ?? i + 1),
      asignatura: m.asignatura,
      valores: periodo === 4
        ? [1, 2, 3].map((t) => d.resultado(m.claseId, t, e.id).nota).concat(d.nota(m.claseId, 4, e.id))
        : (({ formativa, sumativa, nota }) => [formativa, sumativa, nota])(d.resultado(m.claseId, periodo, e.id)),
    })),
    promedio: d.promedioGeneral(periodo, e.id),
  }));
  const cert = d.certificacion(periodo);
  const lugar = [inst.canton, inst.provincia].every(Boolean)
    ? `${inst.canton} – ${inst.provincia} - Ecuador`.toLocaleUpperCase("es-EC") : inst.oficial?.lugar ?? "";
  const c = d.curso;
  const pdf = await crearBoletines({
    institucion: { nombre: inst.nombre, amie: inst.codigoAmie ?? "", lugar },
    curso: `${c.grado} "${c.paralelo}"${c.especialidad ? ` · ${c.especialidad}` : ""} · ${c.jornada}`,
    anio: d.anio, periodo, nombrePeriodo: NOMBRE_PERIODO[periodo], pesos: d.pesos, tutor: d.nombreTutor,
    certificado: cert ? new Date(cert.certificado_en).toLocaleDateString("es-EC", { timeZone: "America/Guayaquil", dateStyle: "long" }) : null,
    fondo: inst.oficial ? new Uint8Array(inst.oficial.fondo) : null,
    logo: inst.logo ? { datos: new Uint8Array(inst.logo.datos), tipo: inst.logo.tipo } : null,
    pie: inst.oficial?.pie ?? [],
  }, boletines);

  const quien = soloEst ? `${lista[0].apellidos}_${lista[0].nombres}` : `${c.grado}_${c.paralelo}`;
  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="Boletin_${archivo(quien)}_${archivo(NOMBRE_PERIODO[periodo])}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
