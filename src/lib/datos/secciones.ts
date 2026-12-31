import type { NombreIcono } from "@/components/Icono";

type Seccion = { href: string; icono: NombreIcono; titulo: string; texto: string; roles: string[] };

/** Secciones de Gestión y los roles que las ven. */
export const SECCIONES_GESTION: Seccion[] = [
  { href: "/panel/gestion/docentes", icono: "docentes", titulo: "Docentes", texto: "Invitar y dar roles", roles: ["administrador"] },
  { href: "/panel/gestion/estudiantes", icono: "estudiantes", titulo: "Estudiantes", texto: "Nóminas y fichas", roles: ["administrador", "inspeccion", "dece", "vicerrectorado", "autoridad"] },
  { href: "/panel/gestion/cursos", icono: "cursos", titulo: "Cursos y asignaturas", texto: "Paralelos y materias", roles: ["administrador", "vicerrectorado"] },
  { href: "/panel/gestion/distribucion", icono: "distribucion", titulo: "Distribución", texto: "Quién da cada materia", roles: ["administrador", "vicerrectorado"] },
  { href: "/panel/gestion/notas", icono: "trimestres", titulo: "Trimestres", texto: "Porcentajes y cierres", roles: ["administrador", "vicerrectorado"] },
];

export const seccionesGestion = (roles: string[]) => SECCIONES_GESTION.filter((s) => s.roles.some((r) => roles.includes(r)));
