import Link from "next/link";
import Descargar from "@/components/Descargar";
import { notFound } from "next/navigation";
import Mensajes, { tarjeta } from "@/app/panel/gestion/Mensajes";
import BotonConfirmar from "@/app/panel/gestion/BotonConfirmar";
import { cargarCurso, NOMBRE_PERIODO } from "@/lib/notas/curso";
import { mostrar, NOTA_MINIMA } from "@/lib/notas/calculo";
import { certificarNotas } from "../../acciones";

export const dynamic = "force-dynamic";

export default async function CursoNotasPage({ params, searchParams }: {
  params: Promise<{ curso: string }>; searchParams: Promise<{ p?: string; ok?: string; error?: string }>;
}) {
  const { curso: cursoId } = await params;
  const { p, ok, error } = await searchParams;
  const d = await cargarCurso(cursoId);
  if (!d) notFound();
  const periodo = [1, 2, 3, 4].includes(Number(p)) ? Number(p) : 1;
  const { curso, materias, estudiantes } = d;
  const faltan = d.faltantes(periodo);
  const cert = d.certificacion(periodo);
  const v = (n: number | null) => n == null ? <span className="text-slate-400">—</span>
    : <span className={n < NOTA_MINIMA ? "font-semibold text-rojo" : ""}>{mostrar(n)}</span>;

  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <Link href="/panel/notas" className="text-sm text-marca hover:underline">← Notas</Link>
      <h1 className="mt-2 text-2xl font-bold text-slate-900">Notas del curso {curso.grado} &ldquo;{curso.paralelo}&rdquo;</h1>
      <p className="text-sm text-slate-600">
        {curso.especialidad ? `${curso.especialidad} · ` : ""}Jornada {curso.jornada} · Año lectivo {d.anio}
        {d.nombreTutor ? ` · Tutor: ${d.nombreTutor}` : " · Sin tutor asignado"}
      </p>
      <Mensajes ok={ok} error={error} />

      <nav className="mt-5 flex gap-2 overflow-x-auto">
        {[1, 2, 3, 4].map((n) => (
          <Link key={n} href={`?p=${n}`}
            className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-medium ${periodo === n ? "bg-marca text-white" : "border border-marca-200 bg-white text-marca hover:bg-marca-50"}`}>
            {NOMBRE_PERIODO[n]}{d.certificacion(n) ? " ✔" : ""}
          </Link>
        ))}
      </nav>

      <section className={tarjeta}>
        <div className="grid gap-4 lg:grid-cols-[1fr_auto]">
          <div>
            <h2 className="font-semibold text-slate-900">Certificación del tutor · {NOMBRE_PERIODO[periodo]}</h2>
            {cert ? (
              <p className="mt-1 text-sm text-green-800">
                ✔ Certificado el {new Date(cert.certificado_en).toLocaleString("es-EC", { timeZone: "America/Guayaquil", dateStyle: "long", timeStyle: "short" })}.
                Si alguien cambia una nota, la certificación se anula y hay que volver a certificar.
              </p>
            ) : faltan ? (
              <p className="mt-1 text-sm text-amber-700">Faltan {faltan} notas. Cuando todas las asignaturas tengan sus notas, el tutor podrá certificarlas.</p>
            ) : (
              <p className="mt-1 text-sm text-slate-600">Todas las notas están completas. El tutor revisa y certifica que son las correctas.</p>
            )}
            {!cert && !faltan && d.puedeCertificar && (
              <form action={certificarNotas} className="mt-3">
                <input type="hidden" name="curso" value={curso.id} />
                <input type="hidden" name="periodo" value={periodo} />
                <BotonConfirmar pregunta="¿Certificas que estas notas son las correctas?">✍ Certificar notas</BotonConfirmar>
              </form>
            )}
          </div>
          <div className="grid content-start gap-2">
            <Descargar href={`/panel/notas/curso/${curso.id}/boletin?p=${periodo}`}
              className="rounded-lg bg-marca px-4 py-2 text-center text-sm font-semibold text-white hover:bg-marca-oscuro">
              ⬇ Boletines de todo el curso (PDF)
            </Descargar>
            <span className="text-center text-xs text-slate-500">Un estudiante por página, en la hoja membretada. Cada boletín individual se baja desde la tabla.</span>
          </div>
        </div>
      </section>

      <section className={tarjeta}>
        <h2 className="font-semibold text-slate-900">Resumen · {NOMBRE_PERIODO[periodo]}</h2>
        {!materias.length ? <p className="mt-3 text-sm text-amber-700">Este curso todavía no tiene asignaturas en la Distribución.</p> : (
          <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-max min-w-full table-fixed border-collapse text-left text-sm">
              <colgroup>
                <col className="w-10" /><col className="w-64" />
                {materias.map((m) => <col key={m.claseId} className="w-24" />)}
                <col className="w-24" /><col className="w-24" />
              </colgroup>
              <thead className="bg-marca-50 text-xs text-slate-600">
                <tr>
                  <th className="sticky left-0 bg-marca-50 px-2 py-2">N.º</th>
                  <th className="sticky left-10 bg-marca-50 px-2 py-2">Apellidos y nombres</th>
                  {materias.map((m) => <th key={m.claseId} className="px-1 py-2 text-center font-semibold leading-tight" title={m.docente}>{m.codigo != null && <span className="block text-marca">{m.codigo}</span>}{m.asignatura}</th>)}
                  <th className="border-l border-slate-200 px-1 py-2 text-center">Promedio</th>
                  <th className="px-1 py-2 text-center">Boletín</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {estudiantes.map((e) => (
                  <tr key={e.id} className={`align-middle ${e.retirado ? "opacity-50" : "hover:bg-marca-50/40"}`}>
                    <td className="sticky left-0 bg-white px-2 py-1.5 font-medium tabular-nums text-marca">{e.numero}</td>
                    <td className="sticky left-10 truncate bg-white px-2 py-1.5 font-medium text-marca" title={`${e.apellidos} ${e.nombres}`}>{e.apellidos} {e.nombres}</td>
                    {materias.map((m) => <td key={m.claseId} className="px-1 py-1.5 text-center tabular-nums">{v(d.nota(m.claseId, periodo, e.id))}</td>)}
                    <td className="border-l border-slate-100 bg-marca-50/60 px-1 py-1.5 text-center font-semibold tabular-nums">{v(d.promedioGeneral(periodo, e.id))}</td>
                    <td className="px-1 py-1.5 text-center">
                      <Descargar href={`/panel/notas/curso/${curso.id}/boletin?p=${periodo}&e=${e.id}`} className="text-xs font-semibold text-marca hover:underline">⬇ PDF</Descargar>
                    </td>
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
