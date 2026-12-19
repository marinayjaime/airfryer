import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FILTROS_VACIOS,
  INGREDIENTES_CLAVE,
  ORDENES,
  filtrar,
  ingredienteClave,
  ordenEfectivo,
} from '../catalogo/buscar.ts';
import type { Filtros, Orden } from '../catalogo/buscar.ts';
import type { Dieta } from '../catalogo/datos.ts';
import { FICHAS } from '../catalogo/fichas.ts';
import { CATEGORIAS } from '../catalogo/tipos.ts';
import type { CategoriaId } from '../catalogo/tipos.ts';
import { Cabecera, Titular } from '../componentes/Cabecera.tsx';
import { Desplegable } from '../componentes/Desplegable.tsx';
import { Icono } from '../componentes/Icono.tsx';
import { TarjetaFicha } from '../componentes/TarjetaFicha.tsx';
import { useTitulo } from '../util/hooks.ts';
import { reemplazarHash } from '../util/ruta.ts';
import { plural } from '../util/texto.ts';

const TIEMPOS = [20, 30, 45];

function leerFiltros(consulta: URLSearchParams): Filtros {
  const categoria = consulta.get('categoria');
  const tiempo = Number(consulta.get('tiempo'));
  const zonas = consulta.get('zonas');
  const dieta = consulta.get('dieta');
  const ingrediente = consulta.get('ingrediente');
  return {
    q: consulta.get('q') ?? '',
    ingrediente: ingredienteClave(ingrediente) ? ingrediente : null,
    categoria: CATEGORIAS.some((c) => c.id === categoria) ? (categoria as CategoriaId) : null,
    tiempoMax: TIEMPOS.includes(tiempo) ? tiempo : null,
    zonas: zonas === '1' ? 1 : zonas === '2' ? 2 : null,
    dieta: dieta === 'vegetariana' || dieta === 'vegana' ? (dieta as Dieta) : null,
  };
}

function leerOrden(consulta: URLSearchParams): Orden | null {
  const orden = consulta.get('orden');
  return ORDENES.some((o) => o.id === orden) ? (orden as Orden) : null;
}

function aConsulta(f: Filtros, orden: Orden | null): string {
  const p = new URLSearchParams();
  if (f.q.trim()) p.set('q', f.q.trim());
  if (f.ingrediente) p.set('ingrediente', f.ingrediente);
  if (f.categoria) p.set('categoria', f.categoria);
  if (f.tiempoMax) p.set('tiempo', String(f.tiempoMax));
  if (f.zonas) p.set('zonas', String(f.zonas));
  if (f.dieta) p.set('dieta', f.dieta);
  if (orden) p.set('orden', orden);
  const texto = p.toString();
  return texto ? `/recetas?${texto}` : '/recetas';
}

/** Filtros de la hoja: los que no se ven en la pantalla. */
function filtrosDeHoja(f: Filtros): number {
  return [f.categoria, f.tiempoMax, f.zonas, f.dieta].filter((v) => v !== null).length;
}

function Opcion({ activa, onClick, children }: { activa: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" className="chip" aria-pressed={activa} onClick={onClick}>
      {children}
    </button>
  );
}

