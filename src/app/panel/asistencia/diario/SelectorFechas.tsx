"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Icono from "@/components/Icono";

const DIAS = ["L", "M", "M", "J", "V", "S", "D"];
const aFecha = (f: string) => new Date(`${f}T12:00:00Z`);
const texto = (d: Date) => d.toISOString().slice(0, 10);
const sumar = (f: string, n: number) => { const d = aFecha(f); d.setUTCDate(d.getUTCDate() + n); return texto(d); };
const largo = (f: string, opt: Intl.DateTimeFormatOptions) => aFecha(f).toLocaleDateString("es-EC", { timeZone: "UTC", ...opt });

/** Recuadro con mini calendario: un clic elige un día; un segundo clic, el final del rango. */
export default function SelectorFechas({ desde, hasta, hoy, conDatos }: { desde: string; hasta: string; hoy: string; conDatos: string[] }) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [mes, setMes] = useState(desde.slice(0, 7));
  const [inicio, setInicio] = useState<string | null>(null);
  const caja = useRef<HTMLDivElement>(null);
  const datos = new Set(conDatos);
  useEffect(() => {
    const fuera = (e: MouseEvent) => { if (caja.current && !caja.current.contains(e.target as Node)) { setAbierto(false); setInicio(null); } };
    document.addEventListener("mousedown", fuera);
    return () => document.removeEventListener("mousedown", fuera);
  }, []);
  const ir = (a: string, b: string) => {
    setAbierto(false); setInicio(null);
    const [x, y] = a <= b ? [a, b] : [b, a];
    router.push(x === y ? `?fecha=${x}` : `?desde=${x}&hasta=${y}`);
  };
  const lunes = (f: string) => sumar(f, -((aFecha(f).getUTCDay() + 6) % 7));
  const primero = `${mes}-01`;
  const inicioGrid = lunes(primero);
  const celdas = Array.from({ length: 42 }, (_, i) => sumar(inicioGrid, i));
  const mover = (n: number) => { const d = aFecha(`${mes}-15`); d.setUTCMonth(d.getUTCMonth() + n); setMes(texto(d).slice(0, 7)); };
  const etiqueta = desde === hasta
    ? largo(desde, { weekday: "long", day: "numeric", month: "long", year: "numeric" })
    : `Del ${largo(desde, { day: "numeric", month: "short" })} al ${largo(hasta, { day: "numeric", month: "short", year: "numeric" })}`;
  const finMes = (() => { const d = aFecha(`${hoy.slice(0, 7)}-01`); d.setUTCMonth(d.getUTCMonth() + 1); d.setUTCDate(0); return texto(d); })();

  return (
    <div className="relative flex flex-wrap items-center gap-2" ref={caja}>
      <button type="button" onClick={() => setAbierto(!abierto)}
        className="flex items-center gap-2 rounded-xl border-2 border-marca bg-white px-4 py-2 text-base font-bold text-marca hover:bg-marca-50">
        <Icono nombre="planificacion" className="h-7 w-7" /> <span className="first-letter:uppercase">{etiqueta}</span> <span className="text-sm">▾</span>
      </button>
      {[["Hoy", hoy, hoy], ["Esta semana", lunes(hoy), hoy], ["Este mes", `${hoy.slice(0, 7)}-01`, hoy < finMes ? hoy : finMes]].map(([t, a, b]) => (
        <button key={t} type="button" onClick={() => ir(a, b)} className="rounded-full border border-marca-200 bg-white px-3 py-1.5 text-sm font-medium text-marca hover:bg-marca-50">{t}</button>
      ))}
      {abierto && (
        <div className="absolute left-0 top-full z-40 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border-2 border-marca bg-white p-4 shadow-xl">
          <div className="flex items-center justify-between">
            <button type="button" onClick={() => mover(-1)} className="rounded px-2 py-1 text-marca hover:bg-marca-50">←</button>
            <span className="titulo text-lg text-marca">{(() => { const t = largo(primero, { month: "long", year: "numeric" }); return t.charAt(0).toUpperCase() + t.slice(1); })()}</span>
            <button type="button" onClick={() => mover(1)} disabled={mes >= hoy.slice(0, 7)} className="rounded px-2 py-1 text-marca hover:bg-marca-50 disabled:opacity-30">→</button>
          </div>
          <div className="mt-3 grid grid-cols-7 gap-1 text-center text-xs">
            {DIAS.map((d, i) => <span key={i} className="py-1 font-semibold text-slate-400">{d}</span>)}
            {celdas.map((f) => {
              const fuera = !f.startsWith(mes), futuro = f > hoy, finde = [0, 6].includes(aFecha(f).getUTCDay());
              const enRango = inicio ? f === inicio : f >= desde && f <= hasta;
              return (
                <button key={f} type="button" disabled={futuro || fuera}
                  onClick={() => (inicio ? ir(inicio, f) : setInicio(f))}
                  className={`relative rounded-md py-1.5 text-sm ${fuera ? "invisible" : ""} ${enRango ? "bg-marca font-semibold text-white" : finde ? "text-slate-300" : "text-slate-700 hover:bg-marca-50"} ${futuro ? "cursor-not-allowed opacity-30" : ""} ${f === hoy && !enRango ? "ring-1 ring-marca" : ""}`}>
                  {Number(f.slice(8))}
                  {datos.has(f) && <span className={`absolute bottom-0.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full ${enRango ? "bg-white" : "bg-green-600"}`} />}
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-slate-500">
            {inicio ? "Ahora toca el último día del rango (o el mismo día para ver solo ese)." : "Toca un día; para un rango, toca el primero y luego el último."}
            <span className="ml-1 inline-flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-green-600" /> con asistencia registrada</span>
          </p>
        </div>
      )}
    </div>
  );
}
