import { describe, expect, it } from 'vitest';
import { catalogo, cenasRapidas, menus, minutosTotales, perfil, recetas } from '../src/catalogo/datos.ts';
import {
  FILTROS_VACIOS,
  INGREDIENTES_CLAVE,
  fichaDeReceta,
  filtrar,
  llevaIngrediente,
  normalizar,
  ordenEfectivo,
} from '../src/catalogo/buscar.ts';
import { FICHAS } from '../src/catalogo/fichas.ts';
import { calcularReparto, cantidadVisible } from '../src/catalogo/escalar.ts';
import { validarCatalogo } from '../src/catalogo/validar.ts';
import { planDeMenu, planDeReceta } from '../src/cocina/sesion.ts';
import type { Menu, Receta } from '../src/catalogo/tipos.ts';

const fichas = recetas.map((r) =>
  fichaDeReceta(r, { minutos: minutosTotales(r), categoriaNombre: r.categoria }),
);
const receta = (slug: string): Receta => {
  const r = recetas.find((x) => x.slug === slug);
  if (!r) throw new Error(`Falta la receta ${slug}`);
  return r;
};

describe('catálogo publicado', () => {
  it('pasa el validador sin errores', () => {
    const resultado = validarCatalogo(catalogo);
    expect(resultado.errores).toEqual([]);
  });

  it('todas las recetas y menús generan un plan de cocina con sus relojes', () => {
    for (const r of recetas) {
      const plan = planDeReceta(r, r.raciones.base);
      expect(plan.pasos.at(-1)?.tipo).toBe('fin');
      expect(Object.keys(plan.relojes)).toHaveLength(r.coccion.fases.length);
    }
    for (const m of menus) {
      const plan = planDeMenu(m);
      expect(plan.relojes.menu.zonas).toHaveLength(2);
      const finales = plan.relojes.menu.zonas.map((z) => z.esperaMs + z.duracionMs);
      expect(finales[0]).toBe(finales[1]);
    }
  });

  it('ningún menú usa Max Crisp en las dos zonas ni en Match Cook', () => {
    for (const m of menus) {
      const max = m.zonas.filter((z) => z.funcion === 'max-crisp').length;
      expect(max).toBeLessThanOrEqual(1);
      if (m.estrategia === 'match-cook') expect(max).toBe(0);
    }
  });

  it('el validador rechaza un menú con Max Crisp en ambas zonas', () => {
    const base = menus[0];
    if (!base) return;
    const malo: Menu = {
      ...base,
      id: 'X-PRUEBA',
      slug: 'menu-de-prueba',
      zonas: [
        { ...base.zonas[0], funcion: 'max-crisp', temperaturaC: 240, minutos: 10, avisos: [], modificaciones: 'Prueba.' },
        { ...base.zonas[1], funcion: 'max-crisp', temperaturaC: 240, minutos: 12, avisos: [], modificaciones: 'Prueba.' },
      ],
    };
    const { errores } = validarCatalogo({ ...catalogo, menus: [malo] });
    expect(errores.join('\n')).toMatch(/Max Crisp solo admite una zona a la vez/);
  });

  it('el validador rechaza avisos fuera de la fase y temperaturas fuera de rango', () => {
    const r = receta('pollo-al-limon');
    const mala: Receta = {
      ...r,
      id: 'X1',
      slug: 'receta-de-prueba',
      titulo: 'Receta de prueba',
      coccion: {
        ...r.coccion,
        fases: [{ funcion: 'air-fry', temperaturaC: 230, minutos: 10, avisos: [{ minuto: 12, accion: 'voltear', texto: 'Fuera de tiempo.' }] }],
      },
    };
    const { errores } = validarCatalogo({ ...catalogo, recetas: [mala], menus: [] });
    expect(errores.join('\n')).toMatch(/fuera del rango de Air Fry/);
    expect(errores.join('\n')).toMatch(/aviso en el minuto 12 fuera de la fase/);
  });
});

