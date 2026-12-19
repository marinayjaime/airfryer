// Recordatorio de cocción. Funciones puras sobre un estado serializable.
//
// La fuente de verdad son marcas de tiempo persistidas y un estado explícito,
// no un contador de intervalos: al volver del bloqueo de pantalla, de otra
// pestaña o de una recarga, el tiempo se recalcula a partir de `reanudadoEn`.
//
// El reloj mide el «tiempo del plan»: empieza cuando arranca la primera zona.
// Cada zona tiene una espera (HOLD de Smart Finish) y una duración de cocción,
// y sus avisos se cuentan desde que esa zona empieza a cocinar.

import type { AccionAviso } from '../catalogo/tipos.ts';

export type EstadoReloj = 'sin-iniciar' | 'en-marcha' | 'pausado' | 'terminado';
export type FaseZona = 'sin-iniciar' | 'en-espera' | 'cocinando' | 'terminada';

export const MINUTO = 60_000;

export interface AvisoReloj {
  id: string;
  zona: 1 | 2;
  /** Minutos desde que la zona empieza a cocinar. */
  minuto: number;
  accion: AccionAviso;
  texto: string;
}

export interface ZonaReloj {
  zona: 1 | 2;
  nombre: string;
  /** Tiempo en HOLD antes de empezar a cocinar. */
  esperaMs: number;
  duracionMs: number;
  /** Duración original, para poder reiniciar. */
  duracionBaseMs: number;
  avisos: AvisoReloj[];
}

export interface Reloj {
  estado: EstadoReloj;
  /** Tiempo del plan transcurrido hasta la última pausa. */
  acumuladoMs: number;
  /** Marca de tiempo (ms desde época) de la última vez que se puso en marcha. */
  reanudadoEn: number | null;
  zonas: ZonaReloj[];
  /** Avisos que ya se han atendido. */
  atendidos: string[];
  /** Smart Finish: la zona más corta espera en HOLD para que las dos acaben a la vez. */
  acabanJuntas?: boolean;
}

export interface ZonaNueva {
  zona: 1 | 2;
  nombre: string;
  esperaMin: number;
  minutos: number;
  avisos: { minuto: number; accion: AccionAviso; texto: string }[];
}

export function crearReloj(zonas: ZonaNueva[]): Reloj {
  return {
    estado: 'sin-iniciar',
    acumuladoMs: 0,
    reanudadoEn: null,
    atendidos: [],
    acabanJuntas: zonas.some((z) => z.esperaMin > 0),
    zonas: zonas.map((z) => ({
      zona: z.zona,
      nombre: z.nombre,
      esperaMs: z.esperaMin * MINUTO,
      duracionMs: z.minutos * MINUTO,
      duracionBaseMs: z.minutos * MINUTO,
      avisos: z.avisos.map((a) => ({ ...a, zona: z.zona, id: `z${z.zona}-m${a.minuto}` })),
    })),
  };
}

/** Con Smart Finish, cada zona espera lo que le falta para acabar con la más larga. */
function repartirEsperas(reloj: Reloj, zonas: ZonaReloj[]): ZonaReloj[] {
  const juntas = reloj.acabanJuntas ?? reloj.zonas.some((z) => z.esperaMs > 0);
  if (!juntas) return zonas;
  const larga = Math.max(...zonas.map((z) => z.duracionMs));
  return zonas.map((z) => ({ ...z, esperaMs: larga - z.duracionMs }));
}

/** Momento del plan en el que termina la última zona. */
export function finPlanMs(reloj: Reloj): number {
  return Math.max(...reloj.zonas.map((z) => z.esperaMs + z.duracionMs));
}

/** Tiempo del plan transcurrido, acotado al final. */
export function transcurridoMs(reloj: Reloj, ahora: number): number {
  const enMarcha =
    reloj.estado === 'en-marcha' && reloj.reanudadoEn !== null ? Math.max(0, ahora - reloj.reanudadoEn) : 0;
  return Math.min(finPlanMs(reloj), Math.max(0, reloj.acumuladoMs + enMarcha));
}

