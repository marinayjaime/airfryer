// Sesión del modo cocina: pasos generados a partir del catálogo y estado
// persistente (paso actual y relojes).

import {
  buscarCriterio,
  buscarMenu,
  buscarReceta,
  funcionDe,
  perfil,
} from '../catalogo/datos.ts';
import { calcularReparto } from '../catalogo/escalar.ts';
import type { Aviso, FuncionId, Menu, Receta } from '../catalogo/tipos.ts';
import { planificarSmartFinish } from './plan.ts';
import type { Reloj } from './reloj.ts';
import { crearReloj, esReloj, sincronizar } from './reloj.ts';

export type ModoPanel = 'una-zona' | 'match-cook' | 'smart-finish';

export interface AjusteZona {
  zona: 1 | 2;
  /** Los mismos ajustes valen para las dos zonas (Match Cook). */
  ambas: boolean;
  plato: string;
  funcionId: FuncionId;
  panel: string;
  castellano: string;
  temperaturaC: number;
  tempFija: boolean;
  minutos: number;
  /** Minutos en HOLD antes de arrancar (Smart Finish). */
  esperaMin: number;
  revisarDesdeMin?: number;
  avisos: Aviso[];
}

export interface CriterioVisible {
  plato: string;
  nombre: string;
  texto: string;
  senal: string;
  termometro: boolean;
  fabricante: boolean;
  reposoMin: number | null;
  fuente: string | null;
}

export type Paso =
  | { tipo: 'preparacion'; texto: string }
  | {
      tipo: 'panel';
      relojId: string;
      modo: ModoPanel;
      zonas: AjusteZona[];
      instrucciones: string[];
      nota?: string;
    }
  | {
      tipo: 'coccion';
      relojId: string;
      modo: ModoPanel;
      zonas: AjusteZona[];
      totalMin: number;
      criterios: CriterioVisible[];
      /** Es la última cocción: al terminar toca la comprobación final. */
      ultima: boolean;
      nota?: string;
    }
  | { tipo: 'final'; texto: string }
  | { tipo: 'fin' };

export interface PlanCocina {
  tipo: 'receta' | 'menu';
  slug: string;
  titulo: string;
  raciones: number;
  pasos: Paso[];
  /** Relojes nuevos, uno por paso de cocción. */
  relojes: Record<string, Reloj>;
}

function ajusteTexto(a: AjusteZona): string {
  const temp = a.tempFija
    ? `la temperatura es fija, ${a.temperaturaC} °C`
    : `pulsa Temp y ajusta ${a.temperaturaC} °C`;
  return `gira el selector hasta ${a.panel}, ${temp}, pulsa Time y ajusta ${a.minutos} min`;
}

export function instruccionesPanel(modo: ModoPanel, zonas: AjusteZona[], primeraFase = true): string[] {
  const [a, b] = zonas;
  if (modo === 'una-zona') {
    return [
      primeraFase
        ? 'Coloca el recipiente en la zona 1 hasta oír el clic.'
        : 'Vuelve a colocar el recipiente en la zona 1.',
      `Gira el selector hasta ${a.panel} (${a.castellano}).`,
      a.tempFija
        ? `La temperatura es fija: ${a.temperaturaC} °C. No hay que ajustarla.`
        : `Pulsa Temp y gira el selector hasta ${a.temperaturaC} °C.`,
      `Pulsa Time y gira el selector hasta ${a.minutos} min.`,
      'Pulsa el selector para empezar.',
    ];
  }
  if (modo === 'match-cook') {
    return [
      'Coloca los dos recipientes hasta oír el clic.',
      `Zona 1: ${ajusteTexto(a)}.`,
      'Pulsa Match Cook para copiar los ajustes en la zona 2.',
      'Pulsa el selector para empezar en las dos zonas.',
    ];
  }
  const plan = planificarSmartFinish(zonas.map((z) => ({ zona: z.zona, minutos: z.minutos })));
  const espera = plan.zonas.find((z) => z.esperaMin > 0);
  return [
    'Coloca los dos recipientes hasta oír el clic.',
    `Zona ${a.zona} · ${a.plato}: ${ajusteTexto(a)}.`,
    `Pulsa el botón de la zona ${b.zona} · ${b.plato}: ${ajusteTexto(b)}.`,
    'Pulsa Smart Finish y después el selector para empezar.',
    plan.empate || !espera
      ? 'Las dos zonas duran lo mismo y empiezan a la vez.'
      : `Empieza la zona ${plan.primera}. La zona ${espera.zona} muestra HOLD y arranca sola a los ${espera.esperaMin} min.`,
  ];
}

