// Carpeta de revisión del diseño: compara Recetas con la imagen aprobada y
// captura todas las secciones.
//
//   npm run revision
//
// Compila, sirve `dist` bajo /airfryer/ y escribe en propuesta-al-punto/revision/:
//   - recetas-426.png            captura limpia a 426 × 923 px CSS con DPR 2 (852 × 1846 px)
//   - comparacion-lado.png       referencia y captura, a la misma escala
//   - comparacion-superpuesta.png  las dos al 50 %
//   - medidas.json               posición de los bloques principales frente a la referencia
//   - secciones/*.png            el resto de pantallas, anchos y temas
//
// La primera fila de la referencia enseña «Pollo al limón · 33 min» y «Alitas
// crujientes · 40 min». Para comparar esa fila exacta, este guion (y solo este
// guion) coloca esas dos fichas al principio y les pone los rótulos de muestra
// sobre la página ya cargada. La aplicación no cambia: en producción mandan
// los títulos, los tiempos y el orden del catálogo.

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const referencia = join(raiz, 'propuesta-al-punto', 'product-design', 'opcion-2.png');
const salida = join(raiz, 'propuesta-al-punto', 'revision');
const secciones = join(salida, 'secciones');
const PUERTO = 4321;
const BASE = `http://localhost:${PUERTO}/airfryer/`;
const ESTADO = '#/recetas?ingrediente=pollo&orden=tiempo';

/** Medidas leídas del PNG aprobado, en px CSS a 426 de ancho: [x, y, ancho, alto]. */
const OBJETIVO = {
  'corazón de la marca': [19, 24, 40, 38],
  buscador: [17, 220, 391, 43],
  'círculo del ingrediente activo': [4, 282, 116, 116],
  'subrayado del ingrediente activo': [35, 424.5, 55, 4.5],
  'primera foto': [12, 515, 197.5, 190],
  'segunda foto': [217.5, 515, 196.5, 190],
  'corazón de la primera tarjeta': [167, 524, 34, 34],
  'foto de la segunda fila': [12, 776.5, 197.5, 190],
  'barra inferior': [0, 854, 426, 69],
};

const SELECTORES = {
  'corazón de la marca': '.marca img',
  buscador: '.buscador input',
  'círculo del ingrediente activo': '.selector-opcion[aria-pressed="true"] .selector-foto',
  'primera foto': '.rejilla li:nth-child(1) .portada',
  'segunda foto': '.rejilla li:nth-child(2) .portada',
  'corazón de la primera tarjeta': '.rejilla li:nth-child(1) .corazon-circulo',
  'foto de la segunda fila': '.rejilla li:nth-child(3) .portada',
  'barra inferior': '.nav',
};

mkdirSync(secciones, { recursive: true });

const compilado = spawnSync('npx', ['vite', 'build'], { cwd: raiz, encoding: 'utf8' });
if (compilado.status !== 0) throw new Error(`No se pudo compilar:\n${compilado.stdout}\n${compilado.stderr}`);

const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort'], { cwd: raiz, stdio: 'pipe' });
for (let i = 0; ; i += 1) {
  try {
    if ((await fetch(BASE)).ok) break;
  } catch {
    // todavía arrancando
  }
  if (i > 60) throw new Error('El servidor de vista previa no ha arrancado');
  await new Promise((ok) => setTimeout(ok, 250));
}

const navegador = await chromium.launch();

async function pagina({ ancho, alto, oscuro = false, dpr = 2 }) {
  const contexto = await navegador.newContext({
    viewport: { width: ancho, height: alto },
    deviceScaleFactor: dpr,
    colorScheme: oscuro ? 'dark' : 'light',
    reducedMotion: 'reduce',
    locale: 'es-ES',
    serviceWorkers: 'block',
  });
  const p = await contexto.newPage();
  // Sin animaciones ni transiciones: la captura es siempre la misma.
  await p.addInitScript(() => {
    const estilo = document.createElement('style');
    estilo.textContent = '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}';
    document.addEventListener('DOMContentLoaded', () => document.head.append(estilo));
  });
  return { contexto, p };
}

/** Espera a las tipografías y a las imágenes que entran en pantalla. */
async function asentar(p) {
  await p.locator('#contenido h1').first().waitFor();
  await p.evaluate(async () => {
    await document.fonts.ready;
    const visibles = [...document.images].filter((i) => i.getBoundingClientRect().top < window.innerHeight * 1.5);
    await Promise.all(
      visibles.map((i) =>
        i.complete
          ? i.decode().catch(() => {})
          : new Promise((ok) => {
              i.onload = i.onerror = ok;
            }),
      ),
    );
  });
  await p.waitForTimeout(150);
}

