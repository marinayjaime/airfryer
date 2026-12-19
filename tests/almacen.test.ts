import { describe, expect, it } from 'vitest';
import { sanearFavoritos, sanearMarcados, sanearPreferencias, sanearRaciones } from '../src/util/almacen.ts';
import { crearSesion, planDeReceta, sanearSesion, sesionVigente } from '../src/cocina/sesion.ts';
import { recetas } from '../src/catalogo/datos.ts';
import { iniciar } from '../src/cocina/reloj.ts';

const AHORA = 1_800_000_000_000;
const HORA = 60 * 60 * 1000;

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
    const sesion = crearSesion(planDeReceta(receta, 2), AHORA);
    const restaurada = sanearSesion(JSON.parse(JSON.stringify(sesion)));
    expect(restaurada).not.toBeNull();
    expect(sesionVigente(restaurada, AHORA)?.plan.slug).toBe(receta.slug);
  });

  it('una sesión olvidada caduca, pero no mientras el reloj sigue contando', () => {
    const sesion = crearSesion(planDeReceta(recetas[0], 2), AHORA);
    expect(sesionVigente(sesion, AHORA + 3 * HORA)).not.toBeNull();
    expect(sesionVigente(sesion, AHORA + 5 * HORA)).toBeNull();
    const [id, reloj] = Object.entries(sesion.relojes)[0];
    const largo = { ...reloj, zonas: reloj.zonas.map((z) => ({ ...z, duracionMs: 6 * HORA })) };
    const cocinando = { ...sesion, relojes: { ...sesion.relojes, [id]: iniciar(largo, AHORA) } };
    expect(sesionVigente(cocinando, AHORA + 5 * HORA)).not.toBeNull();
    expect(sesionVigente(cocinando, AHORA + 11 * HORA)).toBeNull();
  });

  it('descarta sesiones dañadas, de otra versión o de fichas que ya no existen', () => {
    const sesion = crearSesion(planDeReceta(recetas[0], 2), AHORA);
    expect(sanearSesion({ ...sesion, v: 99 })).toBeNull();
    expect(sanearSesion({ ...sesion, relojes: { 'fase-1': { estado: 'roto' } } })).toBeNull();
    expect(sanearSesion({ ...sesion, paso: -1 })).toBeNull();
    expect(sanearSesion('{}')).toBeNull();
    expect(sesionVigente({ ...sesion, slug: 'receta-que-no-existe' }, AHORA)).toBeNull();
    expect(sesionVigente({ ...sesion, relojes: {} }, AHORA)).toBeNull();
    // Un paso fuera de rango se corrige en vez de romper.
    expect(sesionVigente({ ...sesion, paso: 999 }, AHORA)?.sesion.paso).toBeLessThan(999);
  });
});
