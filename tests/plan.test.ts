import { describe, expect, it } from 'vitest';
import { minutoDelPlan, planificarSmartFinish } from '../src/cocina/plan.ts';

describe('Smart Finish', () => {
  it('con 22 y 14 minutos la zona corta espera 8 y las dos terminan a la vez', () => {
    const plan = planificarSmartFinish([
      { zona: 1, minutos: 22 },
      { zona: 2, minutos: 14 },
    ]);
    expect(plan.totalMin).toBe(22);
    expect(plan.primera).toBe(1);
    expect(plan.empate).toBe(false);
    const [z1, z2] = plan.zonas;
    expect(z1.esperaMin).toBe(0);
    expect(z2.esperaMin).toBe(8);
    expect(z2.inicioMin).toBe(8);
    expect(z1.finMin).toBe(22);
    expect(z2.finMin).toBe(22);
    expect(z2.inicioMin + z2.minutos).toBe(z1.inicioMin + z1.minutos);
  });

  it('da igual en qué zona esté la más larga', () => {
    const plan = planificarSmartFinish([
      { zona: 1, minutos: 14 },
      { zona: 2, minutos: 22 },
    ]);
    expect(plan.primera).toBe(2);
    expect(plan.zonas[0].esperaMin).toBe(8);
    expect(plan.zonas[1].esperaMin).toBe(0);
  });

  it('en caso de empate las dos empiezan a la vez', () => {
    const plan = planificarSmartFinish([
      { zona: 1, minutos: 18 },
      { zona: 2, minutos: 18 },
    ]);
    expect(plan.empate).toBe(true);
    expect(plan.primera).toBeNull();
    expect(plan.zonas.map((z) => z.esperaMin)).toEqual([0, 0]);
    expect(plan.totalMin).toBe(18);
  });

  it('los avisos se cuentan desde el inicio de su zona', () => {
    const plan = planificarSmartFinish([
      { zona: 1, minutos: 22 },
      { zona: 2, minutos: 14 },
    ]);
    // Un aviso en el minuto 7 de la zona 2 cae en el minuto 15 del plan.
    expect(minutoDelPlan(plan.zonas[1], 7)).toBe(15);
    expect(minutoDelPlan(plan.zonas[0], 11)).toBe(11);
  });

  it('rechaza duraciones no válidas', () => {
    expect(() => planificarSmartFinish([{ zona: 1, minutos: 0 }])).toThrow();
    expect(() => planificarSmartFinish([])).toThrow();
  });
});
