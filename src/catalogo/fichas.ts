// Listado único de recetas y menús para la búsqueda, el inicio y las guardadas.

import {
  buscarReceta,
  fotosMenu,
  menus,
  minutosTotales,
  minutosTotalesMenu,
  nombreCategoria,
  recetas,
} from './datos.ts';
import { fichaDeMenu, fichaDeReceta } from './buscar.ts';
import type { Ficha } from './buscar.ts';

export const FICHAS_RECETAS: Ficha[] = recetas.map((r) =>
  fichaDeReceta(r, {
    minutos: minutosTotales(r),
    categoriaNombre: nombreCategoria(r.categoria),
  }),
);

export const FICHAS_MENUS: Ficha[] = menus.map((m) =>
  fichaDeMenu(m, {
    minutos: minutosTotalesMenu(m),
    fotos: fotosMenu(m),
    ingredientes: m.zonas.flatMap((z) => buscarReceta(z.receta)?.ingredientes.map((i) => i.nombre) ?? []),
  }),
);

export const FICHAS: Ficha[] = [...FICHAS_RECETAS, ...FICHAS_MENUS];

const porClave = new Map(FICHAS.map((f) => [`${f.tipo}:${f.slug}`, f]));

export const claveFicha = (tipo: 'receta' | 'menu', slug: string) => `${tipo}:${slug}`;
export const fichaPorClave = (clave: string): Ficha | undefined => porClave.get(clave);