describe('búsqueda', () => {
  it('normaliza mayúsculas y tildes pero conserva la ñ', () => {
    expect(normalizar('  SALMÓN  ')).toBe('salmon');
    expect(normalizar('Champiñones al ajillo')).toBe('champiñones al ajillo');
    expect(normalizar('Brócoli, coliflor')).toBe('brocoli coliflor');
  });

  it('«salmon» encuentra «salmón»', () => {
    const resultados = filtrar(fichas, { ...FILTROS_VACIOS, q: 'salmon' });
    expect(resultados.length).toBeGreaterThan(0);
    expect(resultados.some((f) => f.titulo.includes('Salmón') || f.titulo.includes('salmón'))).toBe(true);
    expect(filtrar(fichas, { ...FILTROS_VACIOS, q: 'SALMÓN' }).map((f) => f.slug)).toEqual(
      resultados.map((f) => f.slug),
    );
  });

  it('busca también por ingrediente', () => {
    const resultados = filtrar(fichas, { ...FILTROS_VACIOS, q: 'oregano' });
    expect(resultados.map((f) => f.slug)).toContain('pollo-al-limon');
  });

  it('combina filtros', () => {
    const resultados = filtrar(fichas, { ...FILTROS_VACIOS, categoria: 'pescado-marisco', tiempoMax: 30 });
    expect(resultados.length).toBeGreaterThan(0);
    for (const f of resultados) {
      expect(f.categoria).toBe('pescado-marisco');
      expect(f.minutos).toBeLessThanOrEqual(30);
    }
    expect(filtrar(fichas, { ...FILTROS_VACIOS, q: 'zzzz' })).toEqual([]);
  });

  it('el selector filtra por ingredientes reales, también en los menús', () => {
    for (const clave of INGREDIENTES_CLAVE) {
      const resultados = filtrar(FICHAS, { ...FILTROS_VACIOS, ingrediente: clave.id });
      expect(resultados.length, clave.id).toBeGreaterThan(0);
      for (const f of resultados) expect(llevaIngrediente(f, clave), `${clave.id}: ${f.slug}`).toBe(true);
    }
    const conPollo = filtrar(FICHAS, { ...FILTROS_VACIOS, ingrediente: 'pollo' });
    expect(conPollo.some((f) => f.tipo === 'menu')).toBe(true);
    expect(conPollo.map((f) => f.slug)).toContain('pollo-al-limon');
    // Pollo no es pavo: ninguna receta de pavo sin pollo entre sus ingredientes.
    expect(conPollo.map((f) => f.slug)).not.toContain('hamburguesas-de-pavo');
    expect(conPollo.every((f) => f.ingredientes.some((n) => /\bpollo\b/.test(n)))).toBe(true);
  });

  it('«cerdo» no confunde el lomo con los lomos de pescado y «gambas» incluye langostinos', () => {
    const con = (ingrediente: string) => filtrar(FICHAS, { ...FILTROS_VACIOS, ingrediente }).map((f) => f.slug);
    expect(con('cerdo')).toContain('cinta-de-lomo-adobada');
    expect(con('cerdo')).toContain('lomo-empanado');
    expect(con('cerdo')).not.toContain('merluza-con-costra');
    expect(con('cerdo')).not.toContain('salmon-con-mostaza');
    expect(con('gambas')).toContain('langostinos-al-ajillo');
    expect(con('ternera')).toContain('entrecot-de-ternera');
    expect(con('pavo')).toContain('hamburguesas-de-pavo');
  });

  it('«patata» encuentra «patatas» y no el boniato', () => {
    const conPatata = filtrar(FICHAS, { ...FILTROS_VACIOS, ingrediente: 'patata' }).map((f) => f.slug);
    expect(conPatata).toContain('patatas-bravas');
    expect(conPatata).toContain('patatas-baby-al-limon-y-tomillo');
    expect(conPatata).not.toContain('boniato-especiado');
  });

  it('un ingrediente desconocido o quitar la selección devuelve la lista completa', () => {
    expect(filtrar(FICHAS, { ...FILTROS_VACIOS, ingrediente: null })).toHaveLength(FICHAS.length);
    expect(filtrar(FICHAS, { ...FILTROS_VACIOS, ingrediente: 'unicornio' })).toHaveLength(FICHAS.length);
  });

  it('ordena por tiempo total ascendente y respeta los empates', () => {
    const porTiempo = filtrar(FICHAS, { ...FILTROS_VACIOS, ingrediente: 'pollo' }, 'tiempo');
    for (let i = 1; i < porTiempo.length; i += 1) {
      expect(porTiempo[i].minutos).toBeGreaterThanOrEqual(porTiempo[i - 1].minutos);
      if (porTiempo[i].minutos === porTiempo[i - 1].minutos) {
        expect(FICHAS.indexOf(porTiempo[i])).toBeGreaterThan(FICHAS.indexOf(porTiempo[i - 1]));
      }
    }
    const sinOrdenar = filtrar(FICHAS, { ...FILTROS_VACIOS, ingrediente: 'pollo' });
    expect([...porTiempo].map((f) => f.slug).sort()).toEqual(sinOrdenar.map((f) => f.slug).sort());
  });

  it('«caseras primero» deja los congelados al final y, dentro de cada grupo, ordena por tiempo', () => {
    const lista = filtrar(FICHAS, FILTROS_VACIOS, 'caseras');
    const corte = lista.findIndex((f) => f.envasada);
    expect(corte).toBeGreaterThan(90);
    expect(lista.slice(corte).every((f) => f.envasada)).toBe(true);
    for (const grupo of [lista.slice(0, corte), lista.slice(corte)]) {
      const minutos = grupo.map((f) => f.minutos);
      expect(minutos).toEqual([...minutos].sort((x, y) => x - y));
    }
  });

  it('cada menú lleva la foto de sus dos platos', () => {
    for (const f of FICHAS.filter((x) => x.tipo === 'menu')) expect(new Set(f.fotos).size, f.slug).toBe(2);
  });

  it('ordena por nombre sin distinguir tildes', () => {
    const porNombre = filtrar(FICHAS, FILTROS_VACIOS, 'nombre').map((f) => f.titulo);
    expect(porNombre).toEqual([...porNombre].sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' })));
  });

  it('sin orden elegido: caseras primero, o por relevancia cuando se escribe', () => {
    expect(ordenEfectivo('', null)).toBe('caseras');
    expect(ordenEfectivo('  ', null)).toBe('caseras');
    expect(ordenEfectivo('salmon', null)).toBe('relevancia');
    expect(ordenEfectivo('salmon', 'nombre')).toBe('nombre');
    // Sin texto no hay relevancia que ordenar.
    expect(ordenEfectivo('', 'relevancia')).toBe('caseras');
    expect(ordenEfectivo('salmon', 'relevancia')).toBe('relevancia');
  });
});

describe('fotografías', () => {
  it('todas las recetas y todos los menús tienen foto acreditada', () => {
    for (const r of catalogo.recetas) expect(catalogo.fotos?.[r.foto ?? ''], r.slug).toBeDefined();
    for (const m of catalogo.menus) expect(catalogo.fotos?.[m.foto ?? ''], m.slug).toBeDefined();
  });
});

describe('raciones', () => {
  it('escala cantidades y deja intactas las no escalables', () => {
    const r = receta('pollo-al-limon');
    const pechugas = r.ingredientes[0];
    expect(cantidadVisible(pechugas, 1).cantidad).toBe('2');
    expect(cantidadVisible(pechugas, 2).cantidad).toBe('4');
    expect(cantidadVisible(pechugas, 0.5).cantidad).toBe('1');
    const aceite = r.ingredientes.find((i) => i.nombre.startsWith('Aceite'));
    expect(aceite && cantidadVisible(aceite, 1)).toMatchObject({ cantidad: '15 ml', equivalencia: '1 cucharada' });
    expect(aceite && cantidadVisible(aceite, 2)).toMatchObject({ cantidad: '30 ml', equivalencia: '2 cucharadas' });
    // Los ingredientes por unidades concuerdan en número.
    expect(cantidadVisible(pechugas, 1).nombre).toBe('pechugas de pollo');
    expect(cantidadVisible(pechugas, 0.5).nombre).toBe('pechuga de pollo');
    const ajo = r.ingredientes.find((i) => i.nombre === 'Ajo');
    expect(ajo && cantidadVisible(ajo, 1)).toMatchObject({ cantidad: '1', nombre: 'diente de ajo' });
    expect(ajo && cantidadVisible(ajo, 2)).toMatchObject({ cantidad: '2', nombre: 'dientes de ajo' });
    const sal = r.ingredientes.find((i) => i.cantidad === null);
    expect(sal && cantidadVisible(sal, 2).cantidad).toBe('');
  });

  it('da equivalencias en cucharas legibles y pasa a kilos a partir de 1000 g', () => {
    const ml = (cantidad: number) =>
      cantidadVisible({ nombre: 'Aceite', cantidad, unidad: 'ml', escalable: true }, 1).equivalencia;
    expect(ml(5)).toBe('1 cucharadita');
    expect(ml(20)).toBe('1 cucharada y 1 cucharadita');
    expect(ml(25)).toBe('1 cucharada y 2 cucharaditas');
    expect(ml(40)).toBe('2 cucharadas y 2 cucharaditas');
    expect(ml(45)).toBe('3 cucharadas');
    expect(ml(80)).toBeNull();
    const g = (cantidad: number) =>
      cantidadVisible({ nombre: 'Patatas', cantidad, unidad: 'g', escalable: true }, 1).cantidad;
    expect(g(500)).toBe('500 g');
    expect(g(1000)).toBe('1 kg');
    expect(g(1400)).toBe('1,4 kg');
  });

  it('el reparto con Match Cook no repite la misma instrucción', () => {
    for (const r of recetas) {
      const reparto = calcularReparto(perfil, r, r.raciones.maxPorZona + 1);
      if (reparto.tipo !== 'match-cook') continue;
      expect(reparto.mensaje.match(/Match Cook/g)?.length ?? 0, r.slug).toBeGreaterThanOrEqual(1);
      expect(reparto.mensaje.match(/usa Match Cook con los mismos ajustes/g)?.length ?? 0, r.slug).toBeLessThanOrEqual(1);
    }
  });

  it('no multiplica tiempos ni temperaturas con las raciones', () => {
    const r = receta('pollo-al-limon');
    const dos = planDeReceta(r, 2).relojes['fase-1'];
    const cuatro = planDeReceta(r, 4).relojes['fase-1'];
    expect(cuatro.zonas[0].duracionMs).toBe(dos.zonas[0].duracionMs);
  });

  it('al superar la carga por zona reparte con Match Cook', () => {
    const r = receta('pollo-al-limon');
    expect(calcularReparto(perfil, r, 2).tipo).toBe('una-zona');
    const reparto = calcularReparto(perfil, r, 4);
    expect(reparto.tipo).toBe('match-cook');
    expect(reparto.zonasPorTanda).toBe(2);
  });

  it('una receta de Max Crisp nunca se reparte con Match Cook: hace tandas', () => {
    const maxCrisp = recetas.find((r) => r.coccion.fases[0].funcion === 'max-crisp');
    expect(maxCrisp).toBeDefined();
    if (!maxCrisp) return;
    const reparto = calcularReparto(perfil, maxCrisp, maxCrisp.raciones.maxPorZona + 1);
    expect(reparto.tipo).toBe('tandas');
    expect(reparto.zonasPorTanda).toBe(1);
    expect(reparto.mensaje).toMatch(/Max Crisp solo funciona en una zona/);
  });

  it('todo plato principal y todo menú llevan carne, pescado o marisco', () => {
    const lleva = (r: (typeof recetas)[number]) =>
      r.ingredientes.some((i) => i.origen?.some((o) => ['carne', 'pescado', 'marisco', 'elaborado'].includes(o)));
    const principales = recetas.filter((r) => ['pollo-pavo', 'carnes', 'pescado-marisco', 'pasta'].includes(r.categoria));
    expect(principales.filter((r) => !lleva(r)).map((r) => r.slug)).toEqual([]);
    const sinPrincipal = menus.filter((m) => !m.zonas.some((z) => lleva(receta(z.receta))));
    expect(sinPrincipal.map((m) => m.slug)).toEqual([]);
  });

  it('pasta: ocho platos que avisan de lo que se hace fuera de la freidora', () => {
    const pasta = recetas.filter((r) => r.categoria === 'pasta');
    expect(pasta).toHaveLength(8);
    for (const r of pasta) {
      expect(r.aparte, r.slug).toBeTruthy();
      expect(r.raciones.base, r.slug).toBe(2);
      // Si la olla hace falta, el primer paso ya pone el agua a calentar.
      const olla = !/^Nada/.test(r.aparte ?? '') && r.ingredientes.some((i) => /agua/.test(i.nota ?? ''));
      if (olla) expect(r.preparacion[0], r.slug).toMatch(/agua/);
      // Lo caliente se templa antes de pasar al vidrio.
      if (!r.coccion.rejilla && olla && r.coccion.fases[0].funcion === 'roast') {
        expect(r.preparacion.join(' '), r.slug).toMatch(/templa/);
      }
    }
  });

  it('las cenas rápidas no pasan de 30 minutos', () => {
    for (const r of cenasRapidas(30)) expect(minutosTotales(r)).toBeLessThanOrEqual(30);
  });
});
