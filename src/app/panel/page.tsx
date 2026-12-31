import Link from "next/link";
import { redirect } from "next/navigation";
import { clienteServidor } from "@/lib/supabase/server";
import { leerConfigSupabase } from "@/lib/supabase/config";
import ControlSesion from "./ControlSesion";
import { crearInstitucion, guardarNombre } from "./acciones";

const NOMBRE_ROL: Record<string, string> = {
  administrador: "Administrador",
  autoridad: "Autoridad",
  vicerrectorado: "Vicerrectorado",
  inspeccion: "Inspección",
  dece: "DECE",
  tutor: "Tutor",
  docente: "Docente",
};

export const dynamic = "force-dynamic";

export default async function PanelPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const { error: errorMsg, ok: okMsg } = await searchParams;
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

  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <ControlSesion url={cfg.url} clave={cfg.key} />
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Hola, {nombreCompleto || "docente"}
          </h1>
          <p className="text-slate-600">Bienvenido a tu plataforma docente.</p>
          <p className="text-sm text-slate-400">{user.email}</p>
        </div>
        <form action="/auth/salir" method="post">
          <button className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100">Cerrar sesión</button>
        </form>
      </div>

      {errorMsg && <p className="mt-6 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{errorMsg}</p>}
      {okMsg && <p className="mt-6 rounded-lg bg-green-50 px-4 py-3 text-sm text-green-800">{okMsg}</p>}

      {!nombreCompleto && (
        <section className="mt-8 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="font-semibold text-slate-900">¿Cómo te llamas?</h2>
          <p className="mt-1 text-sm text-slate-600">Tu nombre aparecerá en el saludo y en los documentos.</p>
          <form action={guardarNombre} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
            <input name="nombres" required placeholder="Nombres" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input name="apellidos" required placeholder="Apellidos" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <button className="rounded-lg bg-marca px-4 py-2 text-sm font-medium text-white hover:bg-marca-oscuro">Guardar</button>
          </form>
        </section>
      )}

      {faltaActualizar && (
        <p className="mt-6 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Falta aplicar la actualización de la base de datos (archivo 0004_gestion.sql). Mientras tanto no se pueden mostrar tus datos.
        </p>
      )}

      {faltaActualizar ? null : porInstitucion.size === 0 ? (
        <section className="mt-8 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="font-semibold text-slate-900">Registra tu unidad educativa</h2>
          <p className="mt-1 text-sm text-slate-600">
            Quien la registra queda como administrador y luego invita a los demás docentes.
          </p>
          <form action={crearInstitucion} className="mt-4 grid gap-3 sm:grid-cols-[1fr_160px_auto]">
            <input name="nombre" required placeholder="Nombre de la unidad educativa"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input name="amie" placeholder="Código AMIE" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <button className="rounded-lg bg-marca px-4 py-2 text-sm font-medium text-white hover:bg-marca-oscuro">Registrar</button>
          </form>
        </section>
      ) : (
        <section className="mt-8 grid gap-4">
          {[...porInstitucion.entries()].map(([id, i]) => (
            <div key={id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="font-semibold text-slate-900">{i.nombre}</h2>
              {i.amie && <p className="text-sm text-slate-600">AMIE {i.amie}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                {i.roles.map((r) => (
                  <span key={r} className="rounded-full bg-marca-50 px-2.5 py-0.5 text-xs font-medium text-marca">{NOMBRE_ROL[r] ?? r}</span>
                ))}
              </div>
              <h3 className="mt-5 text-sm font-semibold text-slate-800">Pasos para empezar</h3>
              <ol className="mt-2 grid gap-2 text-sm">
                <li>
                  <Link href="/panel/institucion" className="flex items-center justify-between rounded-lg border border-marca-200 bg-marca-50 px-3 py-2 text-marca hover:bg-marca-100">
                    <span>1. Completar datos, logo y autoridades de la institución</span><span>→</span>
                  </Link>
                </li>
                <li>
                  <Link href="/membrete" className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-slate-700 hover:bg-slate-50">
                    <span>2. Probar un oficio en Word con el membrete</span><span>→</span>
                  </Link>
                </li>
              </ol>
              <Link href="/panel/notas" className="mt-5 flex items-center justify-between rounded-lg border-2 border-marca bg-marca px-4 py-3 text-white hover:bg-marca-oscuro">
                <span>
                  <span className="block text-sm font-semibold">Notas</span>
                  <span className="block text-xs text-marca-100">Registrar insumos, proyecto y examen de mis asignaturas</span>
                </span>
                <span>→</span>
              </Link>
              <Link href="/panel/asistencia" className="mt-3 flex items-center justify-between rounded-lg border-2 border-marca bg-white px-4 py-3 text-marca hover:bg-marca-50">
                <span>
                  <span className="block text-sm font-semibold">Asistencia</span>
                  <span className="block text-xs text-slate-500">Tomar asistencia, reporte mensual y panel del día</span>
                </span>
                <span>→</span>
              </Link>
              {!i.roles.includes("administrador") && i.roles.some((r) => ["inspeccion", "dece", "vicerrectorado", "autoridad"].includes(r)) && (
                <Link href="/panel/gestion/estudiantes" className="mt-5 block rounded-lg border border-marca-200 bg-white px-3 py-3 hover:bg-marca-50">
                  <span className="block text-sm font-semibold text-marca">Estudiantes</span>
                  <span className="block text-xs text-slate-500">Nóminas por curso y fichas</span>
                </Link>
              )}
              {i.roles.includes("administrador") && (
                <>
                  <h3 className="mt-5 text-sm font-semibold text-slate-800">Gestión de la institución</h3>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                    {[
                      ["/panel/gestion/docentes", "Docentes", "Invitar, roles, nombres y estado"],
                      ["/panel/gestion/cursos", "Cursos y asignaturas", "Año lectivo, paralelos y materias"],
                      ["/panel/gestion/distribucion", "Distribución", "Qué docente da cada asignatura"],
                      ["/panel/gestion/estudiantes", "Estudiantes", "Nóminas por curso y fichas"],
                      ["/panel/gestion/notas", "Notas: trimestres", "Porcentajes, cierre y correcciones"],
                    ].map(([href, titulo, texto]) => (
                      <Link key={href} href={href} className="rounded-lg border border-marca-200 bg-white px-3 py-3 hover:bg-marca-50">
                        <span className="block text-sm font-semibold text-marca">{titulo}</span>
                        <span className="block text-xs text-slate-500">{texto}</span>
                      </Link>
                    ))}
                  </div>
                </>
              )}
            </div>
          ))}
        </section>
      )}
    </main>
  );
}
