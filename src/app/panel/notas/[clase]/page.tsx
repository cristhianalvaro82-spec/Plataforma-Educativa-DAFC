import Link from "next/link";
import Titulo from "@/components/Titulo";
import Descargar from "@/components/Descargar";
import { notFound } from "next/navigation";
import Mensajes, { archivo, botonPrincipal, tarjeta } from "@/app/panel/gestion/Mensajes";
import { cargarClase, nombreCurso } from "@/lib/notas/datos";
import { mostrar, notaTrimestre, promedioAnual, NOTA_MINIMA } from "@/lib/notas/calculo";
import { importarNotas, quitarInsumo } from "../acciones";
import BotonConfirmar from "@/app/panel/gestion/BotonConfirmar";
import TablaNotas from "./TablaNotas";

export const dynamic = "force-dynamic";

export default async function NotasClasePage({ params, searchParams }: {
  params: Promise<{ clase: string }>; searchParams: Promise<{ t?: string; ok?: string; error?: string }>;
}) {
  const { clase: claseId } = await params;
  const { t, ok, error } = await searchParams;
  const d = await cargarClase(claseId);
  if (!d) notFound();
  const { clase, estudiantes, porTrim, numInsumos, nombresInsumos, cerrado, pesos, insumosInst, extras } = d;
  const vista = t === "anual" ? "anual" : [1, 2, 3].includes(Number(t)) ? Number(t) : 1;
  const pestana = (v: number | "anual", texto: string) => {
    const activa = vista === v;
    return (
      <Link key={String(v)} href={`?t=${v}`}
        className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-medium ${activa ? "bg-marca text-white" : "border border-marca-200 bg-white text-marca hover:bg-marca-50"}`}>
        {texto}{typeof v === "number" && cerrado[v] ? " (cerrado)" : ""}
      </Link>
    );
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <Link href="/panel/notas" className="text-sm text-marca hover:underline">← Mis clases</Link>
      <Titulo icono="notas">{clase.asignatura}</Titulo>
      <p className="text-sm text-slate-600">
        {nombreCurso(clase.curso)}{clase.curso.especialidad ? ` · ${clase.curso.especialidad}` : ""} · Jornada {clase.curso.jornada}
        {clase.docente ? ` · Docente: ${clase.docente}` : ""}
      </p>
      <Mensajes ok={ok} error={error} />
      {d.faltaMigracion && (
        <p className="mt-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Falta activar las notas en la base de datos (archivo 0007_notas.sql). Pídeselo al administrador.
        </p>
      )}

      <nav className="mt-5 flex gap-2 overflow-x-auto">
        {pestana(1, "1.er trimestre")}{pestana(2, "2.º trimestre")}{pestana(3, "3.er trimestre")}{pestana("anual", "Promedio anual")}
      </nav>

      {!estudiantes.length ? (
        <p className="mt-6 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">Este curso todavía no tiene estudiantes en la nómina.</p>
      ) : vista === "anual" ? (
        <section className={tarjeta}>
          <h2 className="font-semibold text-marca">Promedio anual</h2>
          <p className="mt-1 text-sm text-slate-600">Promedio de los tres trimestres, con dos decimales sin redondear. En rojo, menos de {mostrar(NOTA_MINIMA)}.</p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] table-fixed text-left text-sm">
              <colgroup><col className="w-12" /><col /><col className="w-28" /><col className="w-28" /><col className="w-28" /><col className="w-32" /></colgroup>
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr><th className="py-2 pr-2">N.º</th><th className="pr-3">Apellidos y nombres</th><th className="text-center">1.er trim.</th><th className="text-center">2.º trim.</th><th className="text-center">3.er trim.</th><th className="text-center">Promedio anual</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {estudiantes.map((e) => {
                  const ts = [1, 2, 3].map((n) => porTrim[n][e.id] ? notaTrimestre(porTrim[n][e.id], pesos) : null);
                  const anual = promedioAnual(ts);
                  const v = (n: number | null) => n == null ? <span className="text-slate-400">—</span>
                    : <span className={n < NOTA_MINIMA ? "font-semibold text-rojo" : ""}>{mostrar(n)}</span>;
                  return (
                    <tr key={e.id} className={`align-middle ${e.retirado ? "opacity-50" : "hover:bg-marca-50/50"}`}>
                      <td className="py-2 pr-2 font-medium tabular-nums text-marca">{e.numero}</td>
                      <td className="py-2 pr-3 font-medium text-marca">{e.apellidos} {e.nombres}</td>
                      {ts.map((n, i) => <td key={i} className="py-2 text-center tabular-nums">{v(n)}</td>)}
                      <td className="bg-marca-50/60 py-2 text-center text-base font-bold tabular-nums">{v(anual)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <>
          <section className={tarjeta}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold text-marca">{vista}.{vista === 2 ? "º" : "er"} trimestre</h2>
                <p className="mt-1 text-sm text-slate-600">
                  Nota = promedio de insumos × {pesos.insumos} % + proyecto × {pesos.proyecto} % + examen × {pesos.examen} %. En rojo, menos de {mostrar(NOTA_MINIMA)}.
                </p>
              </div>
              {cerrado[vista] && (
                <p className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">
                  Trimestre cerrado. {d.corrige ? "Puedes corregir; cada cambio queda registrado." : "Para corregir una nota, pídelo al Vicerrectorado."}
                </p>
              )}
            </div>
            <div className="mt-4">
              <TablaNotas key={`${vista}-${numInsumos[vista]}`} clase={clase.id} trimestre={vista} estudiantes={estudiantes}
                notas={porTrim[vista]} numInsumos={numInsumos[vista]} nombres={nombresInsumos[vista]} pesos={pesos} editable={d.puedeEditar(vista)} />
            </div>
            {extras[vista] > 0 && (
              <div className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                La institución usa {insumosInst} insumos, pero aquí hay notas en {extras[vista] === 1 ? "un insumo extra" : `${extras[vista]} insumos extra`}.
                {d.corrige ? " Si fue una prueba, puedes quitarlo:" : " El administrador o el Vicerrectorado pueden quitarlo."}
                {d.corrige && Array.from({ length: extras[vista] }, (_, k) => insumosInst + k + 1).map((i) => (
                  <form key={i} action={quitarInsumo} className="mt-2">
                    <input type="hidden" name="clase" value={clase.id} />
                    <input type="hidden" name="trimestre" value={vista} />
                    <input type="hidden" name="indice" value={i} />
                    <BotonConfirmar pregunta={`¿Borrar el insumo ${i} y sus notas?`}>Quitar insumo {i}</BotonConfirmar>
                  </form>
                ))}
              </div>
            )}
          </section>

          <section className={tarjeta}>
            <h2 className="font-semibold text-marca">Trabajar en Excel</h2>
            <p className="mt-1 text-sm text-slate-600">
              Descarga la lista del curso con las notas que ya tiene, complétala en Excel y súbela aquí. Tiene las columnas de insumos que fijó la institución.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Descargar href={`/panel/notas/${clase.id}/excel?t=${vista}`}
                className="rounded-lg border-2 border-marca bg-white px-4 py-2 text-sm font-semibold text-marca hover:bg-marca hover:text-white">
                Descargar Excel del {vista}.{vista === 2 ? "º" : "er"} trimestre
              </Descargar>
            </div>
            {d.puedeEditar(vista) && (
              <form action={importarNotas} className="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
                <input type="hidden" name="clase" value={clase.id} />
                <input type="hidden" name="trimestre" value={vista} />
                <input type="file" name="archivo" accept=".xlsx,.xls,.csv" required className={archivo} />
                <button className={botonPrincipal}>Subir notas del Excel</button>
              </form>
            )}
          </section>
        </>
      )}
    </main>
  );
}
