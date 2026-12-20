// Esquema del catálogo de Al Punto.
// Estos tipos describen los ficheros JSON de /catalogo y los comprueba
// automáticamente src/catalogo/validar.ts (npm run validar).

export type FuncionId =
  | 'air-fry'
  | 'max-crisp'
  | 'bake'
  | 'recrisp'
  | 'roast'
  | 'dehydrate'
  | 'keep-warm'
  | 'prove';

export type CategoriaId =
  | 'pollo-pavo'
  | 'carnes'
  | 'pescado-marisco'
  | 'pasta'
  | 'verduras-guarniciones'
  | 'picoteo-congelados'
  | 'postres-desayunos';

export type Unidad = 'g' | 'ml' | 'ud';

/**
 * Origen animal de un ingrediente. «elaborado» marca un producto preparado cuya
 * composición depende del fabricante (croquetas congeladas, rebozados…).
 */
export type Origen = 'carne' | 'pescado' | 'marisco' | 'huevo' | 'lacteo' | 'miel' | 'elaborado';

export type CriterioId =
  | 'aves'
  | 'carne-picada'
  | 'pieza-entera'
  | 'carne'
  | 'pescado'
  | 'crustaceos'
  | 'huevo'
  | 'vegetales'
  | 'sobras'
  | 'punto';

export type Verificacion = 'orientativa' | 'probada';

export type AccionAviso = 'remover' | 'voltear' | 'comprobar' | 'anadir';

export interface FuncionPerfil {
  id: FuncionId;
  /** Nombre tal como aparece en el panel. */
  panel: string;
  castellano: string;
  uso: string;
  tempMinC: number;
  tempMaxC: number;
  /** Temperatura fija, si la función no permite ajustarla. */
  tempFijaC: number | null;
  /** Duración máxima que el catálogo se permite en esta función. */
  maxMinCatalogo: number;
  /** Si el catálogo publicado puede usar esta función. */
  enCatalogo: boolean;
  matchCook: boolean;
  /** En cuántas zonas puede funcionar a la vez. */
  zonasALaVez: 1 | 2;
  fuentes: string[];
}

export interface BloqueGuia {
  nombre: string;
  castellano: string;
  resumen: string;
  pasos: string[];
  restricciones?: string[];
  fuentes: string[];
}

export interface PerfilFreidora {
  version: number;
  modelo: string;
  serie: string;
  color: string;
  zonas: number;
  capacidadZonaL: number;
  capacidadTotalL: number;
  potenciaW: number;
  tempMaximaC: number;
  precalentamiento: boolean;
  pasoTemperaturaCatalogoC: number;
  notaPasoTemperatura: string;
  notaLimitesTiempo: string;
  funciones: FuncionPerfil[];
  smartFinish: BloqueGuia;
  matchCook: BloqueGuia;
  limpieza: { titulo: string; texto: string; fuentes: string[] }[];
  comportamiento: { titulo: string; texto: string; fuentes: string[] }[];
  discrepancias: { dato: string; detalle: string; fuentes: string[] }[];
}

export interface Fuente {
  id: string;
  titulo: string;
  editor: string;
  url: string;
  /** fabricante, autoridad sanitaria, receta de referencia, comercio o web independiente. */
  tipo: 'fabricante' | 'autoridad' | 'receta' | 'comercio' | 'independiente' | 'tecnica';
  /** A qué se aplica: al DD102EU, a una preparación equivalente o a seguridad alimentaria. */
  ambito: 'dd102eu' | 'equivalente' | 'seguridad' | 'proyecto';
  /** leida: consultada directamente; citada: dato aportado en el encargo; no-accesible: no se pudo abrir. */
  acceso: 'leida' | 'citada' | 'no-accesible';
  /** Si puede respaldar un ajuste de cocción de una receta. */
  ajustes: boolean;
  consultada: string;
  notas: string;
}

export interface CriterioCoccion {
  id: CriterioId;
  nombre: string;
  tempInternaC: number | null;
  mantenimiento: string | null;
  reposoMin: number | null;
  texto: string;
  fuente: string | null;
  termometro: boolean;
}

export interface Ingrediente {
  nombre: string;
  /** null cuando no hay cantidad medible (al gusto, para pulverizar…). */
  cantidad: number | null;
  unidad: Unidad | null;
  /** Si la cantidad se multiplica al cambiar las raciones. */
  escalable: boolean;
  /** Corte, aclaración o instrucciones de una unidad no escalable. */
  nota?: string;
  origen?: Origen[];
  /** Singular y plural del nombre para los ingredientes contados por unidades: ["Diente de ajo", "Dientes de ajo"]. */
  formas?: [string, string];
}

export interface Aviso {
  /** Minutos transcurridos desde que arranca la fase o la zona. */
  minuto: number;
  accion: AccionAviso;
  texto: string;
}

