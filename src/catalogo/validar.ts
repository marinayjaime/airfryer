// Validador del catálogo. Módulo puro: lo usan `npm run validar`, las pruebas
// y la propia app (reparto de raciones y menús) para no ofrecer nunca un
// ajuste que la freidora no admite.

import type {
  Aviso,
  Catalogo,
  CategoriaId,
  CriterioId,
  Estrategia,
  FuncionId,
  FuncionPerfil,
  Ingrediente,
  Menu,
  PerfilFreidora,
  Receta,
} from './tipos.ts';
import { CATEGORIAS, OBJETIVO_MENUS, OBJETIVO_RECETAS } from './tipos.ts';

export interface Ajuste {
  funcion: FuncionId;
  temperaturaC: number;
  minutos: number;
}

export function buscarFuncion(perfil: PerfilFreidora, id: string): FuncionPerfil | undefined {
  return perfil.funciones.find((f) => f.id === id);
}

/** Comprueba función, temperatura y tiempo contra el perfil de la freidora. */
export function validarAjuste(perfil: PerfilFreidora, ajuste: Ajuste): string[] {
  const errores: string[] = [];
  const funcion = buscarFuncion(perfil, ajuste.funcion);
  if (!funcion) return [`función desconocida «${ajuste.funcion}»`];
  if (!funcion.enCatalogo) {
    errores.push(`${funcion.panel} no está habilitada para el catálogo publicado`);
  }
  const t = ajuste.temperaturaC;
  if (!Number.isInteger(t)) {
    errores.push(`temperatura ${t} °C no es un número entero`);
  } else if (funcion.tempFijaC !== null) {
    if (t !== funcion.tempFijaC) {
      errores.push(`${funcion.panel} trabaja a ${funcion.tempFijaC} °C fijos, no a ${t} °C`);
    }
  } else {
    if (t < funcion.tempMinC || t > funcion.tempMaxC) {
      errores.push(
        `${t} °C queda fuera del rango de ${funcion.panel} (${funcion.tempMinC}–${funcion.tempMaxC} °C)`,
      );
    }
    if (t % perfil.pasoTemperaturaCatalogoC !== 0) {
      errores.push(`${t} °C no es múltiplo de ${perfil.pasoTemperaturaCatalogoC} °C`);
    }
  }
  const m = ajuste.minutos;
  if (!Number.isInteger(m) || m < 1) {
    errores.push(`duración ${m} min no válida: debe ser un número entero de minutos`);
  } else if (funcion.enCatalogo && m > funcion.maxMinCatalogo) {
    errores.push(
      `${m} min supera el máximo del catálogo para ${funcion.panel} (${funcion.maxMinCatalogo} min)`,
    );
  }
  return errores;
}

/**
 * Comprueba que dos zonas pueden funcionar a la vez con la estrategia elegida.
 * Max Crisp solo admite una zona a la vez y no está disponible en Match Cook.
 */
export function validarCombinacion(
  perfil: PerfilFreidora,
  estrategia: Estrategia,
  zona1: Ajuste,
  zona2: Ajuste,
): string[] {
  const errores: string[] = [];
  const f1 = buscarFuncion(perfil, zona1.funcion);
  const f2 = buscarFuncion(perfil, zona2.funcion);
  if (!f1 || !f2) return ['función desconocida en alguna zona'];

  if (zona1.funcion === zona2.funcion && f1.zonasALaVez < 2) {
    errores.push(`${f1.panel} solo admite una zona a la vez`);
  }
  if (estrategia === 'match-cook') {
    for (const f of [f1, f2]) {
      if (!f.matchCook) errores.push(`${f.panel} no está disponible en Match Cook`);
    }
    if (
      zona1.funcion !== zona2.funcion ||
      zona1.temperaturaC !== zona2.temperaturaC ||
      zona1.minutos !== zona2.minutos
    ) {
      errores.push('Match Cook copia la zona 1 en la zona 2: función, temperatura y tiempo deben ser iguales');
    }
  }
  // Sin duplicados si una misma función sale dos veces en la lista.
  return [...new Set(errores)];
}

