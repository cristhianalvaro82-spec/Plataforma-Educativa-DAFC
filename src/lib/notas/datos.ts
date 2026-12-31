import { ROLES, contextoGestion } from "@/lib/datos/gestion";
import { PESOS_POR_DEFECTO, type NotasTrimestre, type Pesos } from "./calculo";

/** Roles que ven las notas de todas las clases. */
export const VEN_TODO = ["administrador", "autoridad", "vicerrectorado", "inspeccion", "dece"];
/** Roles que pueden corregir notas con el trimestre cerrado y cerrar trimestres. */
export const CORRIGEN = ["administrador", "vicerrectorado"];

export type Estudiante = { id: string; cedula: string | null; apellidos: string; nombres: string; numero: number | null; retirado: boolean };
export type Clase = {
  id: string; docente_id: string; asignatura: string; docente: string;
  curso: { id: string; grado: string; paralelo: string; jornada: string; especialidad: string | null; anio_lectivo_id: string; tutor_id: string | null };
};

/** Todo lo necesario para la pantalla de notas de una clase. */
export async function cargarClase(claseId: string) {
  const ctx = await contextoGestion(ROLES);
  const { supabase, inst } = ctx;
  const { data: c } = await supabase.from("clases")
    .select("id, docente_id, asignaturas(nombre), perfiles(nombres, apellidos), cursos(id, grado, paralelo, jornada, especialidad, anio_lectivo_id, tutor_id)")
    .eq("id", claseId).maybeSingle();
  if (!c) return null;
  type C = { id: string; docente_id: string; asignaturas: { nombre: string } | null; perfiles: { nombres: string; apellidos: string } | null; cursos: Clase["curso"] };
  const x = c as unknown as C;
  const clase: Clase = {
    id: x.id, docente_id: x.docente_id, asignatura: x.asignaturas?.nombre ?? "Asignatura",
    docente: x.perfiles ? `${x.perfiles.apellidos} ${x.perfiles.nombres}`.trim() : "", curso: x.cursos,
  };
  const [{ data: mats }, { data: notas, error: errorNotas }, { data: insumos }, { data: trims }, { data: pesosInst }, { data: cfg }] = await Promise.all([
    supabase.from("matriculas").select("numero_lista, retirado, estudiantes(id, cedula, apellidos, nombres)").eq("curso_id", clase.curso.id),
    supabase.from("notas").select("estudiante_id, trimestre, tipo, indice, nota").eq("clase_id", claseId),
    supabase.from("insumos").select("trimestre, indice, nombre").eq("clase_id", claseId),
    supabase.from("trimestres").select("numero, cerrado").eq("anio_lectivo_id", clase.curso.anio_lectivo_id),
    supabase.from("instituciones").select("peso_insumos, peso_proyecto, peso_examen").eq("id", inst.id).maybeSingle(),
    supabase.from("instituciones").select("num_insumos").eq("id", inst.id).maybeSingle(),
  ]);
  // Cuántos insumos tiene cada trimestre: lo fija la institución (por defecto 3).
  const insumosInst = Math.min(15, Math.max(1, Number(cfg?.num_insumos) || 3));
  type M = { numero_lista: number | null; retirado: boolean; estudiantes: { id: string; cedula: string | null; apellidos: string; nombres: string } | null };
  const estudiantes: Estudiante[] = ((mats ?? []) as unknown as M[]).filter((m) => m.estudiantes)
    .map((m) => ({ ...m.estudiantes!, numero: m.numero_lista, retirado: m.retirado }))
    .sort((a, b) => (a.numero ?? 999) - (b.numero ?? 999) || `${a.apellidos} ${a.nombres}`.localeCompare(`${b.apellidos} ${b.nombres}`, "es"));

  // notas[trimestre][estudiante] = { insumos: [...], proyecto, examen }
  const porTrim: Record<number, Record<string, NotasTrimestre>> = { 1: {}, 2: {}, 3: {} };
  const numInsumos: Record<number, number> = { 1: 0, 2: 0, 3: 0 };
  for (const n of (notas ?? []) as { estudiante_id: string; trimestre: number; tipo: string; indice: number; nota: number }[]) {
    const t = (porTrim[n.trimestre][n.estudiante_id] ??= { insumos: [], proyecto: null, examen: null });
    const v = Number(n.nota);
    if (n.tipo === "insumo") { t.insumos[n.indice - 1] = v; numInsumos[n.trimestre] = Math.max(numInsumos[n.trimestre], n.indice); }
    else if (n.tipo === "proyecto") t.proyecto = v;
    else t.examen = v;
  }
  const nombresInsumos: Record<number, string[]> = { 1: [], 2: [], 3: [] };
  for (const i of (insumos ?? []) as { trimestre: number; indice: number; nombre: string }[]) {
    nombresInsumos[i.trimestre][i.indice - 1] = i.nombre;
  }
  // Columnas: las de la institución, más las de un insumo extra que ya tenga notas (para no perderlas).
  const extras: Record<number, number> = { 1: 0, 2: 0, 3: 0 };
  for (const t of [1, 2, 3]) { extras[t] = Math.max(0, numInsumos[t] - insumosInst); numInsumos[t] = Math.max(numInsumos[t], insumosInst); }
  for (const t of [1, 2, 3]) for (const e of Object.values(porTrim[t])) e.insumos = Array.from({ length: numInsumos[t] }, (_, i) => e.insumos[i] ?? null);

  const cerrado: Record<number, boolean> = { 1: false, 2: false, 3: false };
  for (const t of (trims ?? []) as { numero: number; cerrado: boolean }[]) cerrado[t.numero] = t.cerrado;
  const pesos: Pesos = pesosInst
    ? { insumos: Number(pesosInst.peso_insumos), proyecto: Number(pesosInst.peso_proyecto), examen: Number(pesosInst.peso_examen) }
    : PESOS_POR_DEFECTO;

  const esDocente = clase.docente_id === ctx.user.id;
  const corrige = inst.roles.some((r) => CORRIGEN.includes(r));
  const puedeEditar = (t: number) => corrige || (esDocente && !cerrado[t]);
  const faltaMigracion = !!errorNotas && /notas|relation|schema cache/i.test(errorNotas.message);
  return { ...ctx, faltaMigracion, clase, estudiantes, porTrim, numInsumos, insumosInst, extras, nombresInsumos, cerrado, pesos, esDocente, corrige, puedeEditar };
}

export const nombreCurso = (c: { grado: string; paralelo: string }) => `${c.grado} "${c.paralelo}"`;
