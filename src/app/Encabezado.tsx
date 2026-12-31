import Link from "next/link";
import { NOMBRE_SITIO, SUBTITULO_SITIO } from "@/lib/sitio";
import { clienteServidor } from "@/lib/supabase/server";
import { leerConfigSupabase } from "@/lib/supabase/config";

/** Roles que entran a Gestión (los demás, como docente o tutor, solo ven Mi panel). */
const ROLES_GESTION = ["administrador", "vicerrectorado", "autoridad", "inspeccion", "dece"];

/** Qué enlaces mostrar: si hay sesión abierta y si la persona entra a Gestión. */
async function acceso() {
  const nada = { sesion: false, gestion: false };
  try {
    if (!leerConfigSupabase().configurado) return nada;
    const supabase = await clienteServidor();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return nada;
    const { data } = await supabase.rpc("mis_instituciones");
    const gestion = ((data ?? []) as { roles: string[] }[]).some((i) => (i.roles ?? []).some((r) => ROLES_GESTION.includes(r)));
    return { sesion: true, gestion };
  } catch {
    return nada;
  }
}

/** Franja superior con el logo y el nombre de la institución. */
export default async function Encabezado() {
  const { sesion, gestion } = await acceso();
  return (
    <header className="border-b-4 border-rojo bg-white text-marca">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-1 px-4 py-2.5">
        <Link href="/" className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-ue.png" alt="" className="h-12 w-auto" />
          <span className="leading-tight">
            <span className="titulo block text-lg leading-tight sm:text-xl">{NOMBRE_SITIO}</span>
            <span className="block text-xs text-slate-600">{SUBTITULO_SITIO}</span>
          </span>
        </Link>
        <nav className="ml-auto flex shrink-0 items-center gap-1 whitespace-nowrap text-sm font-bold">
          <Link href="/panel" className="rounded-lg px-3 py-2 hover:bg-marca-50">Mi panel</Link>
          {gestion && <Link href="/panel/gestion" className="rounded-lg px-3 py-2 hover:bg-marca-50">Gestión</Link>}
          {sesion && (
            <form action="/auth/salir" method="post">
              <button className="rounded-lg px-3 py-2 hover:bg-marca-50">Salir</button>
            </form>
          )}
        </nav>
      </div>
    </header>
  );
}
