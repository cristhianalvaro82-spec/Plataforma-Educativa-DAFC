/**
 * Cálculo de notas según el Instructivo de Evaluación Estudiantil (MINEDEC):
 * escala de 0 a 10 con dos decimales TRUNCADOS (sin redondear), evaluación
 * formativa (insumos) y sumativa (proyecto y examen) con los pesos de la institución.
 */

export type Pesos = { insumos: number; proyecto: number; examen: number };
export const PESOS_POR_DEFECTO: Pesos = { insumos: 70, proyecto: 15, examen: 15 };
export const NOTA_MINIMA = 7;

/** Corta a dos decimales sin redondear: 8,678 → 8,67. */
export function truncar(x: number): number {
  return Math.floor(x * 100 + 1e-6) / 100;
}

/** Lee una nota escrita como "8,5", "8.50" o "9"; null si está vacía o no es válida. */
export function leerNota(texto: string | number | null | undefined): number | null {
  if (texto == null) return null;
  const t = String(texto).trim().replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0 || n > 10) return null;
  return truncar(n);
}

export function mostrar(n: number | null | undefined): string {
  return n == null ? "" : n.toFixed(2).replace(".", ",");
}

export type NotasTrimestre = { insumos: (number | null)[]; proyecto: number | null; examen: number | null };

/** Promedio de todos los insumos con nota (no promedio de promedios). */
export function promedioInsumos(insumos: (number | null)[]): number | null {
  const v = insumos.filter((x): x is number => x != null);
  return v.length ? truncar(v.reduce((a, b) => a + b, 0) / v.length) : null;
}

/**
 * Nota del trimestre, igual que el aplicativo del Ministerio (Instructivo de
 * Evaluación Estudiantil 2025, tablas 9 y 10):
 *   formativa = promedio de insumos (truncado) × 70 % → truncado
 *   sumativa  = promedio de proyecto y examen (truncado) × 30 % → truncado
 *   nota      = formativa + sumativa
 * Con pesos 15/15 el promedio de proyecto y examen es simple, como en el instructivo.
 * Devuelve null si falta algún componente con peso.
 */
export function componentes(n: NotasTrimestre, p: Pesos = PESOS_POR_DEFECTO): { formativa: number; sumativa: number; nota: number } | null {
  const ins = promedioInsumos(n.insumos);
  const pesoSum = p.proyecto + p.examen;
  if ((p.insumos > 0 && ins == null) || (p.proyecto > 0 && n.proyecto == null) || (p.examen > 0 && n.examen == null)) return null;
  const total = p.insumos + pesoSum;
  if (total <= 0) return null;
  const formativa = truncar(((ins ?? 0) * p.insumos) / total);
  const promSum = pesoSum > 0 ? truncar(((n.proyecto ?? 0) * p.proyecto + (n.examen ?? 0) * p.examen) / pesoSum) : 0;
  const sumativa = truncar((promSum * pesoSum) / total);
  return { formativa, sumativa, nota: truncar(formativa + sumativa) };
}

export function notaTrimestre(n: NotasTrimestre, p: Pesos = PESOS_POR_DEFECTO): number | null {
  return componentes(n, p)?.nota ?? null;
}

/** Promedio anual: promedio de los tres trimestres; null si falta alguno. */
export function promedioAnual(trimestres: (number | null)[]): number | null {
  if (trimestres.length < 3 || trimestres.some((t) => t == null)) return null;
  return truncar((trimestres as number[]).reduce((a, b) => a + b, 0) / trimestres.length);
}
