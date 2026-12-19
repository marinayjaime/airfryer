// Ajuste de cantidades por raciones y reparto por zonas.
// Los tiempos y las temperaturas nunca se multiplican.

import type { Ingrediente, PerfilFreidora, Receta } from './tipos.ts';
import { admiteMatchCook, buscarFuncion } from './validar.ts';

const FRACCIONES: [number, string][] = [
  [0.25, '¼'],
  [0.5, '½'],
  [0.75, '¾'],
];

function conFraccion(valor: number): string {
  const entero = Math.floor(valor + 1e-9);
  const resto = valor - entero;
  const fraccion = FRACCIONES.find(([f]) => Math.abs(resto - f) < 0.01);
  if (fraccion) return entero > 0 ? `${entero} ${fraccion[1]}` : fraccion[1];
  return String(Math.round(valor * 10) / 10).replace('.', ',');
}

function redondear(valor: number, unidad: 'g' | 'ml' | 'ud'): number {
  if (unidad === 'ud') return Math.max(0.25, Math.round(valor * 4) / 4);
  if (unidad === 'g') {
    if (valor >= 100) return Math.round(valor / 10) * 10;
    if (valor >= 20) return Math.round(valor / 5) * 5;
    return Math.max(1, Math.round(valor));
  }
  // ml
  if (valor >= 100) return Math.round(valor / 10) * 10;
  if (valor >= 15) return Math.round(valor / 5) * 5;
  return Math.max(1.25, Math.round(valor / 1.25) * 1.25);
}

/** Equivalencia en cucharas para volúmenes pequeños. */
function cucharas(ml: number): string | null {
  if (ml > 60) return null;
  if (ml >= 15 && Math.abs(ml / 15 - Math.round(ml / 7.5) / 2) < 0.01) {
    const n = ml / 15;
    return `${conFraccion(n)} ${n > 1 ? 'cucharadas' : 'cucharada'}`;
  }
  if (ml < 15) {
    const n = ml / 5;
    if (Math.abs(n * 4 - Math.round(n * 4)) < 0.01) return `${conFraccion(n)} ${n > 1 ? 'cucharaditas' : 'cucharadita'}`;
    return null;
  }
  // 20, 25, 35 ml…: cucharadas enteras y el resto en cucharaditas.
  const enteras = Math.floor(ml / 15);
  const resto = (ml - enteras * 15) / 5;
  if (Number.isInteger(resto) && resto > 0) {
    return `${enteras} ${enteras > 1 ? 'cucharadas' : 'cucharada'} y ${resto} ${resto > 1 ? 'cucharaditas' : 'cucharadita'}`;
  }
  return null;
}

export interface CantidadVisible {
  /** «300 g», «2», «15 ml» o cadena vacía si no hay cantidad. */
  cantidad: string;
  /** Nombre que acompaña a la cantidad: «pechugas de pollo», «Zumo de limón». */
  nombre: string;
  /** «1 cucharada» para volúmenes pequeños. */
  equivalencia: string | null;
}

/** «Zumo de limón» → «de zumo de limón», para leerlo tras la cantidad. */
const trasCantidad = (nombre: string) => `de ${nombre.charAt(0).toLowerCase()}${nombre.slice(1)}`;

export function cantidadVisible(ing: Ingrediente, factor: number): CantidadVisible {
  if (ing.cantidad === null || ing.unidad === null) return { cantidad: '', nombre: ing.nombre, equivalencia: null };
  const valor = ing.escalable ? redondear(ing.cantidad * factor, ing.unidad) : ing.cantidad;
  if (ing.unidad === 'ud') {
    // Contados por unidades: «1 diente de ajo», «2 dientes de ajo».
    const forma = ing.formas ? ing.formas[valor > 1 ? 1 : 0] : ing.nombre;
    return { cantidad: conFraccion(valor), nombre: forma.charAt(0).toLowerCase() + forma.slice(1), equivalencia: null };
  }
  if (ing.unidad === 'ml') {
    return { cantidad: `${conFraccion(valor)} ml`, nombre: trasCantidad(ing.nombre), equivalencia: cucharas(valor) };
  }
  // A partir de un kilo se lee mejor en kilos: «1,4 kg».
  const peso = valor >= 1000 ? `${(valor / 1000).toLocaleString('es-ES', { maximumFractionDigits: 2 })} kg` : `${conFraccion(valor)} g`;
  return { cantidad: peso, nombre: trasCantidad(ing.nombre), equivalencia: null };
}

export type TipoReparto = 'una-zona' | 'match-cook' | 'tandas';

export interface Reparto {
  tipo: TipoReparto;
  /** Número de tandas (1 si cabe de una vez). */
  tandas: number;
  /** Zonas que se usan en cada tanda. */
  zonasPorTanda: 1 | 2;
  mensaje: string;
}

/**
 * Decide cómo cocinar `raciones` de una receta: en un recipiente, repartida
 * en los dos con Match Cook o en varias tandas. Max Crisp y las recetas con
 * varias fases no se reparten con Match Cook.
 */
export function calcularReparto(perfil: PerfilFreidora, receta: Receta, raciones: number): Reparto {
  const porZona = receta.raciones.maxPorZona;
  const unidad = receta.raciones.unidad ?? 'raciones';
  if (raciones <= porZona) {
    return { tipo: 'una-zona', tandas: 1, zonasPorTanda: 1, mensaje: 'Cabe en un solo recipiente.' };
  }
  const dosZonas = admiteMatchCook(perfil, receta);
  if (dosZonas && raciones <= porZona * 2) {
    return {
      tipo: 'match-cook',
      tandas: 1,
      zonasPorTanda: 2,
      // La nota de la ficha suele explicarlo ya; solo se antepone la instrucción si no la trae.
      mensaje: /Match Cook/.test(receta.raciones.reparto)
        ? receta.raciones.reparto
        : `Reparte entre los dos recipientes y usa Match Cook con los mismos ajustes. ${receta.raciones.reparto}`,
    };
  }
  const capacidadTanda = dosZonas ? porZona * 2 : porZona;
  const tandas = Math.ceil(raciones / capacidadTanda);
  const funcion = buscarFuncion(perfil, receta.coccion.fases[0].funcion);
  const motivo =
    !dosZonas && funcion && funcion.zonasALaVez < 2
      ? `${funcion.panel} solo funciona en una zona a la vez y no admite Match Cook. `
      : !dosZonas
        ? 'Esta receta cambia de ajustes a media cocción, así que se cocina en un recipiente. '
        : '';
  return {
    tipo: 'tandas',
    tandas,
    zonasPorTanda: dosZonas ? 2 : 1,
    mensaje: `${motivo}Para ${raciones} ${unidad} haz ${tandas} tandas${dosZonas ? ' usando los dos recipientes con Match Cook' : ' seguidas en un recipiente'}, sin cambiar tiempo ni temperatura. ${receta.raciones.reparto}`,
  };
}
