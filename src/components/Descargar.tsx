"use client";

import { useState } from "react";
import { avisar } from "./Aviso";

/** Enlace de descarga que avisa cuando el archivo está listo (o si algo falló). */
export default function Descargar({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  const [bajando, setBajando] = useState(false);
  async function bajar(e: React.MouseEvent) {
    e.preventDefault();
    if (bajando) return;
    setBajando(true);
    try {
      const r = await fetch(href);
      if (!r.ok) throw new Error((await r.text()).slice(0, 200) || `Error ${r.status}`);
      const nombre = /filename="?([^";]+)"?/.exec(r.headers.get("content-disposition") ?? "")?.[1] ?? "archivo";
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement("a");
      a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      avisar(`Descarga lista: ${nombre}. Búscala en la carpeta Descargas.`);
    } catch (err) {
      avisar(`No se pudo descargar. ${err instanceof Error ? err.message : ""}`.trim(), "error");
    } finally {
      setBajando(false);
    }
  }
  return (
    <a href={href} onClick={bajar} className={`${className ?? ""} ${bajando ? "cursor-wait opacity-70" : ""}`} aria-busy={bajando}>
      {bajando ? "Preparando…" : children}
    </a>
  );
}