/** Pasa a «terminado» si el tiempo ya se ha cumplido. Llamar al volver a primer plano y en cada refresco. */
export function sincronizar(reloj: Reloj, ahora: number): Reloj {
  if (reloj.estado !== 'en-marcha') return reloj;
  const fin = finPlanMs(reloj);
  if (transcurridoMs(reloj, ahora) < fin) return reloj;
  return { ...reloj, estado: 'terminado', acumuladoMs: fin, reanudadoEn: null };
}

export function iniciar(reloj: Reloj, ahora: number): Reloj {
  if (reloj.estado !== 'sin-iniciar') return reloj;
  return { ...reloj, estado: 'en-marcha', acumuladoMs: 0, reanudadoEn: ahora };
}

export function pausar(reloj: Reloj, ahora: number): Reloj {
  const actual = sincronizar(reloj, ahora);
  if (actual.estado !== 'en-marcha') return actual;
  return { ...actual, estado: 'pausado', acumuladoMs: transcurridoMs(actual, ahora), reanudadoEn: null };
}

export function reanudar(reloj: Reloj, ahora: number): Reloj {
  if (reloj.estado !== 'pausado') return reloj;
  return { ...reloj, estado: 'en-marcha', reanudadoEn: ahora };
}

/** Vuelve al principio con las duraciones originales. */
export function reiniciar(reloj: Reloj): Reloj {
  return {
    ...reloj,
    estado: 'sin-iniciar',
    acumuladoMs: 0,
    reanudadoEn: null,
    atendidos: [],
    zonas: repartirEsperas(
      reloj,
      reloj.zonas.map((z) => ({ ...z, duracionMs: z.duracionBaseMs })),
    ),
  };
}

/**
 * Suma o resta tiempo de cocción a una zona para que el recordatorio vuelva a
 * coincidir con la pantalla de la freidora. Nunca deja la zona por debajo de
 * lo ya transcurrido. Añadir tiempo a un reloj terminado lo vuelve a poner en marcha.
 */
export function ajustarZona(reloj: Reloj, zona: 1 | 2, deltaMs: number, ahora: number): Reloj {
  const actual = sincronizar(reloj, ahora);
  const t = transcurridoMs(actual, ahora);
  const zonas = actual.zonas.map((z) => {
    if (z.zona !== zona) return z;
    const yaCocinado = Math.max(0, t - z.esperaMs);
    const minimo = actual.estado === 'sin-iniciar' ? MINUTO : yaCocinado;
    return { ...z, duracionMs: Math.max(minimo, z.duracionMs + deltaMs) };
  });
  // Antes de empezar, la freidora recalcula el HOLD con los minutos nuevos; en marcha ya no.
  let siguiente: Reloj = { ...actual, zonas: actual.estado === 'sin-iniciar' ? repartirEsperas(actual, zonas) : zonas };
  if (actual.estado === 'terminado' && finPlanMs(siguiente) > t) {
    siguiente = { ...siguiente, estado: 'en-marcha', acumuladoMs: t, reanudadoEn: ahora };
  }
  return sincronizar(siguiente, ahora);
}

export interface EstadoZona {
  fase: FaseZona;
  /** Tiempo de HOLD que queda antes de que la zona empiece. */
  esperaRestanteMs: number;
  /** Tiempo de cocción que queda. */
  restanteMs: number;
  /** Tiempo que la zona lleva cocinando. */
  cocinadoMs: number;
}

export function estadoZona(reloj: Reloj, zona: ZonaReloj, ahora: number): EstadoZona {
  if (reloj.estado === 'sin-iniciar') {
    return { fase: 'sin-iniciar', esperaRestanteMs: zona.esperaMs, restanteMs: zona.duracionMs, cocinadoMs: 0 };
  }
  const t = transcurridoMs(reloj, ahora);
  if (t < zona.esperaMs) {
    return { fase: 'en-espera', esperaRestanteMs: zona.esperaMs - t, restanteMs: zona.duracionMs, cocinadoMs: 0 };
  }
  const cocinado = Math.min(zona.duracionMs, t - zona.esperaMs);
  const restante = zona.duracionMs - cocinado;
  return {
    fase: restante <= 0 ? 'terminada' : 'cocinando',
    esperaRestanteMs: 0,
    restanteMs: Math.max(0, restante),
    cocinadoMs: cocinado,
  };
}

