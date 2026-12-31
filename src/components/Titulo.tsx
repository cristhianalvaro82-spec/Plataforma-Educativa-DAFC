import Icono, { type NombreIcono } from "./Icono";

/** Título de una sección con su icono. */
export default function Titulo({ icono, children }: { icono: NombreIcono; children: React.ReactNode }) {
  return (
    <h1 className="mt-3 flex items-center gap-3 text-3xl font-bold leading-tight text-marca">
      <Icono nombre={icono} className="h-11 w-11" />
      <span>{children}</span>
    </h1>
  );
}
