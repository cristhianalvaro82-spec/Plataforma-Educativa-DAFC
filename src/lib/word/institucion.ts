import { institucionDelUsuario, urlLogo } from "@/lib/datos/institucion";
import { leerConfigSupabase } from "@/lib/supabase/config";
import { MEMBRETE_OFICIAL } from "@/lib/sitio";
import { medirImagen } from "./imagen";
import type { DatosInstitucion } from "./membrete";

/** Datos de la institución para un Word: nombre, AMIE, logo y hoja membretada oficial. */
export async function institucionParaWord(req: Request, anioLectivo?: string) {
  const datos = await institucionDelUsuario();
  const i = datos?.institucion;
  const inst: DatosInstitucion = {
    nombre: i?.nombre ?? "Unidad Educativa", codigoAmie: i?.codigo_amie ?? "", zona: i?.zona ?? "", distrito: i?.distrito ?? "",
    provincia: i?.provincia ?? "", canton: i?.canton ?? "", direccion: i?.direccion ?? "", telefono: i?.telefono ?? "",
    correo: i?.correo ?? "", lema: i?.lema ?? "", colorPrimario: i?.color_primario ?? "#011681", anioLectivo,
  };
  try {
    const logoUrl = urlLogo(leerConfigSupabase().url, i?.logo_path ?? null) ?? new URL("/logo-ue.png", req.url).toString();
    const r = await fetch(logoUrl);
    if (r.ok) {
      const bytes = new Uint8Array(await r.arrayBuffer());
      const medida = medirImagen(bytes);
      if (medida) inst.logo = { datos: bytes, ...medida };
    }
  } catch { /* sin logo */ }
  try {
    const r = await fetch(new URL(MEMBRETE_OFICIAL.fondo, req.url));
    if (r.ok) inst.oficial = { fondo: new Uint8Array(await r.arrayBuffer()), lugar: MEMBRETE_OFICIAL.lugar, pie: MEMBRETE_OFICIAL.pie };
  } catch { /* membrete simple */ }
  return { inst, autoridades: datos?.autoridades ?? [] };
}
