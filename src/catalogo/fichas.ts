// Listado único de recetas y menús para la búsqueda, el inicio y las guardadas.

import {
  buscarReceta,
  dietaDe,
  menus,
  minutosTotales,
  minutosTotalesMenu,
  nombreCategoria,
  recetas,
} from './datos.ts';
import type { Dieta } from './datos.ts';
import { fichaDeMenu, fichaDeReceta } from './buscar.ts';
import type { Ficha } from './buscar.ts';

function dietaMenu(slugs: string[]): Dieta[] {
  const listas = slugs.map((s) => {
    const r = buscarReceta(s);
    return r ? dietaDe(r) : [];
  });
  return (['vegetariana', 'vegana'] as Dieta[]).filter((d) => listas.every((l) => l.includes(d)));
}

export const FICHAS_RECETAS: Ficha[] = recetas.map((r) =>
  fichaDeReceta(r, {
    minutos: minutosTotales(r),
    dieta: dietaDe(r),
    categoriaNombre: nombreCategoria(r.categoria),
  }),
);

export const FICHAS_MENUS: Ficha[] = menus.map((m) =>
  fichaDeMenu(m, {
    minutos: minutosTotalesMenu(m),
    dieta: dietaMenu(m.zonas.map((z) => z.receta)),
    ingredientes: m.zonas.flatMap((z) => buscarReceta(z.receta)?.ingredientes.map((i) => i.nombre) ?? []),
  }),
);

export const FICHAS: Ficha[] = [...FICHAS_RECETAS, ...FICHAS_MENUS];

const porClave = new Map(FICHAS.map((f) => [`${f.tipo}:${f.slug}`, f]));

export const claveFicha = (tipo: 'receta' | 'menu', slug: string) => `${tipo}:${slug}`;
export const fichaPorClave = (clave: string): Ficha | undefined => porClave.get(clave);
