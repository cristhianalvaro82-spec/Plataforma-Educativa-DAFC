"use server";

import { revalidatePath } from "next/cache";
import { ROLES, contextoGestion, explicar, volver } from "@/lib/datos/gestion";
import { claveNombre, normalizarCedula, sinTildes } from "@/lib/datos/estudiantes";
import { leerFilas } from "@/lib/excel";
import { leerNota } from "@/lib/notas/calculo";

const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Insumos que fijó la institución (por defecto 3). */
async function insumosInstitucion() {
  const { supabase, inst } = await contextoGestion(ROLES);
  const { data } = await supabase.from("instituciones").select("num_insumos").eq("id", inst.id).maybeSingle();
  return Math.min(15, Math.max(1, Number(data?.num_insumos) || 3));
}
type Fila = { clase_id: string; estudiante_id: string; trimestre: number; tipo: string; indice: number; nota: number };
type Clave = Omit<Fila, "nota">;

/** Guarda notas: las escritas se crean o actualizan; las borradas se eliminan. */
async function aplicar(clase: string, trimestre: number, poner: Fila[], quitar: Clave[], nombres: { indice: number; nombre: string }[] | null) {
  const { supabase } = await contextoGestion(ROLES);
  if (nombres) {
    const conNombre = nombres.filter((n) => n.nombre);
    if (conNombre.length) {
      const { error } = await supabase.from("insumos").upsert(conNombre.map((n) => ({ clase_id: clase, trimestre, ...n })), { onConflict: "clase_id,trimestre,indice" });
      if (error) return explicar(error.message);
    }
    const sinNombre = nombres.filter((n) => !n.nombre).map((n) => n.indice);
    if (sinNombre.length) await supabase.from("insumos").delete().eq("clase_id", clase).eq("trimestre", trimestre).in("indice", sinNombre);
  }
  if (poner.length) {
    const { error } = await supabase.from("notas").upsert(poner, { onConflict: "clase_id,estudiante_id,trimestre,tipo,indice" });
    if (error) return explicar(error.message);
  }
  for (const q of quitar) {
    const { error } = await supabase.from("notas").delete()
      .eq("clase_id", q.clase_id).eq("estudiante_id", q.estudiante_id).eq("trimestre", q.trimestre).eq("tipo", q.tipo).eq("indice", q.indice);
    if (error) return explicar(error.message);
  }
  return null;
}

/** Guarda la tabla de notas de un trimestre (formulario de la pantalla). */
export async function guardarNotas(f: FormData) {
  const clase = texto(f, "clase");
  const trimestre = Number(texto(f, "trimestre"));
  const ruta = `/panel/notas/${clase}?t=${trimestre}`;
  if (![1, 2, 3].includes(trimestre)) volver("/panel/notas", "error", "Trimestre no válido.");
  const numInsumos = Math.min(30, Math.max(0, Number(texto(f, "insumos")) || 0)); // columnas que se mostraban
  const poner: Fila[] = [], quitar: Clave[] = [], malas: string[] = [];
  for (const [k, v] of f.entries()) {
    const m = k.match(/^n\|([0-9a-f-]{36})\|(i|p|e)\|(\d+)$/);
    if (!m) continue;
    const base: Clave = { clase_id: clase, estudiante_id: m[1], trimestre, tipo: m[2] === "i" ? "insumo" : m[2] === "p" ? "proyecto" : "examen", indice: Number(m[3]) };
    const t = String(v).trim();
    const antes = texto(f, `antes|${m[1]}|${m[2]}|${m[3]}`);
    if (t === antes) continue; // sin cambios
    if (!t) { if (antes) quitar.push(base); continue; }
    const nota = leerNota(t);
    if (nota == null) { malas.push(t); continue; }
    poner.push({ ...base, nota });
  }
  const nombres = Array.from({ length: numInsumos }, (_, i) => ({ indice: i + 1, nombre: texto(f, `nombre_${i + 1}`).slice(0, 60) }));
  const error = await aplicar(clase, trimestre, poner, quitar, nombres);
  if (error) volver(ruta, "error", error);
  revalidatePath(`/panel/notas/${clase}`);
  if (malas.length) volver(ruta, "error", `Se guardó lo demás, pero estas notas no son válidas (deben ir de 0 a 10): ${malas.slice(0, 8).join(", ")}.`);
  volver(ruta, "ok", poner.length + quitar.length ? `Notas guardadas (${poner.length + quitar.length} cambios).` : "No había cambios que guardar.");
}

