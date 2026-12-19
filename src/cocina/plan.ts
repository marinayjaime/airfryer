// Cálculo de Smart Finish para fases simples en paralelo.
// La zona de mayor duración arranca primero y la otra espera (HOLD) la
// diferencia. En caso de empate las dos empiezan a la vez.

export interface ZonaEntrada {
  zona: 1 | 2;
  minutos: number;
}

export interface ZonaPlan extends ZonaEntrada {
  /** Minutos que la zona pasa en HOLD antes de empezar a cocinar. */
  esperaMin: number;
  /** Minuto del plan en el que empieza a cocinar. */
  inicioMin: number;
  /** Minuto del plan en el que termina (igual para todas). */
  finMin: number;
}

export interface PlanSmartFinish {
  /** Duración de cocción del menú: la mayor de las zonas. */
  totalMin: number;
  zonas: ZonaPlan[];
  /** Zona que arranca primero; null si empatan. */
  primera: 1 | 2 | null;
  empate: boolean;
}

export function planificarSmartFinish(zonas: ZonaEntrada[]): PlanSmartFinish {
  if (zonas.length === 0) throw new Error('El plan necesita al menos una zona');
  for (const z of zonas) {
    if (!Number.isFinite(z.minutos) || z.minutos <= 0) {
      throw new Error(`Duración no válida en la zona ${z.zona}`);
    }
  }
  const totalMin = Math.max(...zonas.map((z) => z.minutos));
  const plan = zonas.map((z) => ({
    ...z,
    esperaMin: totalMin - z.minutos,
    inicioMin: totalMin - z.minutos,
    finMin: totalMin,
  }));
  const empate = plan.every((z) => z.esperaMin === 0);
  const primera = empate ? null : (plan.find((z) => z.esperaMin === 0)?.zona ?? null);
  return { totalMin, zonas: plan, primera, empate };
}

/** Minuto del plan (desde que arranca la primera zona) en el que toca un aviso de zona. */
export function minutoDelPlan(zona: ZonaPlan, minutoDeZona: number): number {
  return zona.inicioMin + minutoDeZona;
}
