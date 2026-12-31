import Link from "next/link";
import Cuadro from "@/components/Cuadro";
import type { NombreIcono } from "@/components/Icono";
import { NOMBRE_SITIO, SUBTITULO_SITIO } from "@/lib/sitio";

const modulos: { icono: NombreIcono; nombre: string; estado: string; href?: string; desc: string }[] = [
  { icono: "institucion", nombre: "Mi institución y membrete", estado: "Disponible", href: "/panel/institucion", desc: "Datos y documentos con hoja membretada" },
  { icono: "cursos", nombre: "Cursos, horarios y nóminas", estado: "Fase 1", desc: "Paralelos, materias y carga desde Excel" },
  { icono: "planificacion", nombre: "Planificaciones con IA", estado: "Fase 2", desc: "Anual, trimestral, semanal y de clase" },
  { icono: "asistencia", nombre: "Asistencia y calificaciones", estado: "Fase 3", desc: "Atrasos, notas oficiales y reportes" },
  { icono: "evaluaciones", nombre: "Evaluaciones", estado: "Fase 4", desc: "Preguntas, hoja impresa y QR" },
  { icono: "convivencia", nombre: "Convivencia, DECE e Inspección", estado: "Fase 5", desc: "Casos, plazos y cartas" },
];

export default function Home() {
  return (
    <main>
      <section className="overflow-hidden bg-marca text-white">
        <div className="mx-auto flex max-w-6xl items-end justify-between gap-4 px-4">
          <div className="min-w-0 self-center py-10">
            <h1 className="text-3xl leading-tight sm:text-5xl">{NOMBRE_SITIO}</h1>
            <p className="mt-1 text-lg text-marca-100">{SUBTITULO_SITIO}</p>
            <p className="mt-4 max-w-xl text-marca-100">
              Todo el trabajo docente e institucional en un solo lugar: planificar, evaluar, calificar, tomar asistencia y
              generar documentos con el membrete de tu unidad educativa.
            </p>
            <div className="mt-6 flex gap-3">
              <Link href="/ingresar" className="rounded-xl bg-white px-6 py-2.5 font-bold text-marca hover:bg-marca-100">Ingresar</Link>
              <Link href="/panel" className="rounded-xl border-2 border-white px-6 py-2 font-bold hover:bg-marca-oscuro">Mi panel</Link>
            </div>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/docentes.png" alt="Docentes de la institución con el uniforme" className="hidden h-96 w-auto shrink-0 pt-4 sm:block md:mr-8" />
        </div>
      </section>
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-4 px-4 py-9 md:grid-cols-3 lg:gap-5">
        {modulos.map((m) => <Cuadro key={m.nombre} tamano="grande" href={m.href} icono={m.icono} titulo={m.nombre} texto={m.desc} etiqueta={m.estado} />)}
      </div>
    </main>
  );
}
