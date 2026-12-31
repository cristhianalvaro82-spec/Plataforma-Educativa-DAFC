"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

type Tipo = "ok" | "error";
const EVENTO = "aviso-plataforma";

/** Muestra un aviso flotante desde cualquier parte de la página. */
export function avisar(texto: string, tipo: Tipo = "ok") {
  window.dispatchEvent(new CustomEvent(EVENTO, { detail: { texto, tipo } }));
}

/** Aviso flotante (abajo a la derecha). Se cierra solo; los errores esperan un poco más. */
export default function Aviso({ inicial, escuchar = true }: { inicial?: { texto: string; tipo: Tipo }; escuchar?: boolean }) {
  const [aviso, setAviso] = useState(inicial ?? null);
  useEffect(() => {
    if (!escuchar) return;
    const oir = (e: Event) => setAviso((e as CustomEvent).detail);
    window.addEventListener(EVENTO, oir);
    return () => window.removeEventListener(EVENTO, oir);
  }, [escuchar]);
  // Mensajes que llegan en la dirección (?ok=… o ?error=…) después de guardar.
  const sp = useSearchParams();
  const clave = escuchar ? sp.toString() : "";
  useEffect(() => {
    if (!escuchar) return;
    const params = new URLSearchParams(clave);
    const ok = params.get("ok"), error = params.get("error");
    if (!ok && !error) return;
    setAviso({ texto: (ok ?? error)!, tipo: ok ? "ok" : "error" });
    // Se quita de la dirección para que no vuelva a salir al refrescar.
    const url = new URL(window.location.href);
    ["ok", "error", "_"].forEach((k) => url.searchParams.delete(k));
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, [clave, escuchar]);
  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), aviso.tipo === "ok" ? 8000 : 12000);
    return () => clearTimeout(t);
  }, [aviso]);
  if (!aviso) return null;
  return (
    <div role="status" className={`fixed bottom-5 right-5 z-50 flex max-w-sm items-start gap-3 rounded-xl px-4 py-3 text-sm font-medium text-white shadow-lg ${aviso.tipo === "ok" ? "bg-green-700" : "bg-rojo"}`}>
      <span className="text-lg leading-none">{aviso.tipo === "ok" ? "✔" : "⚠"}</span>
      <span className="flex-1">{aviso.texto}</span>
      <button type="button" onClick={() => setAviso(null)} aria-label="Cerrar" className="leading-none opacity-80 hover:opacity-100">✕</button>
    </div>
  );
}
