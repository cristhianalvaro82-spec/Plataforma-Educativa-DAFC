"use client";

import { useMemo, useState } from "react";
import { leerNota, mostrar, notaTrimestre, promedioInsumos, NOTA_MINIMA, type NotasTrimestre, type Pesos } from "@/lib/notas/calculo";
import type { Estudiante } from "@/lib/notas/datos";
import { guardarNotas } from "../acciones";

type Props = {
  clase: string; trimestre: number; estudiantes: Estudiante[]; notas: Record<string, NotasTrimestre>;
  numInsumos: number; nombres: string[]; pesos: Pesos; editable: boolean;
};

const celda = "w-14 rounded-md border border-slate-300 bg-white px-1 py-1 text-center text-sm tabular-nums focus:border-marca focus:outline-none focus:ring-2 focus:ring-marca-200 disabled:bg-transparent disabled:border-transparent";

function Valor({ n }: { n: number | null }) {
  if (n == null) return <span className="text-slate-400">—</span>;
  return <span className={n < NOTA_MINIMA ? "font-semibold text-rojo" : "font-semibold text-slate-900"}>{mostrar(n)}</span>;
}

/** Tabla editable de notas de un trimestre; calcula promedios mientras se escribe. */
export default function TablaNotas(p: Props) {
  const [cols, setCols] = useState(Math.max(p.numInsumos, 3));
  const inicial = useMemo(() => {
    const v: Record<string, string> = {};
    for (const e of p.estudiantes) {
      const n = p.notas[e.id];
      for (let i = 0; i < 30; i++) v[`${e.id}|i|${i + 1}`] = mostrar(n?.insumos[i] ?? null);
      v[`${e.id}|p|0`] = mostrar(n?.proyecto ?? null);
      v[`${e.id}|e|0`] = mostrar(n?.examen ?? null);
    }
    return v;
  }, [p.estudiantes, p.notas]);
  const [valores, setValores] = useState(inicial);
  const cambiados = Object.keys(valores).filter((k) => valores[k] !== inicial[k]).length;

  const fila = (id: string): NotasTrimestre => ({
    insumos: Array.from({ length: cols }, (_, i) => leerNota(valores[`${id}|i|${i + 1}`])),
    proyecto: leerNota(valores[`${id}|p|0`]), examen: leerNota(valores[`${id}|e|0`]),
  });
  const entrada = (id: string, k: string, retirado: boolean) => {
    const clave = `${id}|${k}`;
    const v = valores[clave] ?? "";
    const mala = v.trim() !== "" && leerNota(v) == null;
    return (
      <>
        <input type="hidden" name={`antes|${clave}`} value={inicial[clave] ?? ""} />
        <input name={`n|${clave}`} value={v} inputMode="decimal" autoComplete="off" disabled={!p.editable || retirado}
          onChange={(ev) => setValores({ ...valores, [clave]: ev.target.value })}
          className={`${celda} ${mala ? "border-rojo bg-red-50" : ""}`} aria-label="Nota" />
      </>
    );
  };

  return (
    <form action={guardarNotas}>
      <input type="hidden" name="clase" value={p.clase} />
      <input type="hidden" name="trimestre" value={p.trimestre} />
      <input type="hidden" name="insumos" value={cols} />
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-max min-w-full table-fixed border-collapse text-left text-sm">
          <colgroup>
            <col className="w-10" /><col className="w-64" />
            {Array.from({ length: cols }, (_, i) => <col key={i} className="w-20" />)}
            <col className="w-20" /><col className="w-20" /><col className="w-20" /><col className="w-24" />
          </colgroup>
          <thead className="bg-marca-50 text-xs text-slate-600">
            <tr>
              <th rowSpan={2} className="sticky left-0 z-10 bg-marca-50 px-2 py-2">N.º</th>
              <th rowSpan={2} className="sticky left-10 z-10 bg-marca-50 px-2 py-2">Apellidos y nombres</th>
              <th colSpan={cols + 1} className="border-l border-slate-200 px-2 pt-2 text-center uppercase">Formativa · insumos ({p.pesos.insumos} %)</th>
              <th colSpan={2} className="border-l border-slate-200 px-2 pt-2 text-center uppercase">Sumativa</th>
              <th rowSpan={2} className="border-l border-slate-200 px-2 py-2 text-center uppercase">Nota del trimestre</th>
            </tr>
            <tr>
              {Array.from({ length: cols }, (_, i) => (
                <th key={i} className={`px-1 py-1 text-center font-normal ${i === 0 ? "border-l border-slate-200" : ""}`}>
                  <input name={`nombre_${i + 1}`} defaultValue={p.nombres[i] ?? ""} placeholder={`Insumo ${i + 1}`} disabled={!p.editable}
                    title="Escribe qué fue (tarea, lección, taller...)" maxLength={60}
                    className="w-16 rounded border border-transparent bg-transparent px-1 text-center text-xs hover:border-slate-300 focus:border-marca focus:bg-white focus:outline-none" />
                </th>
              ))}
              <th className="px-1 py-1 text-center font-semibold">Promedio</th>
              <th className="border-l border-slate-200 px-1 py-1 text-center">Proyecto<br />{p.pesos.proyecto} %</th>
              <th className="px-1 py-1 text-center">Examen<br />{p.pesos.examen} %</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {p.estudiantes.map((e) => {
              const n = fila(e.id);
              return (
                <tr key={e.id} className={`align-middle ${e.retirado ? "opacity-50" : "hover:bg-marca-50/40"}`}>
                  <td className="sticky left-0 bg-white px-2 py-1 font-medium tabular-nums text-marca">{e.numero}</td>
                  <td className="sticky left-10 truncate bg-white px-2 py-1 font-medium text-marca" title={`${e.apellidos} ${e.nombres}`}>
                    {e.apellidos} {e.nombres}
                    {e.retirado && <span className="ml-1 rounded-full bg-slate-200 px-1.5 text-xs text-slate-600">Retirado</span>}
                  </td>
                  {Array.from({ length: cols }, (_, i) => (
                    <td key={i} className={`px-1 py-1 text-center ${i === 0 ? "border-l border-slate-100" : ""}`}>{entrada(e.id, `i|${i + 1}`, e.retirado)}</td>
                  ))}
                  <td className="bg-slate-50 px-1 py-1 text-center tabular-nums"><Valor n={promedioInsumos(n.insumos)} /></td>
                  <td className="border-l border-slate-100 px-1 py-1 text-center">{entrada(e.id, "p|0", e.retirado)}</td>
                  <td className="px-1 py-1 text-center">{entrada(e.id, "e|0", e.retirado)}</td>
                  <td className="border-l border-slate-100 bg-marca-50/60 px-1 py-1 text-center tabular-nums"><Valor n={notaTrimestre(n, p.pesos)} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {p.editable && (
        <div className="sticky bottom-0 mt-3 flex flex-wrap items-center gap-3 border-t border-slate-200 bg-white/95 py-3 backdrop-blur">
          <button className="rounded-lg bg-marca px-5 py-2 text-sm font-semibold text-white hover:bg-marca-oscuro">
            Guardar notas{cambiados ? ` (${cambiados} cambios)` : ""}
          </button>
          {cols < 30 && (
            <button type="button" onClick={() => setCols(cols + 1)}
              className="rounded-lg border-2 border-marca-200 bg-white px-3 py-1.5 text-sm font-medium text-marca hover:border-marca hover:bg-marca-50">
              + Agregar insumo
            </button>
          )}
          <span className="text-xs text-slate-500">Escribe notas de 0 a 10 (8,5 o 8.5). Se guardan con dos decimales, sin redondear.</span>
        </div>
      )}
    </form>
  );
}
