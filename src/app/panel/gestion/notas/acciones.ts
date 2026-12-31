"use server";

import { revalidatePath } from "next/cache";
import { contextoGestion, explicar, volver } from "@/lib/datos/gestion";

const RUTA = "/panel/gestion/notas";
const GESTORES = ["administrador", "vicerrectorado"];

/** Guarda los pesos de la evaluación (deben sumar 100). */
export async function guardarPesos(f: FormData) {
  const { supabase, inst } = await contextoGestion(GESTORES);
  const n = (k: string) => Number(String(f.get(k) ?? "").replace(",", "."));
  const [a, b, c] = [n("insumos"), n("proyecto"), n("examen")];
  if (![a, b, c].every((x) => Number.isFinite(x) && x >= 0 && x <= 100)) volver(RUTA, "error", "Escribe porcentajes de 0 a 100.");
  if (Math.abs(a + b + c - 100) > 0.001) volver(RUTA, "error", `Los porcentajes deben sumar 100 (ahora suman ${a + b + c}).`);
  if (a !== 70) volver(RUTA, "error", "Según el Instructivo de Evaluación, la parte formativa (insumos) vale 70 % en instituciones fiscales.");
  const { error } = await supabase.from("instituciones").update({ peso_insumos: a, peso_proyecto: b, peso_examen: c }).eq("id", inst.id);
  if (error) volver(RUTA, "error", explicar(error.message));
  revalidatePath(RUTA);
  volver(RUTA, "ok", "Porcentajes guardados.");
}

/** Cierra o vuelve a abrir un trimestre del año lectivo activo. */
export async function cambiarTrimestre(f: FormData) {
  const { supabase, user } = await contextoGestion(GESTORES);
  const anio = String(f.get("anio") ?? "");
  const numero = Number(f.get("numero"));
  const cerrar = String(f.get("cerrar")) === "1";
  const { error } = await supabase.from("trimestres").upsert({
    anio_lectivo_id: anio, numero, cerrado: cerrar,
    cerrado_en: cerrar ? new Date().toISOString() : null, cerrado_por: cerrar ? user.id : null,
  }, { onConflict: "anio_lectivo_id,numero" });
  if (error) volver(RUTA, "error", explicar(error.message));
  revalidatePath(RUTA);
  volver(RUTA, "ok", cerrar
    ? `Trimestre ${numero} cerrado. Los docentes ya no pueden cambiar sus notas; el administrador y el Vicerrectorado sí, y queda registrado.`
    : `Trimestre ${numero} abierto otra vez para los docentes.`);
}

/** Cuántos insumos tiene cada trimestre (igual para todas las asignaturas). */
export async function guardarNumInsumos(f: FormData) {
  const { supabase, inst } = await contextoGestion(GESTORES);
  const n = Number(String(f.get("num") ?? ""));
  if (!Number.isInteger(n) || n < 1 || n > 15) volver(RUTA, "error", "Escribe un número de insumos entre 1 y 15.");
  const { error } = await supabase.from("instituciones").update({ num_insumos: n }).eq("id", inst.id);
  if (error) volver(RUTA, "error", /num_insumos/.test(error.message)
    ? "Falta activar esta opción en la base de datos (archivo 0008_insumos.sql)." : explicar(error.message));
  revalidatePath(RUTA);
  revalidatePath("/panel/notas", "layout");
  volver(RUTA, "ok", `Listo: cada trimestre tendrá ${n} ${n === 1 ? "insumo" : "insumos"}. Las notas que ya se pusieron en insumos de más no se borran.`);
}
