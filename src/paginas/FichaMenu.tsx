import { buscarMenu, buscarReceta, minutosCoccionMenu, minutosTotalesMenu } from '../catalogo/datos.ts';
import { claveFicha } from '../catalogo/fichas.ts';
import {
  BloqueCriterio,
  BotonCocinar,
  BotonGuardar,
  Ingredientes,
  NoEncontrada,
  Referencias,
  SelloVerificacion,
  TarjetaZona,
  Volver,
} from '../componentes/Comunes.tsx';
import { Icono } from '../componentes/Icono.tsx';
import { Portada, tonoDe } from '../componentes/Portada.tsx';
import { planDeMenu } from '../cocina/sesion.ts';
import { useTitulo } from '../util/hooks.ts';
import { rutaReceta } from '../util/ruta.ts';
import { minutosTexto } from '../util/texto.ts';
import { BarrasSmartFinish } from './DosZonas.tsx';

export function FichaMenu({ slug }: { slug: string }) {
  const menu = buscarMenu(slug);
  useTitulo(menu?.titulo ?? 'Menú no encontrado');
  if (!menu) return <NoEncontrada que="ese menú" />;

  const clave = claveFicha('menu', menu.slug);
  const plan = planDeMenu(menu);
  const panel = plan.pasos.find((p) => p.tipo === 'panel');
  const coccion = plan.pasos.find((p) => p.tipo === 'coccion');
  const zonas = [...menu.zonas].sort((a, b) => a.zona - b.zona);
  const grupos = zonas.map((z) => {
    const receta = buscarReceta(z.receta);
    return {
      titulo: `Zona ${z.zona} · ${z.plato}`,
      ingredientes: receta?.ingredientes ?? [],
      factor: receta ? menu.raciones / receta.raciones.base : 1,
    };
  });
  // Las recetas del menú comparten factor cuando su base coincide con las raciones del menú.
  const factor = grupos.every((g) => g.factor === grupos[0].factor) ? grupos[0].factor : 1;

  return (
    <article className="pagina ficha">
      <div className="ficha-foto">
        <Portada
          titulo={menu.titulo}
          foto={menu.foto}
          rotulo="Dos zonas"
          minutos={minutosTotalesMenu(menu)}
          tono={tonoDe(menu.slug)}
          grande
          prioridad
          conCredito
        />
        <div className="ficha-foto-acciones">
          <Volver href="#/dos-zonas" texto="Dos zonas" redondo />
          <BotonGuardar clave={clave} redondo />
        </div>
      </div>

      <header className="ficha-cabecera">
        <p className="sobretitulo">Menú de dos zonas</p>
        <h1 tabIndex={-1}>{menu.titulo}</h1>
        <p className="tarjeta-tiempo">
          <Icono nombre="reloj" tamano={21} />
          <span className="cifras">{minutosTexto(minutosTotalesMenu(menu))} en total</span>
        </p>
        <p className="ficha-descripcion">{menu.descripcion}</p>
        <div className="sellos">
          <SelloVerificacion verificacion={menu.verificacion} />
        </div>
      </header>

      <dl className="datos">
        <div>
          <dt>Raciones</dt>
          <dd className="cifras">{menu.raciones}</dd>
        </div>
        <div>
          <dt>Preparación</dt>
          <dd className="cifras">{minutosTexto(menu.preparacionMin)}</dd>
        </div>
        <div>
          <dt>Cocción</dt>
          <dd className="cifras">{minutosTexto(minutosCoccionMenu(menu))}</dd>
        </div>
        <div>
          <dt>Modo</dt>
          <dd>{menu.estrategia === 'match-cook' ? 'Match Cook' : 'Smart Finish'}</dd>
        </div>
      </dl>

      <div className="acciones">
        <BotonCocinar crearPlan={() => plan} />
      </div>

      <section aria-labelledby="t-zonas" className="bloque">
        <h2 id="t-zonas">Qué va en cada zona</h2>
        <BarrasSmartFinish menu={menu} />
        <div className="zonas-detalle">
          {panel?.tipo === 'panel' &&
            panel.zonas.map((ajuste) => {
              const zona = zonas.find((z) => z.zona === ajuste.zona);
              return (
                <TarjetaZona
                  key={ajuste.zona}
                  ajuste={ajuste}
                  titulo={`Zona ${ajuste.zona}${ajuste.esperaMin > 0 ? ` · espera ${ajuste.esperaMin} min en HOLD` : ''}`}
                  detalle={zona?.cantidad}
                >
                  {zona && !/^sin cambios/i.test(zona.modificaciones) && (
                    <p className="texto-secundario">Respecto a la receta individual: {zona.modificaciones}</p>
                  )}
                  {zona && (
                    <a className="enlace-seccion" href={rutaReceta(zona.receta)}>
                      Ver la receta individual
                    </a>
                  )}
                </TarjetaZona>
              );
            })}
        </div>
        <p className="texto-secundario">
          Para más de {menu.raciones} raciones, cocina cada receta por separado con Match Cook.
        </p>
      </section>

      <section aria-labelledby="t-ingredientes" className="bloque">
        <h2 id="t-ingredientes">Ingredientes</h2>
        <Ingredientes clave={clave} grupos={grupos} factor={factor} />
      </section>

      <section aria-labelledby="t-preparacion" className="bloque">
        <h2 id="t-preparacion">Preparación</h2>
        <ol className="pasos">
          {menu.preparacion.map((texto, i) => (
            <li key={i}>{texto}</li>
          ))}
        </ol>
      </section>

      {panel?.tipo === 'panel' && (
        <section aria-labelledby="t-panel" className="bloque">
          <h2 id="t-panel">En el panel de la freidora</h2>
          <ol className="pasos">
            {panel.instrucciones.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ol>
        </section>
      )}

      <section aria-labelledby="t-final" className="bloque">
        <h2 id="t-final">Punto de cocción y final</h2>
        {coccion?.tipo === 'coccion' && <BloqueCriterio criterios={coccion.criterios} />}
        <ol className="pasos">
          {menu.final.map((texto, i) => (
            <li key={i}>{texto}</li>
          ))}
        </ol>
      </section>

      <Referencias referencias={menu.referencias} />
    </article>
  );
}
