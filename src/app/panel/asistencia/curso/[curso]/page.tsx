import Link from "next/link";
import Titulo from "@/components/Titulo";
import Descargar from "@/components/Descargar";
import { notFound } from "next/navigation";
import Mensajes, { botonPrincipal, entrada, tarjeta } from "@/app/panel/gestion/Mensajes";
import BotonConfirmar from "@/app/panel/gestion/BotonConfirmar";
import { nombreCurso } from "@/lib/notas/datos";
import { DIAS_TUTOR, hoyEc, inicialDia, mesDe, nombreMes, sumarMes, validaMes } from "@/lib/asistencia/datos";
import { cargarAsistenciaCurso, LETRA } from "@/lib/asistencia/curso";
import { justificarFaltas, quitarJustificacion } from "../../acciones";

export const dynamic = "force-dynamic";

const ESTILO: Record<string, string> = { FI: "font-bold text-rojo", FJ: "font-bold text-marca", A: "font-bold text-amber-700", "?": "font-bold text-purple-700" };

export default async function AsistenciaCursoPage({ params, searchParams }: {
  params: Promise<{ curso: string }>; searchParams: Promise<{ mes?: string; ok?: string; error?: string }>;
}) {
  const { curso: cursoId } = await params;
  const sp = await searchParams;
  const hoy = hoyEc();
  const mes = validaMes(sp.mes) ?? mesDe(hoy);
  const d = await cargarAsistenciaCurso(cursoId, mes);
  if (!d) notFound();
  const { curso, dias, estudiantes } = d;
  const puedeJustificar = d.justificaTodo || d.esTutor || d.esDocente;
  const nombre = new Map(estudiantes.map((e) => [e.id, `${e.apellidos} ${e.nombres}`]));

  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <Link href="/panel/asistencia" className="text-sm text-marca hover:underline">← Asistencia</Link>
      <Titulo icono="asistencia">Asistencia mensual · {nombreCurso(curso)}</Titulo>
      <p className="text-sm text-slate-600">
        {curso.especialidad ? `${curso.especialidad} · ` : ""}Jornada {curso.jornada} · Año lectivo {d.anio}{d.nombreTutor ? ` · Tutor: ${d.nombreTutor}` : ""}
      </p>
      <Mensajes ok={sp.ok} error={d.faltaMigracion ? "Falta activar la asistencia en la base de datos (archivo 0010_asistencia.sql)." : sp.error} />

      <section className={tarjeta}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Link href={`?mes=${sumarMes(mes, -1)}`} className="rounded-lg border border-marca-200 px-3 py-1.5 text-sm font-medium text-marca hover:bg-marca-50">← Mes anterior</Link>
            <span className="px-2 text-base font-semibold text-slate-800">{nombreMes(mes)}</span>
            {mes < mesDe(hoy) && <Link href={`?mes=${sumarMes(mes, 1)}`} className="rounded-lg border border-marca-200 px-3 py-1.5 text-sm font-medium text-marca hover:bg-marca-50">Mes siguiente →</Link>}
          </div>
          <Descargar href={`/panel/asistencia/curso/${curso.id}/pdf?mes=${mes}`} className="rounded-lg bg-marca px-3 py-1.5 text-sm font-semibold text-white hover:bg-marca-oscuro">
            Reporte mensual del curso (PDF)
          </Descargar>
        </div>
        <p className="mt-3 text-sm text-slate-600">
          Si todas las asignaturas coinciden, ese es el estado del día; si no, vale la <b>primera hora</b> registrada. <b className="text-rojo">FI</b> falta injustificada ·
          <b className="text-marca"> FJ</b> justificada · <b className="text-amber-700">A</b> atraso · ⚠ estuvo en una hora y faltó en otra posterior · <b className="text-purple-700">?</b> por revisar (las asignaturas no coinciden y falta la hora) · gris: ningún docente registró. Asis. = días asistidos sobre días con clase (el atraso cuenta como asistido).
        </p>
        <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-max min-w-full table-fixed border-collapse text-left text-sm">
            <colgroup><col className="w-10" /><col className="w-56" />{dias.map((x) => <col key={x} className="w-8" />)}<col className="w-12" /><col className="w-10" /><col className="w-10" /><col className="w-10" /></colgroup>
            <thead className="bg-marca-50 text-xs text-slate-600">
              <tr>
                <th className="sticky left-0 bg-marca-50 px-2 py-2">N.º</th>
                <th className="sticky left-10 bg-marca-50 px-2 py-2">Apellidos y nombres</th>
                {dias.map((x) => (
                  <th key={x} className={`px-0 py-1 text-center ${x === hoy ? "bg-marca text-white" : ""}`}>
                    <span className="block text-[10px] font-normal uppercase">{inicialDia(x)}</span><span className="block font-semibold">{Number(x.slice(8))}</span>
                  </th>
                ))}
                <th className="border-l border-slate-200 px-1 text-center text-green-700" title="Días asistidos (el atraso cuenta como asistido)">Asis.</th><th className="px-1 text-center text-rojo">FI</th><th className="px-1 text-center text-marca">FJ</th><th className="px-1 text-center text-amber-700">A</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {estudiantes.map((e) => {
                const t = d.totales(e.id);
                return (
                  <tr key={e.id} className={e.retirado ? "opacity-40" : "hover:bg-marca-50/40"}>
                    <td className="sticky left-0 bg-white px-2 py-1 font-medium tabular-nums text-marca">{e.numero}</td>
                    <td className="sticky left-10 truncate bg-white px-2 py-1 font-medium text-marca" title={`${e.apellidos} ${e.nombres}`}>{e.apellidos} {e.nombres}</td>
                    {dias.map((x) => {
                      const r = d.tabla.get(`${e.id}|${x}`)!;
                      const letra = r.estado ? LETRA[r.estado] : "";
                      return (
                        <td key={x} title={r.horasAusente.length ? `Faltó a: ${r.horasAusente.map((h) => `${h}.ª`).join(", ")} hora` : undefined}
                          className={`px-0 py-1 text-center text-xs ${r.estado ? "" : "bg-slate-100"} ${ESTILO[letra] ?? "text-slate-300"}`}>
                          {r.estado ? (letra || "✓") : ""}{r.alerta && <span className="text-amber-600">⚠</span>}
                        </td>
                      );
                    })}
                    <td className="border-l border-slate-100 text-center font-semibold tabular-nums text-green-700">{t.asistidos}/{t.dias}</td>
                    <td className="text-center font-semibold tabular-nums text-rojo">{t.fi}</td>
                    <td className="text-center font-semibold tabular-nums text-marca">{t.fj}</td>
                    <td className="text-center font-semibold tabular-nums text-amber-700">{t.at}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {puedeJustificar && (
        <section className={tarjeta}>
          <h2 className="font-semibold text-marca">Justificar faltas</h2>
          <p className="mt-1 text-sm text-slate-600">
            {d.justificaTodo
              ? "Como autoridad o Inspección puedes justificar faltas de cualquier duración."
              : `Puedes justificar hasta ${DIAS_TUTOR} días seguidos de falta. Si son más, la justificación la registra el Inspector General o la autoridad.`}
          </p>
          <form action={justificarFaltas} className="mt-4 grid gap-3 lg:grid-cols-[2fr_1fr_1fr_2fr_auto] lg:items-end">
            <input type="hidden" name="curso" value={curso.id} />
            <input type="hidden" name="mes" value={mes} />
            <label className="grid gap-1 text-xs font-medium text-slate-600">Estudiante
              <select name="estudiante" required className={entrada}>
                <option value="">Elige…</option>
                {estudiantes.filter((e) => !e.retirado).map((e) => <option key={e.id} value={e.id}>{e.numero}. {e.apellidos} {e.nombres}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-xs font-medium text-slate-600">Desde<input type="date" name="desde" required max={hoy} className={entrada} /></label>
            <label className="grid gap-1 text-xs font-medium text-slate-600">Hasta<input type="date" name="hasta" className={entrada} /></label>
            <label className="grid gap-1 text-xs font-medium text-slate-600">Motivo<input name="motivo" required placeholder="Ej.: cita médica con certificado" className={entrada} /></label>
            <button className={botonPrincipal}>Justificar</button>
          </form>

          {d.justificaciones.length > 0 && (
            <div className="mt-5 overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full table-fixed text-left text-sm">
                <colgroup><col className="w-64" /><col className="w-48" /><col /><col className="w-28" /></colgroup>
                <thead className="bg-marca-50 text-xs text-slate-600"><tr><th className="px-3 py-2">Estudiante</th><th className="px-3 py-2">Fechas</th><th className="px-3 py-2">Motivo</th><th /></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {d.justificaciones.map((j) => (
                    <tr key={j.id}>
                      <td className="truncate px-3 py-2 font-medium text-marca">{nombre.get(j.estudiante_id)}</td>
                      <td className="px-3 py-2 tabular-nums">{j.desde === j.hasta ? j.desde : `${j.desde} a ${j.hasta}`}</td>
                      <td className="truncate px-3 py-2" title={j.motivo}>{j.motivo}</td>
                      <td className="px-3 py-2 text-right">
                        <form action={quitarJustificacion}>
                          <input type="hidden" name="id" value={j.id} /><input type="hidden" name="curso" value={curso.id} /><input type="hidden" name="mes" value={mes} />
                          <BotonConfirmar pregunta="¿Quitar esta justificación? Las faltas vuelven a quedar injustificadas.">
                            Quitar
                          </BotonConfirmar>
                        </form>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
