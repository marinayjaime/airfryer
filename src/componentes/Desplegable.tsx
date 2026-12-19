import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Icono } from './Icono.tsx';

interface Opcion<T extends string> {
  id: T;
  nombre: string;
}

interface Props<T extends string> {
  /** Nombre accesible del control, por ejemplo «Ordenar por». */
  etiqueta: string;
  opciones: readonly Opcion<T>[];
  valor: T;
  alCambiar: (valor: T) => void;
}

/**
 * Desplegable propio: un botón que abre una lista de opciones. Se maneja con
 * el ratón, con el dedo y con el teclado (flechas, Inicio, Fin, Intro, Escape).
 */
export function Desplegable<T extends string>({ etiqueta, opciones, valor, alCambiar }: Props<T>) {
  const id = useId();
  const raiz = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const lista = useRef<HTMLUListElement>(null);
  const [abierto, setAbierto] = useState(false);
  const elegido = Math.max(
    0,
    opciones.findIndex((o) => o.id === valor),
  );
  const [activo, setActivo] = useState(elegido);
  const [arriba, setArriba] = useState(false);

  // Si la lista no cabe por debajo (pantallas bajas, barra inferior), se abre hacia arriba.
  useLayoutEffect(() => {
    if (!abierto) {
      setArriba(false);
      return;
    }
    const caja = lista.current?.getBoundingClientRect();
    const origen = boton.current?.getBoundingClientRect();
    if (!caja || !origen) return;
    const barra = document.querySelector('.nav')?.getBoundingClientRect();
    const suelo = barra && barra.top > window.innerHeight / 2 ? barra.top : window.innerHeight;
    if (caja.bottom > suelo - 8 && origen.top - caja.height - 4 > 0) setArriba(true);
  }, [abierto]);

  const abrir = (indice = elegido) => {
    setActivo(indice);
    setAbierto(true);
  };
  const cerrar = (devolverFoco = true) => {
    setAbierto(false);
    if (devolverFoco) boton.current?.focus();
  };
  const elegir = (indice: number) => {
    const opcion = opciones[indice];
    if (opcion && opcion.id !== valor) alCambiar(opcion.id);
    cerrar();
  };

  // Al abrir, el foco pasa a la lista; fuera de ella, cualquier toque la cierra.
  useEffect(() => {
    if (!abierto) return;
    lista.current?.focus();
    const fuera = (e: PointerEvent) => {
      if (!raiz.current?.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener('pointerdown', fuera);
    return () => document.removeEventListener('pointerdown', fuera);
  }, [abierto]);

  const teclaEnLista = (e: React.KeyboardEvent) => {
    const ultimo = opciones.length - 1;
    if (e.key === 'ArrowDown') setActivo((a) => Math.min(ultimo, a + 1));
    else if (e.key === 'ArrowUp') setActivo((a) => Math.max(0, a - 1));
    else if (e.key === 'Home') setActivo(0);
    else if (e.key === 'End') setActivo(ultimo);
    else if (e.key === 'Enter' || e.key === ' ') elegir(activo);
    else if (e.key === 'Escape') cerrar();
    else if (e.key === 'Tab') {
      setAbierto(false);
      return;
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div className="desplegable" ref={raiz}>
      <button
        ref={boton}
        type="button"
        className="desplegable-boton"
        aria-haspopup="listbox"
        aria-expanded={abierto}
        aria-label={`${etiqueta}: ${opciones[elegido]?.nombre ?? ''}`}
        onClick={() => (abierto ? cerrar() : abrir())}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            abrir();
          }
        }}
      >
        <span>{opciones[elegido]?.nombre}</span>
        <Icono nombre="abajo" tamano={23} grosor={2.1} />
      </button>
      {abierto && (
        <ul
          ref={lista}
          className={arriba ? 'desplegable-lista desplegable-arriba' : 'desplegable-lista'}
          role="listbox"
          tabIndex={-1}
          aria-label={etiqueta}
          aria-activedescendant={`${id}-${activo}`}
          onKeyDown={teclaEnLista}
        >
          {opciones.map((o, i) => (
            <li
              key={o.id}
              id={`${id}-${i}`}
              role="option"
              aria-selected={o.id === valor}
              className={i === activo ? 'desplegable-opcion activa' : 'desplegable-opcion'}
              onPointerEnter={() => setActivo(i)}
              onClick={() => elegir(i)}
            >
              <span>{o.nombre}</span>
              {o.id === valor && <Icono nombre="hecho" tamano={20} grosor={2.4} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