/** ¿Se puede repartir una receta en los dos recipientes con Match Cook? */
export function admiteMatchCook(perfil: PerfilFreidora, receta: Receta): boolean {
  if (receta.coccion.fases.length !== 1) return false;
  const f = buscarFuncion(perfil, receta.coccion.fases[0].funcion);
  return !!f && f.matchCook && f.zonasALaVez >= 2;
}

// ---------------------------------------------------------------------------

const ORIGENES = ['carne', 'pescado', 'marisco', 'huevo', 'lacteo', 'miel', 'elaborado'];
const UNIDADES = ['g', 'ml', 'ud'];
const ACCIONES = ['remover', 'voltear', 'comprobar', 'anadir'];
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Palabras que delatan un origen animal en el nombre de un ingrediente. */
const PISTAS_ORIGEN: [RegExp, string][] = [
  [/\b(pollo|pavo|ternera|vacuno|cerdo|lomo\b|solomillo|entrecot|cordero|jam[oó]n|beicon|bacon|panceta|chorizo|salchicha|carne|contramuslo|alita|pechuga|chuleta)/i, 'carne'],
  [/\b(salm[oó]n|merluza|bacalao|lubina|dorada|at[uú]n|anchoa|pescado|trucha|rape|boquer[oó]n)/i, 'pescado'],
  [/\b(langostino|gamba|gamb[oó]n|marisco|mejill[oó]n|calamar|sepia|pulpo)/i, 'marisco'],
  [/\bhuevos?\b/i, 'huevo'],
  [/\b(leche(?! de (coco|avena|soja|almendra))|queso|yogur|mantequilla|nata\b|parmesano|mozzarella|feta|halloumi|reques[oó]n|cheddar)/i, 'lacteo'],
  [/\bmiel\b/i, 'miel'],
];

const CRITERIOS_POR_CATEGORIA: Partial<Record<CategoriaId, CriterioId[]>> = {
  'pollo-pavo': ['aves'],
  carnes: ['carne-picada', 'pieza-entera', 'carne'],
  'pescado-marisco': ['pescado', 'crustaceos'],
  pasta: ['carne-picada', 'carne', 'pescado', 'crustaceos', 'aves', 'sobras'],
};

function esTexto(v: unknown, min = 1): v is string {
  return typeof v === 'string' && v.trim().length >= min;
}

function validarAvisos(avisos: Aviso[], minutos: number, donde: string, errores: string[]) {
  if (!Array.isArray(avisos)) {
    errores.push(`${donde}: «avisos» debe ser una lista`);
    return;
  }
  let anterior = 0;
  for (const a of avisos) {
    if (!Number.isInteger(a.minuto) || a.minuto <= 0 || a.minuto >= minutos) {
      errores.push(`${donde}: aviso en el minuto ${a.minuto} fuera de la fase de ${minutos} min`);
    }
    if (a.minuto <= anterior) errores.push(`${donde}: avisos desordenados o repetidos`);
    anterior = a.minuto;
    if (!ACCIONES.includes(a.accion)) errores.push(`${donde}: acción de aviso desconocida «${a.accion}»`);
    if (!esTexto(a.texto, 8)) errores.push(`${donde}: aviso sin texto`);
  }
}

