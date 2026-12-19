import { describe, expect, it } from 'vitest';
import {
  MINUTO,
  ajustarZona,
  atenderAviso,
  avisosPendientes,
  crearReloj,
  esReloj,
  estadoZona,
  finPlanMs,
  finPrevisto,
  formatearTiempo,
  iniciar,
  pausar,
  proximoAviso,
  reanudar,
  reiniciar,
  sincronizar,
  transcurridoMs,
} from '../src/cocina/reloj.ts';

const T0 = 1_800_000_000_000;

// Datos de prueba del cálculo: 22 y 14 minutos.
function relojDePrueba() {
  return crearReloj([
    {
      zona: 1,
      nombre: 'Zona 1',
      esperaMin: 0,
      minutos: 22,
      avisos: [{ minuto: 11, accion: 'voltear', texto: 'Da la vuelta al principal.' }],
    },
    {
      zona: 2,
      nombre: 'Zona 2',
      esperaMin: 8,
      minutos: 14,
      avisos: [{ minuto: 7, accion: 'remover', texto: 'Remueve la guarnición.' }],
    },
  ]);
}

describe('reloj de cocina', () => {
  it('distingue la espera de la cocción en cada zona', () => {
    let r = relojDePrueba();
    expect(estadoZona(r, r.zonas[1], T0).fase).toBe('sin-iniciar');
    r = iniciar(r, T0);

    const a3 = T0 + 3 * MINUTO;
    expect(estadoZona(r, r.zonas[0], a3).fase).toBe('cocinando');
    expect(estadoZona(r, r.zonas[0], a3).restanteMs).toBe(19 * MINUTO);
    const z2 = estadoZona(r, r.zonas[1], a3);
    expect(z2.fase).toBe('en-espera');
    expect(z2.esperaRestanteMs).toBe(5 * MINUTO);
    expect(z2.restanteMs).toBe(14 * MINUTO);

    const a10 = T0 + 10 * MINUTO;
    expect(estadoZona(r, r.zonas[1], a10).fase).toBe('cocinando');
    expect(estadoZona(r, r.zonas[1], a10).restanteMs).toBe(12 * MINUTO);
    // Mismo final planificado.
    expect(estadoZona(r, r.zonas[0], a10).restanteMs).toBe(12 * MINUTO);
  });

  it('termina las dos zonas a la vez y pasa a terminado', () => {
    let r = iniciar(relojDePrueba(), T0);
    expect(finPlanMs(r)).toBe(22 * MINUTO);
    expect(finPrevisto(r, T0 + MINUTO)).toBe(T0 + 22 * MINUTO);
    r = sincronizar(r, T0 + 22 * MINUTO);
    expect(r.estado).toBe('terminado');
    expect(estadoZona(r, r.zonas[0], T0 + 30 * MINUTO).fase).toBe('terminada');
    expect(estadoZona(r, r.zonas[1], T0 + 30 * MINUTO).fase).toBe('terminada');
  });

  it('pausa y reanuda sin perder ni ganar tiempo', () => {
    let r = iniciar(relojDePrueba(), T0);
    r = pausar(r, T0 + 5 * MINUTO);
    expect(r.estado).toBe('pausado');
    // Diez minutos en pausa no cuentan.
    expect(transcurridoMs(r, T0 + 15 * MINUTO)).toBe(5 * MINUTO);
    r = reanudar(r, T0 + 15 * MINUTO);
    expect(r.estado).toBe('en-marcha');
    expect(transcurridoMs(r, T0 + 16 * MINUTO)).toBe(6 * MINUTO);
    expect(estadoZona(r, r.zonas[1], T0 + 16 * MINUTO).fase).toBe('en-espera');
    expect(finPrevisto(r, T0 + 16 * MINUTO)).toBe(T0 + 32 * MINUTO);
  });

  it('recalcula al volver del segundo plano a partir de las marcas de tiempo', () => {
    const r = iniciar(relojDePrueba(), T0);
    // Simula bloqueo de pantalla: nadie ha «contado» estos 12 minutos.
    const alVolver = T0 + 12 * MINUTO + 30_000;
    expect(transcurridoMs(r, alVolver)).toBe(12 * MINUTO + 30_000);
    expect(estadoZona(r, r.zonas[1], alVolver).cocinadoMs).toBe(4 * MINUTO + 30_000);
    // Si vuelve después del final, queda terminado y con el tiempo acotado.
    const tarde = sincronizar(r, T0 + 3 * 60 * MINUTO);
    expect(tarde.estado).toBe('terminado');
    expect(tarde.acumuladoMs).toBe(22 * MINUTO);
  });

  it('restaura la sesión tras una recarga (ida y vuelta por JSON)', () => {
    const r = pausar(iniciar(relojDePrueba(), T0), T0 + 9 * MINUTO);
    const restaurado: unknown = JSON.parse(JSON.stringify(r));
    expect(esReloj(restaurado)).toBe(true);
    if (!esReloj(restaurado)) return;
    expect(restaurado.estado).toBe('pausado');
    expect(transcurridoMs(restaurado, T0 + 99 * MINUTO)).toBe(9 * MINUTO);

    const enMarcha: unknown = JSON.parse(JSON.stringify(iniciar(relojDePrueba(), T0)));
    expect(esReloj(enMarcha)).toBe(true);
    if (!esReloj(enMarcha)) return;
    expect(transcurridoMs(enMarcha, T0 + 4 * MINUTO)).toBe(4 * MINUTO);
  });

  it('descarta estados dañados', () => {
    expect(esReloj(null)).toBe(false);
    expect(esReloj({ estado: 'en-marcha', acumuladoMs: 0, reanudadoEn: null, zonas: [], atendidos: [] })).toBe(false);
    expect(esReloj({ ...relojDePrueba(), estado: 'volando' })).toBe(false);
    expect(esReloj({ ...relojDePrueba(), acumuladoMs: Number.NaN })).toBe(false);
  });

  it('calcula los avisos desde el inicio de la zona correcta', () => {
    let r = iniciar(relojDePrueba(), T0);
    expect(avisosPendientes(r, T0 + 10 * MINUTO)).toHaveLength(0);
    // Zona 1: minuto 11 del plan.
    expect(avisosPendientes(r, T0 + 11 * MINUTO).map((a) => a.id)).toEqual(['z1-m11']);
    // Zona 2: minuto 7 de la zona = 8 de espera + 7 = minuto 15 del plan.
    expect(avisosPendientes(r, T0 + 14 * MINUTO + 59_000).map((a) => a.id)).toEqual(['z1-m11']);
    expect(avisosPendientes(r, T0 + 15 * MINUTO).map((a) => a.id)).toEqual(['z1-m11', 'z2-m7']);

    const proximo = proximoAviso(r, r.zonas[1], T0 + 9 * MINUTO);
    expect(proximo?.aviso.id).toBe('z2-m7');
    expect(proximo?.faltanMs).toBe(6 * MINUTO);

    r = atenderAviso(r, 'z1-m11');
    expect(avisosPendientes(r, T0 + 15 * MINUTO).map((a) => a.id)).toEqual(['z2-m7']);
  });

  it('conserva los avisos pendientes al volver', () => {
    const r = iniciar(relojDePrueba(), T0);
    const guardado = JSON.parse(JSON.stringify(r));
    // Vuelve a los 20 minutos sin haber atendido nada.
    expect(avisosPendientes(guardado, T0 + 20 * MINUTO).map((a) => a.id)).toEqual(['z1-m11', 'z2-m7']);
    // Tampoco se pierden al terminar.
    const fin = sincronizar(guardado, T0 + 40 * MINUTO);
    expect(avisosPendientes(fin, T0 + 40 * MINUTO)).toHaveLength(2);
  });

  it('en pausa no vencen avisos', () => {
    const r = pausar(iniciar(relojDePrueba(), T0), T0 + 10 * MINUTO);
    expect(avisosPendientes(r, T0 + 60 * MINUTO)).toHaveLength(0);
  });

  it('ajusta minutos por zona sin tocar la otra', () => {
    let r = iniciar(relojDePrueba(), T0);
    const a5 = T0 + 5 * MINUTO;
    r = ajustarZona(r, 1, 2 * MINUTO, a5);
    expect(estadoZona(r, r.zonas[0], a5).restanteMs).toBe(19 * MINUTO);
    expect(estadoZona(r, r.zonas[1], a5).esperaRestanteMs).toBe(3 * MINUTO);
    expect(finPlanMs(r)).toBe(24 * MINUTO);
    r = ajustarZona(r, 1, -1 * MINUTO, a5);
    expect(estadoZona(r, r.zonas[0], a5).restanteMs).toBe(18 * MINUTO);
  });

  it('no deja una zona por debajo de lo ya cocinado y puede terminarla', () => {
    let r = iniciar(relojDePrueba(), T0);
    const a20 = T0 + 20 * MINUTO;
    r = ajustarZona(r, 1, -10 * MINUTO, a20);
    expect(r.zonas[0].duracionMs).toBe(20 * MINUTO);
    expect(estadoZona(r, r.zonas[0], a20).fase).toBe('terminada');
    // La zona 2 sigue hasta su final.
    expect(r.estado).toBe('en-marcha');
    expect(estadoZona(r, r.zonas[1], a20).restanteMs).toBe(2 * MINUTO);
  });

  it('añadir un minuto a un reloj terminado lo vuelve a poner en marcha', () => {
    let r = sincronizar(iniciar(relojDePrueba(), T0), T0 + 25 * MINUTO);
    expect(r.estado).toBe('terminado');
    const ahora = T0 + 26 * MINUTO;
    r = ajustarZona(r, 1, MINUTO, ahora);
    expect(r.estado).toBe('en-marcha');
    expect(estadoZona(r, r.zonas[0], ahora).restanteMs).toBe(MINUTO);
    expect(estadoZona(r, r.zonas[1], ahora).fase).toBe('terminada');
    expect(sincronizar(r, ahora + MINUTO).estado).toBe('terminado');
  });

  it('antes de iniciar se puede ajustar la duración, con un mínimo de un minuto', () => {
    let r = relojDePrueba();
    r = ajustarZona(r, 2, -30 * MINUTO, T0);
    expect(r.zonas[1].duracionMs).toBe(MINUTO);
    expect(r.estado).toBe('sin-iniciar');
  });

  it('antes de iniciar, Smart Finish recalcula la espera para que las dos zonas sigan acabando juntas', () => {
    let r = relojDePrueba();
    r = ajustarZona(r, 2, 2 * MINUTO, T0);
    expect(r.zonas[1].duracionMs).toBe(16 * MINUTO);
    expect(r.zonas[1].esperaMs).toBe(6 * MINUTO);
    // Si la corta pasa a ser la larga, la espera cambia de zona.
    r = ajustarZona(r, 2, 10 * MINUTO, T0);
    expect(r.zonas[0].esperaMs).toBe(4 * MINUTO);
    expect(r.zonas[1].esperaMs).toBe(0);
    expect(finPlanMs(r)).toBe(26 * MINUTO);
    // Reiniciar devuelve duraciones y esperas a las del plan.
    r = reiniciar(iniciar(r, T0));
    expect(r.zonas.map((z) => z.esperaMs)).toEqual([0, 8 * MINUTO]);
  });

  it('en marcha, ajustar una zona no mueve la espera de la otra', () => {
    let r = iniciar(relojDePrueba(), T0);
    r = ajustarZona(r, 1, 2 * MINUTO, T0 + MINUTO);
    expect(r.zonas[1].esperaMs).toBe(8 * MINUTO);
  });

  it('con Match Cook (sin esperas) ajustar una zona no inventa un HOLD', () => {
    let r = crearReloj([
      { zona: 1, nombre: 'Zona 1', esperaMin: 0, minutos: 20, avisos: [] },
      { zona: 2, nombre: 'Zona 2', esperaMin: 0, minutos: 20, avisos: [] },
    ]);
    r = ajustarZona(r, 1, 2 * MINUTO, T0);
    expect(r.zonas.map((z) => z.esperaMs)).toEqual([0, 0]);
  });

  it('reiniciar recupera las duraciones originales y los avisos', () => {
    let r = iniciar(relojDePrueba(), T0);
    r = ajustarZona(r, 1, 3 * MINUTO, T0 + MINUTO);
    r = atenderAviso(r, 'z1-m11');
    r = reiniciar(r);
    expect(r.estado).toBe('sin-iniciar');
    expect(r.zonas[0].duracionMs).toBe(22 * MINUTO);
    expect(r.atendidos).toEqual([]);
    expect(transcurridoMs(r, T0 + 50 * MINUTO)).toBe(0);
  });

  it('un reloj atrasado del sistema no da tiempos negativos', () => {
    const r = iniciar(relojDePrueba(), T0);
    expect(transcurridoMs(r, T0 - 5 * MINUTO)).toBe(0);
  });

  it('formatea con cifras fijas', () => {
    expect(formatearTiempo(22 * MINUTO)).toBe('22:00');
    expect(formatearTiempo(59_001)).toBe('01:00');
    expect(formatearTiempo(500)).toBe('00:01');
    expect(formatearTiempo(0)).toBe('00:00');
    expect(formatearTiempo(65 * MINUTO)).toBe('1:05:00');
  });
});
