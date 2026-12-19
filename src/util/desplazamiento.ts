// Recuerda el desplazamiento de cada pantalla para recuperarlo al volver atrás
// (de una ficha a la lista de la que se salió, por ejemplo).

const posiciones = new Map<string, number>();
let retroceso = false;
let anterior: string | null = null;
let actual = typeof window === 'undefined' ? '' : window.location.hash;

const camino = (hash: string) => hash.replace(/^#/, '').split('?')[0] || '/';

if (typeof window !== 'undefined') {
  if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
  window.addEventListener('popstate', () => {
    retroceso = true;
  });
  window.addEventListener('hashchange', () => {
    anterior = actual;
    actual = window.location.hash;
  });
  window.addEventListener(
    'scroll',
    () => {
      posiciones.set(camino(window.location.hash), window.scrollY);
    },
    { passive: true },
  );
}

/** Tras pintar una pantalla nueva: arriba del todo, o donde estaba si se vuelve atrás. */
export function recolocar(): void {
  const guardada = retroceso ? posiciones.get(camino(window.location.hash)) : undefined;
  retroceso = false;
  window.scrollTo(0, guardada ?? 0);
}

const LISTAS = ['/', '/recetas', '/dos-zonas', '/guardadas'];

/** ¿Se llegó a la pantalla actual desde una de las listas de la app? */
export function vieneDeLista(): boolean {
  return anterior !== null && LISTAS.includes(camino(anterior));
}