function validarIngrediente(ing: Ingrediente, donde: string, errores: string[]) {
  if (!esTexto(ing.nombre, 2)) errores.push(`${donde}: ingrediente sin nombre`);
  const d = `${donde}: ingrediente «${ing.nombre}»`;
  if (ing.cantidad === null) {
    if (ing.unidad !== null) errores.push(`${d} sin cantidad no puede llevar unidad`);
    if (ing.escalable) errores.push(`${d} sin cantidad no puede ser escalable`);
    if (!esTexto(ing.nota, 3)) errores.push(`${d} sin cantidad necesita una nota con instrucciones`);
  } else {
    if (typeof ing.cantidad !== 'number' || !(ing.cantidad > 0)) errores.push(`${d}: cantidad no válida`);
    if (!UNIDADES.includes(ing.unidad as string)) errores.push(`${d}: unidad «${ing.unidad}» (usa g, ml o ud)`);
  }
  if (typeof ing.escalable !== 'boolean') errores.push(`${d}: falta «escalable»`);
  if (!ing.escalable && ing.cantidad !== null && !esTexto(ing.nota, 3)) {
    errores.push(`${d}: una cantidad no escalable necesita nota`);
  }
  if (ing.unidad === 'ud') {
    if (!Array.isArray(ing.formas) || ing.formas.length !== 2 || ing.formas.some((f) => !esTexto(f, 2))) {
      errores.push(`${d}: un ingrediente por unidades necesita «formas» [singular, plural]`);
    }
  } else if (ing.formas !== undefined) {
    errores.push(`${d}: «formas» solo se usa con unidades`);
  }
  const origen = ing.origen ?? [];
  for (const o of origen) if (!ORIGENES.includes(o)) errores.push(`${d}: origen desconocido «${o}»`);
  for (const [pista, o] of PISTAS_ORIGEN) {
    if (pista.test(ing.nombre) && !origen.includes(o as never)) {
      // Productos vegetales que imitan a los animales o caldos se marcan a mano.
      if (/\b(vegetal|vegana?|sin (leche|huevo))\b/i.test(ing.nombre)) continue;
      errores.push(`${d}: parece de origen «${o}» pero no lo declara en «origen»`);
    }
  }
}

