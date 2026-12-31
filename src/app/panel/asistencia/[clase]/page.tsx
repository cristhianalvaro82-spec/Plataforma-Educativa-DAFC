import Link from "next/link";
import Titulo from "@/components/Titulo";
import Descargar from "@/components/Descargar";
import { notFound } from "next/navigation";
import Mensajes, { botonPrincipal, tarjeta } from "@/app/panel/gestion/Mensajes";
import { nombreCurso } from "@/lib/notas/datos";
import {
  cargadoDespues, contextoAsistencia, DIAS_DOCENTE, diasDelMes, faltaMigracion, HORAS, hoyEc, inicialDia, justificado, mesDe, nombreMes, nominaCurso,
  sumarDias, sumarMes, validaMes, etiquetaDia, type Justificacion, type Novedad, type Registro,
} from "@/lib/asistencia/datos";
import { guardarAsistencia } from "../acciones";
import TablaAsistencia, { type Dia } from "./TablaAsistencia";
import BotonGuardar from "@/components/BotonGuardar";

export const dynamic = "force-dynamic";

export default async function AsistenciaClasePage({ params, searchParams }: {
  params: Promise<{ clase: string }>; searchParams: Promise<{ mes?: string; ok?: string; error?: string }>;
}) {
  const { clase: claseId } = await params;
  const sp = await searchParams;
  const { supabase, user, registraTodo, veTodo } = await contextoAsistencia();
  const { data: c } = await supabase.from("clases")
    .select("id, docente_id, asignaturas(nombre), perfiles(nombres, apellidos), cursos(id, grado, paralelo, jornada, especialidad, tutor_id)")
    .eq("id", claseId).maybeSingle();
  if (!c) notFound();
  type C = { id: string; docente_id: string; asignaturas: { nombre: string } | null; perfiles: { nombres: string; apellidos: string } | null;
    cursos: { id: string; grado: string; paralelo: string; jornada: string; especialidad: string | null; tutor_id: string | null } };
  const clase = c as unknown as C;
  const esDocente = clase.docente_id === user.id;
  if (!esDocente && !registraTodo && !veTodo && clase.cursos.tutor_id !== user.id) notFound();

  const hoy = hoyEc();
  const mes = validaMes(sp.mes) ?? mesDe(hoy);
  const dias = diasDelMes(mes);
  const [estudiantes, { data: regs, error }, { data: js }] = await Promise.all([
    nominaCurso(supabase, clase.cursos.id),
    supabase.from("asistencia_registros").select("id, clase_id, curso_id, fecha, hora, tomada_en, tomada_por").eq("clase_id", claseId).gte("fecha", dias[0]).lte("fecha", dias[dias.length - 1]),
    supabase.from("justificaciones").select("id, estudiante_id, desde, hasta, motivo, registrada_por, registrada_en").lte("desde", dias[dias.length - 1]).gte("hasta", dias[0]),
  ]);
  const registros = (regs ?? []) as Registro[];
  const ids = registros.map((r) => r.id);
  const { data: nov } = ids.length ? await supabase.from("asistencia_novedades").select("registro_id, estudiante_id, estado, observacion").in("registro_id", ids) : { data: [] };
  const porDia = new Map<string, Registro>();
  for (const r of [...registros].sort((a, b) => b.hora - a.hora)) porDia.set(r.fecha, r); // si hubiera dos, la primera hora
  const estados: Record<string, string> = {};
  for (const n of (nov ?? []) as Novedad[]) {
    const r = registros.find((x) => x.id === n.registro_id);
    if (r && porDia.get(r.fecha)?.id === r.id) estados[`${n.estudiante_id}|${r.fecha}`] = n.estado === "ausente" ? "A" : "T";
  }
  const justificaciones = (js ?? []) as Justificacion[];
  const justificados = Object.keys(estados).filter((k) => { const [e, f] = k.split("|"); return justificado(justificaciones, e, f); });
  const limite = sumarDias(hoy, -DIAS_DOCENTE);
  const puede = esDocente || registraTodo;
  const filaDias: Dia[] = dias.map((f) => {
    const r = porDia.get(f);
    return { fecha: f, etiqueta: etiquetaDia(f), inicial: inicialDia(f), hora: r?.hora ?? null, registroId: r?.id ?? "", futuro: f > hoy, hoy: f === hoy,
      editable: puede && f <= hoy && (registraTodo || f >= limite), tarde: !!r && cargadoDespues(r) };
  });

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <Link href="/panel/asistencia" className="text-sm text-marca hover:underline">← Asistencia</Link>
      <Titulo icono="asistencia">{clase.asignaturas?.nombre} · {nombreCurso(clase.cursos)}</Titulo>
      <p className="text-sm text-slate-600">
        {clase.cursos.especialidad ? `${clase.cursos.especialidad} · ` : ""}Jornada {clase.cursos.jornada}
        {clase.perfiles ? ` · Docente: ${clase.perfiles.apellidos} ${clase.perfiles.nombres}` : ""}
      </p>
      <Mensajes ok={sp.ok} error={faltaMigracion(error) ? "Falta activar la asistencia en la base de datos (archivo 0010_asistencia.sql)." : sp.error} />

      <section className={tarjeta}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Link href={`?mes=${sumarMes(mes, -1)}`} className="rounded-lg border border-marca-200 px-3 py-1.5 text-sm font-medium text-marca hover:bg-marca-50">← Mes anterior</Link>
            <span className="px-2 text-base font-semibold text-slate-800">{nombreMes(mes)}</span>
            {mes < mesDe(hoy) && <Link href={`?mes=${sumarMes(mes, 1)}`} className="rounded-lg border border-marca-200 px-3 py-1.5 text-sm font-medium text-marca hover:bg-marca-50">Mes siguiente →</Link>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Descargar href={`/panel/asistencia/${claseId}/hoja?mes=${mes}&llena=1`} className="rounded-lg bg-marca px-3 py-1.5 text-sm font-semibold text-white hover:bg-marca-oscuro">
              Asistencia del mes (PDF)
            </Descargar>
            <Descargar href={`/panel/asistencia/${claseId}/hoja?mes=${mes}`} className="rounded-lg border border-marca-200 px-3 py-1.5 text-sm font-medium text-marca hover:bg-marca-50">
              Hoja en blanco para el leccionario
            </Descargar>
          </div>
        </div>
        <p className="mt-3 text-sm text-slate-600">
          <b>Cómo se usa:</b> toca <b>“Llenar con visto”</b> (o el número de un día) y todos quedan con ✓. Luego toca solo a quien corresponde:
          <b> ✓ asistió → <span className="text-rojo">FI</span> falta injustificada → <span className="text-marca">FJ</span> falta justificada → <span className="text-amber-700">A</span> atraso</b>.
          La hora de clase es opcional. Puedes hacerlo cada día o pasar el mes desde tu leccionario (hasta {DIAS_DOCENTE} días atrás); se confirma al presionar <b>Guardar</b>.
          Puedes justificar hasta 2 días seguidos de falta; si son más, la justificación la hace el Inspector General o la autoridad.
        </p>
        <form action={guardarAsistencia}>
          <input type="hidden" name="clase" value={claseId} />
          <input type="hidden" name="mes" value={mes} />
          <TablaAsistencia dias={filaDias} horas={HORAS} estados={estados} justificados={justificados}
            estudiantes={estudiantes.map((e) => ({ id: e.id, numero: e.numero, nombre: `${e.apellidos} ${e.nombres}`, retirado: e.retirado }))} />
          {puede && (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <BotonGuardar className={botonPrincipal}>Guardar asistencia</BotonGuardar>
              {sp.ok && <span className="rounded-lg bg-green-50 px-3 py-2 text-sm font-medium text-green-800">✔ {sp.ok}</span>}
              {sp.error && <span className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">⚠ {sp.error}</span>}
            </div>
          )}
        </form>
      </section>
    </main>
  );
}
