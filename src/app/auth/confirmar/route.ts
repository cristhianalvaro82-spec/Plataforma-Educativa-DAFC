import { NextResponse, type NextRequest } from "next/server";
import { clienteServidor } from "@/lib/supabase/server";

/**
 * Destino del enlace del correo de confirmación de cuenta.
 * Abre la sesión con el código del enlace y lleva al panel. Si el enlace se abre en otro
 * navegador (sin la clave temporal), el correo igual queda confirmado: se pide ingresar.
 */
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const codigo = url.searchParams.get("code");
  const siguiente = url.searchParams.get("next")?.startsWith("/") ? url.searchParams.get("next")! : "/panel";
  if (codigo) {
    const supabase = await clienteServidor();
    const { error } = await supabase.auth.exchangeCodeForSession(codigo);
    if (!error) return NextResponse.redirect(new URL(siguiente, url.origin));
  }
  const fallo = url.searchParams.get("error_description");
  const destino = new URL("/ingresar", url.origin);
  destino.searchParams.set("motivo", fallo && /expired|invalid/i.test(fallo) ? "vencido" : "confirmado");
  return NextResponse.redirect(destino);
}
