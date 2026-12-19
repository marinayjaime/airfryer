import { buscarReceta, dietaDe, funcionDe, minutosCoccion, minutosTotales, nombreCategoria, perfil } from '../catalogo/datos.ts';
import { calcularReparto } from '../catalogo/escalar.ts';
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
import { planDeReceta } from '../cocina/sesion.ts';
import { RACIONES, useAlmacen } from '../util/almacen.ts';
import { useTitulo } from '../util/hooks.ts';
import { minutosTexto } from '../util/texto.ts';

export function Ficha({ slug }: { slug: string }) {
  const receta = buscarReceta(slug);
  useTitulo(receta?.titulo ?? 'Receta no encontrada');
  const [racionesGuardadas, fijarRaciones] = useAlmacen(RACIONES);
  if (!receta) return <NoEncontrada que="esa receta" />;

  const clave = claveFicha('receta', receta.slug);
  const { base, min, max } = receta.raciones;
  const paso = receta.raciones.paso ?? 1;
  const guardadas = racionesGuardadas[clave];
  const raciones =
    guardadas !== undefined && guardadas >= min && guardadas <= max && (guardadas - min) % paso === 0 ? guardadas : base;
  const cambiar = (n: number) =>
    fijarRaciones((todo) => {
      const copia = { ...todo };
      if (n === base) delete copia[clave];
      else copia[clave] = n;
      return copia;
    });

  const unidad = receta.raciones.unidad ?? 'raciones';
  const reparto = calcularReparto(perfil, receta, raciones);
  const plan = planDeReceta(receta, raciones);
  const dieta = dietaDe(receta);
  const pasosPanel = plan.pasos.filter((p) => p.tipo === 'panel');
  const pasoFinal = plan.pasos.find((p) => p.tipo === 'coccion' && p.ultima);
  const criterios = pasoFinal?.tipo === 'coccion' ? pasoFinal.criterios : [];
  const fases = receta.coccion.fases;

  return (
    <article className="pagina ficha">
      <div className="ficha-foto">
        <Portada
          titulo={receta.titulo}
          foto={receta.foto}
          rotulo={nombreCategoria(receta.categoria)}
          minutos={minutosTotales(receta)}
          tono={tonoDe(receta.slug)}
          grande
          prioridad
          conCredito
        />
        <div className="ficha-foto-acciones">
          <Volver href="#/recetas" texto="Recetas" redondo />
          <BotonGuardar clave={clave} redondo />
        </div>
      </div>

      <header className="ficha-cabecera">
        <p className="sobretitulo">{nombreCategoria(receta.categoria)}</p>
        <h1 tabIndex={-1}>{receta.titulo}</h1>
        <p className="tarjeta-tiempo">
          <Icono nombre="reloj" tamano={21} />
          <span className="cifras">{minutosTexto(minutosTotales(receta))} en total</span>
        </p>
        <p className="ficha-descripcion">{receta.descripcion}</p>
        <div className="sellos">
          <SelloVerificacion verificacion={receta.verificacion} />
          {dieta.includes('vegana') ? (
            <p className="sello sello-dieta">Vegana</p>
          ) : dieta.includes('vegetariana') ? (
            <p className="sello sello-dieta">Vegetariana</p>
          ) : null}
        </div>
      </header>

      <dl className="datos">
        <div>
          <dt>Preparación</dt>
          <dd className="cifras">{minutosTexto(receta.preparacionMin)}</dd>
        </div>
        <div>
          <dt>Cocción</dt>
          <dd className="cifras">{minutosTexto(minutosCoccion(receta))}</dd>
        </div>
        {receta.reposoMin ? (
          <div>
            <dt>Reposo</dt>
            <dd className="cifras">{minutosTexto(receta.reposoMin)}</dd>
          </div>
        ) : null}
        <div>
          <dt>Función</dt>
          <dd>{[...new Set(fases.map((f) => funcionDe(f.funcion).panel))].join(' + ')}</dd>
        </div>
        <div>
          <dt>Temperatura</dt>
          <dd className="cifras">{fases.map((f) => `${f.temperaturaC} °C`).join(' + ')}</dd>
        </div>
      </dl>

      <div className="acciones">
        <BotonCocinar crearPlan={() => plan} />
      </div>

      <section aria-labelledby="t-raciones" className="bloque">
        <h2 id="t-raciones">Raciones</h2>
        <div className="raciones">
          <button
            type="button"
            className="boton-redondo"
            aria-label={`Menos ${unidad}`}
            disabled={raciones - paso < min}
            onClick={() => cambiar(raciones - paso)}
          >
            <Icono nombre="menos" />
          </button>
          <p className="raciones-valor" aria-live="polite">
            <strong className="cifras">{raciones}</strong> {raciones === 1 && unidad === 'raciones' ? 'ración' : unidad}
          </p>
          <button
            type="button"
            className="boton-redondo"
            aria-label={`Más ${unidad}`}
            disabled={raciones + paso > max}
            onClick={() => cambiar(raciones + paso)}
          >
            <Icono nombre="mas" />
          </button>
        </div>
        {reparto.tipo !== 'una-zona' && <p className="reparto">{reparto.mensaje}</p>}
        {min === max && (
          <p className="texto-secundario">
            Esta receta se hace siempre para {base} {unidad}.
          </p>
        )}
      </section>

      <section aria-labelledby="t-ingredientes" className="bloque">
        <h2 id="t-ingredientes">Ingredientes</h2>
        <Ingredientes clave={clave} grupos={[{ ingredientes: receta.ingredientes }]} factor={raciones / base} />
      </section>

      <section aria-labelledby="t-preparacion" className="bloque">
        <h2 id="t-preparacion">Preparación</h2>
        <ol className="pasos">
          {receta.preparacion.map((texto, i) => (
            <li key={i}>{texto}</li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="t-freidora" className="bloque">
        <h2 id="t-freidora">En la freidora</h2>
        <p>
          {receta.coccion.carga.colocacion} {receta.coccion.rejilla ? 'Con la rejilla puesta.' : 'Sin rejilla.'}
          {receta.coccion.carga.pesoPorZonaG &&
          !receta.coccion.carga.colocacion.includes(`${receta.coccion.carga.pesoPorZonaG} g`)
            ? ` Unos ${receta.coccion.carga.pesoPorZonaG} g por recipiente.`
            : ''}
        </p>
        {pasosPanel.map((p, i) =>
          p.tipo === 'panel' ? (
            <TarjetaZona
              key={p.relojId}
              ajuste={p.zonas[0]}
              titulo={
                (pasosPanel.length > 1 ? `Fase ${i + 1} · ` : '') + (p.modo === 'match-cook' ? 'Zonas 1 y 2 · Match Cook' : 'Zona 1')
              }
              detalle={detalleFase(fases[i])}
            >
              <details className="panel-pasos">
                <summary>Cómo programarlo en el panel</summary>
                <ol className="pasos pasos-compactos">
                  {p.instrucciones.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ol>
              </details>
            </TarjetaZona>
          ) : null,
        )}
      </section>

      <section aria-labelledby="t-final" className="bloque">
        <h2 id="t-final">Punto de cocción y final</h2>
        <BloqueCriterio criterios={criterios} />
        <ol className="pasos">
          {receta.final.map((texto, i) => (
            <li key={i}>{texto}</li>
          ))}
        </ol>
      </section>

      <Referencias referencias={receta.referencias} />
    </article>
  );
}

function detalleFase(fase: { rangoMin?: [number, number]; revisarDesdeMin?: number; minutos: number; nota?: string }): string {
  const partes: string[] = [];
  if (fase.rangoMin && fase.rangoMin[0] !== fase.rangoMin[1]) {
    partes.push(`Entre ${fase.rangoMin[0]} y ${fase.rangoMin[1]} min.`);
  }
  if (fase.revisarDesdeMin !== undefined) {
    partes.push(
      fase.revisarDesdeMin >= fase.minutos
        ? 'Revisa el punto al terminar.'
        : `Revisa desde el minuto ${fase.revisarDesdeMin}.`,
    );
  }
  if (fase.nota) partes.push(fase.nota);
  return partes.join(' ');
}
