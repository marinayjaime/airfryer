import { useEffect, useRef } from 'react';
import { fichaPorClave } from '../catalogo/fichas.ts';
import { Cabecera, Titular } from '../componentes/Cabecera.tsx';
import { SesionActiva } from '../componentes/SesionActiva.tsx';
import { TarjetaFicha } from '../componentes/TarjetaFicha.tsx';
import { useFavoritos, useSesion, useTitulo } from '../util/hooks.ts';
import { plural } from '../util/texto.ts';

export function Guardadas() {
  useTitulo('Guardadas');
  const { favoritos } = useFavoritos();
  const { vigente } = useSesion();
  // Las más recientes primero; se ignoran fichas que ya no existan en el catálogo.
  const fichas = [...favoritos].reverse().flatMap((clave) => fichaPorClave(clave) ?? []);

  // Al quitar una ficha o cerrar la sesión desaparece el botón pulsado: el foco vuelve al título.
  const pintadas = useRef(fichas.length + (vigente ? 1 : 0));
  useEffect(() => {
    const ahora = fichas.length + (vigente ? 1 : 0);
    if (ahora < pintadas.current && (!document.activeElement || document.activeElement === document.body)) {
      document.querySelector<HTMLElement>('#contenido h1')?.focus({ preventScroll: true });
    }
    pintadas.current = ahora;
  });

  return (
    <div className="pagina pagina-lista">
      <div className="encabezado">
        <Cabecera />
        <Titular negro="Para" rojo="repetir" />
      </div>

      {vigente && (
        <section className="resultados" aria-labelledby="t-sesion">
          <div className="resultados-cabecera">
            <h2 id="t-sesion">Sesión de cocina</h2>
          </div>
          <SesionActiva conTerminar />
        </section>
      )}

      {fichas.length > 0 ? (
        <section className="resultados" aria-labelledby="t-favoritas">
          <div className="resultados-cabecera">
            <h2 id="t-favoritas">Guardadas</h2>
            <p className="texto-secundario cifras">{plural(fichas.length, 'ficha', 'fichas')}</p>
          </div>
          <ul className="rejilla">
            {fichas.map((f) => (
              <li key={`${f.tipo}:${f.slug}`}>
                <TarjetaFicha ficha={f} />
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <div className="vacio">
          <h2>Aún no has guardado nada</h2>
          <p>
            Toca el corazón de una receta o de un menú y aparecerá aquí.
          </p>
          <a className="boton boton-primario" href="#/recetas">
            Explorar recetas
          </a>
        </div>
      )}
    </div>
  );
}
