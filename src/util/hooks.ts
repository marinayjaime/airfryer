import { useEffect, useMemo, useState } from 'react';
import { sesionVigente } from '../cocina/sesion.ts';
import { FAVORITOS, SESION, useAlmacen } from './almacen.ts';

export function useFavoritos() {
  const [favoritos, fijar] = useAlmacen(FAVORITOS);
  return {
    favoritos,
    esFavorito: (clave: string) => favoritos.includes(clave),
    alternar: (clave: string) =>
      fijar((lista) => (lista.includes(clave) ? lista.filter((c) => c !== clave) : [...lista, clave])),
  };
}

/** Sesión de cocina guardada, ya contrastada con el catálogo actual. */
export function useSesion() {
  const [guardada, fijar] = useAlmacen(SESION);
  const vigente = useMemo(() => sesionVigente(guardada), [guardada]);
  return { vigente, fijar, guardada };
}

/**
 * Hora actual que se refresca mientras `activo` sea verdadero y siempre que la
 * página vuelve a primer plano. Solo sirve para repintar: los tiempos se
 * calculan a partir de las marcas guardadas.
 */
export function useAhora(activo: boolean, cadaMs = 250): number {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const refrescar = () => setAhora(Date.now());
    refrescar();
    document.addEventListener('visibilitychange', refrescar);
    window.addEventListener('focus', refrescar);
    window.addEventListener('pageshow', refrescar);
    const intervalo = activo ? window.setInterval(refrescar, cadaMs) : undefined;
    return () => {
      document.removeEventListener('visibilitychange', refrescar);
      window.removeEventListener('focus', refrescar);
      window.removeEventListener('pageshow', refrescar);
      if (intervalo !== undefined) window.clearInterval(intervalo);
    };
  }, [activo, cadaMs]);
  return ahora;
}

export function useTitulo(titulo: string) {
  useEffect(() => {
    document.title = titulo ? `${titulo} · Al Punto` : 'Al Punto';
  }, [titulo]);
}
