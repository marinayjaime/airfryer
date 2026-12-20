// Iconos de trazo propios, sin dependencias.

const TRAZOS: Record<string, string> = {
  inicio: 'M3.4 11.2 12 3.8l8.6 7.4M5.6 9.6v9.6a1 1 0 0 0 1 1h10.8a1 1 0 0 0 1-1V9.6',
  recetas: 'M4.2 5.4h15.6M4.2 12h15.6M4.2 18.6h9.6',
  gorro: 'M7.5 14.5a4 4 0 1 1 1.3-7.8 3.6 3.6 0 0 1 6.4 0 4 4 0 1 1 1.3 7.8v5h-9zM7.5 17h9',
  zonas: 'M4.8 5.4h4.4a1.6 1.6 0 0 1 1.6 1.6v10a1.6 1.6 0 0 1-1.6 1.6H4.8A1.6 1.6 0 0 1 3.2 17V7a1.6 1.6 0 0 1 1.6-1.6zM14.8 5.4h4.4a1.6 1.6 0 0 1 1.6 1.6v10a1.6 1.6 0 0 1-1.6 1.6h-4.4a1.6 1.6 0 0 1-1.6-1.6V7a1.6 1.6 0 0 1 1.6-1.6z',
  guardadas: 'M12 20.2s-7.7-4.7-7.7-10.6a4.3 4.3 0 0 1 7.7-2.7 4.3 4.3 0 0 1 7.7 2.7c0 5.9-7.7 10.6-7.7 10.6z',
  filtros: 'M1 7.25h12.3M17.9 7.25h5.1M1 16.75h5.1M10.7 16.75h12.3M13.3 7.25a2.3 2.3 0 1 0 4.6 0a2.3 2.3 0 1 0-4.6 0M6.1 16.75a2.3 2.3 0 1 0 4.6 0a2.3 2.3 0 1 0-4.6 0',
  abajo: 'M6 9.5l6 6 6-6',
  reloj: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  buscar: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  atras: 'M15 5l-7 7 7 7',
  adelante: 'M9 5l7 7-7 7',
  cerrar: 'M6 6l12 12M18 6 6 18',
  mas: 'M12 5v14M5 12h14',
  menos: 'M5 12h14',
  hecho: 'M5 12.5l4.5 4.5L19 7.5',
  freidora: 'M4 8h16v3H4zM6 11v7h5v-7M13 11v7h5v-7M9 5.5h6',
  campana: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20h4',
  termometro: 'M12 4a2 2 0 0 0-2 2v8.2a4 4 0 1 0 4 0V6a2 2 0 0 0-2-2zM12 10v6',
  enlace: 'M14 5h5v5M19 5l-8 8M17 13v6H5V7h6',
  pausa: 'M9 6v12M15 6v12',
  play: 'M8 5.5v13l10-6.5z',
  reiniciar: 'M5 12a7 7 0 1 0 2.2-5.1M5 5v4.5h4.5',
  pantalla: 'M7 3.5h10v17H7zM10.5 17.5h3',
  'pantalla-no': 'M7 7.5v13h10v-3M17 13.5v-10H8.5M4 4l16 16',
  silencio: 'M5 10v4h3l4 3.5v-11L8 10zM16 9.5l5 5M21 9.5l-5 5',
  sonido: 'M5 10v4h3l4 3.5v-11L8 10zM16 9a4 4 0 0 1 0 6',
  manual: 'M12 6Q8 3 2 5v15q5-2 10 1 5-3 10-1V5q-6-2-10 1v15',
  olla: 'M5 10h14v7a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 5 17zM2.5 12H5M19 12h2.5M4 10h16M9 6.5q-1.2-1.3 0-2.7M14 6.5q-1.2-1.3 0-2.7',
  wifi: 'M4 9.5a12 12 0 0 1 16 0M7 13a8 8 0 0 1 10 0M12 17.5h.01',
};

export type NombreIcono = keyof typeof TRAZOS;

export function Icono({
  nombre,
  tamano = 22,
  relleno = false,
  grosor = 2,
}: {
  nombre: string;
  tamano?: number;
  relleno?: boolean;
  grosor?: number;
}) {
  return (
    <svg
      className="icono"
      width={tamano}
      height={tamano}
      viewBox="0 0 24 24"
      fill={relleno ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={grosor}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={TRAZOS[nombre] ?? ''} />
    </svg>
  );
}
