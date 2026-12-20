import { describe, expect, it } from 'vitest';
import { buscarReceta, recetas } from '../src/catalogo/datos.ts';
import { ingredientesPorPaso } from '../src/cocina/ingredientes.ts';
import { planDeReceta } from '../src/cocina/sesion.ts';

describe('ingredientes de cada paso del modo cocina', () => {
  it('cada ingrediente sale una sola vez, en el paso que lo usa', () => {
    const sueltos: string[] = [];
    for (const r of recetas) {
      const plan = planDeReceta(r, r.raciones.base);
      const pasos = ingredientesPorPaso(plan);
      expect(pasos).toHaveLength(plan.pasos.length);
      plan.pasos.forEach((p, i) => {
        if (p.tipo !== 'preparacion' && p.tipo !== 'final') expect(pasos[i]).toEqual([]);
      });
      const total = pasos.flat().length;
      if (total !== r.ingredientes.length) sueltos.push(`${r.slug}: ${total} de ${r.ingredientes.length}`);
    }
    // La mozzarella de los tortellini entra a media cocción: la pide el aviso del reloj.
    expect(sueltos).toEqual(['tortellini-de-jamon-con-salsa-de-queso: 6 de 7']);
  });

  it('lleva las cantidades de las raciones elegidas y avisa de lo que se usa por partes', () => {
    const paso = (slug: string, raciones: number, i: number) =>
      ingredientesPorPaso(planDeReceta(buscarReceta(slug)!, raciones))[i];
    expect(paso('pollo-al-limon', 4, 0)).toEqual([{ cantidad: '4', nombre: 'pechugas de pollo', detalle: '' }]);
    expect(paso('pollo-al-limon', 2, 1).map((x) => x.nombre)).toContain('de zumo de limón');
    expect(paso('pollo-al-ajillo', 2, 0).find((x) => /aceite/.test(x.nombre))?.detalle).toMatch(/en total$/);
    // «Dora el chorizo en una sartén sin aceite»: el aceite es para engrasar, dos pasos después.
    expect(paso('macarrones-con-chorizo-y-tomate', 2, 2).some((x) => /aceite/.test(x.nombre))).toBe(false);
  });
});