function validarReceta(cat: Catalogo, r: Receta, errores: string[]) {
  const d = `receta ${r.id ?? '?'} (${r.slug ?? '?'})`;
  if (!esTexto(r.id)) errores.push(`${d}: falta id`);
  if (!esTexto(r.slug) || !SLUG.test(r.slug)) errores.push(`${d}: slug no válido`);
  if (!esTexto(r.titulo, 3)) errores.push(`${d}: falta título`);
  if (!esTexto(r.descripcion, 20)) errores.push(`${d}: descripción ausente o demasiado corta`);
  if (!CATEGORIAS.some((c) => c.id === r.categoria)) errores.push(`${d}: categoría desconocida «${r.categoria}»`);
  if (!Array.isArray(r.etiquetas) || r.etiquetas.some((e) => !SLUG.test(e))) {
    errores.push(`${d}: etiquetas no válidas (minúsculas y guiones)`);
  }

  const rac = r.raciones;
  if (!rac || ![rac.base, rac.min, rac.max, rac.maxPorZona].every((n) => Number.isInteger(n) && n > 0)) {
    errores.push(`${d}: raciones incompletas`);
  } else {
    if (rac.min > rac.base || rac.base > rac.max) errores.push(`${d}: raciones base fuera de [min, max]`);
    if (rac.maxPorZona < rac.min) errores.push(`${d}: maxPorZona menor que el mínimo de raciones`);
    if (!esTexto(rac.reparto, 15)) errores.push(`${d}: falta explicar el reparto o las tandas`);
    if (rac.unidad !== undefined && !esTexto(rac.unidad, 3)) errores.push(`${d}: raciones.unidad vacío`);
    if (rac.paso !== undefined) {
      if (!Number.isInteger(rac.paso) || rac.paso < 1) errores.push(`${d}: raciones.paso no válido`);
      else if ((rac.base - rac.min) % rac.paso !== 0 || (rac.max - rac.min) % rac.paso !== 0) {
        errores.push(`${d}: base y max deben alcanzarse desde min con saltos de ${rac.paso}`);
      }
    }
  }

  if (!Number.isInteger(r.preparacionMin) || r.preparacionMin < 0) errores.push(`${d}: preparacionMin no válido`);
  if (r.reposoMin !== undefined && (!Number.isInteger(r.reposoMin) || r.reposoMin < 0)) {
    errores.push(`${d}: reposoMin no válido`);
  }

  if (!Array.isArray(r.ingredientes) || r.ingredientes.length < 1) {
    errores.push(`${d}: sin ingredientes`);
  } else {
    for (const ing of r.ingredientes) validarIngrediente(ing, d, errores);
    const nombres = r.ingredientes.map((i) => i.nombre.toLowerCase());
    if (new Set(nombres).size !== nombres.length) errores.push(`${d}: ingredientes repetidos`);
  }

  if (r.aparte !== undefined && !esTexto(r.aparte, 20)) errores.push(`${d}: «aparte» vacío o demasiado corto`);
  if (r.categoria === 'pasta') {
    if (r.aparte === undefined) errores.push(`${d}: la pasta debe explicar en «aparte» qué se hace fuera de la freidora`);
    if (!(r.ingredientes ?? []).some((i) => /\b(en seco|secas?|fresca)\b/.test(i.nota ?? ''))) {
      errores.push(`${d}: falta indicar si la pasta se pesa en seco o fresca`);
    }
  }

  if (!Array.isArray(r.preparacion) || r.preparacion.length < 1 || r.preparacion.some((p) => !esTexto(p, 10))) {
    errores.push(`${d}: pasos de preparación ausentes o vacíos`);
  }
  if (!Array.isArray(r.final) || r.final.length < 1 || r.final.some((p) => !esTexto(p, 10))) {
    errores.push(`${d}: pasos finales ausentes o vacíos`);
  }

  const c = r.coccion;
  if (!c || !Array.isArray(c.fases) || c.fases.length < 1) {
    errores.push(`${d}: sin fases de cocción`);
  } else {
    if (typeof c.rejilla !== 'boolean') errores.push(`${d}: falta indicar si lleva rejilla`);
    if (!c.carga || !esTexto(c.carga.colocacion, 10)) errores.push(`${d}: falta la colocación de la carga`);
    if (c.carga && c.carga.pesoPorZonaG !== null && !(c.carga.pesoPorZonaG > 0)) {
      errores.push(`${d}: pesoPorZonaG no válido`);
    }
    if (c.carga && c.carga.grosorCm !== null && !(c.carga.grosorCm > 0)) errores.push(`${d}: grosorCm no válido`);
    c.fases.forEach((fase, i) => {
      const df = `${d}, fase ${i + 1}`;
      for (const e of validarAjuste(cat.perfil, fase)) errores.push(`${df}: ${e}`);
      validarAvisos(fase.avisos, fase.minutos, df, errores);
      if (fase.revisarDesdeMin !== undefined) {
        if (!Number.isInteger(fase.revisarDesdeMin) || fase.revisarDesdeMin < 1 || fase.revisarDesdeMin > fase.minutos) {
          errores.push(`${df}: revisarDesdeMin debe estar dentro del tiempo programado`);
        }
      }
      if (fase.rangoMin !== undefined) {
        const [a, b] = fase.rangoMin;
        if (!(a <= b)) errores.push(`${df}: rangoMin mal ordenado`);
        if (fase.minutos < a || fase.minutos > b) {
          errores.push(`${df}: el tiempo programado (${fase.minutos}) debe estar dentro del intervalo orientativo ${a}–${b}`);
        }
        if (fase.revisarDesdeMin === undefined) errores.push(`${df}: un intervalo orientativo necesita revisarDesdeMin`);
        else if (fase.revisarDesdeMin < a) {
          errores.push(`${df}: revisarDesdeMin (${fase.revisarDesdeMin}) queda antes del intervalo ${a}–${b} min`);
        }
      }
    });
  }

  const criterio = cat.criterios.find((x) => x.id === r.criterio?.tipo);
  if (!r.criterio || !criterio) {
    errores.push(`${d}: criterio de cocción desconocido`);
  } else {
    if (!esTexto(r.criterio.senal, 10)) errores.push(`${d}: falta la señal de punto`);
    const permitidos = CRITERIOS_POR_CATEGORIA[r.categoria];
    if (permitidos && !permitidos.includes(r.criterio.tipo)) {
      errores.push(`${d}: la categoría ${r.categoria} exige un criterio de ${permitidos.join(' / ')}`);
    }
    const origenes = new Set((r.ingredientes ?? []).flatMap((i) => i.origen ?? []));
    const deRiesgo = origenes.has('carne') || origenes.has('pescado') || origenes.has('marisco');
    if (deRiesgo && (criterio.tempInternaC === null || r.criterio.tipo === 'vegetales')) {
      errores.push(`${d}: lleva carne o pescado y necesita un criterio de temperatura interna`);
    }
    if (r.etiquetas?.includes('congelado') && !r.criterio.fabricante) {
      errores.push(`${d}: un congelado preparado debe remitir a las instrucciones del fabricante`);
    }
  }

  if (!Array.isArray(r.referencias) || r.referencias.length < 1) {
    errores.push(`${d}: sin referencias técnicas`);
  } else {
    let conAjustes = false;
    for (const ref of r.referencias) {
      const fuente = cat.fuentes.find((f) => f.id === ref.fuente);
      if (!fuente) {
        errores.push(`${d}: referencia a una fuente inexistente «${ref.fuente}»`);
        continue;
      }
      if (fuente.acceso === 'no-accesible') errores.push(`${d}: la fuente «${ref.fuente}» no se pudo consultar`);
      if (fuente.ajustes) conAjustes = true;
      if (!esTexto(ref.dato, 10)) errores.push(`${d}: referencia sin el dato que aporta`);
      if (!esTexto(ref.adaptacion, 5)) errores.push(`${d}: referencia sin indicar la adaptación`);
    }
    if (!conAjustes) errores.push(`${d}: ninguna referencia respalda los ajustes de cocción`);
  }

  if (r.verificacion !== 'orientativa' && r.verificacion !== 'probada') {
    errores.push(`${d}: estado de verificación desconocido`);
  }
  if (r.foto === undefined && cat.fotos) errores.push(`${d}: no tiene foto; todas las recetas la llevan`);
  if (r.foto !== undefined && cat.fotos && !cat.fotos[r.foto]) {
    errores.push(`${d}: la foto «${r.foto}» no está en fotos.json`);
  }
}

