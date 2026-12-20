// Búsqueda instantánea y filtros combinables.

import type { CategoriaId, Menu, Receta } from './tipos.ts';

/** Minúsculas y sin tildes ni diéresis: «Salmón» y «salmon» coinciden. La ñ se conserva. */
export function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .replace(/ñ/g, '\u0001')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\u0001/g, 'ñ')
    .replace(/[^a-z0-9ñ]+/g, ' ')
    .trim();
}

/** Ingredientes del selector de Recetas. Se comparan con los nombres reales de los ingredientes. */
export interface IngredienteClave {
  id: string;
  nombre: string;
  /** Titular de la lista: «Con pollo». */
  titulo: string;
  /** Recorte en `public/ingredientes/`. */
  imagen: string;
  /** Ajuste óptico del recorte: las piezas alargadas se ven pequeñas en un marco cuadrado. */
  escala?: number;
  coincide: RegExp;
  excluye?: RegExp;
}

export const INGREDIENTES_CLAVE: IngredienteClave[] = [
  { id: 'pollo', nombre: 'Pollo', titulo: 'Con pollo', imagen: 'pollo.webp', coincide: /\bpollo\b/, excluye: /\bcaldo\b/ },
  {
    id: 'patata',
    nombre: 'Patata',
    titulo: 'Con patata',
    imagen: 'patata.webp',
    coincide: /\bpatatas?\b/,
    excluye: /\b(fecula|almidon)\b/,
  },
  { id: 'salmon', nombre: 'Salmón', titulo: 'Con salmón', imagen: 'salmon.webp', escala: 1.16, coincide: /\bsalmon\b/ },
  { id: 'brocoli', nombre: 'Brócoli', titulo: 'Con brócoli', imagen: 'brocoli.webp', coincide: /\bbrocolis?\b/ },
  { id: 'ternera', nombre: 'Ternera', titulo: 'Con ternera', imagen: 'ternera.webp', coincide: /\b(ternera|vacuno|entrecots?)\b/ },
  {
    id: 'cerdo',
    nombre: 'Cerdo',
    titulo: 'Con cerdo',
    imagen: 'cerdo.webp',
    // «Lomo» a secas no vale: también hay lomos de merluza y de salmón.
    coincide: /\b(cerdo|panceta|beicon|jamon)\b|\bcinta de lomo\b/,
  },
  { id: 'pavo', nombre: 'Pavo', titulo: 'Con pavo', imagen: 'pavo.webp', coincide: /\bpavo\b/ },
  { id: 'merluza', nombre: 'Merluza', titulo: 'Con merluza', imagen: 'merluza.webp', coincide: /\bmerluza\b/ },
  { id: 'gambas', nombre: 'Gambas', titulo: 'Con gambas', imagen: 'gambas.webp', coincide: /\b(gambas?|gambon(es)?|langostinos?)\b/ },
  { id: 'huevo', nombre: 'Huevo', titulo: 'Con huevo', imagen: 'huevo.webp', coincide: /\b(huevos?|yemas?)\b/ },
  { id: 'queso', nombre: 'Queso', titulo: 'Con queso', imagen: 'queso.webp', coincide: /\b(quesos?|mozzarella|parmesano)\b/ },
  { id: 'pimiento', nombre: 'Pimiento', titulo: 'Con pimiento', imagen: 'pimiento.webp', coincide: /\bpimientos?\b/ },
  { id: 'calabacin', nombre: 'Calabacín', titulo: 'Con calabacín', imagen: 'calabacin.webp', coincide: /\bcalabacin(es)?\b/ },
  { id: 'zanahoria', nombre: 'Zanahoria', titulo: 'Con zanahoria', imagen: 'zanahoria.webp', coincide: /\bzanahorias?\b/ },
  { id: 'manzana', nombre: 'Manzana', titulo: 'Con manzana', imagen: 'manzana.webp', coincide: /\bmanzanas?\b/, excluye: /\bvinagre\b/ },
  { id: 'platano', nombre: 'Plátano', titulo: 'Con plátano', imagen: 'platano.webp', coincide: /\bplatanos?\b/ },
];

export const ingredienteClave = (id: string | null): IngredienteClave | undefined =>
  INGREDIENTES_CLAVE.find((i) => i.id === id);

export type Orden = 'caseras' | 'relevancia' | 'tiempo' | 'nombre';

export const ORDENES: { id: Orden; nombre: string }[] = [
  { id: 'caseras', nombre: 'Caseras primero' },
  { id: 'tiempo', nombre: 'Menos tiempo' },
  { id: 'relevancia', nombre: 'Relevancia' },
  { id: 'nombre', nombre: 'Nombre' },
];

export interface Filtros {
  q: string;
  /** Identificador de `INGREDIENTES_CLAVE`. */
  ingrediente: string | null;
  categoria: CategoriaId | null;
  /** Tiempo total máximo en minutos. */
  tiempoMax: number | null;
  zonas: 1 | 2 | null;
}

export const FILTROS_VACIOS: Filtros = { q: '', ingrediente: null, categoria: null, tiempoMax: null, zonas: null };

