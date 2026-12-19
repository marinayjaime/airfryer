// Piezas compartidas por la ficha de receta y la de menú.

import { useEffect, useRef, useState } from 'react';
import { buscarFuente } from '../catalogo/datos.ts';
import { cantidadVisible } from '../catalogo/escalar.ts';
import type { Ingrediente, ReferenciaTecnica, Verificacion } from '../catalogo/tipos.ts';
import { cocinando, crearSesion } from '../cocina/sesion.ts';
import type { AjusteZona, CriterioVisible, PlanCocina } from '../cocina/sesion.ts';
import { prepararSonido } from '../util/sonido.ts';
import { MARCADOS, PREFERENCIAS, leer, useAlmacen } from '../util/almacen.ts';
import { useFavoritos, useSesion, useTitulo } from '../util/hooks.ts';
import { vieneDeLista } from '../util/desplazamiento.ts';
import { Cabecera } from './Cabecera.tsx';
import { ir } from '../util/ruta.ts';
import { Icono } from './Icono.tsx';

/**
 * Vuelve a la lista. Si se llegó desde una lista de la app, retrocede en el
 * historial para recuperar su búsqueda, sus filtros y su desplazamiento.
 */
export function Volver({ href, texto, redondo = false }: { href: string; texto: string; redondo?: boolean }) {
  return (
    <a
      className={redondo ? 'boton-flotante' : 'volver'}
      href={href}
      aria-label={redondo ? 'Volver' : undefined}
      onClick={(e) => {
        if (!vieneDeLista() || e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        window.history.back();
      }}
    >
      <Icono nombre="atras" tamano={redondo ? 24 : 20} grosor={redondo ? 2.4 : 2} />
      {!redondo && <span>{texto}</span>}
    </a>
  );
}

export function BotonGuardar({ clave, redondo = false }: { clave: string; redondo?: boolean }) {
  const { esFavorito, alternar } = useFavoritos();
  const guardada = esFavorito(clave);
  if (redondo) {
    return (
      <button
        type="button"
        className="boton-flotante"
        aria-pressed={guardada}
        aria-label="Guardar"
        onClick={() => alternar(clave)}
      >
        <Icono nombre="guardadas" tamano={24} relleno={guardada} />
      </button>
    );
  }
  return (
    <button type="button" className="boton boton-secundario" aria-pressed={guardada} onClick={() => alternar(clave)}>
      <Icono nombre="guardadas" tamano={20} relleno={guardada} />
      <span>{guardada ? 'Guardada' : 'Guardar'}</span>
    </button>
  );
}

export function SelloVerificacion({ verificacion }: { verificacion: Verificacion }) {
  return verificacion === 'probada' ? (
    <p className="sello sello-probada">
      <Icono nombre="hecho" tamano={18} /> Probada en nuestra freidora
    </p>
  ) : null;
}

/**
 * Pregunta breve en línea. Recibe el foco al aparecer y, al cerrarse, lo
 * devuelve al primer control de su contenedor para que no se pierda.
 */
export function Confirmacion({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const contenedor = ref.current?.parentElement ?? null;
    ref.current?.querySelector<HTMLElement>('button')?.focus();
    return () => {
      window.setTimeout(() => {
        if (document.activeElement && document.activeElement !== document.body) return;
        contenedor?.querySelector<HTMLElement>('button:not([disabled]), a[href]')?.focus();
      }, 0);
    };
  }, []);
  return (
    <div className="confirmacion" role="alertdialog" aria-label={etiqueta} ref={ref}>
      {children}
    </div>
  );
}

