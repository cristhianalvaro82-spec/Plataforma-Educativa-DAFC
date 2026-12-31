import Link from "next/link";
import Titulo from "@/components/Titulo";
import Mensajes, { tarjeta } from "@/app/panel/gestion/Mensajes";
import { GRADOS } from "@/lib/datos/catalogos";
import { nombreCurso } from "@/lib/notas/datos";
import {
  contextoAsistencia, esLaborable, faltaMigracion, fechaLarga, hoyEc, resumenDia, sumarDias, valida,
  type Justificacion, type Novedad, type Registro,
} from "@/lib/asistencia/datos";

export const dynamic = "force-dynamic";

type Curso = { id: string; grado: string; paralelo: string; jornada: string; especialidad: string | null };
type Fila = { curso: Curso; estudiante: string; numero: number | null; texto: string };

export default async function PanelDiarioPage({ searchParams }: { searchParams: Promise<{ fecha?: string }> }) {
  const sp = await searchParams;
  const { supabase, inst, veTodo } = await contextoAsistencia();
  if (!veTodo) return <main className="mx-auto max-w-3xl px-4 py-8"><p className="rounded-lg bg-amber-50 px-4 py-3 text-amber-800">Este panel es para Inspección y las autoridades.</p></main>;
  const hoy = hoyEc();
  const fecha = valida(sp.fecha) && sp.fecha! <= hoy ? sp.fecha! : hoy;
  let anterior = sumarDias(fecha, -1); while (!esLaborable(anterior)) anterior = sumarDias(anterior, -1);
  let siguiente = sumarDias(fecha, 1); while (!esLaborable(siguiente)) siguiente = sumarDias(siguiente, 1);

  const { data: anio } = await supabase.from("anios_lectivos").select("id").eq("institucion_id", inst.id).eq("activo", true).maybeSingle();
  const [{ data: cs }, { data: regs, error }, { data: js }] = await Promise.all([
    anio ? supabase.from("cursos").select("id, grado, paralelo, jornada, especialidad").eq("anio_lectivo_id", anio.id) : Promise.resolve({ data: [] }),
    supabase.from("asistencia_registros").select("id, clase_id, curso_id, fecha, hora, tomada_en, tomada_por").eq("institucion_id", inst.id).eq("fecha", fecha),
    supabase.from("justificaciones").select("id, estudiante_id, desde, hasta, motivo, registrada_por, registrada_en").eq("institucion_id", inst.id).lte("desde", fecha).gte("hasta", fecha),
  ]);
  const cursos = ((cs ?? []) as Curso[]).sort((a, b) =>
    GRADOS.findIndex((g) => g.grado === a.grado) - GRADOS.findIndex((g) => g.grado === b.grado) || a.paralelo.localeCompare(b.paralelo));
  const registros = (regs ?? []) as Registro[];
  const justificaciones = (js ?? []) as Justificacion[];
  const nov = new Map<string, Novedad>();
  const ids = registros.map((r) => r.id);
  for (let k = 0; k < ids.length; k += 200) {
    const { data } = await supabase.from("asistencia_novedades").select("registro_id, estudiante_id, estado, observacion").in("registro_id", ids.slice(k, k + 200));
    for (const n of (data ?? []) as Novedad[]) nov.set(`${n.registro_id}|${n.estudiante_id}`, n);
  }
  const conRegistro = new Set(registros.map((r) => r.curso_id));
  const cursosConDatos = cursos.filter((c) => conRegistro.has(c.id));
  const mats = cursosConDatos.length
    ? (await supabase.from("matriculas").select("curso_id, numero_lista, retirado, estudiantes(id, apellidos, nombres)").in("curso_id", cursosConDatos.map((c) => c.id))).data ?? []
    : [];

  const ausentes: Fila[] = [], atrasos: Fila[] = [], alertas: Fila[] = [];
  const porCurso = new Map<string, { horas: number[]; fi: number; fj: number; at: number }>();
  for (const c of cursos) porCurso.set(c.id, { horas: [...new Set(registros.filter((r) => r.curso_id === c.id).map((r) => r.hora))].sort((a, b) => a - b), fi: 0, fj: 0, at: 0 });
  for (const m of mats as unknown as { curso_id: string; numero_lista: number | null; retirado: boolean; estudiantes: { id: string; apellidos: string; nombres: string } | null }[]) {
    if (!m.estudiantes || m.retirado) continue;
    const curso = cursos.find((c) => c.id === m.curso_id)!;
    const r = resumenDia(registros.filter((x) => x.curso_id === m.curso_id), nov, justificaciones, m.estudiantes.id, fecha);
    const base = { curso, estudiante: `${m.estudiantes.apellidos} ${m.estudiantes.nombres}`, numero: m.numero_lista };
    const pc = porCurso.get(curso.id)!;
    if (r.estado === "A" || r.estado === "J") {
      ausentes.push({ ...base, texto: r.estado === "J" ? "Justificada" : "Injustificada" });
      if (r.estado === "A") pc.fi++; else pc.fj++;
    }
    if (r.estado === "T") { atrasos.push({ ...base, texto: "" }); pc.at++; }
    if (r.alerta) alertas.push({ ...base, texto: `Faltó a: ${r.horasAusente.map((h) => `${h}.ª`).join(", ")} hora` });
  }
  const sinRegistro = cursos.filter((c) => !conRegistro.has(c.id));
  const orden = (a: Fila, b: Fila) => cursos.indexOf(a.curso) - cursos.indexOf(b.curso) || (a.numero ?? 999) - (b.numero ?? 999);
  [ausentes, atrasos, alertas].forEach((l) => l.sort(orden));

  const lista = (titulo: string, filas: Fila[], vacio: string, color: string, col3: string) => (
    <section className={tarjeta}>
      <h2 className={`font-semibold ${color}`}>{titulo} ({filas.length})</h2>
      {!filas.length ? <p className="mt-2 text-sm text-slate-500">{vacio}</p> : (
        <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full table-fixed text-left text-sm">
            <colgroup><col className="w-40" /><col className="w-10" /><col /><col className="w-56" /></colgroup>
            <thead className="bg-marca-50 text-xs text-slate-600"><tr><th className="px-3 py-2">Curso</th><th className="px-1 py-2">N.º</th><th className="px-3 py-2">Estudiante</th><th className="px-3 py-2">{col3}</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {filas.map((f, k) => (
                <tr key={k}>
                  <td className="px-3 py-1.5"><Link href={`/panel/asistencia/curso/${f.curso.id}?mes=${fecha.slice(0, 7)}`} className="font-medium text-marca hover:underline">{nombreCurso(f.curso)}</Link></td>
                  <td className="px-1 py-1.5 tabular-nums text-marca">{f.numero}</td>
                  <td className="truncate px-3 py-1.5 font-medium text-slate-800">{f.estudiante}</td>
                  <td className={`px-3 py-1.5 ${f.texto === "Injustificada" ? "font-semibold text-rojo" : "text-slate-600"}`}>{f.texto}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <Link href="/panel/asistencia" className="text-sm text-marca hover:underline">← Asistencia</Link>
      <Titulo icono="dia">Panel del día · Inspección</Titulo>
      <Mensajes error={faltaMigracion(error) ? "Falta activar la asistencia en la base de datos (archivo 0010_asistencia.sql)." : undefined} />
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Link href={`?fecha=${anterior}`} className="rounded-lg border border-marca-200 px-3 py-1.5 text-sm font-medium text-marca hover:bg-marca-50">← Día anterior</Link>
        <span className="px-2 text-base font-semibold text-slate-800">{fechaLarga(fecha)}</span>
        {fecha < hoy && <Link href={`?fecha=${siguiente <= hoy ? siguiente : hoy}`} className="rounded-lg border border-marca-200 px-3 py-1.5 text-sm font-medium text-marca hover:bg-marca-50">Día siguiente →</Link>}
        {fecha !== hoy && <Link href="?" className="rounded-lg bg-marca px-3 py-1.5 text-sm font-semibold text-white hover:bg-marca-oscuro">Hoy</Link>}
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Cursos con asistencia", `${cursos.length - sinRegistro.length} de ${cursos.length}`, "text-marca"],
          ["Faltas del día", String(ausentes.length), "text-rojo"],
          ["Atrasos", String(atrasos.length), "text-amber-700"],
          ["Alertas para verificar", String(alertas.length), "text-amber-600"],
        ].map(([t, v, c]) => (
          <div key={t} className="rounded-2xl border-2 border-marca-100 bg-white p-4">
            <p className="text-xs font-medium uppercase text-slate-500">{t}</p><p className={`mt-1 text-2xl font-bold ${c}`}>{v}</p>
          </div>
        ))}
      </div>

      <section className={tarjeta}>
        <h2 className="font-semibold text-marca">Cursos</h2>
        <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full table-fixed text-left text-sm">
            <colgroup><col className="w-48" /><col /><col className="w-48" /><col className="w-14" /><col className="w-14" /><col className="w-14" /></colgroup>
            <thead className="bg-marca-50 text-xs text-slate-600">
              <tr><th className="px-3 py-2">Curso</th><th className="px-3 py-2">Figura / jornada</th><th className="px-3 py-2">Asistencia registrada</th>
                <th className="px-1 py-2 text-center text-rojo">FI</th><th className="px-1 py-2 text-center text-marca">FJ</th><th className="px-1 py-2 text-center text-amber-700">A</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cursos.map((c) => {
                const pc = porCurso.get(c.id)!;
                return (
                  <tr key={c.id} className={pc.horas.length ? "" : "bg-red-50/60"}>
                    <td className="px-3 py-1.5"><Link href={`/panel/asistencia/curso/${c.id}?mes=${fecha.slice(0, 7)}`} className="font-medium text-marca hover:underline">{nombreCurso(c)}</Link></td>
                    <td className="truncate px-3 py-1.5 text-slate-600">{c.especialidad ? `${c.especialidad} · ` : ""}{c.jornada}</td>
                    <td className="px-3 py-1.5">{pc.horas.length ? pc.horas.map((h) => (h ? `${h}.ª` : "sin hora")).join(" · ") : <span className="font-semibold text-rojo">Sin registro</span>}</td>
                    <td className="text-center font-semibold tabular-nums text-rojo">{pc.fi || ""}</td>
                    <td className="text-center font-semibold tabular-nums text-marca">{pc.fj || ""}</td>
                    <td className="text-center font-semibold tabular-nums text-amber-700">{pc.at || ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {lista("⚠ Alertas para verificar", alertas, "Ningún estudiante estuvo en una hora y faltó en otra posterior.", "text-amber-700", "Detalle")}
      <p className="mt-2 text-xs text-slate-500">Una alerta no es una acusación: el estudiante pudo estar en el DECE, en enfermería o con permiso. Verifica antes de actuar.</p>
      {lista("Faltas del día (primera hora registrada)", ausentes, "No hay faltas registradas.", "text-rojo", "Estado")}
      {lista("Atrasos", atrasos, "No hay atrasos registrados.", "text-amber-700", "")}
    </main>
  );
}
