import Link from "next/link";
import { contextoGestion } from "@/lib/datos/gestion";
import Mensajes, { Cabecera, entrada, botonPrincipal, tarjeta } from "../Mensajes";
import BotonConfirmar from "../BotonConfirmar";
import { mostrar } from "@/lib/notas/calculo";
import { cambiarTrimestre, guardarNumInsumos, guardarPesos } from "./acciones";

export const dynamic = "force-dynamic";

type Cambio = { id: number; clase_id: string; estudiante_id: string; trimestre: number; tipo: string; indice: number;
  nota_anterior: number | null; nota_nueva: number | null; cambiado_por: string | null; cambiado_en: string; con_trimestre_cerrado: boolean };

export default async function GestionNotasPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; todos?: string }> }) {
  const { ok, error, todos } = await searchParams;
  const { supabase, inst } = await contextoGestion(["administrador", "vicerrectorado"]);
  const [{ data: anio }, { data: pesos, error: errPesos }] = await Promise.all([
    supabase.from("anios_lectivos").select("id, nombre").eq("institucion_id", inst.id).eq("activo", true).maybeSingle(),
    supabase.from("instituciones").select("peso_insumos, peso_proyecto, peso_examen").eq("id", inst.id).maybeSingle(),
  ]);
  const { data: cfg } = await supabase.from("instituciones").select("num_insumos").eq("id", inst.id).maybeSingle();
  const { data: trims } = anio ? await supabase.from("trimestres").select("numero, cerrado, cerrado_en").eq("anio_lectivo_id", anio.id) : { data: [] };
  const estado = new Map(((trims ?? []) as { numero: number; cerrado: boolean; cerrado_en: string | null }[]).map((t) => [t.numero, t]));

  // Registro de cambios: por defecto solo las correcciones hechas con el trimestre cerrado.
  let q = supabase.from("notas_historial").select("*").order("id", { ascending: false }).limit(60);
  if (!todos) q = q.eq("con_trimestre_cerrado", true);
  const { data: hist } = await q;
  const cambios = (hist ?? []) as Cambio[];
  const ids = (k: keyof Cambio) => [...new Set(cambios.map((c) => c[k]).filter(Boolean) as string[])];
  const [{ data: ests }, { data: cls }, { data: docs }] = cambios.length ? await Promise.all([
    supabase.from("estudiantes").select("id, apellidos, nombres").in("id", ids("estudiante_id")),
    supabase.from("clases").select("id, asignaturas(nombre), cursos(grado, paralelo)").in("id", ids("clase_id")),
    supabase.rpc("listar_docentes", { p_inst: inst.id }),
  ]) : [{ data: [] }, { data: [] }, { data: [] }];
  const nEst = new Map(((ests ?? []) as { id: string; apellidos: string; nombres: string }[]).map((e) => [e.id, `${e.apellidos} ${e.nombres}`]));
  type Cl = { id: string; asignaturas: { nombre: string } | null; cursos: { grado: string; paralelo: string } | null };
  const nCl = new Map(((cls ?? []) as unknown as Cl[]).map((c) => [c.id, `${c.asignaturas?.nombre ?? ""} · ${c.cursos?.grado ?? ""} "${c.cursos?.paralelo ?? ""}"`]));
  const nDoc = new Map(((docs ?? []) as { usuario_id: string; nombres: string; apellidos: string }[]).map((d) => [d.usuario_id, `${d.apellidos} ${d.nombres}`]));
  const nombreTipo = (c: Cambio) => (c.tipo === "insumo" ? `Insumo ${c.indice}` : c.tipo === "proyecto" ? "Proyecto" : "Examen");

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <Cabecera icono="trimestres" titulo="Trimestres y notas" texto="Porcentajes de la evaluación, cierre de trimestres y registro de correcciones." />
      <Mensajes ok={ok} error={error} />
      {errPesos && (
        <p className="mt-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Falta activar las notas en la base de datos: ejecuta el archivo 0007_notas.sql en Supabase.
        </p>
      )}

      <section className={tarjeta}>
        <h2 className="font-semibold text-marca">Cómo se calcula la nota del trimestre</h2>
        <p className="mt-1 text-sm text-slate-600">
          Según el Instructivo de Evaluación Estudiantil: 70 % formativa (insumos) y 30 % sumativa. Cómo se reparte el 30 % lo decide la institución.
          Las notas van con dos decimales, sin redondear.
        </p>
        <form action={guardarPesos} className="mt-4 grid items-end gap-3 sm:grid-cols-[repeat(3,140px)_auto]">
          {[["insumos", "Insumos", pesos?.peso_insumos ?? 70], ["proyecto", "Proyecto", pesos?.peso_proyecto ?? 15], ["examen", "Examen", pesos?.peso_examen ?? 15]].map(([k, t, v]) => (
            <label key={String(k)} className="grid gap-1 text-xs text-slate-500">{t} (%)
              <input name={String(k)} defaultValue={String(Number(v))} inputMode="decimal" className={entrada} />
            </label>
          ))}
          <button className={`${botonPrincipal} justify-self-start`}>Guardar porcentajes</button>
        </form>
      </section>

      <section className={tarjeta}>
        <h2 className="font-semibold text-marca">Número de insumos por trimestre</h2>
        <p className="mt-1 text-sm text-slate-600">
          Es igual para todas las asignaturas. Los docentes no lo pueden cambiar; solo el administrador o el Vicerrectorado.
        </p>
        <form action={guardarNumInsumos} className="mt-4 flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-xs text-slate-500">Insumos
            <input name="num" type="number" min={1} max={15} defaultValue={Number(cfg?.num_insumos) || 3} className={`${entrada.replace("w-full ", "")} w-24`} />
          </label>
          <button className={botonPrincipal}>Guardar</button>
        </form>
      </section>

      <section className={tarjeta}>
        <h2 className="font-semibold text-marca">Trimestres{anio ? ` del año lectivo ${anio.nombre}` : ""}</h2>
        <p className="mt-1 text-sm text-slate-600">
          Al cerrar un trimestre, los docentes ya no pueden cambiar sus notas. El administrador y el Vicerrectorado sí pueden corregir, y cada corrección queda registrada abajo.
        </p>
        {!anio ? <p className="mt-3 text-sm text-amber-700">No hay año lectivo activo.</p> : (
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {[1, 2, 3].map((n) => {
              const t = estado.get(n);
              return (
                <div key={n} className={`rounded-lg border p-4 ${t?.cerrado ? "border-slate-300 bg-slate-50" : "border-green-200 bg-green-50"}`}>
                  <p className="font-semibold text-slate-900">{n}.{n === 2 ? "º" : "er"} trimestre</p>
                  <p className="text-sm text-slate-600">{t?.cerrado ? `Cerrado el ${new Date(t.cerrado_en!).toLocaleDateString("es-EC", { timeZone: "America/Guayaquil" })}` : "Abierto para los docentes"}</p>
                  <form action={cambiarTrimestre} className="mt-3">
                    <input type="hidden" name="anio" value={anio.id} />
                    <input type="hidden" name="numero" value={n} />
                    <input type="hidden" name="cerrar" value={t?.cerrado ? "0" : "1"} />
                    {t?.cerrado
                      ? <button className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-100">Volver a abrir</button>
                      : <BotonConfirmar pregunta="¿Cerrar este trimestre?">Cerrar trimestre</BotonConfirmar>}
                  </form>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className={tarjeta}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-marca">Registro de cambios de notas</h2>
          <Link href={todos ? "?" : "?todos=1"} className="text-sm text-marca hover:underline">
            {todos ? "Ver solo correcciones con trimestre cerrado" : "Ver todos los cambios recientes"}
          </Link>
        </div>
        {!cambios.length ? <p className="mt-3 text-sm text-slate-500">No hay cambios que mostrar.</p> : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[820px] table-fixed text-left text-sm">
              <colgroup><col className="w-32" /><col /><col className="w-[24%]" /><col className="w-24" /><col className="w-28" /><col className="w-[18%]" /></colgroup>
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr><th className="py-2 pr-3">Fecha</th><th className="pr-3">Estudiante</th><th className="pr-3">Asignatura y curso</th><th className="pr-3">Nota</th><th className="pr-3">Cambio</th><th>Hecho por</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cambios.map((c) => (
                  <tr key={c.id} className="align-middle hover:bg-marca-50/50">
                    <td className="py-2 pr-3 tabular-nums text-slate-600">{new Date(c.cambiado_en).toLocaleString("es-EC", { timeZone: "America/Guayaquil", dateStyle: "short", timeStyle: "short" })}</td>
                    <td className="py-2 pr-3 leading-snug">{nEst.get(c.estudiante_id) ?? "—"}</td>
                    <td className="py-2 pr-3 leading-snug">{nCl.get(c.clase_id) ?? "—"}</td>
                    <td className="py-2 pr-3">T{c.trimestre} · {nombreTipo(c)}</td>
                    <td className="py-2 pr-3 tabular-nums">{c.nota_anterior == null ? "—" : mostrar(Number(c.nota_anterior))} → <b>{c.nota_nueva == null ? "borrada" : mostrar(Number(c.nota_nueva))}</b></td>
                    <td className="py-2 leading-snug">{(c.cambiado_por && nDoc.get(c.cambiado_por)) ?? "—"}{c.con_trimestre_cerrado && <span className="ml-1 text-xs text-rojo">(cerrado)</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
