"use server";

import { revalidatePath } from "next/cache";
import { explicar, volver } from "@/lib/datos/gestion";
import { contextoAsistencia, diasDelMes, diasLaborables, DIAS_DOCENTE, DIAS_TUTOR, faltaMigracion, hoyEc, valida, validaMes } from "@/lib/asistencia/datos";

const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const MIGRACION = "Falta activar la asistencia en la base de datos (archivo 0010_asistencia.sql).";

/**
 * Guarda la asistencia del mes de una clase. Solo procesa los días que cambiaron
 * y agrupa las consultas, para que sea rápido aunque se llene el mes completo.
 */
export async function guardarAsistencia(f: FormData) {
  const { supabase, inst } = await contextoAsistencia();
  const clase = texto(f, "clase");
  const mes = validaMes(texto(f, "mes"));
  const ruta = `/panel/asistencia/${clase}${mes ? `?mes=${mes}` : ""}`;
  if (!mes) volver(ruta, "error", "Mes no válido.");
  const hoy = hoyEc();
  const dias = diasDelMes(mes!).filter((d) => d <= hoy && f.has(`hora|${d}`) && f.has(`cambio|${d}`));
  if (!dias.length) volver(ruta, "ok", "No había cambios por guardar.");

  // 1) Días que quedan sin clase: se borran sus registros.
  const borrar = dias.filter((d) => texto(f, `hora|${d}`) === "" && texto(f, `antes|${d}`)).map((d) => texto(f, `antes|${d}`));
  if (borrar.length) {
    const { error } = await supabase.from("asistencia_registros").delete().in("id", borrar);
    if (error) volver(ruta, "error", explicar(error.message));
  }
  // 2) Días con clase: se crean o actualizan sus registros.
  const conClase = dias.filter((d) => texto(f, `hora|${d}`) !== "");
  const horaDe = (d: string) => Math.max(0, Math.min(12, Number(texto(f, `hora|${d}`)) || 0)); // 0 = sin hora
  const idDe = new Map<string, string>();
  for (const d of conClase) {
    const antes = texto(f, `antes|${d}`);
    if (!antes) continue;
    idDe.set(d, antes);
    if (texto(f, `horaAntes|${d}`) !== texto(f, `hora|${d}`)) {
      const { error } = await supabase.from("asistencia_registros").update({ hora: horaDe(d) }).eq("id", antes);
      if (error) volver(ruta, "error", /unique|duplicate/i.test(error.message) ? `Ya hay otro registro con esa hora el ${d}.` : explicar(error.message));
    }
  }
  const nuevos = conClase.filter((d) => !idDe.has(d));
  if (nuevos.length) {
    const cero = "00000000-0000-0000-0000-000000000000"; // la base completa curso e institución desde la clase
    const { data, error } = await supabase.from("asistencia_registros")
      .upsert(nuevos.map((d) => ({ clase_id: clase, fecha: d, hora: horaDe(d), institucion_id: cero, curso_id: cero })), { onConflict: "clase_id,fecha,hora" })
      .select("id, fecha");
    if (error || !data) {
      volver(ruta, "error", /hora_check/.test(error?.message ?? "") ? "Falta un paso en la base de datos para guardar días sin hora (archivo 0012_asistencia_hora_opcional.sql)."
        : faltaMigracion(error) ? MIGRACION
        : /row-level|permission/i.test(error?.message ?? "") ? `No puedes registrar esos días: el docente puede registrar hasta ${DIAS_DOCENTE} días atrás. Pide a Inspección que lo corrija.`
        : explicar(error?.message ?? "No se pudo guardar."));
    }
    for (const r of data! as { id: string; fecha: string }[]) idDe.set(r.fecha, r.id);
  }
  // 3) Faltas y atrasos de esos días (se reemplazan de una vez).
  const filas: { registro_id: string; estudiante_id: string; estado: string }[] = [];
  const justificar: { est: string; fecha: string }[] = [];
  const sinJustificar = new Map<string, string[]>(); // fecha -> estudiantes
  for (const [k, v] of f.entries()) {
    const [p, est, d] = k.split("|");
    if (p !== "e" || !idDe.has(d) || !conClase.includes(d)) continue;
    const id = idDe.get(d)!;
    if (v === "A" || v === "J") filas.push({ registro_id: id, estudiante_id: est, estado: "ausente" });
    else if (v === "T") filas.push({ registro_id: id, estudiante_id: est, estado: "atraso" });
    if (v === "J") justificar.push({ est, fecha: d });
    else sinJustificar.set(d, [...(sinJustificar.get(d) ?? []), est]);
  }
  const ids = conClase.map((d) => idDe.get(d)).filter(Boolean) as string[];
  if (ids.length) {
    const { error: e1 } = await supabase.from("asistencia_novedades").delete().in("registro_id", ids);
    if (e1) volver(ruta, "error", explicar(e1.message));
  }
  if (filas.length) {
    const { error: e2 } = await supabase.from("asistencia_novedades").insert(filas);
    if (e2) volver(ruta, "error", explicar(e2.message));
  }
  // 4) Justificaciones de un día puestas desde la tabla (FJ).
  for (const [d, ests] of sinJustificar) {
    await supabase.from("justificaciones").delete().in("estudiante_id", ests).eq("desde", d).eq("hasta", d).eq("motivo", "Justificada por el docente");
  }
  const noJustificadas: string[] = [];
  if (justificar.length) {
    const desde = justificar.reduce((m, j) => (j.fecha < m ? j.fecha : m), justificar[0].fecha);
    const hasta = justificar.reduce((m, j) => (j.fecha > m ? j.fecha : m), justificar[0].fecha);
    const { data: ya } = await supabase.from("justificaciones").select("estudiante_id, desde, hasta")
      .in("estudiante_id", [...new Set(justificar.map((j) => j.est))]).lte("desde", hasta).gte("hasta", desde);
    const cubierta = (j: { est: string; fecha: string }) => (ya ?? []).some((x) => x.estudiante_id === j.est && x.desde <= j.fecha && j.fecha <= x.hasta);
    const faltan = justificar.filter((j) => !cubierta(j));
    if (faltan.length) {
      const { data: m } = await supabase.from("estudiantes").select("id, apellidos, nombres").in("id", [...new Set(faltan.map((j) => j.est))]);
      const nombre = new Map((m ?? []).map((x) => [x.id as string, `${x.apellidos} ${x.nombres}`]));
      for (const j of faltan) {
        const { error } = await supabase.from("justificaciones").insert({ institucion_id: inst.id, estudiante_id: j.est, desde: j.fecha, hasta: j.fecha, motivo: "Justificada por el docente" });
        if (error) noJustificadas.push(`${nombre.get(j.est) ?? "un estudiante"} (${j.fecha})`);
      }
    }
  }
  revalidatePath("/panel/asistencia");
  if (noJustificadas.length)
    volver(ruta, "error", `Asistencia guardada, pero estas faltas quedaron como injustificadas porque el estudiante suma más de ${DIAS_TUTOR} días seguidos: ${noJustificadas.join(", ")}. Para justificarlas, habla con el Inspector General o la autoridad.`);
  const n = conClase.length;
  volver(ruta, "ok", `Asistencia guardada ✓ (${n} ${n === 1 ? "día" : "días"}${borrar.length ? `; ${borrar.length} sin clase` : ""}).`);
}

