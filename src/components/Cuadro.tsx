import Link from "next/link";
import Icono, { type NombreIcono } from "./Icono";

type Props = { href?: string; icono: NombreIcono; titulo: string; texto?: string; etiqueta?: string; tamano?: "grande" | "mediano" };

/** Cuadro cuadrado con icono, título y descripción centrados. Con href se puede pulsar. */
export default function Cuadro({ href, icono, titulo, texto, etiqueta, tamano = "mediano" }: Props) {
  const grande = tamano === "grande";
  const clase = `flex aspect-square min-w-0 flex-col items-center justify-center rounded-2xl border-2 bg-white p-2 text-center ${href
    ? "border-marca transition hover:-translate-y-0.5 hover:bg-marca-50 focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-marca-200" : "border-marca-200"}`;
  const contenido = (
    <>
      <Icono nombre={icono} className={grande ? "mb-1.5 h-12 w-12 sm:mb-3 sm:h-24 sm:w-24" : "mb-2 h-14 w-14"} />
      <span className={`titulo leading-tight text-marca ${grande ? "text-base sm:text-2xl" : "text-base sm:text-lg"}`}>{titulo}</span>
      {texto && <span className={`mt-0.5 leading-snug text-slate-600 ${grande ? "text-xs sm:text-sm" : "text-xs"}`}>{texto}</span>}
      {etiqueta && <span className="mt-1.5 rounded-full bg-marca-50 px-2 py-0.5 text-xs font-semibold text-marca">{etiqueta}</span>}
    </>
  );
  return href ? <Link href={href} className={clase}>{contenido}</Link> : <div className={clase}>{contenido}</div>;
}
