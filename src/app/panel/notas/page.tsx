import Link from "next/link";
import { ROLES, contextoGestion } from "@/lib/datos/gestion";
import { GRADOS } from "@/lib/datos/catalogos";
import Mensajes from "@/app/panel/gestion/Mensajes";
import { VEN_TODO, nombreCurso } from "@/lib/notas/datos";

export const dynamic = "force-dynamic";

type Clase = { id: string; docente_id: string; asignaturas: { nombre: string } | null; perfiles: { nombres: string; apellidos: string } | null;
  cursos: { id: string; grado: string; paralelo: string; jornada: string; especialidad: string | null; tutor_id: string | null } | null };

export default async function NotasPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, inst, user } = await contextoGestion(ROLES);
  const veTodo = inst.roles.some((r) => VEN_TODO.includes(r));
  const { data: anio } = await supabase.from("anios_lectivos").select("id, nombre").eq("institucion_id", inst.id).eq("activo", true).maybeSingle();
  const { data } = anio
    ? await supabase.from("clases")
        .select("id, docente_id, asignaturas(nombre), perfiles(nombres, apellidos), cursos!inner(id, grado, paralelo, jornada, especialidad, tutor_id, anio_lectivo_id)")
        .eq("institucion_id", inst.id).eq("archivada", false).eq("cursos.anio_lectivo_id", anio.id)
    : { data: [] };
  const clases = ((data ?? []) as unknown as Clase[]).filter((c) => c.cursos);
  const mias = clases.filter((c) => c.docente_id === user.id);
  const tutoria = clases.filter((c) => c.cursos!.tutor_id === user.id && c.docente_id !== user.id);
  const otras = veTodo ? clases.filter((c) => c.docente_id !== user.id && c.cursos!.tutor_id !== user.id) : [];
  const orden = (a: Clase, b: Clase) =>
    GRADOS.findIndex((g) => g.grado === a.cursos!.grado) - GRADOS.findIndex((g) => g.grado === b.cursos!.grado)
    || a.cursos!.paralelo.localeCompare(b.cursos!.paralelo) || (a.asignaturas?.nombre ?? "").localeCompare(b.asignaturas?.nombre ?? "", "es");

  const grupo = (titulo: string, lista: Clase[], conDocente: boolean) => {
    if (!lista.length) return null;
    const porCurso = new Map<string, Clase[]>();
    for (const c of [...lista].sort(orden)) {
      const k = c.cursos!.id;
      porCurso.set(k, [...(porCurso.get(k) ?? []), c]);
    }
    return (
      <section className="mt-6">
        <h2 className="text-lg font-semibold text-slate-900">{titulo}</h2>
        <div className="mt-3 grid gap-4">
          {[...porCurso.values()].map((cs) => {
            const cu = cs[0].cursos!;
            return (
              <div key={cu.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold text-slate-900">{nombreCurso(cu)}
                    <span className="ml-2 text-sm font-normal text-slate-500">{cu.especialidad ? `${cu.especialidad} · ` : ""}Jornada {cu.jornada}</span>
                  </h3>
                  {(cu.tutor_id === user.id || veTodo) && (
                    <Link href={`/panel/notas/curso/${cu.id}`}
                      className="rounded-lg bg-marca px-3 py-1.5 text-sm font-semibold text-white hover:bg-marca-oscuro">
                      📄 Notas del curso y boletines
                    </Link>
                  )}
                </div>
                <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {cs.map((c) => (
                    <Link key={c.id} href={`/panel/notas/${c.id}`}
                      className="flex items-center justify-between rounded-lg border border-marca-200 bg-white px-3 py-2.5 hover:border-marca hover:bg-marca-50">
                      <span>
                        <span className="block text-sm font-semibold text-marca">{c.asignaturas?.nombre}</span>
                        {conDocente && <span className="block text-xs text-slate-500">{c.perfiles ? `${c.perfiles.apellidos} ${c.perfiles.nombres}` : ""}</span>}
                      </span>
                      <span className="text-marca">→</span>
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <Link href="/panel" className="text-sm text-marca hover:underline">← Panel</Link>
      <h1 className="mt-2 text-2xl font-bold text-slate-900">Notas</h1>
      <p className="mt-1 text-slate-600">Elige la asignatura y el curso para registrar o revisar notas{anio ? ` del año lectivo ${anio.nombre}` : ""}.</p>
      <Mensajes ok={ok} error={error} />
      {!anio ? (
        <p className="mt-6 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">Todavía no hay un año lectivo activo.</p>
      ) : !mias.length && !tutoria.length && !otras.length ? (
        <p className="mt-6 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Todavía no tienes asignaturas asignadas. El administrador las asigna en Gestión → Distribución.
        </p>
      ) : (
        <>
          {grupo("Mis asignaturas", mias, false)}
          {grupo("Cursos donde soy tutor", tutoria, true)}
          {grupo("Todas las asignaturas de la institución", otras, true)}
        </>
      )}
    </main>
  );
}