/** Importa las notas de un trimestre desde el Excel (la plantilla descargada o uno parecido). */
export async function importarNotas(f: FormData) {
  const clase = texto(f, "clase");
  const trimestre = Number(texto(f, "trimestre"));
  const ruta = `/panel/notas/${clase}?t=${trimestre}`;
  const { supabase } = await contextoGestion(ROLES);
  let filas: string[][] = [];
  try { filas = await leerFilas(f.get("archivo") as File | null, ""); }
  catch (e) { volver(ruta, "error", e instanceof Error ? e.message : "No se pudo leer el archivo."); }
  const iEnc = filas.findIndex((fila) => fila.some((c) => /apellido|nombre/.test(sinTildes(c))));
  if (iEnc < 0) volver(ruta, "error", "No encontré la fila de títulos (Apellidos y nombres). Usa la plantilla que descargas aquí.");
  const enc = filas[iEnc].map(sinTildes);
  const col = (re: RegExp) => enc.findIndex((c) => re.test(c));
  const iCed = col(/cedula|c\.i/), iNom = col(/apellido|nombre/), iProy = col(/proyecto/), iExam = col(/examen|prueba/);
  // Insumos: columnas que dicen "insumo", o si no, todas las que están entre el nombre y el proyecto.
  const maxIns = await insumosInstitucion();
  let iIns = enc.map((c, i) => (/insumo|aporte|tarea|leccion|taller/.test(c) && !/promedio|referencia|nota|total/.test(c) ? i : -1)).filter((i) => i >= 0);
  if (!iIns.length) iIns = enc.map((_, i) => i).filter((i) => i > iNom && (iProy < 0 || i < iProy) && (iExam < 0 || i < iExam) && !/promedio|nota|total/.test(enc[i]));

  const sobran = Math.max(0, iIns.length - maxIns);
  iIns = iIns.slice(0, maxIns);
  const { data: c } = await supabase.from("clases").select("curso_id").eq("id", clase).maybeSingle();
  if (!c) volver("/panel/notas", "error", "No encontré esa clase.");
  const { data: mats } = await supabase.from("matriculas").select("estudiantes(id, cedula, apellidos, nombres)").eq("curso_id", c!.curso_id);
  type E = { id: string; cedula: string | null; apellidos: string; nombres: string };
  const lista = ((mats ?? []) as unknown as { estudiantes: E | null }[]).map((m) => m.estudiantes).filter((e): e is E => !!e);
  const porCed = new Map(lista.filter((e) => e.cedula).map((e) => [e.cedula!, e.id]));
  const porNom = new Map(lista.map((e) => [sinTildes(`${e.apellidos} ${e.nombres}`), e.id]));
  const porClave = new Map(lista.map((e) => [claveNombre(e.apellidos, e.nombres), e.id]));

  const poner: Fila[] = [], noEncontrados: string[] = [], malas: string[] = [];
  for (const fila of filas.slice(iEnc + 1)) {
    const nombre = (fila[iNom] ?? "").trim();
    const ced = iCed >= 0 ? normalizarCedula(fila[iCed] ?? "") : "";
    if (!nombre && !ced) continue;
    if (/promedio|total/.test(sinTildes(nombre))) continue;
    const id = (ced && porCed.get(ced)) || porNom.get(sinTildes(nombre)) || porClave.get(sinTildes(nombre));
    if (!id) { noEncontrados.push(nombre || ced); continue; }
    const agregar = (i: number, tipo: string, indice: number) => {
      const t = (fila[i] ?? "").trim();
      if (!t) return;
      const n = leerNota(t);
      if (n == null) { malas.push(`${nombre}: ${t}`); return; }
      poner.push({ clase_id: clase, estudiante_id: id, trimestre, tipo, indice, nota: n });
    };
    iIns.forEach((i, k) => agregar(i, "insumo", k + 1));
    if (iProy >= 0) agregar(iProy, "proyecto", 0);
    if (iExam >= 0) agregar(iExam, "examen", 0);
  }
  if (!poner.length) volver(ruta, "error", "No encontré notas en ese Excel. Revisa que tenga las columnas de insumos, Proyecto y Examen.");
  const nombres = iIns.map((i, k) => ({ indice: k + 1, nombre: filas[iEnc][i].trim().replace(/^insumo\s*\d+\s*:?\s*/i, "").slice(0, 60) }));
  const error = await aplicar(clase, trimestre, poner, [], nombres);
  if (error) volver(ruta, "error", error);
  revalidatePath(`/panel/notas/${clase}`);
  const avisos = [
    noEncontrados.length ? `No están en este curso: ${noEncontrados.slice(0, 6).join(", ")}${noEncontrados.length > 6 ? "…" : ""}.` : "",
    sobran ? `El Excel traía ${sobran} columna(s) de insumos de más; solo se usaron las primeras ${maxIns}.` : "",
    malas.length ? `Notas no válidas (deben ir de 0 a 10): ${malas.slice(0, 6).join("; ")}.` : "",
  ].filter(Boolean).join(" ");
  volver(ruta, avisos ? "error" : "ok", `Se cargaron ${poner.length} notas del Excel.${avisos ? " " + avisos : ""}`);
}