function criterioVisible(receta: Receta, plato: string): CriterioVisible {
  const c = buscarCriterio(receta.criterio.tipo);
  return {
    plato,
    nombre: c?.nombre ?? 'Punto de cocción',
    texto: c?.texto ?? '',
    senal: receta.criterio.senal,
    termometro: c?.termometro ?? false,
    fabricante: receta.criterio.fabricante === true,
    reposoMin: c?.reposoMin ?? null,
    fuente: c?.fuente ?? null,
  };
}

const NOTA_PANEL = 'Cuando la freidora empiece a contar, pasa al paso siguiente y toca «Iniciar».';

export function planDeReceta(receta: Receta, raciones: number): PlanCocina {
  const reparto = calcularReparto(perfil, receta, raciones);
  const modo: ModoPanel = reparto.zonasPorTanda === 2 ? 'match-cook' : 'una-zona';
  const pasos: Paso[] = receta.preparacion.map((texto) => ({ tipo: 'preparacion', texto }));
  const relojes: Record<string, Reloj> = {};

  receta.coccion.fases.forEach((fase, i) => {
    const funcion = funcionDe(fase.funcion);
    const relojId = `fase-${i + 1}`;
    const ajuste: AjusteZona = {
      zona: 1,
      ambas: modo === 'match-cook',
      plato: fase.nombre ?? receta.titulo,
      funcionId: fase.funcion,
      panel: funcion.panel,
      castellano: funcion.castellano,
      temperaturaC: fase.temperaturaC,
      tempFija: funcion.tempFijaC !== null,
      minutos: fase.minutos,
      esperaMin: 0,
      revisarDesdeMin: fase.revisarDesdeMin,
      avisos: fase.avisos,
    };
    const ultima = i === receta.coccion.fases.length - 1;
    pasos.push({
      tipo: 'panel',
      relojId,
      modo,
      zonas: [ajuste],
      instrucciones: instruccionesPanel(modo, [ajuste], i === 0),
      nota: NOTA_PANEL,
    });
    pasos.push({
      tipo: 'coccion',
      relojId,
      modo,
      zonas: [ajuste],
      totalMin: fase.minutos,
      criterios: ultima ? [criterioVisible(receta, receta.titulo)] : [],
      ultima,
      nota:
        reparto.tandas > 1
          ? `Son ${reparto.tandas} tandas. Al acabar cada una, toca «Reiniciar» y repite con la siguiente.`
          : fase.nota,
    });
    relojes[relojId] = crearReloj([
      {
        zona: 1,
        nombre: modo === 'match-cook' ? 'Zonas 1 y 2' : 'Zona 1',
        esperaMin: 0,
        minutos: fase.minutos,
        avisos: fase.avisos,
      },
    ]);
  });

  for (const texto of receta.final) pasos.push({ tipo: 'final', texto });
  pasos.push({ tipo: 'fin' });
  return { tipo: 'receta', slug: receta.slug, titulo: receta.titulo, raciones, pasos, relojes };
}

export function ajustesDeMenu(menu: Menu): AjusteZona[] {
  const plan = planificarSmartFinish(menu.zonas.map((z) => ({ zona: z.zona, minutos: z.minutos })));
  return [...menu.zonas]
    .sort((x, y) => x.zona - y.zona)
    .map((z) => {
      const funcion = funcionDe(z.funcion);
      return {
        zona: z.zona,
        ambas: false,
        plato: z.plato,
        funcionId: z.funcion,
        panel: funcion.panel,
        castellano: funcion.castellano,
        temperaturaC: z.temperaturaC,
        tempFija: funcion.tempFijaC !== null,
        minutos: z.minutos,
        esperaMin: plan.zonas.find((p) => p.zona === z.zona)?.esperaMin ?? 0,
        avisos: z.avisos,
      };
    });
}

export function planDeMenu(menu: Menu): PlanCocina {
  const zonas = ajustesDeMenu(menu);
  const modo: ModoPanel = menu.estrategia === 'match-cook' ? 'match-cook' : 'smart-finish';
  const pasos: Paso[] = menu.preparacion.map((texto) => ({ tipo: 'preparacion', texto }));
  const criterios = [...menu.zonas]
    .sort((x, y) => x.zona - y.zona)
    .flatMap((z) => {
      const receta = buscarReceta(z.receta);
      return receta ? [criterioVisible(receta, `Zona ${z.zona} · ${z.plato}`)] : [];
    });

  pasos.push({
    tipo: 'panel',
    relojId: 'menu',
    modo,
    zonas,
    instrucciones: instruccionesPanel(modo, zonas),
    nota: NOTA_PANEL,
  });
  pasos.push({
    tipo: 'coccion',
    relojId: 'menu',
    modo,
    zonas,
    totalMin: Math.max(...zonas.map((z) => z.minutos)),
    criterios,
    ultima: true,
  });
  for (const texto of menu.final) pasos.push({ tipo: 'final', texto });
  pasos.push({ tipo: 'fin' });

  const reloj = crearReloj(
    zonas.map((z) => ({
      zona: z.zona,
      nombre: `Zona ${z.zona} · ${z.plato}`,
      esperaMin: z.esperaMin,
      minutos: z.minutos,
      avisos: z.avisos,
    })),
  );
  return { tipo: 'menu', slug: menu.slug, titulo: menu.titulo, raciones: menu.raciones, pasos, relojes: { menu: reloj } };
}

