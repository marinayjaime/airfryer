import { describe, expect, it } from 'vitest';
import { perfil } from '../src/catalogo/datos.ts';
import { validarAjuste, validarCombinacion } from '../src/catalogo/validar.ts';
import type { Ajuste } from '../src/catalogo/validar.ts';

const airFry: Ajuste = { funcion: 'air-fry', temperaturaC: 200, minutos: 20 };
const maxCrisp: Ajuste = { funcion: 'max-crisp', temperaturaC: 240, minutos: 10 };

describe('perfil del DD102EU', () => {
  it('modela las ocho funciones del panel europeo', () => {
    expect(perfil.funciones.map((f) => f.panel).sort()).toEqual(
      ['Air Fry', 'Bake', 'Dehydrate', 'Keep Warm', 'Max Crisp', 'Prove', 'Recrisp', 'Roast'].sort(),
    );
  });

  it('acepta ajustes dentro del rango de cada función', () => {
    expect(validarAjuste(perfil, airFry)).toEqual([]);
    expect(validarAjuste(perfil, { funcion: 'roast', temperaturaC: 210, minutos: 30 })).toEqual([]);
    expect(validarAjuste(perfil, { funcion: 'bake', temperaturaC: 160, minutos: 38 })).toEqual([]);
    expect(validarAjuste(perfil, maxCrisp)).toEqual([]);
  });

  it('rechaza temperaturas que la función no admite', () => {
    // Air Fry llega a 200 °C aunque el aparato anuncie 240 °C.
    expect(validarAjuste(perfil, { funcion: 'air-fry', temperaturaC: 210, minutos: 15 })).not.toEqual([]);
    expect(validarAjuste(perfil, { funcion: 'air-fry', temperaturaC: 240, minutos: 15 })).not.toEqual([]);
    expect(validarAjuste(perfil, { funcion: 'air-fry', temperaturaC: 140, minutos: 15 })).not.toEqual([]);
    expect(validarAjuste(perfil, { funcion: 'recrisp', temperaturaC: 120, minutos: 10 })).not.toEqual([]);
    expect(validarAjuste(perfil, { funcion: 'air-fry', temperaturaC: 185, minutos: 15 })).not.toEqual([]);
  });

  it('Max Crisp es de temperatura fija', () => {
    expect(validarAjuste(perfil, { funcion: 'max-crisp', temperaturaC: 200, minutos: 10 })).not.toEqual([]);
  });

  it('rechaza duraciones no válidas o excesivas', () => {
    expect(validarAjuste(perfil, { funcion: 'air-fry', temperaturaC: 200, minutos: 0 })).not.toEqual([]);
    expect(validarAjuste(perfil, { funcion: 'air-fry', temperaturaC: 200, minutos: 12.5 })).not.toEqual([]);
    expect(validarAjuste(perfil, { funcion: 'max-crisp', temperaturaC: 240, minutos: 45 })).not.toEqual([]);
  });

  it('rechaza Max Crisp en las dos zonas a la vez', () => {
    const errores = validarCombinacion(perfil, 'smart-finish', maxCrisp, { ...maxCrisp, minutos: 15 });
    expect(errores.join(' ')).toMatch(/Max Crisp solo admite una zona/);
  });

  it('rechaza Max Crisp en Match Cook', () => {
    const errores = validarCombinacion(perfil, 'match-cook', maxCrisp, maxCrisp);
    expect(errores.join(' ')).toMatch(/Max Crisp no está disponible en Match Cook/);
    const mixto = validarCombinacion(perfil, 'match-cook', airFry, maxCrisp);
    expect(mixto.join(' ')).toMatch(/Match Cook/);
  });

  it('Match Cook exige los mismos ajustes en las dos zonas', () => {
    expect(validarCombinacion(perfil, 'match-cook', airFry, airFry)).toEqual([]);
    expect(validarCombinacion(perfil, 'match-cook', airFry, { ...airFry, minutos: 18 })).not.toEqual([]);
  });

  it('Smart Finish admite funciones y tiempos distintos', () => {
    expect(
      validarCombinacion(perfil, 'smart-finish', airFry, { funcion: 'roast', temperaturaC: 180, minutos: 14 }),
    ).toEqual([]);
  });
});