/** Escenario aislado de la referencia: las dos fichas de muestra al principio. */
async function escenarioDeMuestra(p) {
  await p.evaluate(() => {
    const lista = document.querySelector('.rejilla');
    const poner = (slug, titulo, tiempo) => {
      const li = [...lista.children].find((x) => x.querySelector(`a[href$="/recetas/${slug}"]`));
      if (!li) throw new Error(`Falta ${slug} en la lista`);
      li.querySelector('.tarjeta-titulo').textContent = titulo;
      li.querySelector('.tarjeta-tiempo .cifras').textContent = tiempo;
      return li;
    };
    const alitas = poner('alitas-crujientes', 'Alitas crujientes', '40 min');
    const pollo = poner('pollo-al-limon', 'Pollo al limón', '33 min');
    lista.prepend(pollo, alitas);
  });
}

async function capturaDeReferencia(ancho, alto, fichero) {
  const { contexto, p } = await pagina({ ancho, alto });
  await p.goto(BASE + ESTADO);
  await asentar(p);
  await escenarioDeMuestra(p);
  await asentar(p);
  await p.screenshot({ path: join(salida, fichero) });
  const medidas = await p.evaluate((selectores) => {
    const caja = (el) => {
      const r = el.getBoundingClientRect();
      return [r.x, r.y, r.width, r.height].map((n) => Math.round(n * 10) / 10);
    };
    const m = {};
    for (const [nombre, selector] of Object.entries(selectores)) {
      const el = document.querySelector(selector);
      if (el) m[nombre] = caja(el);
    }
    // El subrayado es un pseudoelemento: se deduce del botón activo.
    const activo = document.querySelector('.selector-opcion[aria-pressed="true"]');
    if (activo) {
      const r = activo.getBoundingClientRect();
      const estilo = getComputedStyle(activo, '::after');
      const anchoS = Number.parseFloat(estilo.width);
      const altoS = Number.parseFloat(estilo.height);
      m['subrayado del ingrediente activo'] = [r.x + (r.width - anchoS) / 2, r.bottom - altoS, anchoS, altoS].map(
        (n) => Math.round(n * 10) / 10,
      );
    }
    return m;
  }, SELECTORES);
  await contexto.close();
  return medidas;
}

// 1. Captura de referencia a 426 × 923 con DPR 2 ----------------------------
const medidas = await capturaDeReferencia(426, 923, 'recetas-426.png');
const png = readFileSync(join(salida, 'recetas-426.png'));
const anchoPng = png.readUInt32BE(16);
const altoPng = png.readUInt32BE(20);
if (anchoPng !== 852 || altoPng !== 1846) throw new Error(`La captura mide ${anchoPng} × ${altoPng}, no 852 × 1846`);
await capturaDeReferencia(390, 844, 'recetas-390.png');

const comparacion = Object.entries(OBJETIVO).map(([bloque, objetivo]) => {
  const app = medidas[bloque];
  const desvio = app ? app.map((v, i) => Math.round((v - objetivo[i]) * 10) / 10) : null;
  return { bloque, referencia: objetivo, app, desvio };
});
writeFileSync(
  join(salida, 'medidas.json'),
  `${JSON.stringify({ unidad: 'px CSS a 426 de ancho: [x, y, ancho, alto]', bloques: comparacion }, null, 2)}\n`,
);

// 2. Lado a lado y superpuesta al 50 %, a idéntica escala -------------------
if (existsSync(referencia)) {
  const dato = (ruta) => `data:image/png;base64,${readFileSync(ruta).toString('base64')}`;
  const ref = dato(referencia);
  const cap = dato(join(salida, 'recetas-426.png'));
  const { contexto, p } = await pagina({ ancho: 852 * 2 + 24, alto: 1846, dpr: 1 });
  await p.setContent(
    `<body style="margin:0;background:#888;display:flex;gap:24px"><img src="${ref}" width="852" height="1846"><img src="${cap}" width="852" height="1846"></body>`,
  );
  await p.screenshot({ path: join(salida, 'comparacion-lado.png') });
  await p.setViewportSize({ width: 852, height: 1846 });
  await p.setContent(
    `<body style="margin:0;background:#fff"><img src="${ref}" width="852" height="1846" style="position:absolute"><img src="${cap}" width="852" height="1846" style="position:absolute;opacity:.5"></body>`,
  );
  await p.screenshot({ path: join(salida, 'comparacion-superpuesta.png') });
  await contexto.close();
} else {
  console.log('No está la imagen de referencia: se omite la comparación.');
}

