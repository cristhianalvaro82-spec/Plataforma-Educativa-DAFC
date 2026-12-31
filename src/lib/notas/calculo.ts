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

/** Nota del trimestre; null si falta algún componente con peso. */
export function notaTrimestre(n: NotasTrimestre, p: Pesos = PESOS_POR_DEFECTO): number | null {
  const ins = promedioInsumos(n.insumos);
  const partes: [number | null, number][] = [[ins, p.insumos], [n.proyecto, p.proyecto], [n.examen, p.examen]];
  if (partes.some(([v, peso]) => peso > 0 && v == null)) return null;
  const total = partes.reduce((s, [v, peso]) => s + (v ?? 0) * peso, 0);
  const suma = p.insumos + p.proyecto + p.examen;
  return suma > 0 ? truncar(total / suma) : null;
}

/** Promedio anual: promedio de los tres trimestres; null si falta alguno. */
export function promedioAnual(trimestres: (number | null)[]): number | null {
  if (trimestres.length < 3 || trimestres.some((t) => t == null)) return null;
  return truncar((trimestres as number[]).reduce((a, b) => a + b, 0) / trimestres.length);
}