function momentoAviso(zona: ZonaReloj, aviso: AvisoReloj): number {
  return zona.esperaMs + aviso.minuto * MINUTO;
}

/** Avisos cuyo momento ya ha pasado y siguen sin atender, del más antiguo al más reciente. */
export function avisosPendientes(reloj: Reloj, ahora: number): AvisoReloj[] {
  if (reloj.estado === 'sin-iniciar') return [];
  const t = transcurridoMs(reloj, ahora);
  const vencidos: { aviso: AvisoReloj; momento: number }[] = [];
  for (const zona of reloj.zonas) {
    for (const aviso of zona.avisos) {
      if (aviso.minuto * MINUTO >= zona.duracionMs) continue; // la zona se acortó
      const momento = momentoAviso(zona, aviso);
      if (momento <= t && !reloj.atendidos.includes(aviso.id)) vencidos.push({ aviso, momento });
    }
  }
  return vencidos.sort((a, b) => a.momento - b.momento).map((v) => v.aviso);
}

/** Próximo aviso de una zona y cuánto falta. */
export function proximoAviso(
  reloj: Reloj,
  zona: ZonaReloj,
  ahora: number,
): { aviso: AvisoReloj; faltanMs: number } | null {
  const t = reloj.estado === 'sin-iniciar' ? 0 : transcurridoMs(reloj, ahora);
  for (const aviso of zona.avisos) {
    if (aviso.minuto * MINUTO >= zona.duracionMs) continue;
    const momento = momentoAviso(zona, aviso);
    if (momento > t) return { aviso, faltanMs: momento - t };
  }
  return null;
}

export function atenderAviso(reloj: Reloj, id: string): Reloj {
  if (reloj.atendidos.includes(id)) return reloj;
  return { ...reloj, atendidos: [...reloj.atendidos, id] };
}

/** Hora prevista de fin si el reloj está en marcha. */
export function finPrevisto(reloj: Reloj, ahora: number): number | null {
  if (reloj.estado !== 'en-marcha') return null;
  return ahora + (finPlanMs(reloj) - transcurridoMs(reloj, ahora));
}

/** «18:00», «1:05:00». Redondea hacia arriba para no mostrar 00:00 antes de tiempo. */
export function formatearTiempo(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const dos = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${dos(m)}:${dos(s)}` : `${dos(m)}:${dos(s)}`;
}

/** Comprueba que un valor leído del almacenamiento tiene forma de reloj. */
export function esReloj(valor: unknown): valor is Reloj {
  if (typeof valor !== 'object' || valor === null) return false;
  const r = valor as Record<string, unknown>;
  const estados: unknown[] = ['sin-iniciar', 'en-marcha', 'pausado', 'terminado'];
  if (!estados.includes(r.estado)) return false;
  if (typeof r.acumuladoMs !== 'number' || !Number.isFinite(r.acumuladoMs) || r.acumuladoMs < 0) return false;
  if (r.reanudadoEn !== null && (typeof r.reanudadoEn !== 'number' || !Number.isFinite(r.reanudadoEn))) return false;
  if (r.estado === 'en-marcha' && r.reanudadoEn === null) return false;
  if (!Array.isArray(r.atendidos) || r.atendidos.some((a) => typeof a !== 'string')) return false;
  if (!Array.isArray(r.zonas) || r.zonas.length < 1 || r.zonas.length > 2) return false;
  return r.zonas.every((z: unknown) => {
    if (typeof z !== 'object' || z === null) return false;
    const zona = z as Record<string, unknown>;
    const numeros = [zona.esperaMs, zona.duracionMs, zona.duracionBaseMs];
    return (
      (zona.zona === 1 || zona.zona === 2) &&
      typeof zona.nombre === 'string' &&
      numeros.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0) &&
      (zona.duracionMs as number) > 0 &&
      Array.isArray(zona.avisos) &&
      zona.avisos.every(
        (a: unknown) =>
          typeof a === 'object' &&
          a !== null &&
          typeof (a as AvisoReloj).id === 'string' &&
          typeof (a as AvisoReloj).minuto === 'number' &&
          typeof (a as AvisoReloj).texto === 'string',
      )
    );
  });
}
