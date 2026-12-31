import Link from "next/link";
import Titulo from "@/components/Titulo";
import Mensajes, { tarjeta } from "@/app/panel/gestion/Mensajes";
import { GRADOS } from "@/lib/datos/catalogos";
import { nombreCurso } from "@/lib/notas/datos";
import SelectorFechas from "./SelectorFechas";
import {
  contextoAsistencia, diasLaborables, esLaborable, faltaMigracion, fechaLarga, hoyEc, resumenDia, sumarDias, valida,
  type Justificacion, type Novedad, type Registro,
} from "@/lib/asistencia/datos";

export const dynamic = "force-dynamic";

type Curso = { id: string; grado: string; paralelo: string; jornada: string; especialidad: string | null };
type Fila = { curso: Curso; estudiante: string; numero: number | null; texto: string };

export default async function PanelDiarioPage({ searchParams }: { searchParams: Promise<{ fecha?: string; desde?: string; hasta?: string }> }) {
  const sp = await searchParams;
  const { supabase, inst, veTodo } = await contextoAsistencia();
  if (!veTodo) return <main className="mx-auto max-w-3xl px-4 py-8"><p className="rounded-lg bg-amber-50 px-4 py-3 text-amber-800">Este panel es para Inspección y las autoridades.</p></main>;
  const hoy = hoyEc();
  const limpiar = (f: string | undefined) => (valida(f) && f! <= hoy ? f! : null);
  let desde = limpiar(sp.desde) ?? limpiar(sp.fecha) ?? hoy;
  let hasta = limpiar(sp.hasta) ?? desde;
  if (hasta < desde) [desde, hasta] = [hasta, desde];
  if (diasLaborables(desde, hasta) > 70) desde = sumarDias(hasta, -97); // tope: unos 3 meses
  const esRango = desde !== hasta;
  const fecha = hasta;
  let anterior = sumarDias(fecha, -1); while (!esLaborable(anterior)) anterior = sumarDias(anterior, -1);
  let siguiente = sumarDias(fecha, 1); while (!esLaborable(siguiente)) siguiente = sumarDias(siguiente, 1);
  const diasRango: string[] = [];
  for (let d = desde; d <= hasta; d = sumarDias(d, 1)) if (esLaborable(d)) diasRango.push(d);
  const { data: anio } = await supabase.from("anios_lectivos").select("id").eq("institucion_id", inst.id).eq("activo", true).maybeSingle();
  // Trae todas las filas (Supabase entrega de a 1000).
  async function todas<T>(consulta: (a: number, b: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>) {
    const filas: T[] = []; let error: { message: string } | null = null;
    for (let a = 0; ; a += 1000) {
      const r = await consulta(a, a + 999);
      if (r.error) { error = r.error; break; }
      const d = (r.data ?? []) as T[]; filas.push(...d);
      if (d.length < 1000) break;
    }
    return { filas, error };
  }
  const mesSel = desde.slice(0, 7);
  const diasMes: string[] = [];
  for (let d = `${mesSel}-01`; d.startsWith(mesSel) && d <= hoy; d = sumarDias(d, 1)) if (esLaborable(d)) diasMes.push(d);
  const [{ data: cs }, { filas: regs, error }, { data: js }, marcas] = await Promise.all([
    anio ? supabase.from("cursos").select("id, grado, paralelo, jornada, especialidad").eq("anio_lectivo_id", anio.id) : Promise.resolve({ data: [] }),
    todas<Registro>((a, b) => supabase.from("asistencia_registros").select("id, clase_id, curso_id, fecha, hora, tomada_en, tomada_por")
      .eq("institucion_id", inst.id).gte("fecha", desde).lte("fecha", hasta).order("id").range(a, b)),
    supabase.from("justificaciones").select("id, estudiante_id, desde, hasta, motivo, registrada_por, registrada_en").eq("institucion_id", inst.id).lte("desde", hasta).gte("hasta", desde),
    Promise.all(diasMes.map(async (d) => {
      const { count } = await supabase.from("asistencia_registros").select("id", { count: "exact", head: true }).eq("institucion_id", inst.id).eq("fecha", d);
      return count ? d : null;
    })),
  ]);
  const conDatos = marcas.filter(Boolean) as string[];
  const cursos = ((cs ?? []) as Curso[]).sort((a, b) =>
    GRADOS.findIndex((g) => g.grado === a.grado) - GRADOS.findIndex((g) => g.grado === b.grado) || a.paralelo.localeCompare(b.paralelo));
  const registros = regs;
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
  type Acum = { curso: Curso; estudiante: string; numero: number | null; fi: number; fj: number; at: number; al: number };
  const acumulado: Acum[] = [];
  const porCurso = new Map<string, { horas: number[]; dias: number; fi: number; fj: number; at: number }>();
  const regsCursoDia = new Map<string, Registro[]>();
  for (const r of registros) regsCursoDia.set(`${r.curso_id}|${r.fecha}`, [...(regsCursoDia.get(`${r.curso_id}|${r.fecha}`) ?? []), r]);
  for (const c of cursos) porCurso.set(c.id, {
    horas: [...new Set(registros.filter((r) => r.curso_id === c.id && r.fecha === fecha).map((r) => r.hora))].sort((x, y) => x - y),
    dias: diasRango.filter((d) => regsCursoDia.has(`${c.id}|${d}`)).length, fi: 0, fj: 0, at: 0,
  });
  for (const m of mats as unknown as { curso_id: string; numero_lista: number | null; retirado: boolean; estudiantes: { id: string; apellidos: string; nombres: string } | null }[]) {
    if (!m.estudiantes || m.retirado) continue;
    const curso = cursos.find((c) => c.id === m.curso_id)!;
    const base = { curso, estudiante: `${m.estudiantes.apellidos} ${m.estudiantes.nombres}`, numero: m.numero_lista };
    const pc = porCurso.get(curso.id)!;
    const ac: Acum = { ...base, fi: 0, fj: 0, at: 0, al: 0 };
    for (const d of diasRango) {
      const r = resumenDia(regsCursoDia.get(`${m.curso_id}|${d}`) ?? [], nov, justificaciones, m.estudiantes.id, d);
      if (r.estado === "A") { ac.fi++; pc.fi++; } else if (r.estado === "J") { ac.fj++; pc.fj++; } else if (r.estado === "T") { ac.at++; pc.at++; }
      if (r.alerta) ac.al++;
      if (!esRango) {
        if (r.estado === "A" || r.estado === "J") ausentes.push({ ...base, texto: r.estado === "J" ? "Justificada" : "Injustificada" });
        if (r.estado === "T") atrasos.push({ ...base, texto: "" });
        if (r.alerta) alertas.push({ ...base, texto: `Faltó a: ${r.horasAusente.map((h) => `${h}.ª`).join(", ")} hora` });
      }
    }
    if (ac.fi || ac.fj || ac.at || ac.al) acumulado.push(ac);
  }
  acumulado.sort((x, y) => y.fi - x.fi || y.fj - x.fj || y.at - x.at || cursos.indexOf(x.curso) - cursos.indexOf(y.curso));
  const sinRegistro = cursos.filter((c) => !porCurso.get(c.id)!.dias);
  const orden = (x: Fila, y: Fila) => cursos.indexOf(x.curso) - cursos.indexOf(y.curso) || (x.numero ?? 999) - (y.numero ?? 999);
  [ausentes, atrasos, alertas].forEach((l) => l.sort(orden));
  const totalFi = acumulado.reduce((n, x) => n + x.fi, 0), totalFj = acumulado.reduce((n, x) => n + x.fj, 0);
  const totalAt = acumulado.reduce((n, x) => n + x.at, 0), totalAl = acumulado.reduce((n, x) => n + x.al, 0);

  const lista = (titulo: string, filas: Fila[], vacio: string, color: string, col3: string) => (
    <section className={tarjeta}>
      <h2 className={`font-semibold ${color}`}>{titulo} ({filas.length})</h2>
      {!filas.length ? <p className="mt-2 text-sm text-slate-500">{vacio}</p> : (
        <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[620px] table-fixed text-left text-sm">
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
      <Titulo icono="dia">Panel de asistencia · Inspección</Titulo>
      <Mensajes error={faltaMigracion(error) ? "Falta activar la asistencia en la base de datos (archivo 0010_asistencia.sql)." : undefined} />
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <SelectorFechas desde={desde} hasta={hasta} hoy={hoy} conDatos={conDatos} />
        {!esRango && (
          <>
            <Link href={`?fecha=${anterior}`} className="rounded-lg border border-marca-200 px-3 py-1.5 text-sm font-medium text-marca hover:bg-marca-50">← Día anterior</Link>
            {fecha < hoy && <Link href={`?fecha=${siguiente <= hoy ? siguiente : hoy}`} className="rounded-lg border border-marca-200 px-3 py-1.5 text-sm font-medium text-marca hover:bg-marca-50">Día siguiente →</Link>}
          </>
        )}
      </div>
      {esRango && <p className="mt-2 text-sm text-slate-600">{diasRango.length} días laborables en el rango ({fechaLarga(desde)} a {fechaLarga(hasta)}).</p>}

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          [esRango ? "Cursos con algún registro" : "Cursos con asistencia", `${cursos.length - sinRegistro.length} de ${cursos.length}`, "text-marca"],
          [esRango ? "Faltas (FI / FJ)" : "Faltas del día", esRango ? `${totalFi} / ${totalFj}` : String(ausentes.length), "text-rojo"],
          ["Atrasos", String(esRango ? totalAt : atrasos.length), "text-amber-700"],
          ["Alertas para verificar", String(esRango ? totalAl : alertas.length), "text-amber-600"],
        ].map(([t, v, c]) => (
          <div key={t} className="rounded-2xl border-2 border-marca-100 bg-white p-4">
            <p className="text-xs font-medium uppercase text-slate-500">{t}</p><p className={`mt-1 text-2xl font-bold ${c}`}>{v}</p>
          </div>
        ))}
      </div>

      <section className={tarjeta}>
        <h2 className="font-semibold text-marca">Cursos</h2>
        <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[620px] table-fixed text-left text-sm">
            <colgroup><col className="w-48" /><col /><col className="w-48" /><col className="w-14" /><col className="w-14" /><col className="w-14" /></colgroup>
            <thead className="bg-marca-50 text-xs text-slate-600">
              <tr><th className="px-3 py-2">Curso</th><th className="px-3 py-2">Figura / jornada</th><th className="px-3 py-2">{esRango ? "Días con registro" : "Asistencia registrada"}</th>
                <th className="px-1 py-2 text-center text-rojo">FI</th><th className="px-1 py-2 text-center text-marca">FJ</th><th className="px-1 py-2 text-center text-amber-700">A</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cursos.map((c) => {
                const pc = porCurso.get(c.id)!;
                return (
                  <tr key={c.id} className={(esRango ? pc.dias : pc.horas.length) ? "" : "bg-red-50/60"}>
                    <td className="px-3 py-1.5"><Link href={`/panel/asistencia/curso/${c.id}?mes=${fecha.slice(0, 7)}`} className="font-medium text-marca hover:underline">{nombreCurso(c)}</Link></td>
                    <td className="truncate px-3 py-1.5 text-slate-600">{c.especialidad ? `${c.especialidad} · ` : ""}{c.jornada}</td>
                    <td className="px-3 py-1.5">{esRango
                      ? <span className={pc.dias < diasRango.length ? "font-semibold text-rojo" : "text-green-700"}>{pc.dias} de {diasRango.length}{pc.dias < diasRango.length ? ` · faltan ${diasRango.length - pc.dias}` : " ✓"}</span>
                      : pc.horas.length ? pc.horas.map((h) => (h ? `${h}.ª` : "sin hora")).join(" · ") : <span className="font-semibold text-rojo">Sin registro</span>}</td>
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

      {esRango ? (
        <section className={tarjeta}>
          <h2 className="font-semibold text-marca">Estudiantes con faltas, atrasos o alertas ({acumulado.length})</h2>
          <p className="mt-1 text-sm text-slate-600">Ordenados de más a menos faltas injustificadas. Toca el curso para ver su mes día por día.</p>
          {!acumulado.length ? <p className="mt-2 text-sm text-slate-500">Nadie tiene faltas ni atrasos en este rango.</p> : (
            <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full min-w-[620px] table-fixed text-left text-sm">
                <colgroup><col className="w-40" /><col className="w-10" /><col /><col className="w-14" /><col className="w-14" /><col className="w-14" /><col className="w-16" /></colgroup>
                <thead className="bg-marca-50 text-xs text-slate-600">
                  <tr><th className="px-3 py-2">Curso</th><th className="px-1 py-2">N.º</th><th className="px-3 py-2">Estudiante</th>
                    <th className="px-1 py-2 text-center text-rojo">FI</th><th className="px-1 py-2 text-center text-marca">FJ</th><th className="px-1 py-2 text-center text-amber-700">A</th><th className="px-1 py-2 text-center text-amber-600">⚠</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {acumulado.map((x, k) => (
                    <tr key={k} className={x.fi >= 3 ? "bg-red-50/60" : ""}>
                      <td className="px-3 py-1.5"><Link href={`/panel/asistencia/curso/${x.curso.id}?mes=${desde.slice(0, 7)}`} className="font-medium text-marca hover:underline">{nombreCurso(x.curso)}</Link></td>
                      <td className="px-1 py-1.5 tabular-nums text-marca">{x.numero}</td>
                      <td className="truncate px-3 py-1.5 font-medium text-slate-800">{x.estudiante}</td>
                      <td className="text-center font-semibold tabular-nums text-rojo">{x.fi || ""}</td>
                      <td className="text-center font-semibold tabular-nums text-marca">{x.fj || ""}</td>
                      <td className="text-center font-semibold tabular-nums text-amber-700">{x.at || ""}</td>
                      <td className="text-center font-semibold tabular-nums text-amber-600">{x.al || ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
        <>
          {lista("⚠ Alertas para verificar", alertas, "Ningún estudiante estuvo en una hora y faltó en otra posterior.", "text-amber-700", "Detalle")}
          <p className="mt-2 text-xs text-slate-500">Una alerta no es una acusación: el estudiante pudo estar en el DECE, en enfermería o con permiso. Verifica antes de actuar.</p>
          {lista("Faltas del día", ausentes, "No hay faltas registradas.", "text-rojo", "Estado")}
          {lista("Atrasos", atrasos, "No hay atrasos registrados.", "text-amber-700", "")}
        </>
      )}
    </main>
  );
}
