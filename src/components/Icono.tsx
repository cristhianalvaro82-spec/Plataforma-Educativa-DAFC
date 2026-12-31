/**
 * Iconos propios de la plataforma: formas simples en azul con un detalle en rojo.
 * Las personas son un círculo (cabeza) y un cuerpo redondeado. Los colores salen de globals.css (.icono).
 */
function Persona({ x, y, r, className }: { x: number; y: number; r: number; className: string }) {
  const a = r * 1.75, e = r * 0.35;
  return (
    <>
      <circle className={className} cx={x} cy={y} r={r} />
      <path className={className}
        d={`M${x - a} ${y + r * 1.4 + a}a${a} ${a} 0 0 1 ${2 * a} 0v${r * 0.25}a${e} ${e} 0 0 1-${e} ${e}h-${2 * a - 2 * e}a${e} ${e} 0 0 1-${e}-${e}z`} />
    </>
  );
}

const DIBUJOS = {
  asistencia: <><Persona x={26} y={17} r={11} className="im" /><circle className="ir ib" cx="48" cy="46" r="12" /><path className="ik" d="M42.500 46.500l4 4 7.500-8.500" /></>,
  notas: <><rect className="im" x="11" y="6" width="38" height="52" rx="7" /><path className="ik" d="M20 20h20M20 30h20M20 40h9" /><path className="ir ib" d="M34 50.500l15-17a4 4 0 0 1 5.700-.3l1.500 1.300a4 4 0 0 1 .3 5.700l-15 17-8.700 2.300z" /></>,
  dia: <><circle className="ir" cx="32" cy="51" r="7" /><path className="im ib" d="M32 7a17 17 0 0 0-17 17v11l-5 7.500a3 3 0 0 0 2.500 4.500h39a3 3 0 0 0 2.500-4.500L49 35V24A17 17 0 0 0 32 7z" /></>,
  oficios: <><rect className="im" x="6" y="13" width="52" height="38" rx="7" /><path className="ik" d="M12 21l20 15 20-15" /><circle className="ir ib" cx="52" cy="15" r="8" /></>,
  docentes: <><rect className="im" x="5" y="7" width="54" height="36" rx="7" /><path className="ik" d="M14 18h16M14 27h9" /><Persona x={43} y={28} r={8} className="ir ib" /></>,
  estudiantes: <><Persona x={15} y={22} r={7.5} className="im" /><Persona x={49} y={22} r={7.5} className="im" /><Persona x={32} y={23} r={10} className="ir ib" /></>,
  cursos: <><rect className="im" x="8" y="10" width="14" height="46" rx="4" /><rect className="im" x="25" y="16" width="12" height="40" rx="4" /><rect className="ir" x="43" y="11" width="13" height="45" rx="4" transform="rotate(-12 49 34)" /><path className="ik" d="M13 20h4M29.500 26h3" /></>,
  distribucion: <><path className="il" d="M32 20v28M12 48v-8a6 6 0 0 1 6-6h28a6 6 0 0 1 6 6v8" /><circle className="ir ib" cx="32" cy="15" r="10" /><circle className="im" cx="12" cy="49" r="7.500" /><circle className="im" cx="32" cy="49" r="7.500" /><circle className="im" cx="52" cy="49" r="7.500" /></>,
  trimestres: <><rect className="im" x="8" y="34" width="13" height="22" rx="4" /><rect className="im" x="25.500" y="22" width="13" height="34" rx="4" /><rect className="ir" x="43" y="8" width="13" height="48" rx="4" /></>,
  institucion: <><path className="ir" d="M32 4h11a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H32z" /><path className="il" d="M32 5v12" /><path className="im" d="M8 32l21-14.500a5 5 0 0 1 6 0L56 32a3 3 0 0 1 1 2v20a4 4 0 0 1-4 4H11a4 4 0 0 1-4-4V34a3 3 0 0 1 1-2z" /><path className="ihueco" d="M26 58V46a6 6 0 0 1 12 0v12z" /></>,
  materia: <><path className="im" d="M18 6h30a5 5 0 0 1 5 5v42a5 5 0 0 1-5 5H18a7 7 0 0 1-7-7V13a7 7 0 0 1 7-7z" /><path className="ik" d="M17 48h31" /><path className="ir" d="M30 6h13v24l-6.500-5.500L30 30z" /></>,
  planificacion: <><rect className="im" x="7" y="11" width="50" height="46" rx="8" /><path className="il" d="M20 6v9M44 6v9" /><path className="ik" d="M13 25h38" /><circle className="ir ib" cx="42" cy="42" r="8" /></>,
  evaluaciones: <><rect className="im" x="10" y="8" width="44" height="50" rx="7" /><rect className="ir ib" x="22" y="3" width="20" height="11" rx="5" /><path className="ik" d="M19 28l4 4 6-7M37 29h8M19 44l4 4 6-7M37 45h8" /></>,
  convivencia: <><Persona x={19} y={21} r={9} className="im" /><Persona x={45} y={21} r={9} className="ir ib" /></>,
  // Roles
  docente: <><Persona x={32} y={16} r={11} className="im" /><rect className="ir ib" x="22" y="37" width="20" height="21" rx="4" /></>,
  tutor: <><Persona x={24} y={17} r={11} className="im" /><Persona x={48} y={34} r={7} className="ir ib" /></>,
  inspeccion: <><path className="im" d="M32 5l21 8v17c0 14-9 23-21 29C20 53 11 44 11 30V13z" /><path className="irl" d="M22.500 31l7 7 12.500-14" /></>,
  dece: <><path className="im" d="M14 8h36a8 8 0 0 1 8 8v22a8 8 0 0 1-8 8H32L19 57V46h-5a8 8 0 0 1-8-8V16a8 8 0 0 1 8-8z" /><path className="ir ib" d="M32 39C21 32 19 27 20.500 22.500c2-5.500 9-5.500 11.500 0 2.500-5.500 9.500-5.500 11.500 0C45 27 43 32 32 39z" /></>,
  vicerrectorado: <><path className="im" d="M15 32v13c7 8 27 8 34 0V32z" /><path className="im ib" d="M30 11.800L4.500 23.500a2 2 0 0 0 0 3.600L30 38.800a5 5 0 0 0 4 0l25.500-11.700a2 2 0 0 0 0-3.600L34 11.800a5 5 0 0 0-4 0z" /><path className="irl" d="M56 27v17" /><circle className="ir" cx="56" cy="48" r="5" /></>,
  autoridad: <><path className="ir" d="M30 6L7 19a2.500 2.500 0 0 0 1.500 4.500h47A2.500 2.500 0 0 0 57 19L34 6a4 4 0 0 0-4 0z" /><rect className="im" x="12" y="28" width="8" height="20" rx="2" /><rect className="im" x="28" y="28" width="8" height="20" rx="2" /><rect className="im" x="44" y="28" width="8" height="20" rx="2" /><rect className="im" x="6" y="51" width="52" height="8" rx="3" /></>,
  administrador: <><circle className="im" cx="21" cy="32" r="15" /><circle className="ihueco" cx="21" cy="32" r="5.500" /><path className="irl" d="M38 32h20M50 32v9" /></>,
} as const;

export type NombreIcono = keyof typeof DIBUJOS;

export default function Icono({ nombre, className = "h-6 w-6" }: { nombre: NombreIcono; className?: string }) {
  return <svg viewBox="0 0 64 64" aria-hidden="true" className={`icono shrink-0 ${className}`}>{DIBUJOS[nombre]}</svg>;
}
