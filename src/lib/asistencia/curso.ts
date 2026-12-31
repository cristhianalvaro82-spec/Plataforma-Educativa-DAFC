import {
  contextoAsistencia, diasDelMes, faltaMigracion, nominaCurso, resumenDia,
  type EstadoDia, type Justificacion, type Novedad, type Registro,
} from "./datos";

/** Asistencia diaria de todo un curso en un mes (para el tutor e Inspección). */
export async function cargarAsistenciaCurso(cursoId: string, mes: string) {
  const ctx = await contextoAsistencia();
  const { supabase, user, veTodo } = ctx;
  const { data: c } = await supabase.from("cursos")
    .select("id, grado, paralelo, jornada, especialidad, tutor_id, anios_lectivos(nombre)").eq("id", cursoId).maybeSingle();
  if (!c) return null;
  const curso = c as unknown as { id: string; grado: string; paralelo: string; jornada: string; especialidad: string | null; tutor_id: string | null; anios_lectivos: { nombre: string } | null };
  const esTutor = curso.tutor_id === user.id;
  const { data: misClases } = await supabase.from("clases").select("id").eq("curso_id", cursoId).eq("docente_id", user.id).limit(1);
  const esDocente = !!misClases?.length;
  if (!esTutor && !veTodo && !esDocente) return null;

  const dias = diasDelMes(mes);
  const [estudiantes, { data: regs, error }, { data: js }, { data: tutor }] = await Promise.all([
    nominaCurso(supabase, cursoId),
    supabase.from("asistencia_registros").select("id, clase_id, curso_id, fecha, hora, tomada_en, tomada_por").eq("curso_id", cursoId).gte("fecha", dias[0]).lte("fecha", dias[dias.length - 1]),
    supabase.from("justificaciones").select("id, estudiante_id, desde, hasta, motivo, registrada_por, registrada_en").lte("desde", dias[dias.length - 1]).gte("hasta", dias[0]).order("desde"),
    curso.tutor_id ? supabase.from("perfiles").select("nombres, apellidos").eq("id", curso.tutor_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const registros = (regs ?? []) as Registro[];
  const ids = registros.map((r) => r.id);
  const nov = new Map<string, Novedad>();
  for (let k = 0; k < ids.length; k += 200) {
    const { data } = await supabase.from("asistencia_novedades").select("registro_id, estudiante_id, estado, observacion").in("registro_id", ids.slice(k, k + 200));
    for (const n of (data ?? []) as Novedad[]) nov.set(`${n.registro_id}|${n.estudiante_id}`, n);
  }
  const ests = new Set(estudiantes.map((e) => e.id));
  const justificaciones = ((js ?? []) as Justificacion[]).filter((j) => ests.has(j.estudiante_id));
  const porFecha = new Map<string, Registro[]>();
  for (const r of registros) porFecha.set(r.fecha, [...(porFecha.get(r.fecha) ?? []), r]);

  const tabla = new Map<string, { estado: EstadoDia; alerta: boolean; horasAusente: number[] }>();
  for (const e of estudiantes) for (const d of dias) tabla.set(`${e.id}|${d}`, resumenDia(porFecha.get(d) ?? [], nov, justificaciones, e.id, d));
  const totales = (estId: string) => {
    let fi = 0, fj = 0, at = 0, alertas = 0, conClase = 0, revisar = 0;
    for (const d of dias) {
      const r = tabla.get(`${estId}|${d}`)!;
      if (r.estado) conClase++;
      if (r.estado === "A") fi++; else if (r.estado === "J") fj++; else if (r.estado === "T") at++;
      if (r.estado === "R") revisar++;
      if (r.alerta) alertas++;
    }
    return { fi, fj, at, alertas, revisar, dias: conClase, asistidos: conClase - fi - fj - revisar };
  };
  return {
    ...ctx, diasConClase: dias.filter((d) => porFecha.has(d)).length, curso, anio: curso.anios_lectivos?.nombre ?? "", dias, estudiantes, porFecha, tabla, totales, justificaciones,
    nombreTutor: tutor ? `${tutor.apellidos} ${tutor.nombres}` : "", esTutor, esDocente,
    faltaMigracion: faltaMigracion(error),
  };
}

export const LETRA: Record<string, string> = { A: "FI", J: "FJ", T: "A", P: "", R: "?" };
