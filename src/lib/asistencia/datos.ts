import { ROLES, contextoGestion } from "@/lib/datos/gestion";
import { VEN_TODO, type Estudiante } from "@/lib/notas/datos";

/** Roles que pueden registrar o corregir la asistencia de cualquier clase y fecha. */
export const REGISTRAN_TODO = ["administrador", "inspeccion", "vicerrectorado"];
/** Roles que justifican faltas de cualquier duración. */
export const JUSTIFICAN_TODO = ["administrador", "inspeccion", "vicerrectorado", "autoridad"];
/** Máximo de días laborables seguidos de falta que justifican los docentes y el tutor. */
export const DIAS_TUTOR = 2;
/** Días hacia atrás que el docente puede registrar o corregir. */
export const DIAS_DOCENTE = 31;
export const HORAS = Array.from({ length: 10 }, (_, i) => i + 1);

// ---------- Fechas (siempre como texto AAAA-MM-DD, hora de Ecuador) ----------
export function hoyEc() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Guayaquil" });
}
const aFecha = (f: string) => new Date(`${f}T12:00:00Z`);
export const sumarDias = (f: string, n: number) => { const d = aFecha(f); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const diaSemana = (f: string) => aFecha(f).getUTCDay(); // 0 domingo … 6 sábado
export const esLaborable = (f: string) => diaSemana(f) >= 1 && diaSemana(f) <= 5;
export const lunesDe = (f: string) => sumarDias(f, -((diaSemana(f) + 6) % 7));
export const valida = (f: string | undefined | null) => (f && /^\d{4}-\d{2}-\d{2}$/.test(f) && !isNaN(aFecha(f).getTime()) ? f : null);
export const diasLaborables = (desde: string, hasta: string) => {
  let n = 0;
  for (let d = desde; d <= hasta; d = sumarDias(d, 1)) if (esLaborable(d)) n++;
  return n;
};
export const semana = (lunes: string) => [0, 1, 2, 3, 4].map((i) => sumarDias(lunes, i));
export const diasDelMes = (mes: string) => {
  const dias: string[] = [];
  for (let d = `${mes}-01`; d.startsWith(mes); d = sumarDias(d, 1)) if (esLaborable(d)) dias.push(d);
  return dias;
};
const NOMBRES_DIA = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
export const mesDe = (f: string) => f.slice(0, 7);
export const sumarMes = (mes: string, n: number) => { const d = aFecha(`${mes}-15`); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };
export const validaMes = (m: string | undefined | null) => (m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? m : null);
export const inicialDia = (f: string) => NOMBRES_DIA[diaSemana(f)].slice(0, 1);
export const etiquetaDia = (f: string) => `${NOMBRES_DIA[diaSemana(f)]} ${Number(f.slice(8))}`;
const mayus = (t: string) => t.charAt(0).toLocaleUpperCase("es-EC") + t.slice(1);
export const fechaLarga = (f: string) => mayus(aFecha(f).toLocaleDateString("es-EC", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" }));
export const nombreMes = (mes: string) => mayus(aFecha(`${mes}-01`).toLocaleDateString("es-EC", { timeZone: "UTC", month: "long", year: "numeric" }));

// ---------- Tipos ----------
export type Registro = { id: string; clase_id: string; curso_id: string; fecha: string; hora: number; tomada_en: string; tomada_por: string | null };
export type Novedad = { registro_id: string; estudiante_id: string; estado: "ausente" | "atraso"; observacion: string };
export type Justificacion = { id: string; estudiante_id: string; desde: string; hasta: string; motivo: string; registrada_por: string | null; registrada_en: string };
export type EstadoDia = "P" | "A" | "J" | "T" | "R" | null; // presente, ausente, justificado, atraso, por revisar, sin registro

/** ¿El registro se cargó otro día (por ejemplo, desde la hoja física)? */
export const cargadoDespues = (r: Registro) =>
  new Date(r.tomada_en).toLocaleDateString("en-CA", { timeZone: "America/Guayaquil" }) > r.fecha;

export function justificado(js: Justificacion[], estId: string, fecha: string) {
  return js.some((j) => j.estudiante_id === estId && j.desde <= fecha && fecha <= j.hasta);
}

/**
 * Resumen de un día para un estudiante, a partir de los registros de todas sus clases.
 * Si todas las asignaturas coinciden, ese es el estado del día. Si no coinciden, se usa la PRIMERA hora
 * registrada, pero solo si todas tienen la hora indicada; si falta alguna hora, el día queda "por revisar".
 * Las alertas (estuvo y luego faltó) solo se calculan con los registros que tienen hora.
 */
export function resumenDia(regsDelDia: Registro[], nov: Map<string, Novedad>, js: Justificacion[], estId: string, fecha: string) {
  if (!regsDelDia.length) return { estado: null as EstadoDia, alerta: false, horasAusente: [] as number[] };
  const est = (r: Registro) => nov.get(`${r.id}|${estId}`)?.estado ?? "presente";
  const conHora = regsDelDia.filter((r) => r.hora > 0).sort((a, b) => a.hora - b.hora);
  const estados = new Set(regsDelDia.map(est));
  const horasAusente = conHora.filter((r) => est(r) === "ausente").map((r) => r.hora);
  let visto = false, alerta = false;
  for (const r of conHora) {
    const e = est(r);
    if (e !== "ausente") visto = true;
    else if (visto) alerta = true;
  }
  let dia: string | null;
  if (estados.size === 1) dia = [...estados][0];
  else if (conHora.length === regsDelDia.length) dia = est(conHora[0]);
  else dia = null;
  const estado: EstadoDia = dia === null ? "R"
    : dia === "ausente" ? (justificado(js, estId, fecha) ? "J" : "A") : dia === "atraso" ? "T" : "P";
  return { estado, alerta, horasAusente };
}

/** Nómina ordenada de un curso. */
export async function nominaCurso(supabase: Awaited<ReturnType<typeof contextoGestion>>["supabase"], cursoId: string) {
  const { data } = await supabase.from("matriculas").select("numero_lista, retirado, estudiantes(id, cedula, apellidos, nombres)").eq("curso_id", cursoId);
  type M = { numero_lista: number | null; retirado: boolean; estudiantes: { id: string; cedula: string | null; apellidos: string; nombres: string } | null };
  return ((data ?? []) as unknown as M[]).filter((m) => m.estudiantes)
    .map((m) => ({ ...m.estudiantes!, numero: m.numero_lista, retirado: m.retirado }) as Estudiante)
    .sort((a, b) => (a.numero ?? 999) - (b.numero ?? 999) || `${a.apellidos} ${a.nombres}`.localeCompare(`${b.apellidos} ${b.nombres}`, "es"));
}

/** Contexto con los roles del usuario para la asistencia. */
export async function contextoAsistencia() {
  const ctx = await contextoGestion(ROLES);
  const r = ctx.inst.roles;
  return {
    ...ctx,
    veTodo: r.some((x) => VEN_TODO.includes(x)),
    registraTodo: r.some((x) => REGISTRAN_TODO.includes(x)),
    justificaTodo: r.some((x) => JUSTIFICAN_TODO.includes(x)),
  };
}

export const faltaMigracion = (e: { message: string } | null) => !!e && /asistencia|justificaciones|relation|schema cache/i.test(e.message);