function validarMenu(cat: Catalogo, m: Menu, errores: string[]) {
  const d = `menú ${m.id ?? '?'} (${m.slug ?? '?'})`;
  if (!esTexto(m.id)) errores.push(`${d}: falta id`);
  if (!esTexto(m.slug) || !SLUG.test(m.slug)) errores.push(`${d}: slug no válido`);
  if (!esTexto(m.titulo, 3)) errores.push(`${d}: falta título`);
  if (!esTexto(m.descripcion, 20)) errores.push(`${d}: descripción ausente o demasiado corta`);
  if (!Number.isInteger(m.raciones) || m.raciones < 1) errores.push(`${d}: raciones no válidas`);
  if (!Number.isInteger(m.preparacionMin) || m.preparacionMin < 0) errores.push(`${d}: preparacionMin no válido`);
  if (m.estrategia !== 'smart-finish' && m.estrategia !== 'match-cook') {
    errores.push(`${d}: estrategia desconocida «${m.estrategia}»`);
  }
  if (!Array.isArray(m.zonas) || m.zonas.length !== 2) {
    errores.push(`${d}: debe tener exactamente dos zonas`);
    return;
  }
  const numeros = m.zonas.map((z) => z.zona).sort();
  if (numeros[0] !== 1 || numeros[1] !== 2) errores.push(`${d}: las zonas deben ser la 1 y la 2`);
  if (m.zonas[0].receta === m.zonas[1].receta && m.estrategia !== 'match-cook') {
    errores.push(`${d}: combina dos veces la misma receta`);
  }

  for (const z of m.zonas) {
    const dz = `${d}, zona ${z.zona}`;
    const receta = cat.recetas.find((r) => r.slug === z.receta);
    if (!receta) {
      errores.push(`${dz}: la receta «${z.receta}» no existe en el catálogo`);
    } else {
      if (receta.coccion.fases.length !== 1) {
        errores.push(`${dz}: «${z.receta}» cambia de programa en marcha y solo puede ofrecerse individualmente`);
      } else {
        const fase = receta.coccion.fases[0];
        const cambia =
          fase.funcion !== z.funcion || fase.temperaturaC !== z.temperaturaC || fase.minutos !== z.minutos;
        if (cambia && /^sin cambios/i.test(z.modificaciones ?? '')) {
          errores.push(`${dz}: los ajustes difieren de la receta individual y no se documenta la modificación`);
        }
      }
      if (m.raciones > receta.raciones.maxPorZona) {
        errores.push(`${dz}: ${m.raciones} raciones superan la carga por zona de «${z.receta}»`);
      }
    }
    for (const e of validarAjuste(cat.perfil, z)) errores.push(`${dz}: ${e}`);
    validarAvisos(z.avisos, z.minutos, dz, errores);
    if (!esTexto(z.plato, 3)) errores.push(`${dz}: falta el nombre del plato`);
    if (!esTexto(z.cantidad, 5)) errores.push(`${dz}: falta la cantidad para el menú`);
    if (!esTexto(z.modificaciones, 5)) errores.push(`${dz}: falta «modificaciones» (usa «Sin cambios» si procede)`);
  }

  const z1 = m.zonas.find((z) => z.zona === 1);
  const z2 = m.zonas.find((z) => z.zona === 2);
  if (z1 && z2 && (m.estrategia === 'smart-finish' || m.estrategia === 'match-cook')) {
    for (const e of validarCombinacion(cat.perfil, m.estrategia, z1, z2)) errores.push(`${d}: ${e}`);
  }

  if (!Array.isArray(m.preparacion) || m.preparacion.length < 1 || m.preparacion.some((p) => !esTexto(p, 10))) {
    errores.push(`${d}: pasos de preparación ausentes o vacíos`);
  }
  if (!Array.isArray(m.final) || m.final.length < 1 || m.final.some((p) => !esTexto(p, 10))) {
    errores.push(`${d}: pasos finales ausentes o vacíos`);
  }
  if (!Array.isArray(m.referencias) || m.referencias.length < 1) {
    errores.push(`${d}: sin referencias técnicas`);
  } else {
    for (const ref of m.referencias) {
      const fuente = cat.fuentes.find((f) => f.id === ref.fuente);
      if (!fuente) errores.push(`${d}: referencia a una fuente inexistente «${ref.fuente}»`);
      else if (fuente.acceso === 'no-accesible') errores.push(`${d}: la fuente «${ref.fuente}» no se pudo consultar`);
    }
  }
  if (m.verificacion !== 'orientativa' && m.verificacion !== 'probada') {
    errores.push(`${d}: estado de verificación desconocido`);
  }
  if (m.foto === undefined && cat.fotos) errores.push(`${d}: no tiene foto; todos los menús la llevan`);
  if (m.foto !== undefined && cat.fotos && !cat.fotos[m.foto]) {
    errores.push(`${d}: la foto «${m.foto}» no está en fotos.json`);
  }
}

