import { buscarFuente, buscarReceta, criterios, fotos, fuentes, perfil } from '../catalogo/datos.ts';
import type { BloqueGuia } from '../catalogo/tipos.ts';
import { Cabecera, Titular } from '../componentes/Cabecera.tsx';
import { Icono } from '../componentes/Icono.tsx';
import { SIN_CONEXION, useAlmacen } from '../util/almacen.ts';
import { useTitulo } from '../util/hooks.ts';

// Solo las fuentes que respaldan los ajustes: ni las de desarrollo ni las que no se pudieron abrir.
const FUENTES_VISIBLES = fuentes.filter((f) => f.ambito !== 'proyecto' && f.acceso !== 'no-accesible');

function Guia({ bloque }: { bloque: BloqueGuia }) {
  const id = `t-${bloque.nombre.toLowerCase().replace(/\s+/g, '-')}`;
  return (
    <section className="bloque" aria-labelledby={id}>
      <h2 id={id}>{bloque.nombre}</h2>
      <p>{bloque.resumen}</p>
      <ol className="pasos">
        {bloque.pasos.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ol>
      {bloque.restricciones && (
        <ul className="lista-notas">
          {bloque.restricciones.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Sección plegada: lo que se consulta de tarde en tarde no ocupa pantalla. */
function Plegable({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <details className="plegable">
      <summary>{titulo}</summary>
      <div className="plegable-contenido">{children}</div>
    </details>
  );
}

export function MiFreidora() {
  useTitulo('Mi freidora');
  const [sinConexion] = useAlmacen(SIN_CONEXION);
  const manual = buscarFuente('ninja-guia-dd10x');
  const conLicencia = Object.entries(fotos).filter(([, f]) => !f.generada);
  const generadas = Object.keys(fotos).length - conLicencia.length;

  return (
    <div className="pagina ficha">
      <div className="encabezado">
        <Cabecera
          accion={
            <a className="boton-icono" href="#/" aria-label="Cerrar y volver al inicio">
              <Icono nombre="cerrar" tamano={28} />
            </a>
          }
        />
        <Titular negro="Mi" rojo="freidora" />
      </div>
      <header className="cabecera-pagina">
        <h2 className="modelo">{perfil.modelo}</h2>
        <p className="texto-secundario">
          {perfil.zonas} recipientes de {String(perfil.capacidadZonaL).replace('.', ',')} L ·{' '}
          {perfil.potenciaW.toLocaleString('es-ES')} W
        </p>
        {manual && (
          <a className="boton boton-secundario" href={manual.url} target="_blank" rel="noreferrer">
            Abrir el manual oficial
          </a>
        )}
      </header>

      <section className="bloque" aria-labelledby="t-funciones">
        <h2 id="t-funciones">Funciones</h2>
        <ul className="funciones">
          {perfil.funciones.map((f) => (
            <li key={f.id}>
              <p className="funcion-nombre">
                <strong>{f.panel}</strong>
                <span className="cifras funcion-rango">
                  {f.tempFijaC !== null ? `${f.tempFijaC} °C` : `${f.tempMinC}–${f.tempMaxC} °C`}
                </span>
              </p>
              <p className="texto-secundario">{f.uso}</p>
            </li>
          ))}
        </ul>
      </section>

      <Guia bloque={perfil.smartFinish} />
      <Guia bloque={perfil.matchCook} />

      <section className="bloque" aria-labelledby="t-criterios">
        <h2 id="t-criterios">Punto de cocción seguro</h2>
        <dl className="temperaturas">
          {criterios
            .filter((c) => c.tempInternaC !== null)
            .map((c) => (
              <div key={c.id}>
                <dt>{c.nombre}</dt>
                <dd className="cifras">{c.tempInternaC} °C</dd>
              </div>
            ))}
        </dl>
        <p className="texto-secundario">
          En el centro de la pieza, según AESAN. En congelados y precocinados mandan las instrucciones del fabricante.
        </p>
      </section>

      <section className="bloque plegables" aria-label="Más información">
        <Plegable titulo="Cómo se comporta">
          <dl className="definiciones">
            {perfil.comportamiento.map((c) => (
              <div key={c.titulo}>
                <dt>{c.titulo}</dt>
                <dd>{c.texto}</dd>
              </div>
            ))}
          </dl>
        </Plegable>
        <Plegable titulo="Datos por confirmar en el panel">
          <dl className="definiciones">
            {perfil.discrepancias.map((d) => (
              <div key={d.dato}>
                <dt>{d.dato}</dt>
                <dd>{d.detalle}</dd>
              </div>
            ))}
          </dl>
          <p className="texto-secundario">{perfil.notaPasoTemperatura}</p>
          <p className="texto-secundario">{perfil.notaLimitesTiempo}</p>
        </Plegable>
        <Plegable titulo="Fuentes">
          <ul className="fuentes">
            {FUENTES_VISIBLES.map((f) => (
              <li key={f.id}>
                <a href={f.url} target="_blank" rel="noreferrer">
                  {f.titulo}
                </a>
                <span className="texto-secundario">
                  {' '}
                  · {f.editor}
                </span>
              </li>
            ))}
          </ul>
        </Plegable>
        <Plegable titulo="Fotografías">
          <p className="texto-secundario">
            Son imágenes de referencia, no platos hechos en esta freidora.
            {generadas > 0 && ` ${generadas} están generadas con IA, igual que los ingredientes del buscador.`}
          </p>
          {conLicencia.length > 0 && (
            <ul className="fuentes">
              {conLicencia.map(([clave, f]) => (
                <li key={clave}>
                  <a href={f.origen} target="_blank" rel="noreferrer">
                    {buscarReceta(clave)?.titulo ?? f.alt}
                  </a>
                  <span className="texto-secundario">
                    {' '}
                    · {f.autor} · {f.licencia}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Plegable>
      </section>

      <p className="texto-secundario pie-app">
        {sinConexion
          ? 'Guardada en este dispositivo: funciona sin conexión.'
          : 'Se guarda para usarla sin conexión la primera vez que se abre con internet.'}{' '}
        <span className="cifras" data-sello>
          Versión {__SELLO__}
        </span>
      </p>
    </div>
  );
}
