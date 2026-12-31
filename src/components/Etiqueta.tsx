/** Nombre visible encima de un campo: se sigue leyendo aunque el campo ya esté lleno. */
export default function Etiqueta({ texto, className = "", children }: { texto: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={`grid min-w-0 content-start gap-1 text-sm font-semibold text-slate-700 ${className}`}>
      <span>{texto}</span>
      {children}
    </label>
  );
}