function validarPerfil(cat: Catalogo, errores: string[]) {
  const p = cat.perfil;
  const ids = p.funciones.map((f) => f.id);
  if (new Set(ids).size !== ids.length) errores.push('perfil: funciones duplicadas');
  if (ids.length !== 8) errores.push(`perfil: el DD102EU tiene 8 funciones y el perfil declara ${ids.length}`);
  for (const f of p.funciones) {
    if (f.tempMinC > f.tempMaxC) errores.push(`perfil: rango invertido en ${f.panel}`);
    if (f.tempFijaC !== null && (f.tempFijaC !== f.tempMinC || f.tempFijaC !== f.tempMaxC)) {
      errores.push(`perfil: ${f.panel} es de temperatura fija y su rango no coincide`);
    }
    if (f.tempMaxC > p.tempMaximaC) errores.push(`perfil: ${f.panel} supera la temperatura máxima del aparato`);
    for (const id of f.fuentes) {
      if (!cat.fuentes.some((x) => x.id === id)) errores.push(`perfil: ${f.panel} cita una fuente inexistente «${id}»`);
    }
  }
  const otras = [
    ...p.smartFinish.fuentes,
    ...p.matchCook.fuentes,
    ...p.limpieza.flatMap((c) => c.fuentes),
    ...p.comportamiento.flatMap((c) => c.fuentes),
    ...p.discrepancias.flatMap((c) => c.fuentes),
  ];
  for (const id of otras) {
    if (!cat.fuentes.some((x) => x.id === id)) errores.push(`perfil: cita una fuente inexistente «${id}»`);
  }
}

