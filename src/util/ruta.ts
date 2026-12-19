// Rutas hash: funcionan con enlaces directos en GitHub Pages sin configuración
// de servidor, p. ej. /airfryer/#/recetas/pollo-al-limon

import { useMemo, useSyncExternalStore } from 'react';

export interface Ruta {
  partes: string[];
  consulta: URLSearchParams;
}

export function interpretar(hash: string): Ruta {
  const limpio = hash.replace(/^#/, '') || '/';
  const [camino, consulta = ''] = limpio.split('?');
  const partes = camino
    .split('/')
    .filter(Boolean)
    .map((p) => {
      try {
        return decodeURIComponent(p);
      } catch {
        return p;
      }
    });
  return { partes, consulta: new URLSearchParams(consulta) };
}

const oyentes = new Set<() => void>();
let reinicios = 0;

function suscribir(oyente: () => void) {
  window.addEventListener('hashchange', oyente);
  oyentes.add(oyente);
  return () => {
    window.removeEventListener('hashchange', oyente);
    oyentes.delete(oyente);
  };
}

export function useRuta(): Ruta & { reinicios: number } {
  // La instantánea incluye los reinicios: `replaceState` no dispara `hashchange`.
  const instantanea = useSyncExternalStore(
    suscribir,
    () => `${reinicios}\n${window.location.hash}`,
    () => '0\n',
  );
  return useMemo(() => {
    const corte = instantanea.indexOf('\n');
    return { ...interpretar(instantanea.slice(corte + 1)), reinicios: Number(instantanea.slice(0, corte)) };
  }, [instantanea]);
}

/**
 * Deja la pantalla actual como recién abierta (sin filtros, arriba del todo)
 * sin añadir una entrada al historial: es lo que hace volver a tocar la
 * pestaña en la que ya se está.
 */
export function reiniciarPantalla(destino: string): void {
  reemplazarHash(destino.replace(/^#/, ''));
  reinicios += 1;
  oyentes.forEach((oyente) => oyente());
  window.scrollTo(0, 0);
}

export function ir(destino: string): void {
  window.location.hash = destino;
}

/** Cambia la consulta de la ruta actual sin añadir una entrada al historial. */
export function reemplazarHash(destino: string): void {
  const url = `${window.location.pathname}${window.location.search}#${destino}`;
  window.history.replaceState(window.history.state, '', url);
}

export const rutaReceta = (slug: string) => `#/recetas/${slug}`;
export const rutaMenu = (slug: string) => `#/dos-zonas/${slug}`;
export const rutaFicha = (tipo: 'receta' | 'menu', slug: string) =>
  tipo === 'receta' ? rutaReceta(slug) : rutaMenu(slug);
