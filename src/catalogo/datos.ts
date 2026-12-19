// Carga el catálogo empaquetado y expone consultas sencillas.

import perfilJson from '../../catalogo/perfil-freidora.json';
import fuentesJson from '../../catalogo/fuentes.json';
import criteriosJson from '../../catalogo/criterios.json';
import menusJson from '../../catalogo/menus.json';
import fotosJson from '../../catalogo/fotos.json';
import polloPavo from '../../catalogo/recetas/pollo-pavo.json';
import carnes from '../../catalogo/recetas/carnes.json';
import pescadoMarisco from '../../catalogo/recetas/pescado-marisco.json';
import verduras from '../../catalogo/recetas/verduras-guarniciones.json';
import vegetarianas from '../../catalogo/recetas/vegetarianas.json';
import picoteo from '../../catalogo/recetas/picoteo-congelados.json';
import postres from '../../catalogo/recetas/postres-desayunos.json';
import type {
  Catalogo,
  CategoriaId,
  CriterioCoccion,
  FotoCredito,
  Fuente,
  FuncionPerfil,
  Menu,
  PerfilFreidora,
  Receta,
} from './tipos.ts';
import { CATEGORIAS } from './tipos.ts';

export const perfil = perfilJson as unknown as PerfilFreidora;
export const fuentes = fuentesJson as unknown as Fuente[];
export const criterios = criteriosJson as unknown as CriterioCoccion[];
export const menus = menusJson as unknown as Menu[];
export const fotos = fotosJson as unknown as Record<string, FotoCredito>;
export const recetas = [
  ...polloPavo,
  ...carnes,
  ...pescadoMarisco,
  ...verduras,
  ...vegetarianas,
  ...picoteo,
  ...postres,
] as unknown as Receta[];

export const catalogo: Catalogo = { perfil, fuentes, criterios, recetas, menus, fotos };

const recetaPorSlug = new Map(recetas.map((r) => [r.slug, r]));
const menuPorSlug = new Map(menus.map((m) => [m.slug, m]));

export const buscarReceta = (slug: string): Receta | undefined => recetaPorSlug.get(slug);
export const buscarMenu = (slug: string): Menu | undefined => menuPorSlug.get(slug);
export const buscarFuente = (id: string): Fuente | undefined => fuentes.find((f) => f.id === id);
export const buscarCriterio = (id: string): CriterioCoccion | undefined => criterios.find((c) => c.id === id);

export function funcionDe(id: string): FuncionPerfil {
  const f = perfil.funciones.find((x) => x.id === id);
  if (!f) throw new Error(`Función desconocida: ${id}`);
  return f;
}

export const nombreCategoria = (id: CategoriaId): string =>
  CATEGORIAS.find((c) => c.id === id)?.nombre ?? id;

/** Minutos de cocción programados (suma de fases). */
export function minutosCoccion(r: Receta): number {
  return r.coccion.fases.reduce((suma, f) => suma + f.minutos, 0);
}

/** Preparación + cocción + reposo. */
export function minutosTotales(r: Receta): number {
  return r.preparacionMin + minutosCoccion(r) + (r.reposoMin ?? 0);
}

/** En un menú las dos zonas cocinan en paralelo: manda la más larga. */
export function minutosCoccionMenu(m: Menu): number {
  return Math.max(m.zonas[0].minutos, m.zonas[1].minutos);
}

export function minutosTotalesMenu(m: Menu): number {
  return m.preparacionMin + minutosCoccionMenu(m);
}

export type Dieta = 'vegetariana' | 'vegana';

/** Etiquetas de dieta calculadas solo a partir del origen declarado de los ingredientes. */
export function dietaDe(r: Receta): Dieta[] {
  const origenes = new Set(r.ingredientes.flatMap((i) => i.origen ?? []));
  if (origenes.has('elaborado')) return []; // composición no verificable
  if (origenes.has('carne') || origenes.has('pescado') || origenes.has('marisco')) return [];
  if (origenes.has('huevo') || origenes.has('lacteo') || origenes.has('miel')) return ['vegetariana'];
  return ['vegetariana', 'vegana'];
}

const PRINCIPALES: CategoriaId[] = ['pollo-pavo', 'carnes', 'pescado-marisco', 'vegetarianas'];

/**
 * Platos principales caseros que se hacen en `limiteMin` o menos. Se alternan
 * las categorías para que la selección sea variada, de menor a mayor tiempo.
 */
export function cenasRapidas(limiteMin = 30): Receta[] {
  const candidatas = recetas
    .filter(
      (r) => PRINCIPALES.includes(r.categoria) && !r.etiquetas.includes('congelado') && minutosTotales(r) <= limiteMin,
    )
    .sort((a, b) => minutosTotales(a) - minutosTotales(b));
  const porCategoria = PRINCIPALES.map((c) => candidatas.filter((r) => r.categoria === c));
  const mezcla: Receta[] = [];
  for (let i = 0; mezcla.length < candidatas.length; i += 1) {
    for (const lista of porCategoria) if (lista[i]) mezcla.push(lista[i]);
  }
  return mezcla;
}

export function fotoDe(clave: string | undefined): FotoCredito | undefined {
  return clave ? fotos[clave] : undefined;
}