/** Reconstruye los pasos de una sesión guardada. Devuelve null si la ficha ya no existe. */
export function planDeSesion(sesion: Pick<Sesion, 'tipo' | 'slug' | 'raciones'>): PlanCocina | null {
  if (sesion.tipo === 'receta') {
    const receta = buscarReceta(sesion.slug);
    return receta ? planDeReceta(receta, sesion.raciones) : null;
  }
  const menu = buscarMenu(sesion.slug);
  return menu ? planDeMenu(menu) : null;
}

// --- Estado persistente -----------------------------------------------------

export const VERSION_SESION = 1;

export interface Sesion {
  v: number;
  id: string;
  tipo: 'receta' | 'menu';
  slug: string;
  titulo: string;
  raciones: number;
  /** Índice del paso que se está viendo. */
  paso: number;
  relojes: Record<string, Reloj>;
  creadaEn: number;
  actualizadaEn: number;
}

export function crearSesion(plan: PlanCocina, ahora: number): Sesion {
  return {
    v: VERSION_SESION,
    id: `${plan.tipo}-${plan.slug}-${ahora.toString(36)}`,
    tipo: plan.tipo,
    slug: plan.slug,
    titulo: plan.titulo,
    raciones: plan.raciones,
    paso: 0,
    relojes: plan.relojes,
    creadaEn: ahora,
    actualizadaEn: ahora,
  };
}

/** Valida la forma de una sesión leída del almacenamiento. Si algo no encaja, se descarta. */
export function sanearSesion(valor: unknown): Sesion | null {
  if (typeof valor !== 'object' || valor === null) return null;
  const s = valor as Record<string, unknown>;
  if (s.v !== VERSION_SESION) return null;
  if (s.tipo !== 'receta' && s.tipo !== 'menu') return null;
  if (typeof s.id !== 'string' || typeof s.slug !== 'string' || typeof s.titulo !== 'string') return null;
  if (!/^[a-z0-9-]+$/.test(s.slug)) return null;
  const enteros = [s.raciones, s.paso, s.creadaEn, s.actualizadaEn];
  if (!enteros.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0)) return null;
  if (!Number.isInteger(s.paso) || !Number.isInteger(s.raciones) || (s.raciones as number) < 1) return null;
  if (typeof s.relojes !== 'object' || s.relojes === null || Array.isArray(s.relojes)) return null;
  for (const reloj of Object.values(s.relojes as Record<string, unknown>)) {
    if (!esReloj(reloj)) return null;
  }
  return valor as Sesion;
}

const CADUCIDAD_MS = 4 * 60 * 60 * 1000;

/** Una sesión guardada sigue siendo utilizable si su ficha existe y los relojes coinciden con los pasos. */
export function sesionVigente(
  sesion: Sesion | null,
  ahora: number = Date.now(),
): { sesion: Sesion; plan: PlanCocina } | null {
  if (!sesion) return null;
  // Una sesión sin reloj en marcha que nadie toca desde hace horas es de otra comida.
  const enMarcha = Object.values(sesion.relojes).some((r) => sincronizar(r, ahora).estado === 'en-marcha');
  if (!enMarcha && ahora - sesion.actualizadaEn > CADUCIDAD_MS) return null;
  const plan = planDeSesion(sesion);
  if (!plan) return null;
  const ids = Object.keys(plan.relojes);
  if (ids.some((id) => !sesion.relojes[id])) return null;
  if (ids.some((id) => sesion.relojes[id].zonas.length !== plan.relojes[id].zonas.length)) return null;
  const paso = Math.min(sesion.paso, plan.pasos.length - 1);
  return { sesion: paso === sesion.paso ? sesion : { ...sesion, paso }, plan };
}

/** ¿Hay algún reloj en marcha o en pausa? Se usa para no aplicar una actualización a media cocción. */
export function cocinando(sesion: Sesion | null): boolean {
  if (!sesion) return false;
  return Object.values(sesion.relojes).some((r) => r.estado === 'en-marcha' || r.estado === 'pausado');
}
