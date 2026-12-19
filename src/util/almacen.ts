// Almacenamiento local versionado. Cada clave tiene un valor por defecto y una
// función que sanea lo leído: si falta, está dañado o tiene otra forma, se
// recupera el valor por defecto sin romper la app.

import { useSyncExternalStore } from 'react';
import type { Sesion } from '../cocina/sesion.ts';
import { sanearSesion } from '../cocina/sesion.ts';

export const VERSION_ALMACEN = 1;
const PREFIJO = `alpunto.v${VERSION_ALMACEN}.`;

export interface Definicion<T> {
  clave: string;
  porDefecto: T;
  sanear: (valor: unknown) => T;
}

const cache = new Map<string, unknown>();
const oyentes = new Set<() => void>();

function almacen(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function leer<T>(def: Definicion<T>): T {
  if (cache.has(def.clave)) return cache.get(def.clave) as T;
  let valor = def.porDefecto;
  try {
    const crudo = almacen()?.getItem(PREFIJO + def.clave);
    if (crudo !== null && crudo !== undefined) valor = def.sanear(JSON.parse(crudo));
  } catch {
    valor = def.porDefecto;
  }
  cache.set(def.clave, valor);
  return valor;
}

export function escribir<T>(def: Definicion<T>, valor: T): void {
  cache.set(def.clave, valor);
  try {
    almacen()?.setItem(PREFIJO + def.clave, JSON.stringify(valor));
  } catch {
    // Sin espacio o en modo privado: el valor sigue en memoria durante la sesión.
  }
  for (const oyente of oyentes) oyente();
}

export function actualizar<T>(def: Definicion<T>, cambio: (anterior: T) => T): void {
  escribir(def, cambio(leer(def)));
}

function suscribir(oyente: () => void): () => void {
  oyentes.add(oyente);
  return () => oyentes.delete(oyente);
}

// Otra pestaña ha cambiado algo: se descarta la copia en memoria.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (evento) => {
    if (evento.key === null || evento.key.startsWith(PREFIJO)) {
      if (evento.key === null) cache.clear();
      else cache.delete(evento.key.slice(PREFIJO.length));
      for (const oyente of oyentes) oyente();
    }
  });
}

export function useAlmacen<T>(def: Definicion<T>): [T, (valor: T | ((anterior: T) => T)) => void] {
  const valor = useSyncExternalStore(
    suscribir,
    () => leer(def),
    () => def.porDefecto,
  );
  const fijar = (nuevo: T | ((anterior: T) => T)) => {
    if (typeof nuevo === 'function') actualizar(def, nuevo as (anterior: T) => T);
    else escribir(def, nuevo);
  };
  return [valor, fijar];
}

/** Solo para pruebas. */
export function vaciarCache(): void {
  cache.clear();
}

// --- Saneadores -------------------------------------------------------------

const esObjeto = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const CLAVE_FICHA = /^(receta|menu):[a-z0-9-]+$/;

export function sanearFavoritos(valor: unknown): string[] {
  if (!Array.isArray(valor)) return [];
  return [...new Set(valor.filter((v): v is string => typeof v === 'string' && CLAVE_FICHA.test(v)))];
}

export function sanearMarcados(valor: unknown): Record<string, number[]> {
  if (!esObjeto(valor)) return {};
  const limpio: Record<string, number[]> = {};
  for (const [clave, lista] of Object.entries(valor)) {
    if (!CLAVE_FICHA.test(clave) || !Array.isArray(lista)) continue;
    const indices = [...new Set(lista.filter((n): n is number => Number.isInteger(n) && n >= 0 && n < 200))];
    if (indices.length > 0) limpio[clave] = indices.sort((a, b) => a - b);
  }
  return limpio;
}

export function sanearRaciones(valor: unknown): Record<string, number> {
  if (!esObjeto(valor)) return {};
  const limpio: Record<string, number> = {};
  for (const [clave, n] of Object.entries(valor)) {
    if (CLAVE_FICHA.test(clave) && typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 48) {
      limpio[clave] = n;
    }
  }
  return limpio;
}

export interface Preferencias {
  sonido: boolean;
  pantallaEncendida: boolean;
}

export function sanearPreferencias(valor: unknown): Preferencias {
  const v = esObjeto(valor) ? valor : {};
  return { sonido: v.sonido === true, pantallaEncendida: v.pantallaEncendida === true };
}

// --- Claves -----------------------------------------------------------------

export const FAVORITOS: Definicion<string[]> = { clave: 'favoritos', porDefecto: [], sanear: sanearFavoritos };

export const MARCADOS: Definicion<Record<string, number[]>> = {
  clave: 'ingredientes-marcados',
  porDefecto: {},
  sanear: sanearMarcados,
};

export const RACIONES: Definicion<Record<string, number>> = {
  clave: 'raciones',
  porDefecto: {},
  sanear: sanearRaciones,
};

export const SESION: Definicion<Sesion | null> = { clave: 'cocina', porDefecto: null, sanear: sanearSesion };

export const PREFERENCIAS: Definicion<Preferencias> = {
  clave: 'preferencias',
  porDefecto: { sonido: false, pantallaEncendida: false },
  sanear: sanearPreferencias,
};

/** Si el service worker ya avisó de que la app está lista sin conexión. */
export const SIN_CONEXION: Definicion<boolean> = {
  clave: 'lista-sin-conexion',
  porDefecto: false,
  sanear: (v) => v === true,
};
