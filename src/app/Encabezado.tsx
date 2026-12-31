import Link from "next/link";
import { NOMBRE_SITIO, SUBTITULO_SITIO } from "@/lib/sitio";
import { clienteServidor } from "@/lib/supabase/server";
import { leerConfigSupabase } from "@/lib/supabase/config";

/** Roles que entran a Gestión (los demás, como docente o tutor, solo ven Mi panel). */
const ROLES_GESTION = ["administrador", "vicerrectorado", "autoridad", "inspeccion", "dece"];

async function veGestion() {
  try {
    if (!leerConfigSupabase().configurado) return false;
    const supabase = await clienteServidor();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return false;
    const { data } = await supabase.rpc("mis_instituciones");
    return ((data ?? []) as { roles: string[] }[]).some((i) => (i.roles ?? []).some((r) => ROLES_GESTION.includes(r)));
  } catch {
    return false;
  }
}

/** Franja superior con el logo y los colores de la institución. */
export default async function Encabezado() {
  const gestion = await veGestion();
  return (
    <header className="bg-marca text-white">
      <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
        <Link href="/" className="flex items-center gap-3">
          <span className="leading-tight">
            <span className="block text-lg font-semibold">{NOMBRE_SITIO}</span>
            <span className="block text-xs text-marca-100">{SUBTITULO_SITIO}</span>
          </span>
        </Link>
        <nav className="ml-auto flex shrink-0 gap-4 whitespace-nowrap text-sm">
          <Link href="/panel" className="hover:underline">Mi panel</Link>
          {gestion && <Link href="/panel/gestion" className="hover:underline">Gestión</Link>}
        </nav>
      </div>
      <div className="flex h-1">
        <span className="flex-[5] bg-rojo" />
        <span className="flex-1 bg-dorado" />
      </div>
    </header>
  );
}
