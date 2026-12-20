// Modo cocina: un paso grande cada vez y un recordatorio de tiempos.
// La app no controla la freidora: el reloj que manda es el del aparato.

import { useEffect, useMemo, useRef, useState } from 'react';
import { BloqueCriterio, Confirmacion, TarjetaZona } from '../componentes/Comunes.tsx';
import { Esfera } from '../componentes/Esfera.tsx';
import { Icono } from '../componentes/Icono.tsx';
import { VisorFreidora } from '../componentes/VisorFreidora.tsx';
import { perfil } from '../catalogo/datos.ts';
import { ingredientesPorPaso } from '../cocina/ingredientes.ts';
import type { IngredientePaso } from '../cocina/ingredientes.ts';
import {
  MINUTO,
  ajustarZona,
  atenderAviso,
  avisosPendientes,
  estadoZona,
  finPrevisto,
  formatearTiempo,
  iniciar,
  pausar,
  proximoAviso,
  reanudar,
  reiniciar,
  sincronizar,
} from '../cocina/reloj.ts';
import type { AvisoReloj, Reloj } from '../cocina/reloj.ts';
import type { Paso, PlanCocina, Sesion } from '../cocina/sesion.ts';
import { PREFERENCIAS, useAlmacen } from '../util/almacen.ts';
import { useAhora, useSesion, useTitulo } from '../util/hooks.ts';
import { rutaFicha } from '../util/ruta.ts';
import { pitido, prepararSonido, vibrar } from '../util/sonido.ts';
import { horaLocal, nombreAccion } from '../util/texto.ts';

/** Qué recipientes salen en el paso del panel: los que llevan comida. */
const SALE_UNO = [true, false] as const;
const SALEN_DOS = [true, true] as const;

type EstadoPantalla = 'no-admitido' | 'inactiva' | 'activa' | 'error';

/** Mantiene la pantalla encendida con Wake Lock mientras `activa` sea verdadero. */
function usePantallaEncendida(activa: boolean): EstadoPantalla {
  const admitido = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  const [estado, setEstado] = useState<EstadoPantalla>(admitido ? 'inactiva' : 'no-admitido');

  useEffect(() => {
    if (!admitido) return;
    if (!activa) {
      setEstado('inactiva');
      return;
    }
    let centinela: WakeLockSentinel | null = null;
    let cancelado = false;
    const pedir = async () => {
      if (document.visibilityState !== 'visible' || (centinela && !centinela.released)) return;
      try {
        const nuevo = await navigator.wakeLock.request('screen');
        if (cancelado) {
          void nuevo.release();
          return;
        }
        centinela = nuevo;
        setEstado('activa');
        nuevo.addEventListener('release', () => {
          if (!cancelado) setEstado('inactiva');
        });
      } catch {
        if (!cancelado) setEstado('error');
      }
    };
    void pedir();
    // El sistema suelta el bloqueo al cambiar de app: se vuelve a pedir al volver.
    const alVolver = () => void pedir();
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      cancelado = true;
      document.removeEventListener('visibilitychange', alVolver);
      void centinela?.release().catch(() => undefined);
    };
  }, [activa, admitido]);

  return estado;
}

const NOMBRE_FASE: Record<string, string> = {
  'sin-iniciar': 'Sin iniciar',
  'en-espera': 'En espera',
  cocinando: 'Cocinando',
  terminada: 'Terminada',
};

function Vacio() {
  return (
    <div className="pagina">
      <div className="vacio">
        <h1 tabIndex={-1}>No hay nada en marcha</h1>
        <p>Abre una receta o un menú de dos zonas y toca «Empezar a cocinar».</p>
        <a className="boton boton-primario" href="#/recetas">
          Elegir receta
        </a>
        <a className="boton boton-secundario" href="#/dos-zonas">
          Cocinar en dos zonas
        </a>
      </div>
    </div>
  );
}

export function Cocina() {
  const { vigente, fijar } = useSesion();
  useTitulo(vigente ? `Cocinando: ${vigente.sesion.titulo}` : 'Modo cocina');
  if (!vigente) return <Vacio />;
  return <CocinaActiva sesion={vigente.sesion} plan={vigente.plan} fijar={fijar} />;
}

