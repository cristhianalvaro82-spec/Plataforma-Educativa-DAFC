import { Suspense } from "react";
import Aviso from "@/components/Aviso";
import type { Metadata } from "next";
import { Baloo_2, Nunito_Sans } from "next/font/google";
import "./globals.css";
import { NOMBRE_SITIO, SUBTITULO_SITIO } from "@/lib/sitio";
import Encabezado from "./Encabezado";

/** Letra de los textos. */
const textos = Nunito_Sans({ variable: "--font-textos", subsets: ["latin"] });
/** Letra de los títulos. */
const titulos = Baloo_2({ variable: "--font-titulos", subsets: ["latin"] });

export const metadata: Metadata = {
  title: `${NOMBRE_SITIO} · ${SUBTITULO_SITIO}`,
  description: "Gestión docente e institucional para unidades educativas del Ecuador",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body
        className={`${textos.variable} ${titulos.variable} antialiased`}
      >
        <Encabezado />
        {children}
        <Suspense fallback={null}><Aviso /></Suspense>
        <p className="py-4 text-center text-[10px] text-slate-300">versión {(process.env.VERCEL_GIT_COMMIT_SHA ?? "local").slice(0, 7)}</p>
      </body>
    </html>
  );
}
