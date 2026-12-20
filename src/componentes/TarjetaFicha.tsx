import type { Ficha } from '../catalogo/buscar.ts';
import { claveFicha } from '../catalogo/fichas.ts';
import { CATEGORIAS } from '../catalogo/tipos.ts';
import { useFavoritos } from '../util/hooks.ts';
import { rutaFicha } from '../util/ruta.ts';
import { minutosTexto } from '../util/texto.ts';
import { Icono } from './Icono.tsx';
import { Portada, tonoDe } from './Portada.tsx';

export function rotuloFicha(ficha: Ficha): string {
  if (ficha.tipo === 'menu') return 'Dos zonas';
  return CATEGORIAS.find((c) => c.id === ficha.categoria)?.corto ?? '';
}

/** Corazón de favorito sobre una foto: guarda o quita sin salir de la lista. */
export function Corazon({ clave, titulo }: { clave: string; titulo: string }) {
  const { esFavorito, alternar } = useFavoritos();
  const guardada = esFavorito(clave);
  return (
    <button
      type="button"
      className="corazon"
      aria-pressed={guardada}
      aria-label={`Guardar ${titulo}`}
      onClick={() => alternar(clave)}
    >
      <span className="corazon-circulo">
        <Icono nombre="guardadas" tamano={24} relleno={guardada} />
      </span>
    </button>
  );
}

/**
 * Tarjeta de receta o menú: foto, nombre y tiempo total. La foto y el nombre
 * abren la ficha; el corazón es un botón aparte.
 */
export function TarjetaFicha({ ficha, prioridad = false, titulo }: { ficha: Ficha; prioridad?: boolean; titulo?: string }) {
  const nombre = titulo ?? ficha.titulo;
  return (
    <article className="tarjeta">
      <a className="tarjeta-enlace" href={rutaFicha(ficha.tipo, ficha.slug)}>
        <Portada
          titulo={ficha.titulo}
          foto={ficha.foto}
          fotos={ficha.fotos}
          rotulo={rotuloFicha(ficha)}
          minutos={ficha.minutos}
          tono={tonoDe(ficha.slug)}
          prioridad={prioridad}
          decorativa
        />
        <h3 className="tarjeta-titulo">{nombre}</h3>
        <p className="tarjeta-tiempo">
          <Icono nombre="reloj" tamano={20} grosor={2.1} />
          <span className="cifras">{minutosTexto(ficha.minutos)}</span>
          {ficha.zonas === 2 && <span className="tarjeta-zonas">2 zonas</span>}
        </p>
      </a>
      <Corazon clave={claveFicha(ficha.tipo, ficha.slug)} titulo={ficha.titulo} />
    </article>
  );
}
