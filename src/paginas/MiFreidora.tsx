import { useEffect, useRef, useState } from 'react';
import { buscarFuente, buscarReceta, criterios, fotos, fuentes, minutosTotales, perfil, recetas } from '../catalogo/datos.ts';
import type { BloqueGuia, FuncionId, FuncionPerfil } from '../catalogo/tipos.ts';
import { Cabecera, Titular } from '../componentes/Cabecera.tsx';
import { Icono } from '../componentes/Icono.tsx';
import { VisorFreidora } from '../componentes/VisorFreidora.tsx';
import type { Cajones } from '../freidora/visor.ts';
import airFry from '../recursos/freidora/air-fry.webp';
import bake from '../recursos/freidora/bake.webp';
import dehydrate from '../recursos/freidora/dehydrate.webp';
import keepWarm from '../recursos/freidora/keep-warm.webp';
import maxCrisp from '../recursos/freidora/max-crisp.webp';
import prove from '../recursos/freidora/prove.webp';
import recrisp from '../recursos/freidora/recrisp.webp';
import roast from '../recursos/freidora/roast.webp';
import { SIN_CONEXION, useAlmacen } from '../util/almacen.ts';
import { useTitulo } from '../util/hooks.ts';
import { minutosTexto } from '../util/texto.ts';

// Solo las fuentes que respaldan los ajustes: ni las de desarrollo ni las que no se pudieron abrir.
const FUENTES_VISIBLES = fuentes.filter((f) => f.ambito !== 'proyecto' && f.acceso !== 'no-accesible');

/** Orden de la pantalla, con la foto y el pastel de cada función. */
const FUNCIONES: { id: FuncionId; foto: string; pastel: string }[] = [
  { id: 'air-fry', foto: airFry, pastel: '#fbe798' },
  { id: 'roast', foto: roast, pastel: '#fcd0bf' },
  { id: 'bake', foto: bake, pastel: '#cdd8fb' },
  { id: 'dehydrate', foto: dehydrate, pastel: '#d3f5cf' },
  { id: 'max-crisp', foto: maxCrisp, pastel: '#d3ecf8' },
  { id: 'recrisp', foto: recrisp, pastel: '#ffd2da' },
  { id: 'keep-warm', foto: keepWarm, pastel: '#f7dfc2' },
  { id: 'prove', foto: prove, pastel: '#e0d5f7' },
];

type Apartado = 'funciones' | 'zonas' | 'cuidados';

/** Cada apartado coloca la freidora: cerrada, con un recipiente fuera o con los dos. */
const APARTADOS: { id: Apartado; nombre: string; cajones: Cajones }[] = [
  { id: 'funciones', nombre: 'Funciones', cajones: [false, false] },
  { id: 'zonas', nombre: 'Dos zonas', cajones: [true, false] },
  { id: 'cuidados', nombre: 'Cuidados', cajones: [true, true] },
];

const rango = (f: FuncionPerfil) =>
  f.tempFijaC !== null ? `${f.tempFijaC} °C fijos` : `${f.tempMinC}–${f.tempMaxC} °C`;

const RECETAS_EN_FICHA = 4;

function recetasCon(id: FuncionId) {
  return recetas
    .filter((r) => r.coccion.fases.some((f) => f.funcion === id))
    .sort((a, b) => minutosTotales(a) - minutosTotales(b))
    .slice(0, RECETAS_EN_FICHA);
}