// 3. Todas las secciones ----------------------------------------------------
async function seccion(nombre, hash, { ancho = 426, alto = 923, oscuro = false, antes, completa = false } = {}) {
  const { contexto, p } = await pagina({ ancho, alto, oscuro });
  await p.goto(BASE + hash);
  await asentar(p);
  if (antes) {
    await antes(p);
    await p.waitForTimeout(200);
  }
  await p.screenshot({ path: join(secciones, `${nombre}.png`), fullPage: completa });
  const desborde = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (desborde > 0) console.log(`  ! desborde horizontal de ${desborde} px en ${nombre}`);
  await contexto.close();
}

// Se guarda como lo haría una persona: tocando corazones en la lista.
const guardar = async (p) => {
  await p.goto(`${BASE}#/recetas?ingrediente=pollo`);
  await asentar(p);
  const corazones = p.locator('.rejilla .corazon');
  for (let i = 0; i < 4; i += 1) await corazones.nth(i).click();
  await p.goto(`${BASE}#/guardadas`);
  await asentar(p);
};

const hastaElReloj = async (p) => {
  await p.getByRole('button', { name: 'Empezar a cocinar' }).click();
  await p.locator('.cocina').waitFor();
};
const reloj = async (p) => {
  await hastaElReloj(p);
  for (let i = 0; i < 15 && !(await p.locator('.reloj').count()); i += 1) {
    await p.getByRole('button', { name: 'Siguiente' }).click();
  }
  await p.getByRole('button', { name: 'Iniciar' }).click();
};

await seccion('01-inicio', '#/', { completa: true });
await seccion('02-recetas-con-pollo', ESTADO);
await seccion('03-recetas-todas', '#/recetas');
await seccion('04-recetas-filtros', '#/recetas', { antes: (p) => p.getByRole('button', { name: /^Filtros/ }).click() });
await seccion('05-recetas-busqueda', '#/recetas', { antes: (p) => p.getByRole('searchbox').fill('salmon') });
await seccion('06-recetas-vacio', '#/recetas', { antes: (p) => p.getByRole('searchbox').fill('zzzz') });
await seccion('07-ficha', '#/recetas/pollo-al-limon', { completa: true });
await seccion('08-dos-zonas', '#/dos-zonas', { completa: true });
await seccion('09-ficha-menu', '#/dos-zonas/pollo-al-limon-con-patatas-baby', { completa: true });
await seccion('10-guardadas-vacio', '#/guardadas');
await seccion('11-guardadas', '#/guardadas', { antes: guardar });
await seccion('12-cocina-paso', '#/dos-zonas/pollo-al-limon-con-patatas-baby', { antes: hastaElReloj });
await seccion('13-cocina-reloj', '#/dos-zonas/pollo-al-limon-con-patatas-baby', { antes: reloj, completa: true });
await seccion('14-mi-freidora', '#/mi-freidora');
await seccion('15-no-encontrada', '#/recetas/no-existe');
await seccion('20-oscuro-recetas', ESTADO, { oscuro: true });
await seccion('21-oscuro-inicio', '#/', { oscuro: true });
await seccion('22-oscuro-ficha', '#/recetas/pollo-al-limon', { oscuro: true });
await seccion('23-oscuro-filtros', '#/recetas', { oscuro: true, antes: (p) => p.getByRole('button', { name: /^Filtros/ }).click() });
await seccion('24-oscuro-cocina', '#/dos-zonas/pollo-al-limon-con-patatas-baby', { oscuro: true, antes: reloj });
await seccion('30-recetas-320', ESTADO, { ancho: 320, alto: 640 });
await seccion('31-recetas-390', ESTADO, { ancho: 390, alto: 844 });
await seccion('32-recetas-768', ESTADO, { ancho: 768, alto: 1024 });
await seccion('33-recetas-1440', ESTADO, { ancho: 1440, alto: 900 });
await seccion('34-inicio-1440', '#/', { ancho: 1440, alto: 900 });
await seccion('35-ficha-1440', '#/recetas/pollo-al-limon', { ancho: 1440, alto: 900 });
await seccion('36-dos-zonas-768', '#/dos-zonas', { ancho: 768, alto: 1024 });
await seccion('37-ficha-320', '#/recetas/pollo-al-limon', { ancho: 320, alto: 640 });
// Texto ampliado al 150 %: el titular y las tarjetas deben poder recolocarse.
await seccion('40-texto-ampliado', ESTADO, {
  antes: (p) => p.evaluate(() => (document.documentElement.style.fontSize = '150%')),
  completa: true,
});

await navegador.close();
servidor.kill();

console.log(`\nCaptura de referencia: ${anchoPng} × ${altoPng} px`);
console.log('Desvío de los bloques principales frente a la referencia (px CSS):');
for (const c of comparacion) {
  console.log(`  ${c.bloque.padEnd(34)} ${c.desvio ? c.desvio.map((n) => String(n).padStart(5)).join(' ') : 'no medido'}`);
}
console.log(`\nRevisión escrita en ${salida.replace(`${raiz}/`, '')}/`);
