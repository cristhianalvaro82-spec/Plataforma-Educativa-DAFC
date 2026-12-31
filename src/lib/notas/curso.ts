import { ROLES, contextoGestion } from "@/lib/datos/gestion";
import { PESOS_POR_DEFECTO, componentes, promedioAnual, truncar, type NotasTrimestre, type Pesos } from "./calculo";
import { CORRIGEN, VEN_TODO, type Estudiante } from "./datos";

export type CursoNotas = { id: string; grado: string; paralelo: string; jornada: string; especialidad: string | null; anio_lectivo_id: string; tutor_id: string | null };
export type Materia = { claseId: string; asignatura: string; codigo: number | null; orden: number; docente: string };
export type Resultado = { formativa: number | null; sumativa: number | null; nota: number | null };

/** Notas de todo un curso (todas las asignaturas), para el tutor y las autoridades. */
export async function cargarCurso(cursoId: string) {
  const ctx = await contextoGestion(ROLES);
  const { supabase, inst, user } = ctx;
  const { data: c } = await supabase.from("cursos")
    .select("id, grado, paralelo, jornada, especialidad, anio_lectivo_id, tutor_id, anios_lectivos(nombre)").eq("id", cursoId).maybeSingle();
  if (!c) return null;
  const curso = c as unknown as CursoNotas & { anios_lectivos: { nombre: string } | null };
  const esTutor = curso.tutor_id === user.id;
  const veTodo = inst.roles.some((r) => VEN_TODO.includes(r));
  if (!esTutor && !veTodo) return null;

  const [{ data: cls }, { data: mats }, { data: pesosInst }, { data: certs }, { data: tutor }] = await Promise.all([
    supabase.from("clases").select("id, asignaturas(nombre, orden, codigo), perfiles(nombres, apellidos)").eq("curso_id", cursoId).eq("archivada", false)
      .then(async (r) => (r.error // la columna "codigo" llega con 0009_certificaciones.sql
        ? await supabase.from("clases").select("id, asignaturas(nombre, orden), perfiles(nombres, apellidos)").eq("curso_id", cursoId).eq("archivada", false)
        : r)),
    supabase.from("matriculas").select("numero_lista, retirado, estudiantes(id, cedula, apellidos, nombres)").eq("curso_id", cursoId),
    supabase.from("instituciones").select("peso_insumos, peso_proyecto, peso_examen").eq("id", inst.id).maybeSingle(),
    supabase.from("certificaciones").select("periodo, certificado_en, certificado_por").eq("curso_id", cursoId),
    curso.tutor_id ? supabase.from("perfiles").select("nombres, apellidos").eq("id", curso.tutor_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  type Cl = { id: string; asignaturas: { nombre: string; orden: number; codigo?: number | null } | null; perfiles: { nombres: string; apellidos: string } | null };
  const materias: Materia[] = ((cls ?? []) as unknown as Cl[]).map((x) => ({
    claseId: x.id, asignatura: x.asignaturas?.nombre ?? "", codigo: x.asignaturas?.codigo ?? null, orden: x.asignaturas?.orden ?? 999,
    docente: x.perfiles ? `${x.perfiles.apellidos} ${x.perfiles.nombres}` : "",
  })).sort((a, b) => (a.codigo ?? 9999) - (b.codigo ?? 9999) || a.orden - b.orden || a.asignatura.localeCompare(b.asignatura, "es"));
  type M = { numero_lista: number | null; retirado: boolean; estudiantes: { id: string; cedula: string | null; apellidos: string; nombres: string } | null };
  const estudiantes: Estudiante[] = ((mats ?? []) as unknown as M[]).filter((m) => m.estudiantes)
    .map((m) => ({ ...m.estudiantes!, numero: m.numero_lista, retirado: m.retirado }))
    .sort((a, b) => (a.numero ?? 999) - (b.numero ?? 999) || `${a.apellidos} ${a.nombres}`.localeCompare(`${b.apellidos} ${b.nombres}`, "es"));
  const pesos: Pesos = pesosInst
    ? { insumos: Number(pesosInst.peso_insumos), proyecto: Number(pesosInst.peso_proyecto), examen: Number(pesosInst.peso_examen) }
    : PESOS_POR_DEFECTO;

  // notas[clase][trimestre][estudiante]
  const crudo = new Map<string, NotasTrimestre>();
  if (materias.length) {
    const { data: notas } = await supabase.from("notas").select("clase_id, estudiante_id, trimestre, tipo, indice, nota").in("clase_id", materias.map((m) => m.claseId));
    for (const n of (notas ?? []) as { clase_id: string; estudiante_id: string; trimestre: number; tipo: string; indice: number; nota: number }[]) {
      const k = `${n.clase_id}|${n.trimestre}|${n.estudiante_id}`;
      const t = crudo.get(k) ?? { insumos: [], proyecto: null, examen: null };
      if (n.tipo === "insumo") t.insumos[n.indice - 1] = Number(n.nota);
      else if (n.tipo === "proyecto") t.proyecto = Number(n.nota);
      else t.examen = Number(n.nota);
      crudo.set(k, t);
    }
  }
  const resultado = (claseId: string, t: number, estId: string): Resultado => {
    const n = crudo.get(`${claseId}|${t}|${estId}`);
    const r = n ? componentes({ ...n, insumos: Array.from(n.insumos, (x) => x ?? null) }, pesos) : null;
    return { formativa: r?.formativa ?? null, sumativa: r?.sumativa ?? null, nota: r?.nota ?? null };
  };
  const anual = (claseId: string, estId: string) => promedioAnual([1, 2, 3].map((t) => resultado(claseId, t, estId).nota));
  /** Nota de una asignatura en un periodo (1-3 trimestre, 4 anual). */
  const nota = (claseId: string, periodo: number, estId: string) => (periodo === 4 ? anual(claseId, estId) : resultado(claseId, periodo, estId).nota);
  const promedioGeneral = (periodo: number, estId: string) => {
    const v = materias.map((m) => nota(m.claseId, periodo, estId));
    return v.length && v.every((x) => x != null) ? truncar((v as number[]).reduce((a, b) => a + b, 0) / v.length) : null;
  };
  const activos = estudiantes.filter((e) => !e.retirado);
  const faltantes = (periodo: number) => {
    let n = 0;
    for (const e of activos) for (const m of materias) if (nota(m.claseId, periodo, e.id) == null) n++;
    return n;
  };
  const certificacion = (periodo: number) =>
    ((certs ?? []) as { periodo: number; certificado_en: string }[]).find((x) => x.periodo === periodo) ?? null;
  const nombreTutor = tutor ? `${tutor.apellidos} ${tutor.nombres}`.trim() : "";
  const puedeCertificar = esTutor || inst.roles.some((r) => CORRIGEN.includes(r));
  return { ...ctx, curso, anio: curso.anios_lectivos?.nombre ?? "", materias, estudiantes, pesos, resultado, nota, promedioGeneral,
    faltantes, certificacion, nombreTutor, esTutor, puedeCertificar };
}

export const NOMBRE_PERIODO: Record<number, string> = { 1: "1.er trimestre", 2: "2.º trimestre", 3: "3.er trimestre", 4: "Promedio anual" };