function HojaFiltros({
  abierta,
  cerrar,
  filtros,
  cambiar,
  quitar,
  total,
}: {
  abierta: boolean;
  cerrar: () => void;
  filtros: Filtros;
  cambiar: (parcial: Partial<Filtros>) => void;
  quitar: () => void;
  total: number;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  // El diálogo nativo aporta el cierre con Escape, el foco atrapado y su devolución.
  useEffect(() => {
    const dialogo = ref.current;
    if (!dialogo) return;
    if (abierta && !dialogo.open) dialogo.showModal();
    if (!abierta && dialogo.open) dialogo.close();
  }, [abierta]);

  return (
    <dialog
      ref={ref}
      className="hoja"
      aria-labelledby="hoja-titulo"
      onClose={cerrar}
      onClick={(e) => {
        if (e.target === ref.current) cerrar();
      }}
    >
      <div className="hoja-contenido">
        <header className="hoja-cabecera">
          <h2 id="hoja-titulo">Filtros</h2>
          <button type="button" className="boton-icono" aria-label="Cerrar filtros" onClick={cerrar}>
            <Icono nombre="cerrar" tamano={26} />
          </button>
        </header>

        <div className="hoja-grupos">
          <div className="filtro" role="group" aria-labelledby="f-categoria">
            <h3 id="f-categoria">Categoría</h3>
            <div className="filtro-opciones">
              {CATEGORIAS.map((c) => (
                <Opcion
                  key={c.id}
                  activa={filtros.categoria === c.id}
                  onClick={() => cambiar({ categoria: filtros.categoria === c.id ? null : c.id })}
                >
                  {c.corto}
                </Opcion>
              ))}
            </div>
          </div>
          <div className="filtro" role="group" aria-labelledby="f-tiempo">
            <h3 id="f-tiempo">Tiempo total</h3>
            <div className="filtro-opciones">
              {TIEMPOS.map((t) => (
                <Opcion
                  key={t}
                  activa={filtros.tiempoMax === t}
                  onClick={() => cambiar({ tiempoMax: filtros.tiempoMax === t ? null : t })}
                >
                  Hasta {t} min
                </Opcion>
              ))}
            </div>
          </div>
          <div className="filtro" role="group" aria-labelledby="f-zonas">
            <h3 id="f-zonas">Zonas</h3>
            <div className="filtro-opciones">
              <Opcion activa={filtros.zonas === 1} onClick={() => cambiar({ zonas: filtros.zonas === 1 ? null : 1 })}>
                Una zona
              </Opcion>
              <Opcion activa={filtros.zonas === 2} onClick={() => cambiar({ zonas: filtros.zonas === 2 ? null : 2 })}>
                Dos zonas
              </Opcion>
            </div>
          </div>
          <div className="filtro" role="group" aria-labelledby="f-dieta">
            <h3 id="f-dieta">Dieta</h3>
            <div className="filtro-opciones">
              <Opcion
                activa={filtros.dieta === 'vegetariana'}
                onClick={() => cambiar({ dieta: filtros.dieta === 'vegetariana' ? null : 'vegetariana' })}
              >
                Vegetariana
              </Opcion>
              <Opcion
                activa={filtros.dieta === 'vegana'}
                onClick={() => cambiar({ dieta: filtros.dieta === 'vegana' ? null : 'vegana' })}
              >
                Vegana
              </Opcion>
            </div>
          </div>
        </div>

        <footer className="hoja-pie">
          <button type="button" className="boton boton-secundario" disabled={filtrosDeHoja(filtros) === 0} onClick={quitar}>
            Quitar filtros
          </button>
          <button type="button" className="boton boton-primario" onClick={cerrar}>
            {total === 0 ? 'Sin resultados' : `Ver ${plural(total, 'resultado', 'resultados')}`}
          </button>
        </footer>
      </div>
    </dialog>
  );
}

export function Recetas({ consulta }: { consulta: URLSearchParams }) {
  useTitulo('Recetas');
  const [filtros, setFiltros] = useState<Filtros>(() => leerFiltros(consulta));
  const [ordenElegido, setOrdenElegido] = useState<Orden | null>(() => leerOrden(consulta));
  const [hojaAbierta, setHojaAbierta] = useState(false);

  // La URL refleja el estado para poder compartirlo o volver atrás a la misma lista.
  useEffect(() => {
    reemplazarHash(aConsulta(filtros, ordenElegido));
  }, [filtros, ordenElegido]);

  const orden = ordenEfectivo(filtros.q, ordenElegido);
  const resultados = useMemo(() => filtrar(FICHAS, filtros, orden), [filtros, orden]);
  const cambiar = (parcial: Partial<Filtros>) => setFiltros((f) => ({ ...f, ...parcial }));
  // «Quitar filtros» solo borra los de la hoja; la búsqueda, el ingrediente y el orden están a la vista.
  const quitarDeHoja = () => cambiar({ categoria: null, tiempoMax: null, zonas: null, dieta: null });
  const verTodas = () => {
    setFiltros(FILTROS_VACIOS);
    setOrdenElegido(null);
  };
  const enHoja = filtrosDeHoja(filtros);
  const botonFiltros = useRef<HTMLButtonElement>(null);
  const clave = ingredienteClave(filtros.ingrediente);
  const titulo = clave ? clave.titulo : filtros.q.trim() ? 'Resultados' : enHoja > 0 ? 'Filtradas' : 'Todas';
  const ordenes = filtros.q.trim() ? ORDENES : ORDENES.filter((o) => o.id !== 'relevancia');

  return (
    <div className="pagina pagina-lista">
      <div className="encabezado">
        <Cabecera
          accion={
            <button
              type="button"
              className="boton-icono"
              aria-haspopup="dialog"
              aria-label={enHoja > 0 ? `Filtros, ${plural(enHoja, 'activo', 'activos')}` : 'Filtros'}
              ref={botonFiltros}
              onClick={() => setHojaAbierta(true)}
            >
              <Icono nombre="filtros" tamano={34} grosor={1.85} />
              {enHoja > 0 && <span className="boton-icono-marca" aria-hidden="true" />}
            </button>
          }
        />
        <Titular negro="¿Qué tienes" rojo="en casa?" />
      </div>

      <div className="buscador" role="search">
        <label className="visualmente-oculto" htmlFor="buscar">
          Buscar receta o ingrediente
        </label>
        <span className="buscador-icono" aria-hidden="true">
          <Icono nombre="buscar" tamano={26} grosor={1.8} />
        </span>
        <input
          id="buscar"
          type="search"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="Buscar ingrediente"
          value={filtros.q}
          onChange={(e) => cambiar({ q: e.target.value })}
        />
        {filtros.q && (
          <button type="button" className="buscador-borrar" aria-label="Borrar búsqueda" onClick={() => cambiar({ q: '' })}>
            <Icono nombre="cerrar" tamano={18} />
          </button>
        )}
      </div>

      <ul className="selector" aria-label="Ingredientes">
        {INGREDIENTES_CLAVE.map((i) => {
          const activo = filtros.ingrediente === i.id;
          return (
            <li key={i.id}>
              <button
                type="button"
                className="selector-opcion"
                aria-pressed={activo}
                onClick={() => cambiar({ ingrediente: activo ? null : i.id })}
              >
                <span className="selector-foto">
                  <img
                    src={`${import.meta.env.BASE_URL}ingredientes/${i.imagen}`}
                    alt=""
                    width={112}
                    height={112}
                    decoding="async"
                    style={i.escala ? { transform: `scale(${i.escala})` } : undefined}
                  />
                </span>
                <span className="selector-nombre">{i.nombre}</span>
              </button>
            </li>
          );
        })}
      </ul>

      <section className="resultados" aria-labelledby="t-resultados">
        <div className="resultados-cabecera">
          <h2 id="t-resultados">{titulo}</h2>
          <Desplegable etiqueta="Ordenar por" opciones={ordenes} valor={orden} alCambiar={setOrdenElegido} />
        </div>
        <p className="visualmente-oculto" role="status" aria-live="polite">
          {plural(resultados.length, 'resultado', 'resultados')}
        </p>
        {enHoja > 0 && (
          <p className="filtros-activos">
            <span>{plural(enHoja, 'filtro activo', 'filtros activos')}</span>
            <button type="button" className="boton boton-texto" onClick={quitarDeHoja}>
              Quitar filtros
            </button>
          </p>
        )}

        {resultados.length > 0 ? (
          <ul className="rejilla">
            {resultados.map((f, i) => (
              <li key={`${f.tipo}:${f.slug}`}>
                <TarjetaFicha ficha={f} prioridad={i < 4} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="vacio">
            <h3>Nada con esos filtros</h3>
            <p>Prueba con otra palabra o quita algún filtro.</p>
            <button type="button" className="boton boton-primario" onClick={verTodas}>
              Ver todas las recetas
            </button>
          </div>
        )}
      </section>

      <HojaFiltros
        abierta={hojaAbierta}
        cerrar={() => {
          setHojaAbierta(false);
          // Safari no enfoca los botones al pulsarlos: el foco se devuelve a mano.
          botonFiltros.current?.focus();
        }}
        filtros={filtros}
        cambiar={cambiar}
        quitar={quitarDeHoja}
        total={resultados.length}
      />
    </div>
  );
}
