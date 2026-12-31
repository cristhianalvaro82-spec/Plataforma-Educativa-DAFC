import Etiqueta from "@/components/Etiqueta";
import { redirect } from "next/navigation";
import { clienteServidor } from "@/lib/supabase/server";
import { leerConfigSupabase } from "@/lib/supabase/config";
import Cuadro from "@/components/Cuadro";
import { NOMBRE_ROL } from "@/lib/datos/gestion";
import { seccionesGestion } from "@/lib/datos/secciones";
import { VEN_TODO } from "@/lib/notas/datos";
import FiltroRol from "./FiltroRol";
import ControlSesion from "./ControlSesion";
import { crearInstitucion, guardarNombre } from "./acciones";

export const dynamic = "force-dynamic";

export default async function PanelPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string; rol?: string }> }) {
  const { error: errorMsg, ok: okMsg, rol } = await searchParams;
  const cfg = leerConfigSupabase();
  if (!cfg.configurado) redirect("/ingresar");
  const supabase = await clienteServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/ingresar?motivo=sesion");

  const { data: perfil } = await supabase.from("perfiles").select("nombres, apellidos").eq("id", user.id).maybeSingle();
  const meta = (user.user_metadata ?? {}) as Record<string, string>;
  const nombres = (perfil?.nombres || meta.nombres || "").trim();
  const apellidos = (perfil?.apellidos || meta.apellidos || "").trim();
  const nombreCompleto = [nombres, apellidos].filter(Boolean).join(" ");
  // Si un administrador invitó a este correo, se une automáticamente.
  await supabase.rpc("aceptar_invitaciones");
  const { data: mias, error: errorInst } = await supabase.rpc("mis_instituciones");
  type Fila = { id: string; nombre: string; codigo_amie: string | null; roles: string[] };
  const porInstitucion = new Map<string, { nombre: string; amie: string | null; roles: string[] }>();
  for (const f of (mias ?? []) as Fila[]) {
    porInstitucion.set(f.id, { nombre: f.nombre, amie: f.codigo_amie, roles: f.roles ?? [] });
  }
  const faltaActualizar = !!errorInst;
  const misRoles = [...new Set([...porInstitucion.values()].flatMap((i) => i.roles))];
  // Filtro de vista: muestra solo los cuadros de uno de sus propios roles. No cambia permisos.
  const rolVisto = misRoles.length > 1 && rol && misRoles.includes(rol) ? rol : null;

  return (
    <main>
      <ControlSesion url={cfg.url} clave={cfg.key} />
      <section className="overflow-hidden bg-marca text-white">
        <div className="mx-auto flex max-w-6xl items-end justify-between gap-3 px-4">
          <div className="min-w-0 self-center py-7 sm:py-10">
            <h1 className="text-3xl leading-none sm:text-5xl">Hola, {nombres || nombreCompleto || "docente"}</h1>
            <p className="mt-2 text-base text-marca-100 sm:text-lg">¿Qué necesitas hacer hoy?</p>
            <FiltroRol roles={misRoles} actual={rolVisto} />
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/docentes.png" alt="" className="-mb-24 w-32 shrink-0 self-start pt-3 sm:-mb-40 sm:mr-8 sm:w-60" />
        </div>
      </section>
      <div className="mx-auto max-w-6xl px-4 pb-12">

      {errorMsg && <p className="mt-6 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{errorMsg}</p>}
      {okMsg && <p className="mt-6 rounded-lg bg-green-50 px-4 py-3 text-sm text-green-800">{okMsg}</p>}

      {!nombreCompleto && (
        <section className="mt-8 rounded-2xl border-2 border-marca-100 bg-white p-6">
          <h2 className="font-semibold text-marca">¿Cómo te llamas?</h2>
          <p className="mt-1 text-sm text-slate-600">Tu nombre aparecerá en el saludo y en los documentos.</p>
          <form action={guardarNombre} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
            <Etiqueta texto="Nombres"><input name="nombres" required className="rounded-lg border border-slate-300 px-3 py-2 text-sm" /></Etiqueta>
            <Etiqueta texto="Apellidos"><input name="apellidos" required className="rounded-lg border border-slate-300 px-3 py-2 text-sm" /></Etiqueta>
            <button className="self-end rounded-lg bg-marca px-4 py-2 text-sm font-medium text-white hover:bg-marca-oscuro">Guardar</button>
          </form>
        </section>
      )}

      {faltaActualizar && (
        <p className="mt-6 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Falta aplicar la actualización de la base de datos (archivo 0004_gestion.sql). Mientras tanto no se pueden mostrar tus datos.
        </p>
      )}

      {faltaActualizar ? null : porInstitucion.size === 0 ? (
        <section className="mt-8 rounded-2xl border-2 border-marca-100 bg-white p-6">
          <h2 className="font-semibold text-marca">Registra tu unidad educativa</h2>
          <p className="mt-1 text-sm text-slate-600">
            Quien la registra queda como administrador y luego invita a los demás docentes.
          </p>
          <form action={crearInstitucion} className="mt-4 grid gap-3 sm:grid-cols-[1fr_160px_auto]">
            <Etiqueta texto="Nombre de la unidad educativa"><input name="nombre" required
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm" /></Etiqueta>
            <Etiqueta texto="Código AMIE"><input name="amie" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" /></Etiqueta>
            <button className="self-end rounded-lg bg-marca px-4 py-2 text-sm font-medium text-white hover:bg-marca-oscuro">Registrar</button>
          </form>
        </section>
      ) : (
        <>
          {[...porInstitucion.entries()].map(([id, i]) => {
            const roles = rolVisto ? i.roles.filter((r) => r === rolVisto) : i.roles;
            const gestion = seccionesGestion(roles);
            return (
              <div key={id}>
                {porInstitucion.size > 1 && <p className="mt-8 font-bold text-slate-700">{i.nombre}{i.amie && ` · AMIE ${i.amie}`}</p>}
                <h2 className="mt-8 text-2xl text-marca">{rolVisto ? `Mi trabajo como ${NOMBRE_ROL[rolVisto] ?? rolVisto}` : "Mi trabajo diario"}</h2>
                <div className="mt-3 grid grid-cols-2 gap-4 md:grid-cols-4 md:gap-5">
                  <Cuadro tamano="grande" href="/panel/asistencia" icono="asistencia" titulo="Asistencia" texto="Tomar lista y ver el mes" />
                  <Cuadro tamano="grande" href="/panel/notas" icono="notas" titulo="Notas" texto="Insumos, proyecto y examen" />
                  {roles.some((r) => VEN_TODO.includes(r)) && (
                    <Cuadro tamano="grande" href="/panel/asistencia/diario" icono="dia" titulo="Panel del día" texto="Ausentes, atrasos y alertas" />
                  )}
                  <Cuadro tamano="grande" href="/membrete" icono="oficios" titulo="Oficios" texto="Word con hoja membretada" />
                  {!gestion.length && <Cuadro tamano="grande" href="/panel/institucion" icono="institucion" titulo="Mi institución" texto="Datos y autoridades" />}
                </div>
                {gestion.length > 0 && (
                  <>
                    <h2 className="mt-9 text-2xl text-marca">Gestión de la institución</h2>
                    <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                      {gestion.map((s) => <Cuadro key={s.href} href={s.href} icono={s.icono} titulo={s.titulo} texto={s.texto} />)}
                      <Cuadro href="/panel/institucion" icono="institucion" titulo="Mi institución" texto="Datos y autoridades" />
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </>
      )}
      </div>
    </main>
  );
}