function validarFuentes(cat: Catalogo, errores: string[]) {
  const ids = cat.fuentes.map((f) => f.id);
  const repetidos = ids.filter((id, i) => ids.indexOf(id) !== i);
  for (const id of new Set(repetidos)) errores.push(`fuentes: id duplicado «${id}»`);
  for (const f of cat.fuentes) {
    if (!/^https:\/\//.test(f.url)) errores.push(`fuentes: «${f.id}» sin URL https`);
    if (!esTexto(f.titulo, 5) || !esTexto(f.editor, 2)) errores.push(`fuentes: «${f.id}» sin título o editor`);
    if (f.ajustes && f.acceso !== 'leida') {
      errores.push(`fuentes: «${f.id}» no puede respaldar ajustes sin haberse leído directamente`);
    }
  }
  for (const c of cat.criterios) {
    if (c.fuente !== null && !ids.includes(c.fuente)) errores.push(`criterios: «${c.id}» cita una fuente inexistente`);
    if (c.tempInternaC !== null && c.fuente === null) errores.push(`criterios: «${c.id}» da una temperatura sin fuente`);
  }
}

export interface ResultadoValidacion {
  errores: string[];
  avisos: string[];
  recuento: {
    recetas: number;
    menus: number;
    porCategoria: Record<string, number>;
    probadas: number;
    conFoto: number;
  };
}

export function validarCatalogo(cat: Catalogo): ResultadoValidacion {
  const errores: string[] = [];
  const avisos: string[] = [];

  validarFuentes(cat, errores);
  validarPerfil(cat, errores);

  for (const r of cat.recetas) validarReceta(cat, r, errores);
  for (const m of cat.menus) validarMenu(cat, m, errores);

  const duplicados = (valores: string[], que: string) => {
    const vistos = new Set<string>();
    for (const v of valores) {
      if (vistos.has(v)) errores.push(`duplicado: ${que} «${v}»`);
      vistos.add(v);
    }
  };
  duplicados(cat.recetas.map((r) => r.id), 'id de receta');
  duplicados(cat.recetas.map((r) => r.slug), 'slug de receta');
  duplicados(cat.recetas.map((r) => r.titulo.toLowerCase()), 'título de receta');
  duplicados(cat.menus.map((m) => m.id), 'id de menú');
  duplicados(cat.menus.map((m) => m.slug), 'slug de menú');
  duplicados([...cat.recetas.map((r) => r.slug), ...cat.menus.map((m) => m.slug)], 'slug compartido entre receta y menú');

  const porCategoria: Record<string, number> = {};
  for (const c of CATEGORIAS) {
    porCategoria[c.id] = cat.recetas.filter((r) => r.categoria === c.id).length;
    if (porCategoria[c.id] !== c.objetivo) {
      avisos.push(`recuento: ${c.nombre} tiene ${porCategoria[c.id]} recetas (objetivo ${c.objetivo})`);
    }
  }
  if (cat.recetas.length !== OBJETIVO_RECETAS) {
    avisos.push(`recuento: ${cat.recetas.length} recetas (objetivo ${OBJETIVO_RECETAS})`);
  }
  if (cat.menus.length !== OBJETIVO_MENUS) {
    avisos.push(`recuento: ${cat.menus.length} menús (objetivo ${OBJETIVO_MENUS})`);
  }

  return {
    errores,
    avisos,
    recuento: {
      recetas: cat.recetas.length,
      menus: cat.menus.length,
      porCategoria,
      probadas: cat.recetas.filter((r) => r.verificacion === 'probada').length,
      conFoto: cat.recetas.filter((r) => r.foto).length,
    },
  };
}
