// npm run validar
// Carga los ficheros de /catalogo y ejecuta el validador. Termina con código 1
// si hay errores. Con --estricto también falla si no se alcanzan los objetivos
// de recuento.

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validarCatalogo } from '../src/catalogo/validar.ts';
import { CATEGORIAS } from '../src/catalogo/tipos.ts';
import type { Catalogo, Receta } from '../src/catalogo/tipos.ts';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', 'catalogo');
const leer = (ruta: string) => JSON.parse(readFileSync(join(raiz, ruta), 'utf8'));

const recetas: Receta[] = [];
const erroresFichero: string[] = [];
for (const fichero of readdirSync(join(raiz, 'recetas')).filter((f) => f.endsWith('.json')).sort()) {
  const categoria = fichero.replace(/\.json$/, '');
  const lista: Receta[] = leer(join('recetas', fichero));
  for (const r of lista) {
    if (r.categoria !== categoria) {
      erroresFichero.push(`recetas/${fichero}: «${r.slug}» declara la categoría «${r.categoria}»`);
    }
    recetas.push(r);
  }
}

const catalogo: Catalogo = {
  perfil: leer('perfil-freidora.json'),
  fuentes: leer('fuentes.json'),
  criterios: leer('criterios.json'),
  recetas,
  menus: existsSync(join(raiz, 'menus.json')) ? leer('menus.json') : [],
  fotos: existsSync(join(raiz, 'fotos.json')) ? leer('fotos.json') : {},
};

// Fotografías: cada crédito apunta a un fichero alojado en el proyecto y viceversa.
const carpetaFotos = join(raiz, '..', 'public', 'fotos');
const enDisco = existsSync(carpetaFotos) ? readdirSync(carpetaFotos).filter((f) => !f.startsWith('.')) : [];
for (const [clave, foto] of Object.entries(catalogo.fotos ?? {})) {
  for (const campo of ['archivo', 'alt', 'autor', 'licencia', 'origen'] as const) {
    if (campo === 'origen' && foto.generada) continue;
    if (typeof foto[campo] !== 'string' || foto[campo].trim().length < 2) {
      erroresFichero.push(`fotos.json: «${clave}» no tiene «${campo}»`);
    }
  }
  if (!enDisco.includes(foto.archivo)) erroresFichero.push(`fotos.json: falta public/fotos/${foto.archivo}`);
  if (!foto.generada && !/^https:\/\//.test(foto.origen ?? '')) {
    erroresFichero.push(`fotos.json: «${clave}» necesita la URL de origen`);
  }
}
const acreditadas = new Set(Object.values(catalogo.fotos ?? {}).map((f) => f.archivo));
for (const fichero of enDisco) {
  if (!acreditadas.has(fichero)) erroresFichero.push(`public/fotos/${fichero} no tiene crédito en fotos.json`);
}

const resultado = validarCatalogo(catalogo);
const errores = [...erroresFichero, ...resultado.errores];

console.log('Catálogo de Al Punto');
console.log(`  Recetas: ${resultado.recuento.recetas} · Menús de dos zonas: ${resultado.recuento.menus}`);
for (const c of CATEGORIAS) {
  console.log(`  ${c.nombre.padEnd(34)} ${String(resultado.recuento.porCategoria[c.id]).padStart(2)} / ${c.objetivo}`);
}
console.log(`  Probadas en nuestra freidora: ${resultado.recuento.probadas} · Con foto: ${resultado.recuento.conFoto}`);

for (const a of resultado.avisos) console.log(`AVISO  ${a}`);
for (const e of errores) console.error(`ERROR  ${e}`);

const estricto = process.argv.includes('--estricto');
if (errores.length > 0 || (estricto && resultado.avisos.length > 0)) {
  console.error(`\n${errores.length} errores, ${resultado.avisos.length} avisos.`);
  process.exit(1);
}
console.log(`\nCatálogo válido (${resultado.avisos.length} avisos).`);
