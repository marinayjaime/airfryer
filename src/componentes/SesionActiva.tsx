import { finPlanMs, formatearTiempo, sincronizar, transcurridoMs } from '../cocina/reloj.ts';
import { useAhora, useSesion } from '../util/hooks.ts';
import { Icono } from './Icono.tsx';

/** Acceso para retomar la sesión de cocina en curso. */
export function SesionActiva({ conTerminar = false }: { conTerminar?: boolean }) {
  const { vigente, fijar } = useSesion();
  const relojes = vigente ? Object.values(vigente.sesion.relojes) : [];
  const enMarcha = relojes.some((r) => r.estado === 'en-marcha');
  const ahora = useAhora(enMarcha, 1000);
  if (!vigente) return null;

  const activo = relojes
    .map((r) => sincronizar(r, ahora))
    .find((r) => r.estado === 'en-marcha' || r.estado === 'pausado');
  const estado = activo
    ? activo.estado === 'pausado'
      ? `En pausa · quedan ${formatearTiempo(finPlanMs(activo) - transcurridoMs(activo, ahora))}`
      : `Quedan ${formatearTiempo(finPlanMs(activo) - transcurridoMs(activo, ahora))}`
    : `Paso ${vigente.sesion.paso + 1} de ${vigente.plan.pasos.length}`;

  return (
    <section className="sesion-activa" aria-label="Sesión de cocina en curso">
      <a className="sesion-activa-enlace" href="#/cocina">
        <span className="sesion-activa-icono" aria-hidden="true">
          <Icono nombre="reloj" />
        </span>
        <span className="fila-menu-texto">
          <span className="sobretitulo">Estás cocinando</span>
          <strong>{vigente.sesion.titulo}</strong>
          <span className="cifras texto-secundario">{estado}</span>
        </span>
        <span className="boton boton-primario boton-pastilla">Retomar</span>
      </a>
      {conTerminar && (
        <button type="button" className="boton boton-texto" onClick={() => fijar(null)}>
          Terminar la sesión
        </button>
      )}
    </section>
  );
}