function CocinaActiva({
  sesion,
  plan,
  fijar,
}: {
  sesion: Sesion;
  plan: PlanCocina;
  fijar: (valor: Sesion | null | ((anterior: Sesion | null) => Sesion | null)) => void;
}) {
  const [preferencias, fijarPreferencias] = useAlmacen(PREFERENCIAS);
  const relojes = Object.entries(sesion.relojes);
  const enMarcha = relojes.some(([, r]) => r.estado === 'en-marcha');
  const ahora = useAhora(enMarcha);
  const pantalla = usePantallaEncendida(preferencias.pantallaEncendida);
  const titulo = useRef<HTMLHeadingElement>(null);
  const paso = plan.pasos[sesion.paso];
  const total = plan.pasos.length;
  const ingredientes = useMemo(() => ingredientesPorPaso(plan), [plan]);
  // Mientras falte iniciar o acabar el reloj, «Siguiente» no compite con él.
  const enReloj = paso.tipo === 'coccion' && sincronizar(sesion.relojes[paso.relojId], ahora).estado !== 'terminado';

  const guardar = (cambio: (s: Sesion) => Sesion) =>
    fijar((anterior) => (anterior ? { ...cambio(anterior), actualizadaEn: Date.now() } : anterior));
  const cambiarReloj = (id: string, cambio: (r: Reloj, ahora: number) => Reloj) =>
    guardar((s) => (s.relojes[id] ? { ...s, relojes: { ...s.relojes, [id]: cambio(s.relojes[id], Date.now()) } } : s));
  const irA = (n: number) => guardar((s) => ({ ...s, paso: Math.max(0, Math.min(total - 1, n)) }));

  // Al cambiar de paso, el foco y la lectura van al nuevo paso.
  const pasoAnterior = useRef(sesion.paso);
  useEffect(() => {
    if (pasoAnterior.current === sesion.paso) return;
    pasoAnterior.current = sesion.paso;
    window.scrollTo(0, 0);
    titulo.current?.focus();
  }, [sesion.paso]);

  // Estado explícito: cuando el tiempo se cumple, queda guardado como «terminado».
  useEffect(() => {
    for (const [id, reloj] of relojes) {
      if (reloj.estado === 'en-marcha' && sincronizar(reloj, ahora) !== reloj) {
        cambiarReloj(id, (r, t) => sincronizar(r, t));
      }
    }
  });

  // Avisos pendientes de todos los relojes, aunque se esté viendo otro paso.
  const terminados = relojes.filter(([, r]) => sincronizar(r, ahora).estado === 'terminado').map(([id]) => id);
  // Con el tiempo ya cumplido, un «remueve» sin atender no pinta nada.
  const pendientes = relojes
    .filter(([id]) => !terminados.includes(id))
    .flatMap(([id, reloj]) => avisosPendientes(reloj, ahora).map((aviso) => ({ id, aviso, reloj })));
  const señales = [...pendientes.map((p) => `${p.id}:${p.aviso.id}`), ...terminados.map((id) => `${id}:fin`)];
  const vistas = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (vistas.current === null) {
      // Lo que ya estaba pendiente al abrir se muestra, pero no vuelve a sonar.
      vistas.current = new Set(señales);
      return;
    }
    const nuevas = señales.filter((s) => !vistas.current?.has(s));
    // Solo se recuerdan las señales vigentes: tras «Reiniciar» o «+1 min», el final vuelve a avisar.
    vistas.current = new Set(señales);
    if (nuevas.length === 0) return;
    if (preferencias.sonido) pitido(nuevas.some((s) => s.endsWith(':fin')) ? 3 : 2);
    vibrar();
  });

  const alternarSonido = () => {
    const activar = !preferencias.sonido;
    if (activar && prepararSonido()) window.setTimeout(() => pitido(1), 60);
    fijarPreferencias((p) => ({ ...p, sonido: activar }));
  };

  // Tras recargar o reabrir, el navegador exige un gesto antes de dejar sonar:
  // cualquier toque en el modo cocina vuelve a preparar el sonido.
  useEffect(() => {
    if (!preferencias.sonido) return;
    const preparar = () => void prepararSonido();
    document.addEventListener('pointerdown', preparar);
    document.addEventListener('keydown', preparar);
    return () => {
      document.removeEventListener('pointerdown', preparar);
      document.removeEventListener('keydown', preparar);
    };
  }, [preferencias.sonido]);

  // «Tiempo cumplido» se enseña mientras no se haya pasado por el paso de esa cocción.
  const coccionesTerminadas = plan.pasos.flatMap((p, i) =>
    p.tipo === 'coccion' && terminados.includes(p.relojId) ? [i] : [],
  );
  const atendidas = useRef<Set<number> | null>(null);
  atendidas.current ??= new Set(coccionesTerminadas.filter((i) => i < sesion.paso));
  for (const i of [...atendidas.current]) if (!coccionesTerminadas.includes(i)) atendidas.current.delete(i);
  if (coccionesTerminadas.includes(sesion.paso)) atendidas.current.add(sesion.paso);
  const sinAtender = coccionesTerminadas.filter((i) => !atendidas.current?.has(i));
  const pasoCoccion = sinAtender.length > 0 ? sinAtender[sinAtender.length - 1] : -1;

  return (
    <div className="pagina cocina">
      <header className="cocina-cabecera">
        <a className="volver" href={rutaFicha(sesion.tipo, sesion.slug)}>
          <Icono nombre="atras" tamano={20} />
          <span>Salir</span>
        </a>
        <div className="cocina-opciones" role="group" aria-label="Opciones del modo cocina">
          <button
            type="button"
            className="boton-opcion"
            aria-label="Pantalla encendida"
            title="Pantalla encendida"
            aria-pressed={preferencias.pantallaEncendida}
            disabled={pantalla === 'no-admitido'}
            onClick={() => fijarPreferencias((p) => ({ ...p, pantallaEncendida: !p.pantallaEncendida }))}
          >
            <Icono nombre={preferencias.pantallaEncendida ? 'pantalla' : 'pantalla-no'} tamano={22} />
          </button>
          <button
            type="button"
            className="boton-opcion"
            aria-label="Sonido en los avisos"
            title="Sonido en los avisos"
            aria-pressed={preferencias.sonido}
            onClick={alternarSonido}
          >
            <Icono nombre={preferencias.sonido ? 'sonido' : 'silencio'} tamano={22} />
          </button>
        </div>
        <p className="cocina-titulo">{sesion.titulo}</p>
        <p className="cocina-cuenta cifras texto-secundario" aria-live="off">
          Paso {sesion.paso + 1} de {total}
        </p>
        <div className="progreso" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={sesion.paso + 1} aria-label="Progreso de la receta">
          <span style={{ width: `${((sesion.paso + 1) / total) * 100}%` }} />
        </div>
        <p className="cocina-nota texto-secundario" role="status">
          {pantalla === 'no-admitido'
            ? 'Este navegador no permite mantener la pantalla encendida: ajusta el bloqueo automático del teléfono.'
            : pantalla === 'error'
              ? 'No se ha podido mantener la pantalla encendida (puede ser el modo de bajo consumo).'
              : ''}
        </p>
      </header>

      <div className="cocina-avisos" aria-live="assertive">
        {pendientes.map(({ id, aviso, reloj }) => (
          <AvisoPendiente
            key={`${id}:${aviso.id}`}
            aviso={aviso}
            zona={reloj.zonas.find((z) => z.zona === aviso.zona)?.nombre ?? `Zona ${aviso.zona}`}
            onHecho={() => cambiarReloj(id, (r) => atenderAviso(r, aviso.id))}
          />
        ))}
        {pasoCoccion >= 0 && (
          <div className="aviso-cocina aviso-fin">
            <Icono nombre="campana" />
            <p>
              <strong>Tiempo cumplido.</strong> La freidora debería haber terminado.
            </p>
            <button type="button" className="boton boton-primario" onClick={() => irA(pasoCoccion)}>
              Comprobar el punto
            </button>
          </div>
        )}
      </div>

      <div className="cocina-paso">
        <ContenidoPaso
          paso={paso}
          ingredientes={ingredientes[sesion.paso]}
          sesion={sesion}
          ahora={ahora}
          refTitulo={titulo}
          cambiarReloj={cambiarReloj}
          alIniciar={() => {
            if (preferencias.sonido) prepararSonido();
          }}
        />
      </div>

      <nav className="cocina-nav" aria-label="Pasos">
        <button type="button" className="boton boton-secundario" disabled={sesion.paso === 0} onClick={() => irA(sesion.paso - 1)}>
          <Icono nombre="atras" tamano={20} />
          <span>Anterior</span>
        </button>
        {sesion.paso < total - 1 ? (
          <button
            type="button"
            className={`boton ${enReloj ? 'boton-secundario' : 'boton-primario'}`}
            onClick={() => irA(sesion.paso + 1)}
          >
            <span>Siguiente</span>
            <Icono nombre="adelante" tamano={20} />
          </button>
        ) : (
          <a className="boton boton-primario" href={rutaFicha(sesion.tipo, sesion.slug)} onClick={() => fijar(null)}>
            <span>Terminar</span>
            <Icono nombre="hecho" tamano={20} />
          </a>
        )}
      </nav>
    </div>
  );
}