/** Ficha de una función en una hoja inferior. El diálogo nativo aporta Escape y foco atrapado. */
function FichaFuncion({ funcion, cerrar }: { funcion: FuncionPerfil; cerrar: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialogo = ref.current;
    if (dialogo && !dialogo.open) dialogo.showModal();
  }, []);
  const ejemplos = recetasCon(funcion.id);

  return (
    <dialog
      ref={ref}
      className="hoja"
      aria-labelledby="funcion-titulo"
      onClose={cerrar}
      onClick={(e) => {
        if (e.target === ref.current) ref.current?.close();
      }}
    >
      <div className="hoja-contenido">
        <header className="hoja-cabecera">
          <h2 id="funcion-titulo">{funcion.panel}</h2>
          <button type="button" className="boton-icono" aria-label="Cerrar ficha" onClick={() => ref.current?.close()}>
            <Icono nombre="cerrar" tamano={26} />
          </button>
        </header>
        <div className="hoja-grupos funcion-ficha">
          <p>
            <strong>{funcion.castellano}.</strong> {funcion.uso}
          </p>
          <dl className="temperaturas">
            <div>
              <dt>Temperatura</dt>
              <dd className="cifras">{rango(funcion)}</dd>
            </div>
            <div>
              <dt>Zonas a la vez</dt>
              <dd className="cifras">{funcion.zonasALaVez}</dd>
            </div>
            <div>
              <dt>{perfil.matchCook.nombre}</dt>
              <dd>{funcion.matchCook ? 'Sí' : 'No'}</dd>
            </div>
          </dl>
          {ejemplos.length > 0 && (
            <div className="filtro">
              <h3>Recetas con {funcion.panel}</h3>
              <ul className="funcion-recetas">
                {ejemplos.map((r) => (
                  <li key={r.slug}>
                    <a href={`#/recetas/${r.slug}`}>
                      <span>{r.titulo}</span>
                      <span className="cifras texto-secundario">{minutosTexto(minutosTotales(r))}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}

function Funciones() {
  const [elegida, setElegida] = useState<FuncionPerfil | null>(null);
  // Safari no enfoca los botones al tocarlos: el foco se devuelve a mano al cerrar la ficha.
  const origen = useRef<HTMLButtonElement | null>(null);
  const cerrar = () => {
    setElegida(null);
    origen.current?.focus();
  };
  return (
    <>
      <h2 className="freidora-titulo">¿Qué quieres hacer?</h2>
      <ul className="funciones">
        {FUNCIONES.map(({ id, foto, pastel }) => {
          const f = perfil.funciones.find((x) => x.id === id);
          if (!f) return null;
          const corte = f.castellano.lastIndexOf(' ') + 1;
          return (
            <li key={id}>
              <button
                type="button"
                className="funcion"
                aria-haspopup="dialog"
                onClick={(e) => {
                  origen.current = e.currentTarget;
                  setElegida(f);
                }}
              >
                <span className="funcion-foto" style={{ '--pastel': pastel } as React.CSSProperties}>
                  <img src={foto} alt="" width={640} height={603} decoding="async" />
                </span>
                <span className="funcion-nombre">{f.panel}</span>
                <span className="funcion-castellano">
                  {f.castellano.slice(0, corte)}
                  {/* La flecha no se queda sola en otra línea. */}
                  <span className="sin-corte">
                    {f.castellano.slice(corte)}
                    <Icono nombre="adelante" tamano={14} grosor={2.4} />
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {elegida && <FichaFuncion key={elegida.id} funcion={elegida} cerrar={cerrar} />}
    </>
  );
}

/** Sección plegada: lo que se consulta de tarde en tarde no ocupa pantalla. */
function Plegable({ titulo, abierto, children }: { titulo: string; abierto?: boolean; children: React.ReactNode }) {
  return (
    <details className="plegable" open={abierto}>
      <summary>{titulo}</summary>
      <div className="plegable-contenido">{children}</div>
    </details>
  );
}

function Guia({ bloque, abierto }: { bloque: BloqueGuia; abierto?: boolean }) {
  return (
    <Plegable titulo={bloque.nombre} abierto={abierto}>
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
    </Plegable>
  );
}

function DosZonas() {
  return (
    <>
      <h2 className="freidora-titulo">Dos zonas de cocción</h2>
      <p className="texto-secundario">
        {perfil.zonas} recipientes de {String(perfil.capacidadZonaL).replace('.', ',')} L ·{' '}
        {perfil.potenciaW.toLocaleString('es-ES')} W
      </p>
      <div className="plegables">
        <Guia bloque={perfil.smartFinish} abierto />
        <Guia bloque={perfil.matchCook} />
      </div>
    </>
  );
}

function Definiciones({ lista }: { lista: { titulo: string; texto: string }[] }) {
  return (
    <dl className="definiciones">
      {lista.map((c) => (
        <div key={c.titulo}>
          <dt>{c.titulo}</dt>
          <dd>{c.texto}</dd>
        </div>
      ))}
    </dl>
  );
}

function Cuidados() {
  const conLicencia = Object.entries(fotos).filter(([, f]) => !f.generada);
  const generadas = Object.keys(fotos).length - conLicencia.length;
  return (
    <>
      <h2 className="freidora-titulo">Cuidados</h2>
      <div className="plegables">
        <Plegable titulo="Limpieza" abierto>
          <Definiciones lista={perfil.limpieza} />
        </Plegable>
        <Plegable titulo="Punto de cocción seguro">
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
        </Plegable>
        <Plegable titulo="Cómo se comporta">
          <Definiciones lista={perfil.comportamiento} />
        </Plegable>
        <Plegable titulo="Datos por confirmar en el panel">
          <Definiciones lista={perfil.discrepancias.map((d) => ({ titulo: d.dato, texto: d.detalle }))} />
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
                <span className="texto-secundario"> · {f.editor}</span>
              </li>
            ))}
          </ul>
        </Plegable>
        <Plegable titulo="Fotografías y modelo 3D">
          <p className="texto-secundario">
            Son imágenes de referencia, no platos hechos en esta freidora.
            {generadas > 0 &&
              ` ${generadas} están generadas con IA, igual que los ingredientes del buscador y las funciones.`}
          </p>
          <p className="texto-secundario">
            El modelo 3D es ilustrativo: la parte trasera y el interior son aproximados. Usa{' '}
            <a href={`${import.meta.env.BASE_URL}licencias/three.txt`} target="_blank" rel="noreferrer">
              Three.js, con licencia MIT
            </a>
            .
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
      </div>
    </>
  );
}

export function MiFreidora() {
  useTitulo('Mi freidora');
  const [sinConexion] = useAlmacen(SIN_CONEXION);
  const [indice, setIndice] = useState(0);
  const pestanas = useRef<(HTMLButtonElement | null)[]>([]);
  const manual = buscarFuente('ninja-guia-dd10x');
  const apartado = APARTADOS[indice];

  const alPulsarTecla = (e: React.KeyboardEvent) => {
    const ultimo = APARTADOS.length - 1;
    const destino =
      e.key === 'ArrowRight'
        ? (indice + 1) % APARTADOS.length
        : e.key === 'ArrowLeft'
          ? (indice + ultimo) % APARTADOS.length
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? ultimo
              : null;
    if (destino === null) return;
    e.preventDefault();
    setIndice(destino);
    pestanas.current[destino]?.focus();
  };

  return (
    <div className="pagina freidora">
      <div className="encabezado">
        <Cabecera
          accion={
            <a className="boton-icono" href="#/" aria-label="Cerrar y volver al inicio">
              <Icono nombre="cerrar" tamano={28} />
            </a>
          }
        />
        <Titular negro="Mi" rojo="freidora" enLinea />
      </div>
      <div className="freidora-modelo">
        <p>{perfil.modelo.replace(/ DD\w+$/, '')}</p>
        {manual && (
          <a href={manual.url} target="_blank" rel="noreferrer">
            <Icono nombre="manual" tamano={20} grosor={1.8} />
            Manual
          </a>
        )}
      </div>

      <VisorFreidora modelo={perfil.modelo} cajones={apartado.cajones} />

      <div className="segmentos" role="tablist" aria-label="Apartados de Mi freidora" onKeyDown={alPulsarTecla}>
        {APARTADOS.map((a, i) => (
          <button
            key={a.id}
            ref={(el) => {
              pestanas.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`pestana-${a.id}`}
            aria-selected={i === indice}
            aria-controls="panel-freidora"
            tabIndex={i === indice ? 0 : -1}
            onClick={() => setIndice(i)}
          >
            {a.nombre}
          </button>
        ))}
      </div>

      <section className="freidora-panel" role="tabpanel" id="panel-freidora" aria-labelledby={`pestana-${apartado.id}`}>
        {apartado.id === 'funciones' ? <Funciones /> : apartado.id === 'zonas' ? <DosZonas /> : <Cuidados />}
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
