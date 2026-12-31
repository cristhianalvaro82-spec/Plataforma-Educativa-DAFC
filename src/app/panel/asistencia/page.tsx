import Link from "next/link";
import Mensajes from "@/app/panel/gestion/Mensajes";
import { GRADOS } from "@/lib/datos/catalogos";
import { nombreCurso } from "@/lib/notas/datos";
import { contextoAsistencia } from "@/lib/asistencia/datos";

export const dynamic = "force-dynamic";

type Clase = { id: string; docente_id: string; asignaturas: { nombre: string } | null; perfiles: { nombres: string; apellidos: string } | null;
  cursos: { id: string; grado: string; paralelo: string; jornada: string; especialidad: string | null; tutor_id: string | null } | null };

export default async function AsistenciaPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, inst, user, veTodo } = await contextoAsistencia();
  const { data: anio } = await supabase.from("anios_lectivos").select("id, nombre").eq("institucion_id", inst.id).eq("activo", true).maybeSingle();
  const { data } = anio
    ? await supabase.from("clases")
        .select("id, docente_id, asignaturas(nombre), perfiles(nombres, apellidos), cursos!inner(id, grado, paralelo, jornada, especialidad, tutor_id, anio_lectivo_id)")
        .eq("institucion_id", inst.id).eq("archivada", false).eq("cursos.anio_lectivo_id", anio.id)
    : { data: [] };
  const clases = ((data ?? []) as unknown as Clase[]).filter((c) => c.cursos);
  const ordenCurso = (a: NonNullable<Clase["cursos"]>, b: NonNullable<Clase["cursos"]>) =>
    GRADOS.findIndex((g) => g.grado === a.grado) - GRADOS.findIndex((g) => g.grado === b.grado) || a.paralelo.localeCompare(b.paralelo);
  const mias = clases.filter((c) => c.docente_id === user.id)
    .sort((a, b) => ordenCurso(a.cursos!, b.cursos!) || (a.asignaturas?.nombre ?? "").localeCompare(b.asignaturas?.nombre ?? "", "es"));
  const cursos = [...new Map(clases.map((c) => [c.cursos!.id, c.cursos!])).values()].sort(ordenCurso);
  const tutoria = cursos.filter((c) => c.tutor_id === user.id);
  const otros = veTodo ? cursos.filter((c) => c.tutor_id !== user.id) : [];

  const botonCurso = (c: NonNullable<Clase["cursos"]>) => (
    <Link key={c.id} href={`/panel/asistencia/curso/${c.id}`}
      className="flex items-center justify-between rounded-lg border border-marca-200 bg-white px-3 py-2.5 hover:border-marca hover:bg-marca-50">
      <span>
        <span className="block text-sm font-semibold text-marca">{nombreCurso(c)}</span>
        <span className="block text-xs text-slate-500">{c.especialidad ? `${c.especialidad} · ` : ""}Jornada {c.jornada}</span>
      </span>
      <span className="text-marca">→</span>
    </Link>
  );

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <Link href="/panel" className="text-sm text-marca hover:underline">← Panel</Link>
      <h1 className="mt-2 text-2xl font-bold text-slate-900">Asistencia</h1>
      <p className="mt-1 text-slate-600">Marca solo a los ausentes y atrasados; los demás quedan presentes. Se puede hacer cada día o cargar la semana desde tu registro en papel.</p>
      <Mensajes ok={ok} error={error} />

      {veTodo && (
        <Link href="/panel/asistencia/diario"
          className="mt-6 flex items-center justify-between rounded-xl border-2 border-marca bg-marca-50 px-5 py-4 hover:bg-marca-100">
          <span>
            <span className="block text-lg font-semibold text-marca">📋 Panel del día (Inspección)</span>
            <span className="block text-sm text-slate-600">Ausentes, atrasos, alertas y cursos que aún no registran asistencia.</span>
          </span>
          <span className="text-2xl text-marca">→</span>
        </Link>
      )}

      {!anio ? (
        <p className="mt-6 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">Todavía no hay un año lectivo activo.</p>
      ) : (
        <>
          <section className="mt-6">
            <h2 className="text-lg font-semibold text-slate-900">Tomar asistencia en mis clases</h2>
            {!mias.length ? (
              <p className="mt-2 text-sm text-slate-600">No tienes asignaturas asignadas. El administrador las asigna en Gestión → Distribución.</p>
            ) : (
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {mias.map((c) => (
                  <Link key={c.id} href={`/panel/asistencia/${c.id}`}
                    className="flex items-center justify-between rounded-lg border border-marca-200 bg-white px-3 py-2.5 hover:border-marca hover:bg-marca-50">
                    <span>
                      <span className="block text-sm font-semibold text-marca">{c.asignaturas?.nombre}</span>
                      <span className="block text-xs text-slate-500">{nombreCurso(c.cursos!)} · Jornada {c.cursos!.jornada}</span>
                    </span>
                    <span className="text-marca">→</span>
                  </Link>
                ))}
              </div>
            )}
          </section>
          {tutoria.length > 0 && (
            <section className="mt-6">
              <h2 className="text-lg font-semibold text-slate-900">Reporte mensual de mi tutoría</h2>
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{tutoria.map(botonCurso)}</div>
            </section>
          )}
          {otros.length > 0 && (
            <section className="mt-6">
              <h2 className="text-lg font-semibold text-slate-900">Asistencia por curso</h2>
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{otros.map(botonCurso)}</div>
            </section>
          )}
        </>
      )}
    </main>
  );
}