function AvisoPendiente({ aviso, zona, onHecho }: { aviso: AvisoReloj; zona: string; onHecho: () => void }) {
  return (
    <div className="aviso-cocina">
      <Icono nombre="campana" />
      <p>
        <strong>
          {zona} · {nombreAccion(aviso.accion)}
        </strong>
        <span className="cifras texto-secundario"> (minuto {aviso.minuto})</span>
        <br />
        {aviso.texto}
      </p>
      <button type="button" className="boton boton-primario" onClick={onHecho}>
        Hecho
      </button>
    </div>
  );
}

function ContenidoPaso({
  paso,
  ingredientes,
  sesion,
  ahora,
  refTitulo,
  cambiarReloj,
  alIniciar,
}: {
  paso: Paso;
  ingredientes: IngredientePaso[];
  sesion: Sesion;
  ahora: number;
  refTitulo: React.RefObject<HTMLHeadingElement | null>;
  cambiarReloj: (id: string, cambio: (r: Reloj, ahora: number) => Reloj) => void;
  alIniciar: () => void;
}) {
  if (paso.tipo === 'preparacion' || paso.tipo === 'final') {
    return (
      <>
        <h1 ref={refTitulo} tabIndex={-1} className="sobretitulo">
          {paso.tipo === 'preparacion' ? 'Preparación' : 'Para terminar'}
        </h1>
        <p className="paso-texto">{paso.texto}</p>
        {ingredientes.length > 0 && (
          <ul className="paso-ingredientes" aria-label="Ingredientes de este paso">
            {ingredientes.map((i) => (
              <li key={i.nombre}>
                <span>
                  {i.cantidad && <strong className="cifras">{i.cantidad} </strong>}
                  {i.nombre}
                </span>
                {i.detalle && <span className="texto-secundario cifras">{i.detalle}</span>}
              </li>
            ))}
          </ul>
        )}
      </>
    );
  }

  if (paso.tipo === 'panel') {
    return (
      <>
        <div className="cocina-visor">
          <VisorFreidora modelo={perfil.modelo} cajones={paso.modo === 'una-zona' ? SALE_UNO : SALEN_DOS} />
        </div>
        <h1 ref={refTitulo} tabIndex={-1} className="sobretitulo">
          En el panel de la freidora
        </h1>
        <p className="paso-texto">
          {paso.modo === 'smart-finish'
            ? 'Programa las dos zonas y pulsa Smart Finish.'
            : paso.modo === 'match-cook'
              ? 'Programa la zona 1 y cópiala con Match Cook.'
              : 'Programa la zona 1.'}
        </p>
        <div className="zonas-detalle">
          {paso.zonas.map((ajuste) => (
            <TarjetaZona
              key={ajuste.zona}
              ajuste={ajuste}
              conAvisos={false}
              nivel={2}
              titulo={
                ajuste.ambas
                  ? 'Zonas 1 y 2'
                  : `Zona ${ajuste.zona}${ajuste.esperaMin > 0 ? ` · esperará ${ajuste.esperaMin} min en HOLD` : ''}`
              }
            />
          ))}
        </div>
        <ol className="pasos">
          {paso.instrucciones.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ol>
        <p className="nota-panel">
          Esto se hace en la freidora: la app solo te lo recuerda. {paso.nota}
        </p>
      </>
    );
  }

  if (paso.tipo === 'coccion') {
    const reloj = sesion.relojes[paso.relojId];
    return (
      <>
        <h1 ref={refTitulo} tabIndex={-1} className="sobretitulo">
          Cocción
        </h1>
        <PanelReloj
          paso={paso}
          reloj={reloj}
          ahora={ahora}
          cambiar={(cambio) => cambiarReloj(paso.relojId, cambio)}
          alIniciar={alIniciar}
        />
      </>
    );
  }

  return (
    <>
      <h1 ref={refTitulo} tabIndex={-1} className="paso-texto">
        ¡Listo! Buen provecho.
      </h1>
      <p className="texto-secundario">Deja enfriar los recipientes de vidrio antes de lavarlos.</p>
    </>
  );
}

function PanelReloj({
  paso,
  reloj: guardado,
  ahora,
  cambiar,
  alIniciar,
}: {
  paso: Extract<Paso, { tipo: 'coccion' }>;
  reloj: Reloj;
  ahora: number;
  cambiar: (cambio: (r: Reloj, ahora: number) => Reloj) => void;
  alIniciar: () => void;
}) {
  const [confirmarReinicio, setConfirmarReinicio] = useState(false);
  const reloj = sincronizar(guardado, ahora);
  const fin = finPrevisto(reloj, ahora);
  const dosZonas = reloj.zonas.length > 1;

  return (
    <div className="reloj">
      <div className={`reloj-zonas${dosZonas ? ' reloj-dos' : ''}`}>
        {reloj.zonas.map((zona) => {
          const estado = estadoZona(reloj, zona, ahora);
          const ajuste = paso.zonas.find((a) => a.zona === zona.zona) ?? paso.zonas[0];
          const proximo = proximoAviso(reloj, zona, ahora);
          const enPausa = reloj.estado === 'pausado' && estado.fase !== 'terminada';
          return (
            <section key={zona.zona} className={`zona-reloj zona-${estado.fase}`} aria-label={zona.nombre}>
              <h2>
                {zona.nombre.split(' · ').map((parte) => (
                  <span key={parte}>{parte}</span>
                ))}
              </h2>
              <Esfera
                zona={zona}
                fase={estado.fase}
                restanteMs={estado.restanteMs}
                esperaRestanteMs={estado.esperaRestanteMs}
                atendidos={reloj.atendidos}
              >
                <p className="tiempo cifras" role="timer" aria-live="off" aria-label={`Quedan ${formatearTiempo(estado.restanteMs)}`}>
                  {formatearTiempo(estado.restanteMs)}
                </p>
                <p className={`estado estado-${estado.fase}`}>{enPausa ? 'En pausa' : NOMBRE_FASE[estado.fase]}</p>
              </Esfera>
              <div className="zona-notas">
                {estado.fase === 'en-espera' && (
                  <p className="cifras">En HOLD. Empieza en {formatearTiempo(estado.esperaRestanteMs)}.</p>
                )}
                {estado.fase === 'sin-iniciar' && zona.esperaMs > 0 && (
                  <p className="cifras">Esperará {Math.round(zona.esperaMs / MINUTO)} min en HOLD.</p>
                )}
                <p className="texto-secundario cifras">
                  {ajuste.panel} · <span className="sin-corte">{ajuste.temperaturaC} °C</span>
                  {!dosZonas && ` · ${Math.round(zona.duracionMs / MINUTO)} min`}
                </p>
                {proximo && estado.fase !== 'terminada' && (
                  <p className="cifras proximo">
                    <Icono nombre="campana" tamano={18} /> {nombreAccion(proximo.aviso.accion)}
                    {reloj.estado === 'sin-iniciar'
                      ? ` · min ${proximo.aviso.minuto}`
                      : ` en ${formatearTiempo(proximo.faltanMs)}`}
                  </p>
                )}
              </div>
              <div className="ajuste-minutos" role="group" aria-label={`Ajustar minutos de ${zona.nombre}`}>
                <button
                  type="button"
                  className="boton boton-secundario"
                  onClick={() => cambiar((r, t) => ajustarZona(r, zona.zona, -MINUTO, t))}
                  disabled={reloj.estado !== 'sin-iniciar' ? estado.restanteMs <= 0 : zona.duracionMs <= MINUTO}
                >
                  −1 min
                </button>
                <button
                  type="button"
                  className="boton boton-secundario"
                  onClick={() => cambiar((r, t) => ajustarZona(r, zona.zona, MINUTO, t))}
                >
                  +1 min
                </button>
              </div>
            </section>
          );
        })}
      </div>

      <div className="reloj-controles">
        {reloj.estado === 'sin-iniciar' && (
          <button
            type="button"
            className="boton boton-primario boton-grande"
            onClick={() => {
              alIniciar();
              cambiar((r, t) => iniciar(r, t));
            }}
          >
            <Icono nombre="play" tamano={20} relleno />
            <span>Iniciar</span>
          </button>
        )}
        {reloj.estado === 'en-marcha' && (
          <button type="button" className="boton boton-secundario boton-grande" onClick={() => cambiar((r, t) => pausar(r, t))}>
            <Icono nombre="pausa" tamano={20} />
            <span>Pausar</span>
          </button>
        )}
        {reloj.estado === 'pausado' && (
          <button type="button" className="boton boton-primario boton-grande" onClick={() => cambiar((r, t) => reanudar(r, t))}>
            <Icono nombre="play" tamano={20} relleno />
            <span>Reanudar</span>
          </button>
        )}
        {reloj.estado !== 'sin-iniciar' &&
          (confirmarReinicio ? (
            <Confirmacion etiqueta="Reiniciar el recordatorio">
              <p>¿Poner el recordatorio otra vez a cero?</p>
              <div className="confirmacion-acciones">
                <button
                  type="button"
                  className="boton boton-primario"
                  onClick={() => {
                    cambiar((r) => reiniciar(r));
                    setConfirmarReinicio(false);
                  }}
                >
                  Sí, reiniciar
                </button>
                <button type="button" className="boton boton-texto" onClick={() => setConfirmarReinicio(false)}>
                  No
                </button>
              </div>
            </Confirmacion>
          ) : (
            <button type="button" className="boton boton-secundario" onClick={() => setConfirmarReinicio(true)}>
              <Icono nombre="reiniciar" tamano={20} />
              <span>Reiniciar</span>
            </button>
          ))}
      </div>

      <p className="reloj-estado cifras" role="status">
        {reloj.estado === 'sin-iniciar' && 'Toca «Iniciar» en cuanto la freidora empiece a contar.'}
        {reloj.estado === 'en-marcha' && fin !== null && `Termina hacia las ${horaLocal(fin)}.`}
        {reloj.estado === 'pausado' && 'Recordatorio en pausa. La freidora sigue a lo suyo.'}
        {reloj.estado === 'terminado' && 'Tiempo cumplido. Comprueba el punto antes de servir.'}
      </p>
      {paso.nota && <p className="nota-panel">{paso.nota}</p>}

      <section
        className={`comprobacion${reloj.estado === 'terminado' ? ' comprobacion-activa' : ''}`}
        aria-labelledby="t-comprobacion"
      >
        <h2 id="t-comprobacion">{paso.ultima ? 'Comprobación final' : 'Al terminar esta fase'}</h2>
        {paso.zonas.some((z) => z.revisarDesdeMin !== undefined && z.revisarDesdeMin < z.minutos) && (
          <p className="cifras">
            Revisa desde el minuto {paso.zonas.find((z) => z.revisarDesdeMin !== undefined)?.revisarDesdeMin}: si
            ya está en su punto, sácalo.
          </p>
        )}
        {paso.criterios.length > 0 ? (
          <BloqueCriterio criterios={paso.criterios} />
        ) : (
          <p>Pasa al paso siguiente para programar la fase que viene.</p>
        )}
        <p className="texto-secundario">
          ¿Le falta? Añade tiempo en la freidora con Time o «+1 min» y toca aquí «+1 min» en esa zona.
        </p>
      </section>

      <details className="sincronizar">
        <summary>Si la app y la freidora no coinciden</summary>
        <ul>
          <li>Manda siempre el reloj de la freidora. La app es un recordatorio independiente.</li>
          <li>Ajusta aquí con «−1 min» y «+1 min» hasta que el tiempo se parezca al de la pantalla del aparato.</li>
          <li>
            Si sacas un recipiente, la freidora se detiene y sigue al volver a meterlo: pausa y reanuda aquí también.
          </li>
          <li>Pausar aquí no pausa la freidora. Para pausarla, pulsa el selector.</li>
        </ul>
      </details>
    </div>
  );
}
