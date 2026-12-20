// Comprobaciones de extremo a extremo sobre el build de producción.
//
//   npm run build && npm run e2e            (Chromium y WebKit)
//   npm run e2e -- chromium                 (solo un navegador)
//
// Sirve `dist` con `vite preview` bajo /airfryer/, recorre la app a 320, 390 y
// 1440 px y comprueba búsqueda, filtros, raciones, persistencia, teclado, modo
// oscuro, el reloj de dos zonas y el funcionamiento sin conexión. WebKit aquí
// es el motor de Playwright en el ordenador: no equivale a probar un iPhone.

import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const capturas = join(raiz, 'e2e', 'capturas');
const PUERTO = 4319;
const BASE = `http://localhost:${PUERTO}/airfryer/`;
const MIN = 60_000;
const motores = { chromium, webkit };
const elegidos = process.argv.slice(2).filter((a) => a in motores);
const lista = elegidos.length > 0 ? elegidos : Object.keys(motores);

mkdirSync(capturas, { recursive: true });

function compilar(sello) {
  const r = spawnSync('npx', ['vite', 'build'], { cwd: raiz, env: { ...process.env, SELLO: sello }, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`No se pudo compilar:\n${r.stdout}\n${r.stderr}`);
}

async function servir() {
  const proceso = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort'], { cwd: raiz, stdio: 'pipe' });
  for (let i = 0; i < 60; i += 1) {
    try {
      const r = await fetch(BASE);
      if (r.ok) return proceso;
    } catch {
      // todavía arrancando
    }
    await new Promise((ok) => setTimeout(ok, 250));
  }
  proceso.kill();
  throw new Error('El servidor de vista previa no ha arrancado');
}

/**
 * Título visible → «título|ingredientes» normalizado, leído del catálogo. Sirve
 * para comprobar que cada resultado de una búsqueda la justifica de verdad.
 */
const sinTildes = (t) =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
const TEXTO_DE_FICHA = (() => {
  const dir = join(raiz, 'catalogo', 'recetas');
  const recetas = readdirSync(dir).flatMap((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')));
  const menus = JSON.parse(readFileSync(join(raiz, 'catalogo', 'menus.json'), 'utf8'));
  const ingredientes = (slug) => recetas.find((r) => r.slug === slug)?.ingredientes.map((i) => i.nombre) ?? [];
  const mapa = new Map();
  for (const r of recetas) mapa.set(r.titulo, sinTildes(`${r.titulo}|${ingredientes(r.slug).join(', ')}`));
  for (const m of menus) {
    const todos = m.zonas.flatMap((z) => ingredientes(z.receta));
    mapa.set(m.titulo, sinTildes(`${m.titulo} ${m.zonas.map((z) => z.plato).join(' ')}|${todos.join(', ')}`));
  }
  return mapa;
})();

/** Recetas más menús: lo que enseña Recetas sin filtros. */
const TOTAL_FICHAS = TEXTO_DE_FICHA.size;

const resultados = [];
function afirmar(condicion, mensaje) {
  if (!condicion) throw new Error(mensaje);
}

async function prueba(motor, nombre, fn) {
  const inicio = performance.now();
  try {
    await fn();
    resultados.push({ motor, nombre, ok: true });
    console.log(`  ✓ ${nombre} (${Math.round(performance.now() - inicio)} ms)`);
  } catch (e) {
    resultados.push({ motor, nombre, ok: false, error: String(e?.message ?? e).split('\n')[0] });
    console.log(`  ✗ ${nombre}\n      ${String(e?.message ?? e).split('\n').slice(0, 3).join('\n      ')}`);
  }
}

/** Página nueva que registra errores de consola y respuestas fallidas. */
async function abrir(navegador, opciones = {}) {
  const contexto = await navegador.newContext({
    viewport: { width: 390, height: 844 },
    locale: 'es-ES',
    serviceWorkers: 'block',
    ...opciones,
  });
  const pagina = await contexto.newPage();
  const fallos = [];
  pagina.on('pageerror', (e) => fallos.push(`error: ${e.message} ${(e.stack ?? '').split('\n').slice(0, 4).join(' < ')}`));
  pagina.on('response', (r) => {
    if (r.status() >= 400) fallos.push(`${r.status()} ${r.url()}`);
  });
  return { contexto, pagina, fallos };
}

const ir = async (pagina, hash) => {
  await pagina.goto(BASE + hash);
  await pagina.locator('#contenido h1').first().waitFor();
};
const desborde = (pagina) => pagina.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

/** Avanza por el modo cocina hasta llegar al paso del reloj. */
async function hastaElReloj(pagina) {
  for (let i = 0; i < 15; i += 1) {
    if (await pagina.locator('.reloj').count()) return;
    await pagina.getByRole('button', { name: 'Siguiente' }).click();
  }
  throw new Error('No se llegó al paso de cocción');
}

/** «Mi freidora» con el primer fotograma 3D ya dibujado. */
const visorListo = (pagina) => pagina.locator(".visor[data-estado='listo'] canvas").waitFor({ timeout: 30_000 });
/** Páginas del manual que se ven de verdad. */
const paginasManual = (pagina) =>
  pagina.locator('.manual-paginas img').evaluateAll(async (imagenes) => {
    for (const i of imagenes) i.loading = 'eager';
    await Promise.allSettled(imagenes.map((i) => i.decode()));
    return imagenes.filter((i) => i.naturalWidth > 0).length;
  });
const fotosRotas = (pagina) =>
  pagina.locator('.funcion-foto img').evaluateAll(async (imagenes) => {
    await Promise.allSettled(imagenes.map((i) => i.decode()));
    return 8 - imagenes.filter((i) => i.naturalWidth > 0).length;
  });

/** Espera a que la app quede guardada en el dispositivo; no se anuncia en pantalla. */
async function listaSinConexion(pagina) {
  // El service worker solo queda activo cuando ya ha guardado todo.
  await pagina.evaluate(() => navigator.serviceWorker.ready);
  await pagina.waitForFunction(
    async () => (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated',
    null,
    { timeout: 20_000 },
  );
  afirmar((await pagina.locator('.aviso-app').count()) === 0, 'sale un aviso al abrir la app');
}

/** Botón de una categoría, en la fila que está siempre a la vista. */
const categoria = (pagina, nombre) => pagina.locator('.categorias').getByRole('button', { name: nombre, exact: true });
const zona = (pagina, n) => pagina.locator('.zona-reloj').nth(n - 1);
const estado = (pagina, n) => zona(pagina, n).locator('.estado').innerText();
const tiempo = (pagina, n) => zona(pagina, n).locator('.tiempo').innerText();
async function esperarTiempo(pagina, n, valor) {
  await zona(pagina, n).locator('.tiempo', { hasText: valor }).waitFor({ timeout: 4000 });
}

async function recorrer(nombreMotor) {
  const navegador = await motores[nombreMotor].launch();
  console.log(`\n${nombreMotor} ${navegador.version()}`);
  const P = (nombre, fn) => prueba(nombreMotor, nombre, fn);

  // 1. Navegación y enlace directo en tres anchos ---------------------------
  for (const [ancho, alto] of [
    [320, 640],
    [390, 844],
    [1440, 900],
  ]) {
    await P(`navegación y enlace directo a ${ancho} px`, async () => {
      const { contexto, pagina, fallos } = await abrir(navegador, { viewport: { width: ancho, height: alto } });
      await ir(pagina, '#/recetas/pollo-al-limon');
      afirmar((await pagina.locator('h1').innerText()) === 'Pollo al limón', 'el enlace directo no abre la ficha');
      for (const hash of [
        '#/',
        '#/recetas',
        '#/recetas/pollo-al-limon',
        '#/dos-zonas',
        '#/dos-zonas/tiras-de-pollo-con-patatas-fritas',
        '#/guardadas',
        '#/mi-freidora',
        '#/cocina',
      ]) {
        await ir(pagina, hash);
        if (hash === '#/mi-freidora') await visorListo(pagina);
        const sobra = await desborde(pagina);
        afirmar(sobra <= 0, `desborde horizontal de ${sobra} px en ${hash}`);
        if (nombreMotor === 'chromium' || ancho !== 320) {
          await pagina.screenshot({
            path: join(capturas, `${nombreMotor}-${ancho}-${hash.replace(/[#/]+/g, '_') || 'inicio'}.png`),
            fullPage: false,
          });
        }
      }
      // Navegación principal.
      await ir(pagina, '#/');
      const nav = pagina.getByRole('navigation', { name: 'Principal' });
      for (const [enlace, titulo] of [
        ['Recetas', '¿Qué tienes'],
        ['Dos zonas', 'zonas'],
        ['Guardadas', 'repetir'],
        ['Inicio', '¿Qué toca'],
      ]) {
        await nav.getByRole('link', { name: enlace, exact: true }).click();
        await pagina.locator('h1', { hasText: titulo }).waitFor();
      }
      // Objetivos táctiles de al menos 44 × 44 px.
      for (const hash of ['#/', '#/recetas', '#/recetas/pollo-al-limon', '#/dos-zonas', '#/mi-freidora']) {
        await ir(pagina, hash);
        if (hash === '#/mi-freidora') await visorListo(pagina);
        const pequenos = await pagina.evaluate(() =>
          [...document.querySelectorAll('button, select, .boton, .boton-opcion, .boton-icono, .boton-flotante, .chip, .nav-enlace, .tarjeta-enlace, .fila-menu, summary, label.ingrediente, .volver, .enlace-seccion, input[type=search]')]
            .map((el) => ({ el, r: el.getBoundingClientRect() }))
            .filter(({ el }) => !el.closest('.visor-zonas')) // visibles solo con el teclado
            .filter(({ r }) => r.width > 0 && r.height > 0 && (r.height < 43.5 || r.width < 43.5))
            .map(({ el, r }) => `${el.className || el.tagName} ${Math.round(r.width)}×${Math.round(r.height)}`),
        );
        afirmar(pequenos.length === 0, `objetivos táctiles pequeños en ${hash}: ${pequenos.slice(0, 4).join(', ')}`);
      }
      // Una ruta que no existe muestra una salida, no una pantalla en blanco.
      await ir(pagina, '#/recetas/no-existe');
      await pagina.getByRole('link', { name: 'Ver todas las recetas' }).waitFor();
      afirmar(fallos.length === 0, `errores o respuestas fallidas: ${fallos.join(' | ')}`);
      await contexto.close();
    });
  }

  // 2. Búsqueda, filtros, ficha, raciones y persistencia --------------------
  await P('«salmon» encuentra «salmón» y los filtros se combinan', async () => {
    const { contexto, pagina } = await abrir(navegador);
    await ir(pagina, '#/recetas');
    const total = Number.parseInt(await pagina.getByRole('status').first().innerText(), 10);
    afirmar(total === TOTAL_FICHAS, `se esperaban ${TOTAL_FICHAS} fichas y hay ${total}`);
    await pagina.getByRole('searchbox').fill('salmon');
    await pagina.locator('.tarjeta-titulo', { hasText: 'Salmón con mostaza' }).first().waitFor();
    const titulos = await pagina.locator('.tarjeta-titulo').allInnerTexts();
    afirmar(titulos.length >= 3, 'sin resultados para salmon');
    // Cada resultado lleva salmón en el título o entre sus ingredientes.
    const ajenos = titulos.filter((t) => !/salmon/.test(TEXTO_DE_FICHA.get(t) ?? ''));
    afirmar(ajenos.length === 0, `resultados sin salmón: ${ajenos.join(', ')}`);
    afirmar(titulos.some((t) => t.includes('Salmón')), '«salmon» no encuentra «Salmón»');
    const conSalmon = titulos.length;
    // Los filtros viven en una hoja inferior: se abre, se combinan y se cierra.
    const botonFiltros = pagina.getByRole('button', { name: /^Filtros/ });
    await botonFiltros.click();
    const hoja = pagina.getByRole('dialog', { name: 'Filtros' });
    await hoja.getByRole('button', { name: 'Hasta 20 min' }).click();
    await hoja.getByRole('button', { name: 'Una zona' }).click();
    const filtrados = await pagina.locator('.tarjeta').count();
    afirmar(filtrados > 0 && filtrados < conSalmon, `los filtros no acotan (${conSalmon} → ${filtrados})`);
    afirmar(
      (await hoja.getByRole('button', { name: /^Ver \d+ resultados?$/ }).innerText()) ===
        `Ver ${filtrados} ${filtrados === 1 ? 'resultado' : 'resultados'}`,
      'la hoja no muestra el recuento',
    );
    afirmar(pagina.url().includes('tiempo=20') && pagina.url().includes('q=salmon'), 'los filtros no quedan en la URL');
    // Escape cierra la hoja y devuelve el foco al botón que la abrió.
    await pagina.keyboard.press('Escape');
    await hoja.waitFor({ state: 'hidden' });
    afirmar(
      await botonFiltros.evaluate((el) => el === document.activeElement),
      'el foco no vuelve al botón de filtros',
    );
    afirmar((await botonFiltros.getAttribute('aria-label')) === 'Filtros, 2 activos', 'el botón no indica los filtros activos');
    // «Quitar filtros» borra los de la hoja y respeta la búsqueda, que está a la vista.
    await pagina.getByRole('button', { name: 'Quitar filtros' }).click();
    afirmar((await pagina.locator('.tarjeta').count()) === conSalmon, 'quitar filtros no restaura la búsqueda');
    afirmar((await pagina.getByRole('searchbox').inputValue()) === 'salmon', 'quitar filtros borra la búsqueda');
    afirmar(pagina.url().endsWith('#/recetas?q=salmon'), `quitar filtros deja la URL en ${pagina.url()}`);
    // Búsqueda por ingrediente y categoría.
    await pagina.getByRole('searchbox').fill('OREGANO');
    await categoria(pagina, 'Pollo y pavo').click();
    await pagina.locator('.tarjeta-titulo', { hasText: 'Pollo al limón' }).first().waitFor();
    // Estado vacío con acción.
    await pagina.getByRole('searchbox').fill('zzzz');
    await pagina.getByRole('button', { name: 'Ver todas las recetas' }).click();
    afirmar((await pagina.locator('.estante').count()) === 8, 'el estado vacío no devuelve al inicio de Recetas');
    // Enlace antiguo, sin los parámetros nuevos.
    await ir(pagina, '#/recetas?categoria=postres-desayunos&tiempo=30');
    const postres = await pagina.locator('.tarjeta').count();
    afirmar(postres > 0 && postres < 10, `el enlace antiguo no filtra (${postres})`);
    await contexto.close();
  });

  await P('selector de ingredientes, orden, favorito en la tarjeta y enlace compartido', async () => {
    const { contexto, pagina } = await abrir(navegador, { viewport: { width: 426, height: 923 } });
    // El estado de la referencia se abre con un enlace.
    await ir(pagina, '#/recetas?ingrediente=pollo&orden=tiempo');
    const boton = (nombre) => pagina.locator('.selector').getByRole('button', { name: nombre, exact: true });
    afirmar((await boton('Pollo').getAttribute('aria-pressed')) === 'true', 'Pollo no aparece seleccionado');
    await pagina.getByRole('heading', { name: 'Con pollo', exact: true }).waitFor();
    const orden = pagina.getByRole('button', { name: /^Ordenar por/ });
    const ordenActual = async () => (await orden.innerText()).trim();
    afirmar((await ordenActual()) === 'Menos tiempo', 'el orden del enlace no se aplica');
    const minutos = async () =>
      (await pagina.locator('.tarjeta-tiempo .cifras').allInnerTexts()).map((t) => {
        const h = /(\d+) h/.exec(t);
        const m = /(\d+) min/.exec(t);
        return (h ? Number(h[1]) * 60 : 0) + (m ? Number(m[1]) : 0);
      });
    const conPollo = await minutos();
    afirmar(conPollo.length >= 8, `pocas fichas con pollo: ${conPollo.length}`);
    afirmar(conPollo.every((m, i) => i === 0 || m >= conPollo[i - 1]), `no está ordenado por tiempo: ${conPollo.join(', ')}`);
    const titulosPollo = await pagina.locator('.tarjeta-titulo').allInnerTexts();
    afirmar(
      titulosPollo.every((t) => /\bpollo\b/.test(TEXTO_DE_FICHA.get(t)?.split('|')[1] ?? '')),
      'hay fichas sin pollo entre los ingredientes',
    );
    afirmar(!titulosPollo.some((t) => /pavo/i.test(t)), 'el pavo se cuela entre el pollo');
    afirmar(titulosPollo.some((t) => t.includes(' con ')), 'no aparecen menús de dos zonas con pollo');
    // Sin desborde: la fila de ingredientes se desliza dentro de su marco.
    afirmar((await desborde(pagina)) <= 0, 'desborde horizontal en Recetas');
    const fila = await pagina.locator('.selector').evaluate((el) => ({
      opciones: el.querySelectorAll('button').length,
      desliza: el.scrollWidth > el.clientWidth + 40,
      asoma: el.children[4].getBoundingClientRect().left < el.getBoundingClientRect().right - 15,
      rotas: [...el.querySelectorAll('img')].slice(0, 5).filter((i) => i.complete && !i.naturalWidth).length,
    }));
    afirmar(fila.opciones >= 16 && fila.desliza && fila.asoma && fila.rotas === 0, `selector: ${JSON.stringify(fila)}`);
    // Un ingrediente del final se elige y, al abrir su enlace, queda a la vista.
    await boton('Plátano').click();
    await pagina.getByRole('heading', { name: 'Con plátano', exact: true }).waitFor();
    await pagina.reload();
    await pagina.getByRole('heading', { name: 'Con plátano', exact: true }).waitFor();
    const caja = await boton('Plátano').boundingBox();
    afirmar(caja && caja.x >= -1 && caja.x + caja.width <= 427, 'el ingrediente elegido no queda a la vista');
    await boton('Pollo').click();
    await pagina.getByRole('heading', { name: 'Con pollo', exact: true }).waitFor();
    // Deseleccionar devuelve el catálogo completo.
    await boton('Pollo').click();
    afirmar((await boton('Pollo').getAttribute('aria-pressed')) === 'false', 'Pollo sigue seleccionado');
    await pagina.getByRole('heading', { name: 'Todas', exact: true }).waitFor();
    afirmar((await pagina.locator('.tarjeta').count()) === TOTAL_FICHAS, 'deseleccionar no devuelve la lista completa');
    afirmar(!pagina.url().includes('ingrediente='), 'el ingrediente sigue en la URL');
    // Patata encuentra patatas; el orden por nombre queda en la URL.
    await boton('Patata').click();
    await pagina.getByRole('heading', { name: 'Con patata', exact: true }).waitFor();
    const conPatata = await pagina.locator('.tarjeta-titulo').allInnerTexts();
    afirmar(conPatata.includes('Patatas bravas'), '«Patata» no encuentra «Patatas bravas»');
    afirmar(!conPatata.some((t) => /^Boniato/.test(t)), 'el boniato aparece como patata');
    // El desplegable es propio: se abre, se recorre con las flechas y se cierra con Escape.
    await orden.click();
    const opciones = pagina.getByRole('listbox', { name: 'Ordenar por' });
    // Sin texto de búsqueda no se ofrece «Relevancia».
    afirmar(
      (await opciones.getByRole('option').allInnerTexts()).map((t) => t.trim()).join('|') === 'Caseras primero|Menos tiempo|Nombre',
      'las opciones de orden no son las esperadas',
    );
    afirmar(
      (await opciones.getByRole('option', { selected: true }).innerText()).trim() === 'Menos tiempo',
      'la opción elegida no está marcada',
    );
    await pagina.keyboard.press('Escape');
    await opciones.waitFor({ state: 'hidden' });
    afirmar(await orden.evaluate((el) => el === document.activeElement), 'el foco no vuelve al desplegable');
    await pagina.keyboard.press('ArrowDown');
    await opciones.waitFor();
    await pagina.keyboard.press('End');
    await pagina.keyboard.press('Enter');
    await opciones.waitFor({ state: 'hidden' });
    afirmar((await ordenActual()) === 'Nombre', 'no se elige el orden con el teclado');
    const porNombre = await pagina.locator('.tarjeta-titulo').allInnerTexts();
    afirmar(
      porNombre.join('|') === [...porNombre].sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' })).join('|'),
      'no ordena por nombre',
    );
    afirmar(pagina.url().includes('ingrediente=patata') && pagina.url().includes('orden=nombre'), 'la URL no refleja el estado');
    // El corazón guarda sin navegar.
    const urlLista = pagina.url();
    const corazon = pagina.getByRole('button', { name: 'Guardar Patatas bravas' });
    await corazon.click();
    afirmar((await corazon.getAttribute('aria-pressed')) === 'true', 'el corazón no guarda');
    afirmar(pagina.url() === urlLista, 'el corazón ha navegado');
    // Abrir una ficha desde abajo y volver: misma consulta, selección, orden y desplazamiento.
    const ultima = pagina.locator('.tarjeta-enlace').last();
    await ultima.scrollIntoViewIfNeeded();
    const antes = await pagina.evaluate(() => window.scrollY);
    afirmar(antes > 200, `la lista no se desplaza lo suficiente (${antes})`);
    await ultima.click();
    await pagina.locator('.ficha h1').waitFor();
    afirmar((await pagina.evaluate(() => window.scrollY)) === 0, 'la ficha no empieza arriba');
    await pagina.getByRole('link', { name: 'Volver', exact: true }).click();
    await pagina.getByRole('heading', { name: 'Con patata', exact: true }).waitFor();
    afirmar(pagina.url() === urlLista, `al volver cambia la URL: ${pagina.url()}`);
    afirmar((await ordenActual()) === 'Nombre', 'al volver se pierde el orden');
    afirmar((await boton('Patata').getAttribute('aria-pressed')) === 'true', 'al volver se pierde la selección');
    await pagina.waitForFunction((y) => Math.abs(window.scrollY - y) <= 4, antes, { timeout: 3000 });
    // El favorito sigue tras recargar.
    await pagina.reload();
    await pagina.locator('#contenido h1').waitFor();
    afirmar(
      (await pagina.getByRole('button', { name: 'Guardar Patatas bravas' }).getAttribute('aria-pressed')) === 'true',
      'el favorito de la tarjeta no persiste',
    );
    await contexto.close();
  });

  await P('ficha: raciones, favoritos e ingredientes marcados sobreviven a la recarga', async () => {
    const { contexto, pagina } = await abrir(navegador);
    await ir(pagina, '#/recetas/pollo-al-limon');
    const primero = pagina.locator('.ingrediente').first();
    afirmar((await primero.innerText()).includes('2 pechugas'), 'cantidad base inesperada');
    const tiempoAntes = await pagina.locator('.zona-ajustes .ajustes').innerText();
    await pagina.getByRole('button', { name: 'Más raciones' }).click();
    await pagina.getByRole('button', { name: 'Más raciones' }).click();
    afirmar((await primero.innerText()).includes('4 pechugas'), 'las cantidades no se escalan');
    afirmar((await pagina.locator('.reparto').innerText()).includes('Match Cook'), 'no explica el reparto en dos zonas');
    afirmar(
      (await pagina.locator('.zona-ajustes .ajustes').innerText()) === tiempoAntes,
      'el tiempo o la temperatura cambian con las raciones',
    );
    await primero.locator('input').check();
    await pagina.locator('.ingrediente').nth(3).locator('input').check();
    await pagina.getByRole('button', { name: 'Guardar', exact: true }).click();
    await pagina.getByRole('button', { name: 'Guardar', exact: true, pressed: true }).waitFor();
    await pagina.reload();
    await pagina.locator('h1').waitFor();
    afirmar(await pagina.locator('.ingrediente input').first().isChecked(), 'el ingrediente marcado se pierde');
    afirmar(await pagina.locator('.ingrediente input').nth(3).isChecked(), 'el segundo ingrediente marcado se pierde');
    afirmar(!(await pagina.locator('.ingrediente input').nth(1).isChecked()), 'aparece marcado uno que no lo estaba');
    afirmar((await pagina.locator('.raciones-valor').innerText()).startsWith('4'), 'las raciones no se conservan');
    await pagina.getByRole('button', { name: 'Guardar', exact: true, pressed: true }).waitFor();
    await ir(pagina, '#/guardadas');
    await pagina.locator('.tarjeta-titulo', { hasText: 'Pollo al limón' }).waitFor();
    // Almacenamiento dañado: la app se recupera con los valores por defecto.
    await pagina.evaluate(() => {
      localStorage.setItem('alpunto.v1.favoritos', '{esto no es json');
      localStorage.setItem('alpunto.v1.cocina', '{"v":1,"paso":"x"}');
      localStorage.setItem('alpunto.v1.ingredientes-marcados', '[1,2,3]');
    });
    await pagina.reload();
    await pagina.getByRole('heading', { name: 'Aún no has guardado nada' }).waitFor();
    await ir(pagina, '#/recetas/pollo-al-limon');
    afirmar(!(await pagina.locator('.ingrediente input').first().isChecked()), 'no se recupera de marcas dañadas');
    // Max Crisp: nunca en dos zonas ni con Match Cook.
    await ir(pagina, '#/recetas/patatas-fritas-congeladas');
    for (let i = 0; i < 2; i += 1) await pagina.getByRole('button', { name: 'Más raciones' }).click();
    const reparto = await pagina.locator('.reparto').innerText();
    afirmar(/Max Crisp solo funciona en una zona a la vez y no admite Match Cook/.test(reparto), `reparto: ${reparto}`);
    afirmar((await pagina.locator('.zona-ajustes .sobretitulo').innerText()) === 'Zona 1', 'ofrece Max Crisp en dos zonas');
    await contexto.close();
  });

  await P('teclado y modo oscuro', async () => {
    const { contexto, pagina } = await abrir(navegador, { viewport: { width: 1280, height: 800 }, colorScheme: 'dark' });
    await ir(pagina, '#/');
    const fondo = await pagina.evaluate(() => getComputedStyle(document.body).backgroundColor);
    afirmar(fondo === 'rgb(17, 17, 19)', `fondo oscuro inesperado: ${fondo}`);
    const tinta = await pagina.evaluate(() => getComputedStyle(document.body).color);
    afirmar(tinta === 'rgb(245, 245, 246)', `texto oscuro inesperado: ${tinta}`);
    await pagina.screenshot({ path: join(capturas, `${nombreMotor}-oscuro-inicio.png`) });
    // En WebKit, Tab solo recorre enlaces con Alt (preferencia de macOS).
    const tab = nombreMotor === 'webkit' ? 'Alt+Tab' : 'Tab';
    await pagina.keyboard.press(tab);
    afirmar(
      (await pagina.evaluate(() => document.activeElement?.textContent?.trim())) === 'Saltar al contenido',
      'el primer foco no es el enlace de salto',
    );
    let llego = false;
    for (let i = 0; i < 8 && !llego; i += 1) {
      await pagina.keyboard.press(tab);
      llego = (await pagina.evaluate(() => document.activeElement?.textContent?.trim())) === 'Recetas';
    }
    afirmar(llego, 'no se llega a «Recetas» con el teclado');
    const contorno = await pagina.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
    afirmar(contorno !== 'none', 'el foco no es visible');
    await pagina.keyboard.press('Enter');
    await pagina.locator('h1', { hasText: '¿Qué tienes' }).waitFor();
    afirmar(await pagina.evaluate(() => document.activeElement?.tagName === 'H1'), 'el foco no pasa al título de la página');
    // Buscar y abrir una ficha solo con teclado.
    await pagina.getByRole('searchbox').focus();
    await pagina.keyboard.type('merluza con costra');
    await pagina.locator('.tarjeta-enlace').first().focus();
    await pagina.keyboard.press('Enter');
    await pagina.locator('h1', { hasText: 'Merluza con costra' }).waitFor();
    await pagina.getByRole('button', { name: 'Guardar', exact: true }).focus();
    await pagina.keyboard.press('Space');
    await pagina.getByRole('button', { name: 'Guardar', exact: true, pressed: true }).waitFor();
    await pagina.locator('.ingrediente input').first().focus();
    await pagina.keyboard.press('Space');
    afirmar(await pagina.locator('.ingrediente input').first().isChecked(), 'no se marca un ingrediente con el teclado');
    await pagina.screenshot({ path: join(capturas, `${nombreMotor}-oscuro-ficha.png`) });
    await contexto.close();
  });

  // 3. Reloj de dos zonas ---------------------------------------------------
  await P('menú M01: 35 min en total, 20 de cocción, pollo 18 min con 2 de espera', async () => {
    const { contexto, pagina } = await abrir(navegador);
    await ir(pagina, '#/dos-zonas');
    const tarjeta = pagina.locator('.tarjeta-menu', { hasText: 'Pollo al limón con patatas baby' });
    afirmar((await tarjeta.locator('.tarjeta-tiempo .cifras').innerText()) === '35 min', 'el menú no dura 35 min en la lista');
    const zonas = await tarjeta.locator('.zona-breve').allInnerTexts();
    afirmar(zonas.length === 2, `preparaciones en la tarjeta: ${zonas.length}`);
    afirmar(/Pollo al limón/.test(zonas[0]) && /18 min · espera 2 min/.test(zonas[0]), `zona 1: ${zonas[0]}`);
    afirmar(/Patatas baby/.test(zonas[1]) && /20 min/.test(zonas[1]) && !/espera/.test(zonas[1]), `zona 2: ${zonas[1]}`);
    await tarjeta.getByRole('link').click();
    await pagina.locator('h1', { hasText: 'Pollo al limón con patatas baby' }).waitFor();
    afirmar((await pagina.locator('.ficha-cabecera .tarjeta-tiempo').innerText()).includes('35 min en total'), 'total distinto de 35 min');
    const datos = await pagina.locator('.ficha-ajustes').innerText();
    afirmar(datos.includes('Smart Finish · 20 min'), `cocción: ${datos}`);
    const pie = await pagina.locator('.barras figcaption').innerText();
    afirmar(/empieza la zona 2; la zona 1 se activa a los 2 min\. Total, 20 min/.test(pie), `Smart Finish: ${pie}`);
    // Las barras acaban juntas: la del pollo lleva un tramo de espera delante.
    const barras = await pagina.locator('.barra-fila').evaluateAll((filas) =>
      filas.map((f) => {
        const pista = f.querySelector('.barra-pista').getBoundingClientRect();
        const coccion = f.querySelector('.barra-coccion').getBoundingClientRect();
        return { fin: Math.round(pista.right - coccion.right), ancho: coccion.width, espera: !!f.querySelector('.barra-espera') };
      }),
    );
    afirmar(barras.every((b) => b.fin === 0), 'las barras no acaban a la vez');
    afirmar(barras[0].espera && !barras[1].espera && barras[0].ancho < barras[1].ancho, 'la espera no está en la zona 1');
    await contexto.close();
  });

  await P('Smart Finish 22 y 14: espera de 8 min, mismo final, avisos, pausa, ajuste y restauración', async () => {
    const { contexto, pagina, fallos } = await abrir(navegador);
    await pagina.clock.install({ time: new Date('2026-12-19T20:00:00') });
    await ir(pagina, '#/dos-zonas/tiras-de-pollo-con-patatas-fritas');
    const resumen = await pagina.locator('.barras figcaption').innerText();
    afirmar(/empieza la zona 2; la zona 1 se activa a los 8 min\. Total, 22 min/.test(resumen), `resumen: ${resumen}`);
    await pagina.getByRole('button', { name: 'Empezar a cocinar' }).click();
    await pagina.locator('.cocina').waitFor();
    // Anterior y Siguiente.
    await pagina.getByRole('button', { name: 'Siguiente' }).click();
    await pagina.getByText('Paso 2 de').waitFor();
    await pagina.getByRole('button', { name: 'Anterior' }).click();
    await pagina.getByText('Paso 1 de').waitFor();
    await hastaElReloj(pagina);
    afirmar((await estado(pagina, 1)) === 'Sin iniciar', 'estado inicial');
    await pagina.getByRole('button', { name: 'Iniciar' }).click();
    await esperarTiempo(pagina, 2, '22:00');
    afirmar((await estado(pagina, 1)) === 'En espera', `zona 1: ${await estado(pagina, 1)}`);
    afirmar((await estado(pagina, 2)) === 'Cocinando', `zona 2: ${await estado(pagina, 2)}`);
    afirmar((await zona(pagina, 1).innerText()).includes('Empieza en 08:00'), 'no indica la espera de 8 min');

    // A los 8 min arranca la zona 1 y a las dos les queda lo mismo.
    await pagina.clock.fastForward(8 * MIN);
    await esperarTiempo(pagina, 1, '14:00');
    await esperarTiempo(pagina, 2, '14:00');
    afirmar((await estado(pagina, 1)) === 'Cocinando', 'la zona 1 no arranca a los 8 min');
    // Aviso del minuto 8 de la zona 2 (cuenta desde su inicio).
    const avisos = pagina.locator('.cocina-avisos .aviso-cocina');
    await avisos.first().waitFor();
    afirmar((await avisos.count()) === 1, `avisos a los 8 min: ${await avisos.count()}`);
    afirmar((await avisos.first().innerText()).includes('Zona 2'), 'el aviso no es de la zona 2');
    await pagina.screenshot({ path: join(capturas, `${nombreMotor}-cocina-reloj.png`), fullPage: true });
    await avisos.first().getByRole('button', { name: 'Hecho' }).click();
    await pagina.waitForFunction(() => document.querySelectorAll('.cocina-avisos .aviso-cocina').length === 0);

    // Pausa y reanudación: el tiempo en pausa no cuenta.
    await pagina.getByRole('button', { name: 'Pausar' }).click();
    await pagina.clock.fastForward(5 * MIN);
    await pagina.waitForTimeout(400);
    afirmar((await tiempo(pagina, 2)) === '14:00', `en pausa avanza: ${await tiempo(pagina, 2)}`);
    afirmar((await estado(pagina, 2)) === 'En pausa', 'no muestra la pausa');
    await pagina.getByRole('button', { name: 'Reanudar' }).click();

    // Segundo plano: 7 min sin que nadie «cuente» y una recarga en medio.
    await pagina.clock.fastForward(7 * MIN);
    await pagina.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await esperarTiempo(pagina, 2, '07:00');
    // Minuto 15 del plan: aviso del minuto 7 de la zona 1 (8 de espera + 7) y del 15 de la zona 2.
    await pagina.waitForFunction(() => document.querySelectorAll('.cocina-avisos .aviso-cocina').length === 2);
    const textos = await avisos.allInnerTexts();
    afirmar(textos.some((t) => t.includes('Zona 1') && t.includes('minuto 7')), `falta el aviso de la zona 1: ${textos}`);
    afirmar(textos.some((t) => t.includes('Zona 2') && t.includes('minuto 15')), `falta el aviso de la zona 2: ${textos}`);

    // Sesión restaurada tras recargar: mismos tiempos y avisos pendientes.
    await pagina.reload();
    await pagina.locator('.reloj').waitFor();
    await esperarTiempo(pagina, 1, '07:00');
    afirmar((await estado(pagina, 1)) === 'Cocinando', 'tras recargar no sigue cocinando');
    afirmar((await avisos.count()) === 2, 'los avisos pendientes se pierden al recargar');
    for (let i = 0; i < 2; i += 1) await avisos.first().getByRole('button', { name: 'Hecho' }).click();

    // Ajuste de minutos por zona.
    await zona(pagina, 1).getByRole('button', { name: '+1 min' }).click();
    await esperarTiempo(pagina, 1, '08:00');
    afirmar((await tiempo(pagina, 2)) === '07:00', 'el ajuste toca la otra zona');
    await zona(pagina, 1).getByRole('button', { name: '−1 min' }).click();
    await esperarTiempo(pagina, 1, '07:00');

    // Desde otra pantalla se puede retomar.
    await ir(pagina, '#/guardadas');
    await pagina.getByRole('link', { name: /Retomar|Estás cocinando/ }).first().click();
    await pagina.locator('.reloj').waitFor();

    // Final: tiempo cumplido y comprobación del punto.
    await pagina.clock.fastForward(7 * MIN + 2000);
    await pagina.locator('.comprobacion-activa').waitFor();
    afirmar((await estado(pagina, 1)) === 'Terminada' && (await estado(pagina, 2)) === 'Terminada', 'no terminan a la vez');
    const comprobacion = await pagina.locator('.comprobacion').innerText();
    afirmar(comprobacion.includes('74 °C'), 'la comprobación final no cita el criterio de aves');
    await pagina.screenshot({ path: join(capturas, `${nombreMotor}-cocina-final.png`), fullPage: true });
    // +1 min con el reloj terminado lo vuelve a poner en marcha.
    await zona(pagina, 2).getByRole('button', { name: '+1 min' }).click();
    await pagina.waitForFunction(() => document.querySelectorAll('.zona-reloj .estado')[1]?.textContent === 'Cocinando');
    afirmar((await estado(pagina, 1)) === 'Terminada', 'la otra zona no debería reactivarse');
    // Reiniciar pide confirmación.
    await pagina.getByRole('button', { name: 'Reiniciar' }).click();
    await pagina.getByRole('button', { name: 'Sí, reiniciar' }).click();
    await esperarTiempo(pagina, 2, '22:00');
    afirmar((await estado(pagina, 2)) === 'Sin iniciar', 'reiniciar no vuelve al principio');
    afirmar(fallos.length === 0, `errores: ${fallos.join(' | ')}`);
    await contexto.close();
  });

  await P('empate en Smart Finish, Match Cook y receta individual', async () => {
    const { contexto, pagina } = await abrir(navegador);
    await pagina.clock.install({ time: new Date('2026-12-19T20:00:00') });
    // Empate: 22 y 22 con temperaturas distintas.
    await ir(pagina, '#/dos-zonas/pollo-a-la-mostaza-con-calabaza-asada');
    afirmar((await pagina.locator('.barras figcaption').innerText()).includes('empiezan a la vez'), 'no explica el empate');
    await pagina.getByRole('button', { name: 'Empezar a cocinar' }).click();
    await hastaElReloj(pagina);
    await pagina.getByRole('button', { name: 'Iniciar' }).click();
    await esperarTiempo(pagina, 1, '22:00');
    afirmar((await estado(pagina, 1)) === 'Cocinando' && (await estado(pagina, 2)) === 'Cocinando', 'en empate no arrancan las dos');
    // Match Cook: mismos ajustes, sin espera. Empezar otra sesión pide confirmación.
    await ir(pagina, '#/dos-zonas/salmon-con-mostaza-y-esparragos');
    await pagina.getByRole('button', { name: 'Empezar a cocinar' }).click();
    await pagina.getByRole('alertdialog').getByRole('button', { name: 'Empezar esta' }).click();
    await pagina.locator('.cocina').waitFor();
    for (let i = 0; i < 12 && !(await pagina.getByText('Pulsa Match Cook para copiar').count()); i += 1) {
      await pagina.getByRole('button', { name: 'Siguiente' }).click();
    }
    await pagina.getByText('Pulsa Match Cook para copiar').waitFor();
    await hastaElReloj(pagina);
    await pagina.getByRole('button', { name: 'Iniciar' }).click();
    await esperarTiempo(pagina, 2, '10:00');
    afirmar((await estado(pagina, 1)) === 'Cocinando' && (await estado(pagina, 2)) === 'Cocinando', 'Match Cook con espera');
    // Receta individual: un solo reloj, aviso a mitad y fin.
    await ir(pagina, '#/recetas/pollo-al-limon');
    await pagina.getByRole('button', { name: 'Empezar a cocinar' }).click();
    await pagina.getByRole('alertdialog').getByRole('button', { name: 'Empezar esta' }).click();
    await hastaElReloj(pagina);
    afirmar((await pagina.locator('.zona-reloj').count()) === 1, 'una receta individual debe tener un reloj');
    await pagina.getByRole('button', { name: 'Iniciar' }).click();
    await pagina.clock.fastForward(9 * MIN);
    await pagina.locator('.cocina-avisos .aviso-cocina').waitFor();
    await pagina.clock.fastForward(9 * MIN + 1000);
    await pagina.locator('.comprobacion-activa').waitFor();
    // Hasta el final y terminar: la sesión se cierra.
    for (let i = 0; i < 8 && (await pagina.getByRole('button', { name: 'Siguiente' }).count()); i += 1) {
      await pagina.getByRole('button', { name: 'Siguiente' }).click();
    }
    await pagina.locator('.cocina-nav').getByRole('link', { name: 'Terminar' }).click();
    await pagina.locator('h1', { hasText: 'Pollo al limón' }).waitFor();
    await ir(pagina, '#/cocina');
    await pagina.getByRole('heading', { name: 'No hay nada en marcha' }).waitFor();
    await contexto.close();
  });

  // 4. PWA: manifest, iconos, sin conexión y actualización -------------------
  await P('navegación: avanzar abre arriba, volver recupera la lista y la pestaña activa la reinicia', async () => {
    const { contexto, pagina, fallos } = await abrir(navegador);
    const y = () => pagina.evaluate(() => Math.round(window.scrollY));
    const tocarVisible = () =>
      pagina.evaluate(() => {
        const enlaces = [...document.querySelectorAll('.rejilla a[href^="#/"]')];
        const visible = enlaces.find((e) => {
          const r = e.getBoundingClientRect();
          return r.top > 140 && r.bottom < window.innerHeight - 140;
        });
        visible?.click();
        return visible?.getAttribute('href') ?? null;
      });
    await ir(pagina, '#/recetas?orden=caseras');
    await pagina.evaluate(() => window.scrollTo(0, 1500));
    await pagina.waitForTimeout(150);
    const ficha = await tocarVisible();
    afirmar(ficha !== null, 'no hay ninguna tarjeta visible que tocar');
    await pagina.waitForFunction((h) => window.location.hash === h, ficha);
    await pagina.locator('#contenido h1').waitFor();
    afirmar((await y()) === 0, `la ficha abre a media página (y=${await y()})`);
    await pagina.evaluate(() => window.scrollTo(0, 700));
    await pagina.waitForTimeout(150);
    await pagina.goBack();
    await pagina.locator('.tarjeta').first().waitFor();
    await pagina.waitForFunction(() => Math.abs(window.scrollY - 1500) < 4);
    // La misma ficha, abierta otra vez, no recuerda dónde se dejó.
    await tocarVisible();
    await pagina.waitForFunction((h) => window.location.hash === h, ficha);
    await pagina.waitForTimeout(150);
    afirmar((await y()) === 0, `al reabrir la ficha se queda a media página (y=${await y()})`);
    // Otra pestaña y vuelta: la lista empieza arriba. En la ficha, el sitio de las pestañas es de «Empezar a cocinar».
    await pagina.getByRole('link', { name: 'Volver', exact: true }).click();
    await pagina.locator('.rejilla').waitFor();
    await pagina.locator('.nav').getByRole('link', { name: 'Inicio', exact: true }).click();
    await pagina.getByRole('heading', { level: 1 }).waitFor();
    await pagina.locator('.nav').getByRole('link', { name: 'Recetas', exact: true }).click();
    await pagina.locator('.tarjeta').first().waitFor();
    await pagina.waitForTimeout(150);
    afirmar((await y()) === 0, `la pestaña Recetas abre a media página (y=${await y()})`);
    // Tocar la pestaña en la que ya se está limpia la búsqueda y sube arriba, sin crear historial.
    await pagina.getByRole('searchbox').fill('pollo');
    await pagina.waitForFunction(() => window.location.hash === '#/recetas?q=pollo');
    await pagina.evaluate(() => window.scrollTo(0, 600));
    const entradas = await pagina.evaluate(() => window.history.length);
    await pagina.locator('.nav').getByRole('link', { name: 'Recetas', exact: true }).click();
    await pagina.waitForFunction(() => window.location.hash === '#/recetas' && window.scrollY === 0);
    afirmar((await pagina.getByRole('searchbox').inputValue()) === '', 'la pestaña activa no limpia la búsqueda');
    afirmar((await pagina.locator('.estante').count()) === 8, 'la pestaña activa no restaura las categorías');
    afirmar((await pagina.evaluate(() => window.history.length)) === entradas, 'la pestaña activa añade historial');
    // Con la hoja de filtros abierta, la lista de detrás no se mueve.
    await pagina.getByRole('button', { name: /^Filtros/ }).click();
    await pagina.getByRole('dialog', { name: 'Filtros' }).waitFor();
    await pagina.mouse.move(195, 60);
    await pagina.mouse.wheel(0, 900);
    await pagina.waitForTimeout(200);
    afirmar((await y()) === 0, `la lista se desplaza bajo la hoja (y=${await y()})`);
    afirmar(fallos.length === 0, `errores: ${fallos.join(' | ')}`);
    await contexto.close();
  });

  await P('cocina: el HOLD se recalcula antes de iniciar y el final vuelve a avisar tras añadir tiempo', async () => {
    const { contexto, pagina, fallos } = await abrir(navegador);
    await pagina.addInitScript(() => {
      window.__vibraciones = 0;
      Object.defineProperty(navigator, 'vibrate', {
        configurable: true,
        value: () => {
          window.__vibraciones += 1;
          return true;
        },
      });
    });
    const vibraciones = () => pagina.evaluate(() => window.__vibraciones);
    await pagina.clock.install({ time: new Date('2026-12-19T20:00:00') });
    // Menú 22 y 14: la zona 1 espera 8 min; con dos minutos menos en la zona 2, espera 6.
    await ir(pagina, '#/dos-zonas/tiras-de-pollo-con-patatas-fritas');
    await pagina.getByRole('button', { name: 'Empezar a cocinar' }).click();
    await hastaElReloj(pagina);
    afirmar((await zona(pagina, 1).innerText()).includes('Esperará 8 min en HOLD'), 'no anuncia la espera de 8 min');
    for (let i = 0; i < 2; i += 1) await zona(pagina, 2).getByRole('button', { name: '−1 min' }).click();
    await esperarTiempo(pagina, 2, '20:00');
    afirmar(
      (await zona(pagina, 1).innerText()).includes('Esperará 6 min en HOLD'),
      `la espera no se recalcula: ${(await zona(pagina, 1).innerText()).replace(/\n/g, ' ')}`,
    );
    await pagina.getByRole('button', { name: 'Iniciar' }).click();
    await esperarTiempo(pagina, 2, '20:00');
    afirmar((await zona(pagina, 1).innerText()).includes('Empieza en 06:00'), 'el HOLD en marcha no es de 6 min');
    // Receta individual: al terminar avisa; con «+1 min» vuelve a avisar al acabar de nuevo.
    await ir(pagina, '#/recetas/pollo-al-limon');
    await pagina.getByRole('button', { name: 'Empezar a cocinar' }).click();
    await pagina.getByRole('alertdialog').getByRole('button', { name: 'Empezar esta' }).click();
    await hastaElReloj(pagina);
    await pagina.getByRole('button', { name: 'Iniciar' }).click();
    await pagina.clock.fastForward(18 * MIN + 1000);
    await pagina.locator('.comprobacion-activa').waitFor();
    // Con el tiempo cumplido, el «dale la vuelta» sin atender ya no se enseña.
    afirmar((await pagina.locator('.cocina-avisos .aviso-cocina').count()) === 0, 'quedan avisos intermedios tras terminar');
    const trasElFinal = await vibraciones();
    afirmar(trasElFinal >= 1, 'el final no avisa');
    await zona(pagina, 1).getByRole('button', { name: '+1 min' }).click();
    await pagina.waitForFunction(() => document.querySelector('.zona-reloj .estado')?.textContent === 'Cocinando');
    await pagina.clock.fastForward(MIN + 1000);
    await pagina.waitForFunction(() => document.querySelector('.zona-reloj .estado')?.textContent === 'Terminada');
    await pagina.waitForFunction((n) => window.__vibraciones > n, trasElFinal);
    // Tras reiniciar, la segunda tanda también avisa al terminar.
    const antesDeLaTanda = await vibraciones();
    await pagina.getByRole('button', { name: 'Reiniciar' }).click();
    await pagina.getByRole('button', { name: 'Sí, reiniciar' }).click();
    await pagina.getByRole('button', { name: 'Iniciar' }).click();
    await pagina.clock.fastForward(18 * MIN + 1000);
    await pagina.waitForFunction(() => document.querySelector('.zona-reloj .estado')?.textContent === 'Terminada');
    await pagina.waitForFunction((n) => window.__vibraciones > n, antesDeLaTanda);
    // En el último paso ya no queda el aviso de «Tiempo cumplido» ni un segundo botón de terminar.
    for (let i = 0; i < 8 && (await pagina.getByRole('button', { name: 'Siguiente' }).count()); i += 1) {
      await pagina.getByRole('button', { name: 'Siguiente' }).click();
    }
    await pagina.getByRole('heading', { name: '¡Listo! Buen provecho.' }).waitFor();
    afirmar((await pagina.locator('.aviso-fin').count()) === 0, 'el aviso de tiempo cumplido sigue en el último paso');
    afirmar((await pagina.getByRole('link', { name: /Terminar/ }).count()) === 1, 'hay más de un botón para terminar');
    afirmar(fallos.length === 0, `errores: ${fallos.join(' | ')}`);
    await contexto.close();
  });

  await P('manifest, iconos y rutas bajo /airfryer/', async () => {
    const { contexto, pagina } = await abrir(navegador);
    await ir(pagina, '#/');
    afirmar((await pagina.locator('html').getAttribute('lang')) === 'es-ES', 'lang distinto de es-ES');
    const enlace = await pagina.locator('link[rel=manifest]').getAttribute('href');
    const manifest = await (await pagina.request.get(new URL(enlace, BASE).href)).json();
    afirmar(manifest.start_url === '/airfryer/' && manifest.scope === '/airfryer/', 'start_url o scope incorrectos');
    afirmar(manifest.display === 'standalone' && manifest.lang === 'es-ES', 'display o lang incorrectos');
    const esperados = { 'icons/icon-192.png': ['192x192', 'any'], 'icons/icon-512.png': ['512x512', 'any'], 'icons/icon-maskable-512.png': ['512x512', 'maskable'] };
    afirmar(manifest.icons.length === 3, 'número de iconos inesperado');
    for (const icono of manifest.icons) {
      const [tamano, proposito] = esperados[icono.src] ?? [];
      afirmar(icono.sizes === tamano && icono.purpose === proposito, `icono mal declarado: ${JSON.stringify(icono)}`);
      const r = await pagina.request.get(new URL(icono.src, new URL(enlace, BASE)).href);
      afirmar(r.ok() && r.headers()['content-type'] === 'image/png', `no carga ${icono.src}`);
    }
    const apple = pagina.locator('link[rel=apple-touch-icon]');
    afirmar((await apple.getAttribute('href')) === '/airfryer/icons/apple-touch-icon.png', 'apple-touch-icon mal enlazado');
    afirmar((await apple.getAttribute('sizes')) === '180x180', 'apple-touch-icon sin tamaño');
    for (const ruta of ['icons/apple-touch-icon.png', 'favicon.ico', 'sw.js']) {
      afirmar((await pagina.request.get(BASE + ruta)).ok(), `no carga ${ruta}`);
    }
    await contexto.close();
  });

  await P('pasta: filtro, búsqueda, aviso de la olla, raciones, guardar y reloj', async () => {
    const { contexto, pagina, fallos } = await abrir(navegador, { viewport: { width: 390, height: 800 } });
    const tarjetas = pagina.locator('.tarjeta');
    await ir(pagina, '#/recetas');
    await categoria(pagina, 'Pasta').click();
    await pagina.waitForFunction(() => document.querySelectorAll('.tarjeta').length === 8);
    for (const [texto, titulo] of [
      ['lasaña', 'Lasaña de carne'],
      ['espaguetis', 'Espaguetis con gambas al ajillo'],
      ['rigatoni', 'Rigatoni con albóndigas'],
      ['canelones', 'Canelones de pollo asado'],
    ]) {
      await ir(pagina, '#/');
      await ir(pagina, '#/recetas');
      await pagina.getByRole('searchbox').fill(texto);
      await pagina.waitForFunction(() => document.querySelectorAll('.tarjeta').length === 1);
      afirmar((await tarjetas.first().innerText()).includes(titulo), `«${texto}» no encuentra ${titulo}`);
    }
    await ir(pagina, '#/recetas/macarrones-con-chorizo-y-tomate');
    // Se lee al abrir la ficha, sin desplazarse y por encima del botón de empezar.
    const aparte = await pagina.locator('.aparte').boundingBox();
    const empezar = await pagina.getByRole('button', { name: 'Empezar a cocinar' }).boundingBox();
    afirmar(aparte.y + aparte.height < empezar.y, 'el aviso de la olla no sale antes de empezar');
    const datos = await pagina.locator('.ficha-cabecera').innerText();
    afirmar(/180 °C · 18 min/.test(datos) && /25 min de preparación/.test(datos), `tiempos: ${datos}`);
    afirmar((await pagina.locator('.tarjeta-tiempo').innerText()).includes('46 min en total'), 'el total no suma la olla');
    await pagina.getByRole('button', { name: 'Más raciones' }).click();
    await pagina.getByRole('button', { name: 'Más raciones' }).click();
    const lista = await pagina.locator('.ingredientes').innerText();
    afirmar(/320 g de macarrones/.test(lista) && lista.includes('peso en seco'), `raciones: ${lista.slice(0, 80)}`);
    afirmar((await pagina.locator('.reparto').innerText()).includes('Match Cook'), 'no explica el reparto en dos zonas');
    await pagina.getByRole('button', { name: 'Guardar', exact: true }).click();
    await ir(pagina, '#/guardadas');
    await pagina.getByText('Macarrones con chorizo y tomate').first().waitFor();
    // El reloj es el de la freidora, no el tiempo total.
    await ir(pagina, '#/recetas/espaguetis-con-gambas-al-ajillo');
    await pagina.getByRole('button', { name: 'Empezar a cocinar' }).click();
    await pagina.getByText('pon a hervir una olla').first().waitFor();
    await hastaElReloj(pagina);
    await pagina.getByRole('button', { name: 'Iniciar' }).click();
    afirmar(/^0?[34]:/.test(await tiempo(pagina, 1)), `el reloj marca ${await tiempo(pagina, 1)}`);
    afirmar(fallos.length === 0, fallos.join('; '));
    await contexto.close();
  });

  await P('recetas por categorías, caseras primero y menús con sus dos fotos', async () => {
    const { contexto, pagina, fallos } = await abrir(navegador, { viewport: { width: 390, height: 800 } });
    await ir(pagina, '#/recetas');
    afirmar((await pagina.locator('.estante').count()) === 8, 'no hay una fila por categoría');
    const alto = await pagina.evaluate(() => document.documentElement.scrollHeight);
    afirmar(alto < 800 * 5, `Recetas mide ${alto} px de alto`);
    // «Ver las 16» abre la categoría entera, arriba, y «Todo» vuelve.
    await pagina.evaluate(() => window.scrollTo(0, 900));
    await pagina.getByRole('button', { name: 'Ver las 14 de Carnes' }).click();
    await pagina.getByRole('heading', { name: 'Carnes', exact: true }).waitFor();
    afirmar((await pagina.locator('.tarjeta').count()) === 14, 'la categoría no sale entera');
    afirmar((await pagina.evaluate(() => window.scrollY)) === 0, 'la categoría no abre arriba');
    afirmar((await categoria(pagina, 'Carnes').getAttribute('aria-pressed')) === 'true', 'la categoría no queda marcada');
    afirmar(pagina.url().endsWith('?categoria=carnes'), 'la categoría no queda en la URL');
    // Los congelados van detrás de lo casero.
    await categoria(pagina, 'Picoteo').click();
    await pagina.getByRole('heading', { name: 'Picoteo', exact: true }).waitFor();
    const picoteo = await pagina.locator('.tarjeta-titulo').allInnerTexts();
    const congelados = picoteo.map((t) => /congelad/i.test(t));
    afirmar(congelados.includes(true) && congelados.indexOf(true) > congelados.lastIndexOf(false) - 1, `orden: ${picoteo.join(', ')}`);
    await categoria(pagina, 'Todo').click();
    await pagina.locator('.estante').first().waitFor();
    // Lista completa, si se quiere.
    await pagina.getByRole('button', { name: `Ver las ${TOTAL_FICHAS} en una lista` }).click();
    await pagina.locator('.rejilla').waitFor();
    afirmar((await pagina.locator('.tarjeta').count()) === TOTAL_FICHAS, 'la lista no está completa');
    // Cada menú enseña sus dos platos.
    await ir(pagina, '#/dos-zonas');
    const dobles = await pagina.locator('.tarjeta-menu .portada').evaluateAll((p) => p.map((x) => new Set([...x.querySelectorAll('img')].map((i) => i.src)).size));
    afirmar(dobles.length === 20 && dobles.every((n) => n === 2), `fotos por menú: ${dobles.join(', ')}`);
    afirmar(fallos.length === 0, fallos.join('; '));
    await contexto.close();
  });

  await P('empezar siempre a mano, ingredientes en cada paso, cajón fuera y un solo botón principal', async () => {
    const { contexto, pagina, fallos } = await abrir(navegador, { viewport: { width: 390, height: 800 }, reducedMotion: 'reduce' });
    await pagina.clock.install({ time: new Date('2026-12-19T20:00:00') });
    await ir(pagina, '#/recetas/pollo-al-limon');
    const empezar = pagina.getByRole('button', { name: 'Empezar a cocinar' });
    const visible = async () => {
      const c = await empezar.boundingBox();
      return c !== null && c.y > 0 && c.y + c.height <= 800;
    };
    afirmar(await visible(), '«Empezar a cocinar» no se ve al abrir la ficha');
    await pagina.evaluate(() => window.scrollTo(0, 99999));
    await pagina.waitForTimeout(150);
    afirmar(await visible(), '«Empezar a cocinar» se pierde al bajar');
    // Lo último de la ficha no queda debajo de la barra.
    const fin = await pagina.locator('.referencias').boundingBox();
    const barra = await pagina.locator('.ficha > .acciones').boundingBox();
    afirmar(fin.y + fin.height <= barra.y, 'la barra tapa el final de la ficha');
    await pagina.getByRole('button', { name: 'Más raciones' }).click();
    await pagina.getByRole('button', { name: 'Más raciones' }).click();
    await empezar.click();
    const ingredientes = pagina.getByRole('list', { name: 'Ingredientes de este paso' });
    afirmar(/4 pechugas de pollo/.test(await ingredientes.innerText()), 'el paso 1 no lleva las pechugas para cuatro');
    await pagina.getByRole('button', { name: 'Siguiente' }).click();
    await pagina.getByText('Paso 2 de').waitFor();
    afirmar(/60 ml de zumo de limón/.test(await ingredientes.innerText()), `paso 2: ${await ingredientes.innerText()}`);
    afirmar((await ingredientes.getByRole('listitem').count()) === 6, 'faltan ingredientes en el paso 2');
    // Para cuatro van los dos recipientes: los dos salen.
    for (let i = 0; i < 6 && !(await pagina.locator('.visor').count()); i += 1) await pagina.getByRole('button', { name: 'Siguiente' }).click();
    await visorListo(pagina);
    await pagina.waitForFunction(() => document.querySelectorAll('.visor-zonas [aria-pressed="true"]').length === 2);
    await hastaElReloj(pagina);
    const principales = () => pagina.locator('.cocina .boton-primario:visible').allInnerTexts();
    afirmar((await principales()).join('|') === 'Iniciar', `botones principales: ${(await principales()).join('|')}`);
    const iniciar = await pagina.getByRole('button', { name: 'Iniciar' }).boundingBox();
    const pie = await pagina.locator('.cocina-nav').boundingBox();
    afirmar(iniciar.y + iniciar.height <= pie.y, '«Iniciar» queda tapado');
    await pagina.getByRole('button', { name: 'Iniciar' }).click();
    // La esfera se vacía: a los 6 de 18 minutos quedan dos tercios.
    await pagina.clock.fastForward(6 * MIN);
    await esperarTiempo(pagina, 1, '12:00');
    const queda = Number.parseFloat(await pagina.locator('.esfera-resto').getAttribute('stroke-dasharray'));
    afirmar(Math.abs(queda - 2 / 3) < 0.01, `la esfera marca ${queda}`);
    afirmar((await principales()).length === 0, 'con el reloj en marcha sobra algún botón principal');
    await pagina.clock.fastForward(12 * MIN + 1000);
    await pagina.locator('.comprobacion-activa').waitFor();
    afirmar((await principales()).join('|') === 'Siguiente', 'al acabar, lo siguiente es «Siguiente»');
    // Opciones de la cabecera.
    const sonido = pagina.getByRole('button', { name: 'Sonido en los avisos' });
    const antes = await sonido.getAttribute('aria-pressed');
    await sonido.click();
    afirmar((await sonido.getAttribute('aria-pressed')) !== antes, 'el botón del sonido no cambia');
    afirmar(fallos.length === 0, fallos.join('; '));
    await contexto.close();
  });

  await P('mi freidora: apartados, ocho fichas y enlace a recetas', async () => {
    const { contexto, pagina, fallos } = await abrir(navegador, { viewport: { width: 390, height: 800 } });
    await ir(pagina, '#/mi-freidora');
    await visorListo(pagina);
    // La primera fila de comida se ve sin desplazarse, por encima de la barra.
    const foto = await pagina.locator('.funcion-foto').first().boundingBox();
    const barra = await pagina.locator('.nav').boundingBox();
    afirmar(barra.y - foto.y > foto.height * 0.7, `la primera fila queda tapada (${foto.y} de ${barra.y})`);
    afirmar((await fotosRotas(pagina)) === 0, 'faltan fotos de funciones');
    afirmar(!/sin conexión|Versión/.test(await pagina.locator('#contenido').innerText()), 'vuelve el pie con la versión');
    // Manual: solo las 13 páginas en español, y la equis vuelve aquí.
    await pagina.getByRole('link', { name: 'Manual' }).click();
    await pagina.getByRole('heading', { name: 'El manual' }).waitFor();
    afirmar((await paginasManual(pagina)) === 13, 'faltan páginas del manual');
    afirmar((await desborde(pagina)) <= 0, 'el manual desborda');
    await pagina.setViewportSize({ width: 1280, height: 800 });
    afirmar(await pagina.getByRole('link', { name: 'Cerrar y volver a Mi freidora' }).isVisible(), 'en escritorio no se puede cerrar el manual');
    await pagina.setViewportSize({ width: 390, height: 800 });
    await pagina.getByRole('link', { name: 'Cerrar y volver a Mi freidora' }).click();
    await visorListo(pagina);
    const perfil = JSON.parse(readFileSync(join(raiz, 'catalogo', 'perfil-freidora.json'), 'utf8'));
    const orden = ['Air Fry', 'Roast', 'Bake', 'Dehydrate', 'Max Crisp', 'Recrisp', 'Keep Warm', 'Prove'];
    afirmar(
      (await pagina.locator('.funcion-nombre').allInnerTexts()).join('|') === orden.join('|'),
      'el orden de las funciones no es el del diseño',
    );
    const hoja = pagina.getByRole('dialog');
    for (const [i, panel] of orden.entries()) {
      const f = perfil.funciones.find((x) => x.panel === panel);
      await pagina.locator('.funcion').nth(i).click();
      await hoja.getByRole('heading', { name: panel, exact: true }).waitFor();
      const texto = await hoja.innerText();
      const grados = f.tempFijaC === null ? `${f.tempMinC}–${f.tempMaxC} °C` : `${f.tempFijaC} °C fijos`;
      for (const dato of [f.castellano, f.uso, grados]) afirmar(texto.includes(dato), `${panel}: falta «${dato}»`);
      await pagina.keyboard.press('Escape');
      await hoja.waitFor({ state: 'hidden' });
      afirmar(
        await pagina.locator('.funcion').nth(i).evaluate((el) => el === document.activeElement),
        `${panel}: el foco no vuelve al botón`,
      );
    }
    // Apartados con teclado, con toda la información.
    await pagina.getByRole('tab', { name: 'Funciones' }).focus();
    await pagina.keyboard.press('ArrowRight');
    afirmar((await pagina.getByRole('tab', { selected: true }).innerText()) === 'Dos zonas', 'las flechas no cambian de apartado');
    const panel = pagina.getByRole('tabpanel');
    const zonas = await panel.evaluate((el) => el.textContent);
    for (const t of [...perfil.smartFinish.pasos, ...perfil.matchCook.pasos, ...perfil.matchCook.restricciones]) {
      afirmar(zonas.includes(t), `Dos zonas: falta «${t}»`);
    }
    await pagina.keyboard.press('End');
    const cuidados = await panel.evaluate((el) => el.textContent);
    for (const t of [
      ...perfil.limpieza.map((x) => x.texto),
      ...perfil.comportamiento.map((x) => x.texto),
      ...perfil.discrepancias.map((x) => x.detalle),
      perfil.notaPasoTemperatura,
      perfil.notaLimitesTiempo,
    ]) {
      afirmar(cuidados.includes(t), `Cuidados: falta «${t}»`);
    }
    // De la ficha de una función se llega a una receta.
    await pagina.getByRole('tab', { name: 'Funciones' }).click();
    await pagina.locator('.funcion').nth(1).click();
    await hoja.locator('.funcion-recetas a').first().click();
    await pagina.locator('.ficha-cabecera h1').waitFor();
    afirmar(fallos.length === 0, fallos.join('; '));
    await contexto.close();
  });

  await P('visor 3D: girar, cajones con botón, toque y teclado, y salir y volver sin fugas', async () => {
    const { contexto, pagina, fallos } = await abrir(navegador, { reducedMotion: 'reduce', hasTouch: true });
    const avisos = [];
    pagina.on('console', (m) => {
      if (/context/i.test(m.text())) avisos.push(m.text());
    });
    const pedidos = [];
    pagina.on('request', (r) => pedidos.push(r.url()));
    await ir(pagina, '#/');
    afirmar(!pedidos.some((u) => /visor-.*\.js/.test(u)), 'el motor 3D se carga fuera de «Mi freidora»');
    await ir(pagina, '#/mi-freidora');
    await visorListo(pagina);
    const lienzo = pagina.locator('.visor canvas');
    const boton = (nombre) => pagina.getByRole('button', { name: nombre, exact: true });
    const zona = (n) => pagina.locator('.visor-zonas button').nth(n - 1);
    /** Espera a que los recipientes queden así: [zona 1, zona 2]. */
    const quedan = async (z1, z2, mensaje) => {
      const pide = (n, fuera) => pagina.locator(`.visor-zonas button:nth-child(${n})[aria-pressed="${fuera}"]`).waitFor({ state: 'attached', timeout: 3000 });
      await Promise.all([pide(1, z1), pide(2, z2)]).catch(() => afirmar(false, mensaje));
    };
    const foto = async () => {
      await pagina.waitForTimeout(150);
      return (await lienzo.screenshot()).toString('base64');
    };
    const restablecer = boton('Restablecer vista');
    afirmar((await pagina.locator('.visor button:visible').count()) <= 2, 'sobran botones en el visor');
    afirmar((await restablecer.count()) === 0, 'ofrece restablecer sin haber movido nada');
    // Toque en cada recipiente; el contrario no se mueve.
    const caja = await lienzo.boundingBox();
    for (const [n, x] of [
      [1, 0.28],
      [2, 0.64],
    ]) {
      await pagina.touchscreen.tap(caja.x + caja.width * x, caja.y + caja.height * 0.66);
      await quedan(n === 1, n === 2, `tocar el recipiente ${n} no saca solo ese`);
      await boton('Restablecer vista').click();
      await quedan(false, false, 'Restablecer no recoge los recipientes');
      await foto(); // un fotograma ya con todo en su sitio, que es lo que se toca
    }
    // Arrastrar gira y ofrece volver a la vista de partida.
    const inicial = await foto();
    await pagina.mouse.move(caja.x + 250, caja.y + 80);
    await pagina.mouse.down();
    await pagina.mouse.move(caja.x + 130, caja.y + 80, { steps: 4 });
    await pagina.mouse.up();
    afirmar((await foto()) !== inicial, 'arrastrar no gira la freidora');
    await restablecer.click();
    await restablecer.waitFor({ state: 'detached' });
    // Teclado: flechas, Inicio y un control por zona.
    await lienzo.focus();
    const quieta = await foto();
    await pagina.keyboard.press('ArrowRight');
    afirmar((await foto()) !== quieta, 'las flechas no giran');
    await zona(2).focus();
    await pagina.keyboard.press('Enter');
    await quedan(false, true, 'el control de la zona 2 no funciona');
    await lienzo.focus();
    await pagina.keyboard.press('Home');
    await quedan(false, false, 'Inicio no restablece');
    // Cada apartado coloca los recipientes.
    await pagina.getByRole('tab', { name: 'Dos zonas' }).click();
    await quedan(true, false, 'Dos zonas no adelanta un recipiente');
    await pagina.getByRole('tab', { name: 'Cuidados' }).click();
    await quedan(true, true, 'Cuidados no saca los dos');
    await pagina.getByRole('tab', { name: 'Funciones' }).click();
    await quedan(false, false, 'Funciones no vuelve al inicio');
    // Más entradas que contextos gráficos admite un navegador (16).
    for (let i = 0; i < 20; i += 1) {
      await pagina.evaluate(() => (location.hash = '#/guardadas'));
      await lienzo.waitFor({ state: 'detached' });
      await pagina.evaluate(() => (location.hash = '#/mi-freidora'));
      await visorListo(pagina);
    }
    afirmar((await pagina.locator('canvas').count()) === 1, 'quedan lienzos de visitas anteriores');
    afirmar(avisos.length === 0, `contextos gráficos sin liberar: ${avisos[0]}`);
    afirmar(fallos.length === 0, fallos.join('; '));
    await contexto.close();
  });

  await P('visor 3D: sin WebGL2 o si se pierde el contexto queda la foto y sigue todo lo demás', async () => {
    for (const caso of ['sin-webgl', 'perdido']) {
      const { contexto, pagina, fallos } = await abrir(navegador);
      if (caso === 'sin-webgl') {
        await pagina.addInitScript(() => {
          const original = HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext = function (tipo, ...resto) {
            return /webgl/.test(tipo) ? null : original.call(this, tipo, ...resto);
          };
        });
      }
      await ir(pagina, '#/mi-freidora');
      if (caso === 'perdido') {
        await visorListo(pagina);
        await pagina.locator('.visor canvas').evaluate((c) => c.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
      }
      await pagina.locator(".visor[data-estado='sin-3d']").waitFor();
      const imagen = pagina.getByRole('img', { name: /Ninja CRISPi DualZone/ });
      await imagen.waitFor();
      afirmar(await imagen.evaluate((i) => i.decode().then(() => i.naturalWidth > 0)), `${caso}: no se ve la foto`);
      afirmar((await pagina.locator('.visor button, .visor canvas').count()) === 0, `${caso}: quedan controles sin visor`);
      await pagina.getByRole('tab', { name: 'Cuidados' }).click();
      await pagina.getByRole('heading', { name: 'Cuidados' }).waitFor();
      afirmar(fallos.length === 0, `${caso}: ${fallos.join('; ')}`);
      await contexto.close();
    }
  });

  await P('sin conexión: sin aviso al abrir, recarga, ficha no visitada, favoritos y reloj', async () => {
    const { contexto, pagina } = await abrir(navegador, { serviceWorkers: 'allow' });
    await ir(pagina, '#/');
    await listaSinConexion(pagina);
    await pagina.evaluate(() => navigator.serviceWorker.ready);
    await contexto.setOffline(true);
    await pagina.reload();
    await pagina.locator('h1', { hasText: '¿Qué toca' }).waitFor();
    // Ficha que no se ha visitado antes, por enlace directo y sin red.
    await pagina.goto(`${BASE}#/recetas/merluza-con-costra`);
    await pagina.reload();
    await pagina.locator('h1', { hasText: 'Merluza con costra' }).waitFor();
    afirmar((await pagina.locator('.pasos li').count()) > 3, 'faltan los pasos sin conexión');
    await pagina.getByRole('button', { name: 'Guardar', exact: true }).click();
    await pagina.reload();
    await pagina.getByRole('button', { name: 'Guardar', exact: true, pressed: true }).waitFor();
    await pagina.getByRole('button', { name: 'Empezar a cocinar' }).click();
    await hastaElReloj(pagina);
    await pagina.getByRole('button', { name: 'Iniciar' }).click();
    await pagina.locator('.estado', { hasText: 'Cocinando' }).waitFor();
    await pagina.reload();
    await pagina.locator('.estado', { hasText: 'Cocinando' }).waitFor();
    await pagina.goto(`${BASE}#/mi-freidora`);
    // El visor 3D, su textura y las fotos de las funciones también están guardados.
    await pagina.reload();
    await visorListo(pagina);
    afirmar((await fotosRotas(pagina)) === 0, 'faltan fotos de funciones sin conexión');
    await ir(pagina, '#/manual');
    afirmar((await paginasManual(pagina)) === 13, 'el manual no está guardado');
    await contexto.setOffline(false);
    await contexto.close();
  });

  await P('actualización: se ofrece al terminar la sesión de cocina, no durante', async () => {
    compilar('prueba-A');
    const { contexto, pagina } = await abrir(navegador, { serviceWorkers: 'allow' });
    await ir(pagina, '#/mi-freidora');
    await pagina.locator('html[data-version="prueba-A"]').waitFor();
    await pagina.evaluate(() => navigator.serviceWorker.ready);
    await listaSinConexion(pagina);
    // Segunda visita: la página ya está controlada por el service worker.
    await pagina.reload();
    await pagina.waitForFunction(() => navigator.serviceWorker.controller !== null);
    // Empieza a cocinar y llega una versión nueva.
    await ir(pagina, '#/recetas/pollo-al-limon');
    await pagina.getByRole('button', { name: 'Empezar a cocinar' }).click();
    await hastaElReloj(pagina);
    await pagina.getByRole('button', { name: 'Iniciar' }).click();
    compilar('prueba-B');
    await pagina.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.update());
    await pagina.getByText('Podrás aplicarla cuando termines de cocinar').waitFor({ timeout: 20_000 });
    afirmar((await pagina.getByRole('button', { name: 'Actualizar' }).count()) === 0, 'ofrece actualizar a media cocción');
    afirmar((await estado(pagina, 1)) === 'Cocinando', 'la actualización interrumpe la sesión');
    // Al terminar la sesión aparece el botón y se aplica.
    await ir(pagina, '#/guardadas');
    await pagina.getByRole('button', { name: 'Terminar la sesión' }).click();
    // Aplicar la actualización recarga la página: se espera a esa carga antes de seguir.
    await Promise.all([
      pagina.waitForEvent('load', { timeout: 20_000 }),
      pagina.getByRole('button', { name: 'Actualizar' }).click(),
    ]);
    await pagina.locator('#contenido h1').first().waitFor();
    await pagina.goto(`${BASE}#/mi-freidora`);
    await pagina.locator('html[data-version="prueba-B"]').waitFor({ timeout: 20_000 });
    await contexto.close();
  });

  await navegador.close();
}

let servidor;
try {
  compilar('e2e');
  servidor = await servir();
  for (const nombre of lista) await recorrer(nombre);
} finally {
  servidor?.kill();
  // Deja `dist` como un build normal.
  spawnSync('npx', ['vite', 'build'], { cwd: raiz });
}

const fallidas = resultados.filter((r) => !r.ok);
console.log(`\n${resultados.length - fallidas.length} de ${resultados.length} comprobaciones superadas.`);
for (const f of fallidas) console.log(`  ✗ [${f.motor}] ${f.nombre}: ${f.error}`);
process.exit(fallidas.length > 0 ? 1 : 0);
