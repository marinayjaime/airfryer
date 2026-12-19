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

function suscribir(oyente: () => void) {
  window.addEventListener('hashchange', oyente);
  return () => window.removeEventListener('hashchange', oyente);
}

export function useRuta(): Ruta {
  const hash = useSyncExternalStore(
    suscribir,
    () => window.location.hash,
    () => '',
  );
  return useMemo(() => interpretar(hash), [hash]);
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
