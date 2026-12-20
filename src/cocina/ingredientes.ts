// Qué ingredientes entran en cada paso del modo cocina. Se deduce del texto: un
// ingrediente sale en el primer paso que lo nombra, con su cantidad entera.
// Los menús de dos zonas no lo necesitan: sus pasos ya llevan las cantidades.

import { buscarReceta } from '../catalogo/datos.ts';
import { normalizar } from '../catalogo/buscar.ts';
import { cantidadVisible } from '../catalogo/escalar.ts';
import type { Ingrediente } from '../catalogo/tipos.ts';
import type { PlanCocina } from './sesion.ts';

export interface IngredientePaso {
  cantidad: string;
  nombre: string;
  /** Equivalencia en cucharas y «en total» si se usa en varias veces. */
  detalle: string;
}

/** Palabras que no identifican un ingrediente: medidas, envases y adjetivos. */
const VACIAS = new Set(
  `a al con de del el en la las los o para por sin su un una unos unas y
  bote cubito diente grano hebra hoja lata loncha pizca pieza punado rama ramita rebanada rodaja sobre tallo trozo
  amarillo asado baby blanco bueno caliente casero cocido congelado crudo cuajado cortado dulce entero escurrido extra fina fino fresca fresco
  frio grande griego grueso integral ligero limpio maduro mediano molida molido natural negra negro neutro pelado pequeno picada picado picante
  rallada rallado roja rojo seca seco suave tierna tierno triturado variada variado verde virgen`
    .split(/\s+/)
    .map(raiz),
);

/** Cuando el texto solo dice una parte, la cantidad de la lista es la de toda la receta. */
const PARTE = new Set(['mitad', 'resto', 'casi', 'gotas', 'tercio', 'parte', 'cucharadita', 'poco', 'otro'].map(raiz));

type Sitio = number | 'final';

/** Lo que el texto no deja deducir: número de paso de preparación, o el último de los finales. */
const A_MANO: Record<string, Record<string, Sitio>> = {
  'pollo-al-ajillo': { 'Contramuslos de pollo deshuesados': 1 },
  'pollo-teriyaki': { 'Semillas de sésamo': 'final' },
  'hamburguesas-de-ternera': { 'Kétchup o mostaza': 'final' },
  torreznos: { 'Sal gruesa': 'final' },
  'pastel-de-carne': { 'Carne picada mixta de ternera y cerdo': 1 },
  'kebab-casero-de-ternera': { Ajo: 2 },
  'merluza-en-papillote': { 'Lomos de merluza': 1 },
  'gambones-con-limon': { 'Pimienta negra': 1 },
  'macarrones-con-chorizo-y-tomate': { 'Aceite de oliva virgen extra': 4, 'Mozzarella rallada': 4 },
  'lasana-de-carne': { 'Placas de lasaña': 4 },
  'rigatoni-con-albondigas': { 'Aceite de oliva en espray': 3 },
  'tortellini-de-jamon-con-salsa-de-queso': { 'Tortellini frescos de jamón y queso': 2 },
  'chips-de-kale': { Kale: 0 },
  'nuggets-de-pollo': { 'Nuggets de pollo congelados': 2 },
  'gyozas-congeladas': { 'Gyozas congeladas': 2 },
  'empanadillas-de-atun': { 'Huevo batido': 2 },
  'patatas-fritas-congeladas': { Kétchup: 'final' },
  'rollitos-de-primavera-congelados': { 'Hojas de lechuga': 'final', 'Aceite de oliva en espray': 2 },
};

/** Forma común de singular y plural: «limones» y «limón», «tomates» y «tomate». */
function raiz(palabra: string): string {
  return palabra.replace(/s$/, '').replace(/e$/, '').replace(/z$/, 'c');
}

function palabras(texto: string): string[] {
  return normalizar(texto)
    .replace(/\bsalpimient\w*/g, 'sal pimienta')
    .replace(/\bsalal[oa]s?\b/g, 'sal')
    .replace(/\benharin\w*/g, 'harina')
    .replace(/\bengras\w*/g, 'aceite')
    // «en una sartén sin aceite» no pide aceite.
    .replace(/\bsin \w+/g, '')
    .split(' ')
    .filter(Boolean)
    .map(raiz);
}

const claves = (ing: Ingrediente): string[] => palabras(ing.nombre).filter((p) => !VACIAS.has(p) && !/^\d+$/.test(p));

/** Palabras que distinguen a cada ingrediente dentro de su receta. */
function distintivas(ingredientes: Ingrediente[]): string[][] {
  const todas = ingredientes.map(claves);
  // La primera palabra siempre vale («zumo»); las demás, si no son también de otro («limón»).
  return todas.map((propias, i) =>
    propias.filter((p, n) => n === 0 || !todas.some((otras, j) => j !== i && otras.includes(p))),
  );
}

/** Para cada ingrediente, el primer texto que lo nombra, o -1. */
export function primerPaso(ingredientes: Ingrediente[], textos: string[]): number[] {
  const pasos = textos.map((t) => new Set(palabras(t)));
  return distintivas(ingredientes).map((validas) => pasos.findIndex((paso) => validas.some((p) => paso.has(p))));
}

/** ¿Algún texto habla de «la mitad del aceite» o «el resto de la mostaza»? */
function porPartes(validas: string[], textos: string[]): boolean {
  return textos.some((t) => {
    const lista = palabras(t);
    return lista.some((p, i) => PARTE.has(p) && lista.slice(i + 1, i + 4).some((q) => validas.includes(q)));
  });
}

/** Ingredientes de cada paso del plan, en el mismo orden que `plan.pasos`. */
export function ingredientesPorPaso(plan: PlanCocina): IngredientePaso[][] {
  const vacio: IngredientePaso[][] = plan.pasos.map(() => []);
  const receta = plan.tipo === 'receta' ? buscarReceta(plan.slug) : undefined;
  if (!receta) return vacio;
  const textos = plan.pasos.map((p) => (p.tipo === 'preparacion' || p.tipo === 'final' ? p.texto : ''));
  const ultimoFinal = plan.pasos.findLastIndex((p) => p.tipo === 'final');
  const primeros = primerPaso(receta.ingredientes, textos);
  const validas = distintivas(receta.ingredientes);
  const factor = plan.raciones / receta.raciones.base;
  receta.ingredientes.forEach((ing, i) => {
    const aMano = A_MANO[receta.slug]?.[ing.nombre];
    const paso = aMano === undefined ? primeros[i] : aMano === 'final' ? ultimoFinal : aMano;
    if (paso < 0) return;
    const { cantidad, nombre, equivalencia } = cantidadVisible(ing, factor);
    const enTotal = cantidad !== '' && porPartes(validas[i], textos);
    vacio[paso].push({
      cantidad,
      nombre,
      detalle: [equivalencia, enTotal ? 'en total' : null].filter(Boolean).join(' · '),
    });
  });
  return vacio;
}
