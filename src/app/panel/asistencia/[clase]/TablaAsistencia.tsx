"use client";

import { useState } from "react";

export type Dia = { fecha: string; etiqueta: string; inicial: string; hora: number | null; registroId: string; editable: boolean; futuro: boolean; hoy: boolean; tarde: boolean };
type Est = { id: string; numero: number | null; nombre: string; retirado: boolean };

// ✓ asistió → FI falta injustificada → FJ falta justificada → A atraso → ✓
const SIGUIENTE: Record<string, string> = { "": "A", A: "J", J: "T", T: "" };
const TEXTO: Record<string, string> = { "": "✓", A: "FI", J: "FJ", T: "A" };
const ESTILO: Record<string, string> = {
  "": "border-slate-200 bg-white text-slate-300 hover:border-marca-200",
  A: "border-rojo bg-red-50 font-bold text-rojo",
  J: "border-marca bg-marca-50 font-bold text-marca",
  T: "border-amber-400 bg-amber-50 font-bold text-amber-700",
};

export default function TablaAsistencia({ dias, estudiantes, estados, justificados, horas }: {
  dias: Dia[]; estudiantes: Est[]; estados: Record<string, string>; justificados: string[]; horas: number[];
}) {
  const horaInicial: Record<string, string> = Object.fromEntries(dias.map((d) => [d.fecha, d.hora != null ? String(d.hora) : ""]));
  const [hora, setHora] = useState<Record<string, string>>(horaInicial);
  const just = new Set(justificados);
  const [marca, setMarca] = useState<Record<string, string>>(
    Object.fromEntries(Object.entries(estados).map(([k, v]) => [k, v === "A" && just.has(k) ? "J" : v])));
  const activos = estudiantes.filter((e) => !e.retirado);
  const marcaInicial = Object.fromEntries(Object.entries(estados).map(([k, v]) => [k, v === "A" && just.has(k) ? "J" : v]));
  // Un día cambió si cambió su clase/hora o la marca de algún estudiante: solo esos se envían a guardar.
  const cambio = (fecha: string) => hora[fecha] !== horaInicial[fecha]
    || estudiantes.some((e) => (marca[`${e.id}|${fecha}`] ?? "") !== (marcaInicial[`${e.id}|${fecha}`] ?? ""));
  const cuenta = (fecha: string, v: string) => activos.filter((e) => (marca[`${e.id}|${fecha}`] ?? "").replace("J", "A") === v).length;

  const pendientes = dias.filter((d) => !d.futuro && d.editable && !hora[d.fecha]);
  return (
    <>
    {pendientes.length > 0 && (
      <div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg bg-marca-50 px-3 py-2 text-sm text-slate-700">
        <span>Días sin registrar hasta hoy: <b>{pendientes.length}</b>.</span>
        <button type="button" onClick={() => setHora({ ...hora, ...Object.fromEntries(pendientes.map((d) => [d.fecha, "0"])) })}
          className="rounded-lg border border-marca bg-white px-3 py-1 font-semibold text-marca hover:bg-marca hover:text-white">
          ✓ Llenar con visto
        </button>
        <span className="text-xs text-slate-500">Luego cambia solo a quien faltó o llegó tarde. Para un día sin clase (feriado, suspensión), toca su número arriba y queda “—”.</span>
      </div>
    )}
    <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
      <table className="w-max min-w-full table-fixed border-collapse text-left text-sm">
        <colgroup><col className="w-10" /><col className="w-64" />{dias.map((d) => <col key={d.fecha} className="w-14" />)}</colgroup>
        <thead className="bg-marca-50 text-xs text-slate-600">
          <tr>
            <th className="sticky left-0 bg-marca-50 px-2 py-2">N.º</th>
            <th className="sticky left-10 bg-marca-50 px-2 py-2">Apellidos y nombres</th>
            {dias.map((d) => (
              <th key={d.fecha} className={`px-1 py-2 text-center ${d.hoy ? "bg-marca text-white" : ""}`}>
                <span className="block text-[10px] font-normal uppercase">{d.inicial}</span>
                <span className="block text-sm font-semibold">{Number(d.fecha.slice(8))}</span>
                <input type="hidden" name={`antes|${d.fecha}`} value={d.registroId} />
                {d.editable && !d.futuro && <input type="hidden" name={`hora|${d.fecha}`} value={hora[d.fecha]} />}
                {d.editable && !d.futuro && <input type="hidden" name={`horaAntes|${d.fecha}`} value={horaInicial[d.fecha]} />}
                {d.editable && !d.futuro && cambio(d.fecha) && <input type="hidden" name={`cambio|${d.fecha}`} value="1" />}
                {d.futuro ? <span className="mt-1 block font-normal opacity-70">—</span> : (
                  <>
                    <button type="button" disabled={!d.editable} title={hora[d.fecha] ? "Toca para dejar este día sin clase" : "Toca para registrar este día"}
                      onClick={() => setHora({ ...hora, [d.fecha]: hora[d.fecha] ? "" : "0" })}
                      className={`mt-1 w-full rounded border py-0.5 text-[11px] font-semibold ${hora[d.fecha] ? "border-green-600 bg-green-50 text-green-700" : "border-dashed border-slate-300 bg-white text-slate-400"} ${d.editable ? "cursor-pointer" : "cursor-not-allowed"}`}>
                      {hora[d.fecha] ? "Clase" : "—"}
                    </button>
                    {!!hora[d.fecha] && (
                      <select value={hora[d.fecha]} disabled={!d.editable} onChange={(e) => setHora({ ...hora, [d.fecha]: e.target.value })}
                        title="Hora de clase (opcional)" className="mt-0.5 w-full rounded border border-slate-200 bg-white px-0 py-0.5 text-[10px] text-slate-500">
                        <option value="0">hora</option>
                        {horas.map((h) => <option key={h} value={h}>{h}.ª</option>)}
                      </select>
                    )}
                  </>
                )}
                {d.tarde && <span className="mt-0.5 block text-[9px] font-normal opacity-80" title="Cargado otro día">tarde</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {estudiantes.map((e) => (
            <tr key={e.id} className={e.retirado ? "opacity-40" : "hover:bg-marca-50/40"}>
              <td className="sticky left-0 bg-white px-2 py-1 font-medium tabular-nums text-marca">{e.numero}</td>
              <td className="sticky left-10 truncate bg-white px-2 py-1 font-medium text-marca" title={e.nombre}>{e.nombre}</td>
              {dias.map((d) => {
                const k = `${e.id}|${d.fecha}`;
                const v = marca[k] ?? "";
                const activo = !!hora[d.fecha] && d.editable && !e.retirado;
                return (
                  <td key={d.fecha} className={`px-1 py-1 text-center ${d.hoy ? "bg-marca-50/50" : ""}`}>
                    {!d.futuro && <input type="hidden" name={`e|${e.id}|${d.fecha}`} value={hora[d.fecha] ? v : ""} />}
                    {!d.futuro && (
                      <button type="button" disabled={!activo} onClick={() => setMarca({ ...marca, [k]: SIGUIENTE[v] })}
                        title="Toca para cambiar: ✓ asistió → FI falta injustificada → FJ falta justificada → A atraso"
                        className={`h-7 w-full rounded border-2 text-xs ${hora[d.fecha] ? ESTILO[v] : "border-transparent bg-slate-50 text-transparent"} ${activo ? "cursor-pointer" : "cursor-not-allowed"}`}>
                        {hora[d.fecha] ? TEXTO[v] : ""}
                      </button>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
        <tfoot className="bg-slate-50 text-xs text-slate-600">
          <tr>
            <td className="sticky left-0 bg-slate-50" /><td className="sticky left-10 bg-slate-50 px-2 py-2 font-semibold">Faltas / atrasos</td>
            {dias.map((d) => <td key={d.fecha} className="px-1 py-2 text-center tabular-nums">{hora[d.fecha] ? <><span className="text-rojo">{cuenta(d.fecha, "A")}</span>/<span className="text-amber-700">{cuenta(d.fecha, "T")}</span></> : ""}</td>)}
          </tr>
        </tfoot>
      </table>
    </div>
    </>
  );
}
