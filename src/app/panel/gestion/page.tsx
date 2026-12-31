import Cuadro from "@/components/Cuadro";
import { seccionesGestion } from "@/lib/datos/secciones";
import { contextoGestion } from "@/lib/datos/gestion";
import { Cabecera } from "./Mensajes";

export const dynamic = "force-dynamic";

export default async function GestionPage() {
  const { inst } = await contextoGestion(["administrador", "inspeccion", "dece", "vicerrectorado", "autoridad"]);
  const visibles = seccionesGestion(inst.roles);
  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <Cabecera icono="institucion" titulo="Gestión" texto={`Administración de ${inst.nombre}.`} />
      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {visibles.map((s) => <Cuadro key={s.href} href={s.href} icono={s.icono} titulo={s.titulo} texto={s.texto} />)}
        <Cuadro href="/panel/institucion" icono="institucion" titulo="Mi institución" texto="Datos y autoridades" />
      </div>
    </main>
  );
}