/** Inicia una sesión de cocina, avisando si ya hay otra abierta. */
export function BotonCocinar({ crearPlan }: { crearPlan: () => PlanCocina }) {
  const { vigente, fijar } = useSesion();
  const [confirmar, setConfirmar] = useState(false);
  const plan = crearPlan();
  const misma =
    vigente !== null &&
    vigente.sesion.tipo === plan.tipo &&
    vigente.sesion.slug === plan.slug &&
    vigente.sesion.raciones === plan.raciones;

  const empezar = () => {
    if (leer(PREFERENCIAS).sonido) prepararSonido();
    fijar(crearSesion(plan, Date.now()));
    setConfirmar(false);
    ir('/cocina');
  };

  if (misma) {
    return (
      <div className="cocinar">
        <a className="boton boton-primario boton-grande" href="#/cocina">
          <Icono nombre="reloj" tamano={20} />
          <span>Seguir cocinando</span>
        </a>
        {confirmar ? (
          <Confirmacion etiqueta="Empezar de nuevo">
            <p>El recordatorio está en marcha. ¿Empezar la receta desde el principio?</p>
            <div className="confirmacion-acciones">
              <button type="button" className="boton boton-primario" onClick={empezar}>
                Sí, empezar de nuevo
              </button>
              <button type="button" className="boton boton-texto" onClick={() => setConfirmar(false)}>
                No
              </button>
            </div>
          </Confirmacion>
        ) : (
          <button
            type="button"
            className="boton boton-texto"
            onClick={() => (cocinando(vigente.sesion) ? setConfirmar(true) : empezar())}
          >
            Empezar de nuevo
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="cocinar">
      <button
        type="button"
        className="boton boton-primario boton-grande"
        onClick={() => (vigente ? setConfirmar(true) : empezar())}
      >
        <Icono nombre="play" tamano={20} relleno />
        <span>Empezar a cocinar</span>
      </button>
      {confirmar && vigente && (
        <Confirmacion etiqueta="Sesión de cocina abierta">
          <p>
            Tienes abierta la sesión de «{vigente.sesion.titulo}». Si empiezas esta, la anterior se cierra.
          </p>
          <div className="confirmacion-acciones">
            <button type="button" className="boton boton-primario" onClick={empezar}>
              Empezar esta
            </button>
            <button type="button" className="boton boton-texto" onClick={() => setConfirmar(false)}>
              Cancelar
            </button>
          </div>
        </Confirmacion>
      )}
    </div>
  );
}

/** Lista de ingredientes marcables. Las marcas se guardan por ficha. */
export function Ingredientes({
  clave,
  grupos,
  factor,
}: {
  clave: string;
  grupos: { titulo?: string; ingredientes: Ingrediente[] }[];
  factor: number;
}) {
  const [marcados, fijar] = useAlmacen(MARCADOS);
  const lista = marcados[clave] ?? [];
  const alternar = (indice: number) =>
    fijar((todo) => {
      const actual = todo[clave] ?? [];
      const nuevo = actual.includes(indice) ? actual.filter((i) => i !== indice) : [...actual, indice];
      const copia = { ...todo };
      if (nuevo.length > 0) copia[clave] = nuevo.sort((a, b) => a - b);
      else delete copia[clave];
      return copia;
    });
  const limpiar = () =>
    fijar((todo) => {
      const copia = { ...todo };
      delete copia[clave];
      return copia;
    });

  let indice = -1;
  return (
    <div className="ingredientes">
      {grupos.map((grupo, g) => (
        <div key={grupo.titulo ?? g} className="ingredientes-grupo">
          {grupo.titulo && <h3>{grupo.titulo}</h3>}
          <ul>
            {grupo.ingredientes.map((ing) => {
              indice += 1;
              const i = indice;
              const id = `ing-${clave.replace(':', '-')}-${i}`;
              const { cantidad, nombre, equivalencia } = cantidadVisible(ing, factor);
              const notas = [equivalencia, ing.nota].filter(Boolean).join(' · ');
              return (
                <li key={i}>
                  <label className="ingrediente" htmlFor={id}>
                    <input id={id} type="checkbox" checked={lista.includes(i)} onChange={() => alternar(i)} />
                    <span className="ingrediente-texto">
                      <span className="ingrediente-linea">
                        {cantidad && <strong className="cifras">{cantidad} </strong>}
                        <span>{nombre}</span>
                      </span>
                      {notas && <span className="ingrediente-nota">{notas}</span>}
                      {!ing.escalable && ing.cantidad !== null && factor !== 1 && (
                        <span className="ingrediente-nota">Esta cantidad no cambia con las raciones.</span>
                      )}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {lista.length > 0 && (
        <button type="button" className="boton boton-texto" onClick={limpiar}>
          Desmarcar todo
        </button>
      )}
    </div>
  );
}

/** Ajustes de una zona: función, temperatura y minutos, con sus recordatorios. */
export function TarjetaZona({
  ajuste,
  titulo,
  detalle,
  conAvisos = true,
  nivel = 3,
  children,
}: {
  ajuste: AjusteZona;
  titulo: string;
  detalle?: string;
  /** En el paso del panel solo interesan los ajustes. */
  conAvisos?: boolean;
  /** Nivel del encabezado, según dónde se incruste la tarjeta. */
  nivel?: 2 | 3;
  children?: React.ReactNode;
}) {
  const Encabezado = nivel === 2 ? 'h2' : 'h3';
  return (
    <article className="zona-ajustes">
      <header>
        <p className="sobretitulo">{titulo}</p>
        <Encabezado className="zona-plato">{ajuste.plato}</Encabezado>
        {detalle && <p className="texto-secundario">{detalle}</p>}
      </header>
      <dl className="ajustes">
        <div>
          <dt>Función</dt>
          <dd>
            {ajuste.panel}
          </dd>
        </div>
        <div>
          <dt>Temperatura</dt>
          <dd className="cifras">
            {ajuste.temperaturaC} °C{ajuste.tempFija && <span className="ajuste-sub">fija</span>}
          </dd>
        </div>
        <div>
          <dt>Tiempo</dt>
          <dd className="cifras">{ajuste.minutos} min</dd>
        </div>
      </dl>
      {!conAvisos ? null : ajuste.avisos.length > 0 ? (
        <ul className="avisos-lista">
          {ajuste.avisos.map((a) => (
            <li key={a.minuto}>
              <Icono nombre="campana" tamano={18} />
              <span>
                <strong className="cifras">Min {a.minuto}</strong> · {a.texto}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {children}
    </article>
  );
}

export function BloqueCriterio({ criterios }: { criterios: CriterioVisible[] }) {
  return (
    <div className="criterios">
      {criterios.map((c) => {
        const fuente = c.fuente ? buscarFuente(c.fuente) : undefined;
        return (
          <div key={c.plato} className="criterio">
            <p className="criterio-titulo">
              <Icono nombre="termometro" tamano={20} />
              <strong>{criterios.length > 1 ? c.plato : c.nombre}</strong>
            </p>
            <p>{c.senal}</p>
            {c.texto && <p>{c.texto}</p>}
            {c.fabricante && (
              <p>Es un producto envasado: mandan el tiempo y la temperatura que indique el fabricante en el paquete.</p>
            )}
            {c.termometro && (
              <p className="texto-secundario">
                Mide con un termómetro de cocina en el centro de la pieza más gruesa.
                {fuente && (
                  <>
                    {' '}
                    Criterio de{' '}
                    <a href={fuente.url} target="_blank" rel="noreferrer">
                      {fuente.tipo === 'autoridad' ? 'AESAN' : fuente.editor}
                    </a>
                    .
                  </>
                )}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function Referencias({ referencias }: { referencias: ReferenciaTecnica[] }) {
  return (
    <details className="referencias">
      <summary>De dónde salen los ajustes</summary>
      <ul>
        {referencias.map((ref) => {
          const fuente = buscarFuente(ref.fuente);
          return (
            <li key={ref.fuente}>
              {fuente ? (
                <a href={fuente.url} target="_blank" rel="noreferrer">
                  {fuente.titulo}
                </a>
              ) : (
                <span>{ref.fuente}</span>
              )}
              {fuente && <span className="texto-secundario"> · {fuente.editor}</span>}
              <p>{ref.dato}</p>
              <p className="texto-secundario">Adaptación: {ref.adaptacion}</p>
            </li>
          );
        })}
      </ul>
      <p className="texto-secundario">
        Las recetas están redactadas con voz propia. Las fuentes se enlazan como referencia técnica; el resto del
        índice está en <a href="#/mi-freidora">Mi freidora</a>.
      </p>
    </details>
  );
}

export function NoEncontrada({ que }: { que: string }) {
  useTitulo('Página no encontrada');
  return (
    <div className="pagina pagina-lista">
      <div className="encabezado">
        <Cabecera />
      </div>
      <div className="vacio">
        <h1 tabIndex={-1}>No encontramos {que}</h1>
        <p>Puede que el enlace esté incompleto o que la ficha haya cambiado de nombre.</p>
        <a className="boton boton-primario" href="#/recetas">
          Ver todas las recetas
        </a>
      </div>
    </div>
  );
}
