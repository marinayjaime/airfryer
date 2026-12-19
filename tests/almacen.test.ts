import { describe, expect, it } from 'vitest';
import { sanearFavoritos, sanearMarcados, sanearPreferencias, sanearRaciones } from '../src/util/almacen.ts';
import { crearSesion, planDeReceta, sanearSesion, sesionVigente } from '../src/cocina/sesion.ts';
import { recetas } from '../src/catalogo/datos.ts';

describe('almacenamiento local', () => {
  it('recupera favoritos dañados o con valores extraños', () => {
    expect(sanearFavoritos(null)).toEqual([]);
    expect(sanearFavoritos('hola')).toEqual([]);
    expect(sanearFavoritos(['receta:pollo-al-limon', 3, 'otra cosa', 'menu:x', 'receta:pollo-al-limon'])).toEqual([
      'receta:pollo-al-limon',
      'menu:x',
    ]);
  });

  it('recupera ingredientes marcados y raciones', () => {
    expect(sanearMarcados([1, 2])).toEqual({});
    expect(sanearMarcados({ 'receta:a': [2, 0, 2, -1, 'x'], mal: [1], 'receta:b': 'no' })).toEqual({
      'receta:a': [0, 2],
    });
    expect(sanearRaciones({ 'receta:a': 4, 'receta:b': 0, 'receta:c': 2.5, x: 2 })).toEqual({ 'receta:a': 4 });
  });

  it('las preferencias ausentes vuelven a sus valores por defecto', () => {
    expect(sanearPreferencias(undefined)).toEqual({ sonido: false, pantallaEncendida: false });
    expect(sanearPreferencias({ sonido: true, pantallaEncendida: 'sí' })).toEqual({
      sonido: true,
      pantallaEncendida: false,
    });
  });

  it('una sesión guardada sobrevive a la ida y vuelta por JSON', () => {
    const receta = recetas[0];
    const sesion = crearSesion(planDeReceta(receta, 2), 1_800_000_000_000);
    const restaurada = sanearSesion(JSON.parse(JSON.stringify(sesion)));
    expect(restaurada).not.toBeNull();
    expect(sesionVigente(restaurada)?.plan.slug).toBe(receta.slug);
  });

  it('descarta sesiones dañadas, de otra versión o de fichas que ya no existen', () => {
    const sesion = crearSesion(planDeReceta(recetas[0], 2), 1_800_000_000_000);
    expect(sanearSesion({ ...sesion, v: 99 })).toBeNull();
    expect(sanearSesion({ ...sesion, relojes: { 'fase-1': { estado: 'roto' } } })).toBeNull();
    expect(sanearSesion({ ...sesion, paso: -1 })).toBeNull();
    expect(sanearSesion('{}')).toBeNull();
    expect(sesionVigente({ ...sesion, slug: 'receta-que-no-existe' })).toBeNull();
    expect(sesionVigente({ ...sesion, relojes: {} })).toBeNull();
    // Un paso fuera de rango se corrige en vez de romper.
    expect(sesionVigente({ ...sesion, paso: 999 })?.sesion.paso).toBeLessThan(999);
  });
});