/** Borra un insumo extra (columna y notas). Solo administrador o Vicerrectorado. */
export async function quitarInsumo(f: FormData) {
  const { supabase } = await contextoGestion(["administrador", "vicerrectorado"]);
  const clase = texto(f, "clase");
  const trimestre = Number(texto(f, "trimestre"));
  const indice = Number(texto(f, "indice"));
  const ruta = `/panel/notas/${clase}?t=${trimestre}`;
  if (indice <= (await insumosInstitucion())) volver(ruta, "error", "Ese insumo es parte de los que fijó la institución; no se puede quitar aquí.");
  const { error } = await supabase.from("notas").delete().eq("clase_id", clase).eq("trimestre", trimestre).eq("tipo", "insumo").eq("indice", indice);
  if (error) volver(ruta, "error", explicar(error.message));
  await supabase.from("insumos").delete().eq("clase_id", clase).eq("trimestre", trimestre).eq("indice", indice);
  revalidatePath(`/panel/notas/${clase}`);
  volver(ruta, "ok", `Insumo ${indice} quitado.`);
}

/** El tutor certifica que las notas de un periodo del curso son las correctas. */
export async function certificarNotas(f: FormData) {
  const { cargarCurso } = await import("@/lib/notas/curso");
  const curso = texto(f, "curso");
  const periodo = Number(texto(f, "periodo"));
  const ruta = `/panel/notas/curso/${curso}?p=${periodo}`;
  const d = await cargarCurso(curso);
  if (!d) volver("/panel/notas", "error", "No encontré ese curso.");
  if (!d!.puedeCertificar) volver(ruta, "error", "Solo el tutor del curso, el administrador o el Vicerrectorado pueden certificar.");
  const faltan = d!.faltantes(periodo);
  if (faltan) volver(ruta, "error", `Todavía faltan ${faltan} notas en este curso. Se puede certificar cuando estén todas.`);
  const { error } = await d!.supabase.from("certificaciones").upsert(
    { curso_id: curso, periodo, certificado_por: d!.user.id, certificado_en: new Date().toISOString() }, { onConflict: "curso_id,periodo" });
  if (error) volver(ruta, "error", /certificaciones/.test(error.message) ? "Falta activar la certificación en la base de datos (archivo 0009_certificaciones.sql)." : explicar(error.message));
  revalidatePath(`/panel/notas/curso/${curso}`);
  volver(ruta, "ok", "Notas certificadas. Ya puedes descargar los boletines en PDF.");
}
