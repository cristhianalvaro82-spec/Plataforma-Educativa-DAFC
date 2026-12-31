import { institucionParaWord } from "@/lib/word/institucion";
import { crearHojaMensual, respuestaPdf } from "@/lib/pdf/asistenciaMensual";
import {
  contextoAsistencia, diasDelMes, hoyEc, inicialDia, justificado, mesDe, nombreMes, nominaCurso, validaMes,
  type Justificacion, type Novedad, type Registro,
} from "@/lib/asistencia/datos";

export const dynamic = "force-dynamic";

/** Asistencia mensual de una clase en PDF: en blanco (para el leccionario) o llena (para imprimir, firmar y archivar). */
export async function GET(req: Request, { params }: { params: Promise<{ clase: string }> }) {
  const { clase: claseId } = await params;
  const url = new URL(req.url);
  const mes = validaMes(url.searchParams.get("mes")) ?? mesDe(hoyEc());
  const llena = url.searchParams.get("llena") === "1";
  const { supabase } = await contextoAsistencia();
  const { data: c } = await supabase.from("clases")
    .select("asignaturas(nombre), perfiles(nombres, apellidos), cursos(id, grado, paralelo, jornada, especialidad, anios_lectivos(nombre))").eq("id", claseId).maybeSingle();
  if (!c) return new Response("No encontré esa clase.", { status: 404 });
  type C = { asignaturas: { nombre: string } | null; perfiles: { nombres: string; apellidos: string } | null;
    cursos: { id: string; grado: string; paralelo: string; jornada: string; especialidad: string | null; anios_lectivos: { nombre: string } | null } };
  const clase = c as unknown as C;
  const dias = diasDelMes(mes);
  const estudiantes = (await nominaCurso(supabase, clase.cursos.id)).filter((e) => !e.retirado);

  // Datos registrados (solo para la hoja llena).
  const horaDia = new Map<string, Registro>();
  const marca = new Map<string, string>();
  let js: Justificacion[] = [];
  if (llena) {
    const { data: regs } = await supabase.from("asistencia_registros").select("id, clase_id, curso_id, fecha, hora, tomada_en, tomada_por")
      .eq("clase_id", claseId).gte("fecha", dias[0]).lte("fecha", dias[dias.length - 1]);
    for (const r of ((regs ?? []) as Registro[]).sort((a, b) => b.hora - a.hora)) horaDia.set(r.fecha, r);
    const ids = [...horaDia.values()].map((r) => r.id);
    if (ids.length) {
      const { data: nov } = await supabase.from("asistencia_novedades").select("registro_id, estudiante_id, estado, observacion").in("registro_id", ids);
      const fechaDe = new Map([...horaDia.values()].map((r) => [r.id, r.fecha]));
      for (const n of (nov ?? []) as Novedad[]) marca.set(`${n.estudiante_id}|${fechaDe.get(n.registro_id)}`, n.estado === "ausente" ? "A" : "T");
    }
    const { data: j } = await supabase.from("justificaciones").select("id, estudiante_id, desde, hasta, motivo, registrada_por, registrada_en")
      .lte("desde", dias[dias.length - 1]).gte("hasta", dias[0]);
    js = (j ?? []) as Justificacion[];
  }

  const { inst } = await institucionParaWord(req);
  const docente = clase.perfiles ? `${clase.perfiles.apellidos} ${clase.perfiles.nombres}` : "";
  const curso = `${clase.cursos.grado} "${clase.cursos.paralelo}"${clase.cursos.especialidad ? ` · ${clase.cursos.especialidad}` : ""} · ${clase.cursos.jornada}`;
  const bytes = await crearHojaMensual(inst, {
    titulo: "REGISTRO MENSUAL DE ASISTENCIA",
    subtitulo: `${nombreMes(mes).toLocaleUpperCase("es-EC")}${clase.cursos.anios_lectivos ? ` · AÑO LECTIVO ${clase.cursos.anios_lectivos.nombre}` : ""}`,
    datos: [["Asignatura:", clase.asignaturas?.nombre ?? ""], ["Docente:", docente], ["Curso:", curso],
      ["Días de clase del mes:", llena ? `${horaDia.size} registrados` : "_____"]],
    leyenda: llena
      ? "•  asistió   FI  falta injustificada   FJ  falta justificada   A  atraso (cuenta como asistido)   gris: sin clase   Asis. = días asistidos"
      : "Marque solo:  FI = falta injustificada   FJ = falta justificada   A = atraso.  En blanco = asistió. Anote la hora de cada día.",
    dias: dias.map((d) => ({ inicial: inicialDia(d), numero: String(Number(d.slice(8))), hora: horaDia.get(d) ? `${horaDia.get(d)!.hora}.ª` : llena ? "" : "h:" })),
    totales: llena ? ["Asis.", "FI", "FJ", "A"] : undefined,
    filas: estudiantes.map((e) => {
      let fi = 0, fj = 0, at = 0;
      const celdas = dias.map((d) => {
        if (!llena) return " ";
        if (!horaDia.has(d)) return null;
        const m = marca.get(`${e.id}|${d}`);
        if (m === "A") { if (justificado(js, e.id, d)) { fj++; return "FJ"; } fi++; return "FI"; }
        if (m === "T") { at++; return "A"; }
        return "";
      });
      return { numero: e.numero, nombre: `${e.apellidos} ${e.nombres}`, celdas, totales: llena ? [horaDia.size - fi - fj, fi, fj, at] : undefined };
    }),
    firma: { nombre: docente, cargo: "DOCENTE" },
  });
  return respuestaPdf(bytes, `Asistencia_${mes}_${clase.asignaturas?.nombre ?? "clase"}.pdf`);
}
