import { fotosMenu, menus, minutosTotalesMenu } from '../catalogo/datos.ts';
import type { Menu } from '../catalogo/tipos.ts';
import { claveFicha } from '../catalogo/fichas.ts';
import { Cabecera, Titular } from '../componentes/Cabecera.tsx';
import { Icono } from '../componentes/Icono.tsx';
import { Portada, tonoDe } from '../componentes/Portada.tsx';
import { Corazon } from '../componentes/TarjetaFicha.tsx';
import { planificarSmartFinish } from '../cocina/plan.ts';
import { ajustesDeMenu } from '../cocina/sesion.ts';
import type { AjusteZona } from '../cocina/sesion.ts';
import { useTitulo } from '../util/hooks.ts';
import { rutaMenu } from '../util/ruta.ts';
import { minutosTexto } from '../util/texto.ts';

/** Frase que explica cuándo arranca cada zona. */
export function resumenArranque(menu: Menu): string {
  const plan = planificarSmartFinish(menu.zonas.map((z) => ({ zona: z.zona, minutos: z.minutos })));
  if (menu.estrategia === 'match-cook') {
    return `Match Cook: las dos zonas con los mismos ajustes, ${plan.totalMin} min.`;
  }
  const espera = plan.zonas.find((z) => z.esperaMin > 0);
  if (plan.empate || !espera) return `Smart Finish: las dos zonas duran ${plan.totalMin} min y empiezan a la vez.`;
  return `Smart Finish: empieza la zona ${plan.primera}; la zona ${espera.zona} se activa a los ${espera.esperaMin} min. Total, ${plan.totalMin} min.`;
}

/** Una preparación del menú, con su zona, su programa y su tiempo. */
export function ZonaBreve({ ajuste }: { ajuste: AjusteZona }) {
  return (
    <li className="zona-breve">
      <span className="zona-numero" aria-hidden="true">
        {ajuste.zona}
      </span>
      <span className="zona-breve-texto">
        <span className="visualmente-oculto">Zona {ajuste.zona}: </span>
        <strong>{ajuste.plato}</strong>
        <span className="texto-secundario cifras">
          {ajuste.panel} · <span className="sin-corte">{ajuste.temperaturaC} °C</span> ·{' '}
          <span className="sin-corte">{ajuste.minutos} min</span>
          {ajuste.esperaMin > 0 && (
            <>
              {' · '}
              <span className="sin-corte">espera {ajuste.esperaMin} min</span>
            </>
          )}
        </span>
      </span>
    </li>
  );
}

/**
 * Smart Finish en dos barras alineadas al final: la zona corta espera en HOLD
 * el tramo rayado. El texto que la acompaña dice lo mismo.
 */
export function BarrasSmartFinish({ menu }: { menu: Menu }) {
  const plan = planificarSmartFinish(menu.zonas.map((z) => ({ zona: z.zona, minutos: z.minutos })));
  const zonas = [...plan.zonas].sort((a, b) => a.zona - b.zona);
  return (
    <figure className="barras">
      <div className="barras-grafico" aria-hidden="true">
        {zonas.map((z) => (
          <div className="barra-fila" key={z.zona}>
            <span className="zona-numero">{z.zona}</span>
            <span className="barra-pista">
              {z.esperaMin > 0 && (
                <span className="barra-espera" style={{ flexGrow: z.esperaMin }}>
                  <span className="cifras">{z.esperaMin}</span>
                </span>
              )}
              <span className="barra-coccion" style={{ flexGrow: z.minutos }}>
                <span className="cifras">{z.minutos} min</span>
              </span>
            </span>
          </div>
        ))}
        <p className="barras-eje cifras">
          <span>Inicio</span>
          <span>Fin, {plan.totalMin} min</span>
        </p>
      </div>
      <figcaption className="cifras">{resumenArranque(menu)}</figcaption>
    </figure>
  );
}

export function DosZonas() {
  useTitulo('Dos zonas');

  return (
    <div className="pagina pagina-lista">
      <div className="encabezado">
        <Cabecera />
        <Titular negro="Dos" rojo="zonas" />
      </div>

      <ul className="lista-menus">
        {menus.map((menu, i) => {
          const ajustes = ajustesDeMenu(menu);
          return (
            <li key={menu.slug}>
              <article className="tarjeta tarjeta-menu">
                <a className="tarjeta-enlace" href={rutaMenu(menu.slug)}>
                  <Portada
                    titulo={menu.titulo}
                    foto={menu.foto}
                    fotos={fotosMenu(menu)}
                    rotulo="Dos zonas"
                    minutos={minutosTotalesMenu(menu)}
                    tono={tonoDe(menu.slug)}
                    prioridad={i < 2}
                    decorativa
                  />
                  <h2 className="tarjeta-titulo">{menu.titulo}</h2>
                  <p className="tarjeta-tiempo">
                    <Icono nombre="reloj" tamano={19} />
                    <span className="cifras">{minutosTexto(minutosTotalesMenu(menu))}</span>
                    <span className="tarjeta-zonas">
                      · {menu.estrategia === 'match-cook' ? 'Match Cook' : 'Smart Finish'}
                    </span>
                  </p>
                  <ul className="zonas-paralelas">
                    {ajustes.map((a) => (
                      <ZonaBreve key={a.zona} ajuste={a} />
                    ))}
                  </ul>
                </a>
                <Corazon clave={claveFicha('menu', menu.slug)} titulo={menu.titulo} />
              </article>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
