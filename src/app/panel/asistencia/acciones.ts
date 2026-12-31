"use server";

import { revalidatePath } from "next/cache";
import { explicar, volver } from "@/lib/datos/gestion";
import { contextoAsistencia, diasDelMes, diasLaborables, DIAS_TUTOR, faltaMigracion, hoyEc, valida, validaMes } from "@/lib/asistencia/datos";

const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const MIGRACION = "Falta activar la asistencia en la base de datos (archivo 0010_asistencia.sql).";

/** Guarda la asistencia del mes (o de un día) de una clase. */
export async function guardarAsistencia(f: FormData) {
  const { supabase, inst } = await contextoAsistencia();
  const clase = texto(f, "clase");
  const noJustificadas: string[] = [];
  const nombres = new Map<string, string>();
  {
    const { data: c } = await supabase.from("clases").select("curso_id").eq("id", clase).maybeSingle();
    if (c) {
      const { data: m } = await supabase.from("matriculas").select("estudiantes(id, apellidos, nombres)").eq("curso_id", c.curso_id);
      for (const x of (m ?? []) as unknown as { estudiantes: { id: string; apellidos: string; nombres: string } | null }[])
        if (x.estudiantes) nombres.set(x.estudiantes.id, `${x.estudiantes.apellidos} ${x.estudiantes.nombres}`);
    }
  }
  const mes = validaMes(texto(f, "mes"));
  const ruta = `/panel/asistencia/${clase}${mes ? `?mes=${mes}` : ""}`;
  if (!mes) volver(ruta, "error", "Mes no válido.");
  const hoy = hoyEc();
  let guardados = 0, borrados = 0;
  for (const fecha of diasDelMes(mes!)) {
    if (fecha > hoy) continue;
    if (!f.has(`hora|${fecha}`)) continue; // día que no se puede editar
    const valor = texto(f, `hora|${fecha}`);
    const hora = Math.max(0, Math.min(12, Number(valor) || 0)); // 0 = clase sin hora indicada
    const antes = texto(f, `antes|${fecha}`);
    if (valor === "") {
      if (antes) {
        const { error } = await supabase.from("asistencia_registros").delete().eq("id", antes);
        if (error) volver(ruta, "error", explicar(error.message));
        borrados++;
      }
      continue;
    }
    let id = antes;
    if (id) {
      const { error } = await supabase.from("asistencia_registros").update({ hora }).eq("id", id);
      if (error) volver(ruta, "error", /unique|duplicate/i.test(error.message) ? `Ya hay otro registro ${hora ? `a la ${hora}.ª hora` : "sin hora"} del ${fecha}.` : explicar(error.message));
    } else {
      const { data, error } = await supabase.from("asistencia_registros")
        .upsert({ clase_id: clase, fecha, hora, institucion_id: "00000000-0000-0000-0000-000000000000", curso_id: "00000000-0000-0000-0000-000000000000" },
          { onConflict: "clase_id,fecha,hora" })
        .select("id").single();
      if (error || !data) {
        volver(ruta, "error", /hora_check/.test(error?.message ?? "") ? "Falta un paso en la base de datos para guardar días sin hora (archivo 0012_asistencia_hora_opcional.sql)."
          : faltaMigracion(error) ? MIGRACION
          : /row-level|permission/i.test(error?.message ?? "") ? `No puedes registrar el ${fecha}: el docente puede registrar hasta 31 días atrás. Pide a Inspección que lo corrija.`
          : explicar(error?.message ?? "No se pudo guardar."));
      }
      id = data!.id;
    }
    const filas: { registro_id: string; estudiante_id: string; estado: string }[] = [];
    const justificar: string[] = [], sinJustificar: string[] = [];
    for (const [k, v] of f.entries()) {
      const [p, est, dia] = k.split("|");
      if (p !== "e" || dia !== fecha) continue;
      if (v === "A" || v === "J") filas.push({ registro_id: id, estudiante_id: est, estado: "ausente" });
      else if (v === "T") filas.push({ registro_id: id, estudiante_id: est, estado: "atraso" });
      if (v === "J") justificar.push(est); else sinJustificar.push(est);
    }
    const { error: e1 } = await supabase.from("asistencia_novedades").delete().eq("registro_id", id);
    if (e1) volver(ruta, "error", explicar(e1.message));
    if (filas.length) {
      const { error: e2 } = await supabase.from("asistencia_novedades").insert(filas);
      if (e2) volver(ruta, "error", explicar(e2.message));
    }
    // Justificaciones de un solo día puestas desde la tabla (FJ).
    if (sinJustificar.length) {
      await supabase.from("justificaciones").delete().in("estudiante_id", sinJustificar).eq("desde", fecha).eq("hasta", fecha)
        .eq("motivo", "Justificada por el docente");
    }
    if (justificar.length) {
      const { data: ya } = await supabase.from("justificaciones").select("estudiante_id").in("estudiante_id", justificar).lte("desde", fecha).gte("hasta", fecha);
      const tienen = new Set((ya ?? []).map((j) => j.estudiante_id as string));
      for (const est of justificar.filter((e) => !tienen.has(e))) {
        const { error } = await supabase.from("justificaciones").insert({ institucion_id: inst.id, estudiante_id: est, desde: fecha, hasta: fecha, motivo: "Justificada por el docente" });
        if (error) noJustificadas.push(`${nombres.get(est) ?? "un estudiante"} (${fecha})`);
      }
    }
    guardados++;
  }
  revalidatePath("/panel/asistencia");
  if (!guardados && !borrados) volver(ruta, "error", "No se guardó nada: toca el número del día (o “Llenar con visto”) para registrarlo.");
  if (noJustificadas.length)
    volver(ruta, "error", `Asistencia guardada, pero estas faltas quedaron como injustificadas porque el estudiante suma más de 2 días seguidos: ${noJustificadas.join(", ")}. Para justificarlas, habla con el Inspector General o la autoridad.`);
  volver(ruta, "ok", `Asistencia guardada (${guardados} ${guardados === 1 ? "día" : "días"}${borrados ? `; ${borrados} quitado${borrados === 1 ? "" : "s"}` : ""}).`);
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
