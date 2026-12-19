// Recuerda el desplazamiento de cada pantalla para recuperarlo al volver atrás
// (de una ficha a la lista de la que se salió, por ejemplo). Al navegar hacia
// delante, la pantalla nueva empieza siempre arriba.

const posiciones = new Map<string, number>();
let recorrido = false;
let enTransicion = false;
let anterior: string | null = null;
let actual = typeof window === 'undefined' ? '' : window.location.hash;
let pintada = '';
let marca = 0;

const camino = (hash: string) => hash.replace(/^#/, '').split('?')[0] || '/';

/** Una entrada del historial ya visitada lleva nuestra marca; una recién creada, no. */
function visitada(): boolean {
  const estado = window.history.state as { alpunto?: unknown } | null;
  return typeof estado?.alpunto === 'number';
}

function marcar(): void {
  const estado = (window.history.state ?? {}) as Record<string, unknown>;
  marca += 1;
  window.history.replaceState({ ...estado, alpunto: marca }, '');
}

if (typeof window !== 'undefined') {
  if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
  pintada = camino(window.location.hash);
  if (!visitada()) marcar();
  window.addEventListener('hashchange', () => {
    anterior = actual;
    actual = window.location.hash;
    recorrido = visitada();
    if (!recorrido) marcar();
    enTransicion = camino(anterior) !== camino(actual);
  });
  window.addEventListener(
    'scroll',
    () => {
      // Entre el cambio de ruta y el pintado, el desplazamiento aún es de la pantalla saliente.
      if (!enTransicion) posiciones.set(pintada, window.scrollY);
    },
    { passive: true },
  );
}

/** Tras pintar una pantalla nueva: arriba del todo, o donde estaba si se vuelve por el historial. */
export function recolocar(): void {
  pintada = camino(window.location.hash);
  const guardada = recorrido ? posiciones.get(pintada) : undefined;
  recorrido = false;
  enTransicion = false;
  window.scrollTo(0, guardada ?? 0);
  posiciones.set(pintada, guardada ?? 0);
}

const LISTAS = ['/', '/recetas', '/dos-zonas', '/guardadas'];

/** ¿Se llegó a la pantalla actual desde una lista de la app o desde la ficha de un menú? */
export function vieneDeLista(): boolean {
  if (anterior === null) return false;
  const origen = camino(anterior);
  return LISTAS.includes(origen) || origen.startsWith('/dos-zonas/');
}