/** Registra una justificación de faltas por fechas. */
export async function justificarFaltas(f: FormData) {
  const { supabase, inst, justificaTodo } = await contextoAsistencia();
  const curso = texto(f, "curso");
  const mes = texto(f, "mes");
  const ruta = `/panel/asistencia/curso/${curso}?mes=${mes}`;
  const est = texto(f, "estudiante");
  const desde = valida(texto(f, "desde"));
  const hasta = valida(texto(f, "hasta")) ?? desde;
  const motivo = texto(f, "motivo");
  if (!est || !desde || !hasta) volver(ruta, "error", "Elige el estudiante y las fechas.");
  if (hasta! < desde!) volver(ruta, "error", "La fecha final no puede ser anterior a la inicial.");
  if (!motivo) volver(ruta, "error", "Escribe el motivo de la justificación.");
  const dias = diasLaborables(desde!, hasta!);
  if (!justificaTodo && dias > DIAS_TUTOR)
    volver(ruta, "error", `Son ${dias} días seguidos. Los docentes justifican hasta ${DIAS_TUTOR}; para más días, habla con el Inspector General o la autoridad.`);
  const { error } = await supabase.from("justificaciones").insert({ institucion_id: inst.id, estudiante_id: est, desde, hasta, motivo });
  if (error) volver(ruta, "error", faltaMigracion(error) ? MIGRACION : /row-level|permission/i.test(error.message)
    ? `No puedes justificar estas faltas: con ellas el estudiante suma más de ${DIAS_TUTOR} días seguidos. Habla con el Inspector General o la autoridad.` : explicar(error.message));
  revalidatePath(`/panel/asistencia/curso/${curso}`);
  volver(ruta, "ok", "Justificación registrada.");
}

export async function quitarJustificacion(f: FormData) {
  const { supabase } = await contextoAsistencia();
  const ruta = `/panel/asistencia/curso/${texto(f, "curso")}?mes=${texto(f, "mes")}`;
  const { error } = await supabase.from("justificaciones").delete().eq("id", texto(f, "id"));
  if (error) volver(ruta, "error", explicar(error.message));
  volver(ruta, "ok", "Justificación quitada.");
}
