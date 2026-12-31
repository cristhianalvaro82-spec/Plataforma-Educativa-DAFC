import Link from "next/link";
import Icono, { type NombreIcono } from "@/components/Icono";
import { NOMBRE_ROL } from "@/lib/datos/gestion";

function Dibujo({ rol }: { rol: string }) {
  if (!(rol in NOMBRE_ROL)) return null;
  return <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white"><Icono nombre={rol as NombreIcono} className="h-5 w-5" /></span>;
}

/**
 * Roles de la persona en la franja de Mi panel. Con varios roles son botones que filtran los cuadros;
 * con uno solo es un texto, porque no hay nada que elegir.
 */
export default function FiltroRol({ roles, actual }: { roles: string[]; actual: string | null }) {
  if (!roles.length) return null;
  if (roles.length === 1) {
    return <p className="mt-4 flex items-center gap-2 font-bold"><Dibujo rol={roles[0]} />{NOMBRE_ROL[roles[0]] ?? roles[0]}</p>;
  }
  const boton = (rol: string | null) => {
    const activo = rol === actual;
    return (
      <Link key={rol ?? "todo"} href={rol ? `/panel?rol=${rol}` : "/panel"} scroll={false} aria-current={activo ? "true" : undefined}
        className={`flex min-h-11 items-center gap-2 rounded-xl border-2 border-white py-1 pr-3.5 text-sm font-bold transition focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-marca-200 ${rol ? "pl-1.5" : "pl-3.5"} ${activo ? "bg-white text-marca" : "text-white hover:bg-white/20"}`}>
        {rol && <Dibujo rol={rol} />}{rol ? NOMBRE_ROL[rol] ?? rol : "Ver todo"}
      </Link>
    );
  };
  return (
    <nav aria-label="Ver los cuadros de un rol" className="mt-4">
      <p className="mb-1.5 text-sm text-marca-100">Toca un rol para ver solo sus cuadros:</p>
      <div className="flex flex-wrap gap-2">{boton(null)}{roles.map(boton)}</div>
    </nav>
  );
}
