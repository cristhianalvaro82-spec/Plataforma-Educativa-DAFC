"use client";

import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";

/** Botón de guardar que muestra "Guardando…" mientras trabaja y "Guardado ✓" al terminar. */
export default function BotonGuardar({ children, className }: { children: React.ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  const antes = useRef(false);
  const [listo, setListo] = useState(false);
  useEffect(() => {
    if (antes.current && !pending) {
      setListo(true);
      const t = setTimeout(() => setListo(false), 6000);
      return () => clearTimeout(t);
    }
    antes.current = pending;
  }, [pending]);
  return (
    <button disabled={pending} aria-busy={pending}
      className={`${className ?? ""} ${pending ? "cursor-wait opacity-80" : ""} ${listo ? "!bg-green-700" : ""}`}>
      {pending ? "⏳ Guardando…" : listo ? "✓ Guardado" : children}
    </button>
  );
}
