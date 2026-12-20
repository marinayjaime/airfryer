import { cenasRapidas, menus, minutosTotales, nombreCategoria, recetas } from '../catalogo/datos.ts';
import { FICHAS_MENUS, FICHAS_RECETAS, claveFicha } from '../catalogo/fichas.ts';
import type { Receta } from '../catalogo/tipos.ts';
import { Cabecera, Titular } from '../componentes/Cabecera.tsx';
import { Icono } from '../componentes/Icono.tsx';
import { Portada, tonoDe } from '../componentes/Portada.tsx';
import { SesionActiva } from '../componentes/SesionActiva.tsx';
import { Corazon, TarjetaFicha } from '../componentes/TarjetaFicha.tsx';
import { useTitulo } from '../util/hooks.ts';
import { rutaReceta } from '../util/ruta.ts';
import { minutosTexto } from '../util/texto.ts';

/** Receta destacada: rota cada día entre los platos principales rápidos con foto. */
function destacada(): Receta | undefined {
  const rapidas = cenasRapidas(40);
  const conFoto = rapidas.filter((r) => r.foto);
  const candidatas = conFoto.length > 0 ? conFoto : rapidas.length > 0 ? rapidas : recetas;
  if (candidatas.length === 0) return undefined;
  const dia = Math.floor(Date.now() / 86_400_000);
  return candidatas[dia % candidatas.length];
}

export function Inicio() {
  useTitulo('');
  const receta = destacada();
  const rapidas = cenasRapidas(30)
    .filter((r) => r.slug !== receta?.slug)
    .slice(0, 4)
    .flatMap((r) => FICHAS_RECETAS.find((f) => f.slug === r.slug) ?? []);
  const menusVista = FICHAS_MENUS.slice(0, 2);

  return (
    <div className="pagina pagina-lista">
      <div className="encabezado">
        <Cabecera />
        <Titular negro="¿Qué toca" rojo="hoy?" />
      </div>

      <SesionActiva />

      {receta && (
        <section className="destacada" aria-labelledby="destacada-titulo">
          <div className="destacada-foto">
            <a href={rutaReceta(receta.slug)} tabIndex={-1} aria-hidden="true">
              <Portada
                titulo={receta.titulo}
                foto={receta.foto}
                rotulo={nombreCategoria(receta.categoria)}
                minutos={minutosTotales(receta)}
                tono={tonoDe(receta.slug)}
                grande
                prioridad
                decorativa
              />
            </a>
            <Corazon clave={claveFicha('receta', receta.slug)} titulo={receta.titulo} />
          </div>
          <div className="destacada-texto">
            <p className="sobretitulo">Receta de hoy</p>
            <h2 id="destacada-titulo">
              <a href={rutaReceta(receta.slug)}>{receta.titulo}</a>
            </h2>
            <p className="tarjeta-tiempo">
              <Icono nombre="reloj" tamano={19} />
              <span className="cifras">{minutosTexto(minutosTotales(receta))}</span>
              <span className="tarjeta-zonas">· Para {receta.raciones.base}</span>
            </p>
            <p className="destacada-descripcion">{receta.descripcion}</p>
            <a className="boton boton-primario boton-grande boton-ancho" href={rutaReceta(receta.slug)}>
              Ver receta
            </a>
          </div>
        </section>
      )}

      {rapidas.length > 0 && (
        <section className="resultados" aria-labelledby="rapidas-titulo">
          <div className="resultados-cabecera">
            <h2 id="rapidas-titulo">Listas en 30 minutos</h2>
            <a className="enlace-seccion" href="#/recetas?tiempo=30">
              Ver todas
            </a>
          </div>
          <ul className="rejilla">
            {rapidas.map((ficha) => (
              <li key={ficha.slug}>
                <TarjetaFicha ficha={ficha} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="resultados" aria-labelledby="zonas-titulo">
        <div className="resultados-cabecera">
          <h2 id="zonas-titulo">Dos zonas</h2>
          <a className="enlace-seccion" href="#/dos-zonas">
            Ver los {menus.length} menús
          </a>
        </div>
        <ul className="rejilla">
          {menusVista.map((ficha) => (
            <li key={ficha.slug}>
              <TarjetaFicha ficha={ficha} />
            </li>
          ))}
        </ul>
      </section>

      <a className="fila-menu" href="#/mi-freidora">
        <span className="fila-menu-icono" aria-hidden="true">
          <Icono nombre="freidora" tamano={26} />
        </span>
        <span className="fila-menu-texto">
          <strong>Mi freidora</strong>
          <span className="texto-secundario">Funciones, Smart Finish, Match Cook y fuentes</span>
        </span>
        <Icono nombre="adelante" tamano={20} />
      </a>
    </div>
  );
}