export function hayFiltros(f: Filtros): boolean {
  return f.q.trim() !== '' || f.ingrediente !== null || f.categoria !== null || f.tiempoMax !== null || f.zonas !== null;
}

/** Elemento del listado: una receta individual (una zona) o un menú (dos zonas). */
export interface Ficha {
  tipo: 'receta' | 'menu';
  slug: string;
  titulo: string;
  descripcion: string;
  categoria: CategoriaId | null;
  minutos: number;
  zonas: 1 | 2;
  /** Parte de un producto congelado ya preparado. */
  envasada: boolean;
  foto?: string;
  /** En un menú, la foto del plato de cada zona. */
  fotos?: [string, string];
  /** Texto normalizado del título. */
  indiceTitulo: string;
  /** Texto normalizado de ingredientes, categoría y etiquetas. */
  indiceResto: string;
  /** Nombres normalizados de los ingredientes, uno por elemento. */
  ingredientes: string[];
}

export function fichaDeReceta(
  r: Receta,
  extra: { minutos: number; categoriaNombre: string },
): Ficha {
  return {
    tipo: 'receta',
    slug: r.slug,
    titulo: r.titulo,
    descripcion: r.descripcion,
    categoria: r.categoria,
    minutos: extra.minutos,
    zonas: 1,
    envasada: r.etiquetas.includes('congelado'),
    foto: r.foto,
    indiceTitulo: normalizar(r.titulo),
    indiceResto: normalizar(
      [...r.ingredientes.map((i) => i.nombre), extra.categoriaNombre, ...r.etiquetas].join(' '),
    ),
    ingredientes: r.ingredientes.map((i) => normalizar(i.nombre)),
  };
}

export function fichaDeMenu(m: Menu, extra: { minutos: number; ingredientes: string[]; fotos?: [string, string] }): Ficha {
  return {
    tipo: 'menu',
    slug: m.slug,
    titulo: m.titulo,
    descripcion: m.descripcion,
    categoria: null,
    minutos: extra.minutos,
    zonas: 2,
    envasada: false,
    foto: m.foto,
    fotos: extra.fotos,
    indiceTitulo: normalizar(`${m.titulo} ${m.zonas.map((z) => z.plato).join(' ')}`),
    indiceResto: normalizar([...extra.ingredientes, 'menu dos zonas'].join(' ')),
    ingredientes: extra.ingredientes.map(normalizar),
  };
}

/** ¿Lleva la ficha ese ingrediente entre los suyos? Se mira ingrediente a ingrediente, no el título. */
export function llevaIngrediente(ficha: Ficha, clave: IngredienteClave): boolean {
  return ficha.ingredientes.some((n) => clave.coincide.test(n) && !(clave.excluye?.test(n) ?? false));
}

/** Sin orden explícito: por relevancia cuando hay texto y con las caseras delante cuando no. */
export function ordenEfectivo(q: string, orden: Orden | null): Orden {
  const hayTexto = normalizar(q) !== '';
  // Sin texto no hay relevancia que ordenar.
  if (orden === 'relevancia' && !hayTexto) return 'caseras';
  return orden ?? (hayTexto ? 'relevancia' : 'caseras');
}

/**
 * Filtra y ordena. Todas las palabras de la búsqueda deben aparecer en el
 * título o en los ingredientes. Los empates conservan el orden del catálogo.
 */
export function filtrar(fichas: Ficha[], f: Filtros, orden: Orden = 'relevancia'): Ficha[] {
  const palabras = normalizar(f.q).split(' ').filter(Boolean);
  const clave = f.ingrediente === null ? undefined : ingredienteClave(f.ingrediente);
  const resultado: { ficha: Ficha; puntos: number; orden: number }[] = [];

  fichas.forEach((ficha, posicion) => {
    if (clave && !llevaIngrediente(ficha, clave)) return;
    if (f.categoria !== null && ficha.categoria !== f.categoria) return;
    if (f.tiempoMax !== null && ficha.minutos > f.tiempoMax) return;
    if (f.zonas !== null && ficha.zonas !== f.zonas) return;

    let puntos = 0;
    for (const palabra of palabras) {
      if (ficha.indiceTitulo.includes(palabra)) puntos += 2;
      else if (ficha.indiceResto.includes(palabra)) puntos += 1;
      else return;
    }
    resultado.push({ ficha, puntos, orden: posicion });
  });

  type Fila = (typeof resultado)[number];
  const comparadores: Record<Orden, (a: Fila, b: Fila) => number> = {
    caseras: (a, b) => Number(a.ficha.envasada) - Number(b.ficha.envasada) || a.ficha.minutos - b.ficha.minutos,
    tiempo: (a, b) => a.ficha.minutos - b.ficha.minutos,
    nombre: (a, b) => a.ficha.titulo.localeCompare(b.ficha.titulo, 'es', { sensitivity: 'base' }),
    relevancia: (a, b) => b.puntos - a.puntos,
  };
  const comparar = comparadores[orden];

  return resultado.sort((a, b) => comparar(a, b) || a.orden - b.orden).map((r) => r.ficha);
}