export interface Fase {
  nombre?: string;
  funcion: FuncionId;
  temperaturaC: number;
  /** Tiempo concreto que se programa en el panel. */
  minutos: number;
  /** Primer punto de revisión dentro del tiempo programado. */
  revisarDesdeMin?: number;
  /** Intervalo orientativo de la referencia. */
  rangoMin?: [number, number];
  avisos: Aviso[];
  nota?: string;
}

export interface ReferenciaTecnica {
  /** id de catalogo/fuentes.json */
  fuente: string;
  /** Qué dato aporta la fuente. */
  dato: string;
  /** Qué se ha adaptado respecto a la fuente. */
  adaptacion: string;
}

export interface Receta {
  id: string;
  slug: string;
  titulo: string;
  descripcion: string;
  categoria: CategoriaId;
  etiquetas: string[];
  raciones: {
    base: number;
    min: number;
    max: number;
    /** Raciones que caben bien en un recipiente en una tanda. */
    maxPorZona: number;
    /** Cómo repartir o hacer tandas al superar maxPorZona. */
    reparto: string;
    /** Nombre en plural de lo que se cuenta si no son raciones: «magdalenas», «porciones»… */
    unidad?: string;
    /** Salto del ajuste de raciones cuando no tiene sentido ir de uno en uno (un queso, una hornada). */
    paso?: number;
  };
  preparacionMin: number;
  reposoMin?: number;
  /** Qué se cocina fuera de la freidora y con qué cacharros. Se avisa antes de empezar; su tiempo ya cuenta en el total. */
  aparte?: string;
  ingredientes: Ingrediente[];
  preparacion: string[];
  coccion: {
    rejilla: boolean;
    carga: {
      pesoPorZonaG: number | null;
      grosorCm: number | null;
      colocacion: string;
    };
    fases: Fase[];
  };
  final: string[];
  criterio: {
    tipo: CriterioId;
    /** Señal de punto propia del plato. */
    senal: string;
    /** Congelado preparado: hay que comprobar las instrucciones del fabricante. */
    fabricante?: boolean;
  };
  referencias: ReferenciaTecnica[];
  verificacion: Verificacion;
  /** Clave de catalogo/fotos.json */
  foto?: string;
}

export type Estrategia = 'smart-finish' | 'match-cook';

export interface ZonaMenu {
  zona: 1 | 2;
  /** slug de la receta individual */
  receta: string;
  plato: string;
  /** Cantidad y corte para este menú. */
  cantidad: string;
  pesoG: number | null;
  funcion: FuncionId;
  temperaturaC: number;
  minutos: number;
  avisos: Aviso[];
  /** Diferencias respecto a la receta individual; «Sin cambios» si no hay. */
  modificaciones: string;
}

export interface Menu {
  id: string;
  slug: string;
  titulo: string;
  descripcion: string;
  raciones: number;
  estrategia: Estrategia;
  preparacionMin: number;
  zonas: [ZonaMenu, ZonaMenu];
  preparacion: string[];
  final: string[];
  referencias: ReferenciaTecnica[];
  verificacion: Verificacion;
  foto?: string;
}

export interface FotoCredito {
  archivo: string;
  alt: string;
  autor: string;
  licencia: string;
  /** Página pública de la foto. Vacío en las imágenes generadas. */
  origen: string;
  /** Imagen generada con IA: no tiene autor ni página de origen. */
  generada?: boolean;
}

export interface Catalogo {
  perfil: PerfilFreidora;
  fuentes: Fuente[];
  criterios: CriterioCoccion[];
  recetas: Receta[];
  menus: Menu[];
  fotos?: Record<string, FotoCredito>;
}

export const CATEGORIAS: { id: CategoriaId; nombre: string; corto: string; objetivo: number }[] = [
  { id: 'pollo-pavo', nombre: 'Pollo y pavo', corto: 'Pollo y pavo', objetivo: 16 },
  { id: 'carnes', nombre: 'Otras carnes', corto: 'Carnes', objetivo: 14 },
  { id: 'pescado-marisco', nombre: 'Pescado y marisco', corto: 'Pescado', objetivo: 17 },
  { id: 'pasta', nombre: 'Pasta', corto: 'Pasta', objetivo: 8 },
  { id: 'verduras-guarniciones', nombre: 'Verduras y guarniciones', corto: 'Verduras', objetivo: 21 },
  { id: 'picoteo-congelados', nombre: 'Picoteo y congelados', corto: 'Picoteo', objetivo: 15 },
  { id: 'postres-desayunos', nombre: 'Postres y desayunos', corto: 'Postres', objetivo: 17 },
];

export const OBJETIVO_RECETAS = 108;
export const OBJETIVO_MENUS = 20;
