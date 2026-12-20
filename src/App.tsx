import { useLayoutEffect, useRef } from 'react';
import { EstadoPWA } from './componentes/EstadoPWA.tsx';
import { NoEncontrada } from './componentes/Comunes.tsx';
import { Navegacion } from './componentes/Navegacion.tsx';
import { Cocina } from './paginas/Cocina.tsx';
import { DosZonas } from './paginas/DosZonas.tsx';
import { Ficha } from './paginas/Ficha.tsx';
import { FichaMenu } from './paginas/FichaMenu.tsx';
import { Guardadas } from './paginas/Guardadas.tsx';
import { Inicio } from './paginas/Inicio.tsx';
import { Manual } from './paginas/Manual.tsx';
import { MiFreidora } from './paginas/MiFreidora.tsx';
import { Recetas } from './paginas/Recetas.tsx';
import { recolocar } from './util/desplazamiento.ts';
import { useRuta } from './util/ruta.ts';
import type { Ruta } from './util/ruta.ts';

function resolver(ruta: Ruta & { reinicios: number }): { seccion: string; contenido: React.ReactNode } {
  const [primera, segunda, ...resto] = ruta.partes;
  if (resto.length === 0) {
    if (primera === undefined) return { seccion: 'inicio', contenido: <Inicio /> };
    if (primera === 'recetas') {
      return segunda
        ? { seccion: 'recetas', contenido: <Ficha slug={segunda} /> }
        : { seccion: 'recetas', contenido: <Recetas key={`${ruta.reinicios}:${ruta.consulta.toString()}`} consulta={ruta.consulta} /> };
    }
    if (primera === 'dos-zonas') {
      return segunda
        ? { seccion: 'dos-zonas', contenido: <FichaMenu slug={segunda} /> }
        : { seccion: 'dos-zonas', contenido: <DosZonas /> };
    }
    if (segunda === undefined) {
      if (primera === 'guardadas') return { seccion: 'guardadas', contenido: <Guardadas /> };
      if (primera === 'cocina') return { seccion: 'cocina', contenido: <Cocina /> };
      if (primera === 'mi-freidora') return { seccion: 'mi-freidora', contenido: <MiFreidora /> };
      if (primera === 'manual') return { seccion: 'mi-freidora', contenido: <Manual /> };
    }
  }
  return { seccion: '', contenido: <NoEncontrada que="esa página" /> };
}

export function App() {
  const ruta = useRuta();
  const { seccion, contenido } = resolver(ruta);
  const camino = ruta.partes.join('/');
  const anterior = useRef(camino);

  // Al navegar: foco en el título, para teclado y lector de pantalla, y arriba
  // del todo salvo al volver atrás, que se recupera la posición de la lista.
  useLayoutEffect(() => {
    if (anterior.current === camino) return;
    anterior.current = camino;
    recolocar();
    document.querySelector<HTMLElement>('#contenido h1')?.focus({ preventScroll: true });
  }, [camino]);

  return (
    <div className={`app${seccion === 'cocina' ? ' app-cocina' : ''}`}>
      <a className="saltar" href="#contenido" onClick={(e) => {
        e.preventDefault();
        document.querySelector<HTMLElement>('#contenido h1')?.focus();
      }}>
        Saltar al contenido
      </a>
      {seccion !== 'cocina' && <Navegacion activa={seccion} />}
      <main id="contenido" className="contenido" key={camino}>
        {contenido}
      </main>
      <EstadoPWA />
    </div>
  );
}
