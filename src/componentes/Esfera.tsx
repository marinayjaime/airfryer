import { MINUTO } from '../cocina/reloj.ts';
import type { FaseZona, ZonaReloj } from '../cocina/reloj.ts';

const RADIO = 88;
/** Punto de la esfera a una fracción de vuelta, desde las doce y en el sentido del reloj. */
const punto = (fraccion: number, radio: number) => {
  const a = (fraccion - 0.25) * 2 * Math.PI;
  return { cx: 100 + radio * Math.cos(a), cy: 100 + radio * Math.sin(a) };
};

/**
 * Reloj que se vacía: una raya por minuto, el aro con lo que queda y un punto
 * en cada aviso. En espera, lo que se vacía es el HOLD. El tiempo va escrito
 * dentro, así que el dibujo no se anuncia.
 */
export function Esfera({
  zona,
  fase,
  restanteMs,
  esperaRestanteMs,
  atendidos,
  children,
}: {
  zona: ZonaReloj;
  fase: FaseZona;
  restanteMs: number;
  esperaRestanteMs: number;
  atendidos: string[];
  children: React.ReactNode;
}) {
  const esperando = fase === 'en-espera';
  const total = esperando ? zona.esperaMs : zona.duracionMs;
  const queda = fase === 'terminada' ? 1 : total > 0 ? Math.min(1, (esperando ? esperaRestanteMs : restanteMs) / total) : 0;
  const minutos = Math.max(1, Math.round(total / MINUTO));
  return (
    <div className={`esfera esfera-${fase}`}>
      <svg viewBox="0 0 200 200" aria-hidden="true" focusable="false">
        <circle className="esfera-pista" cx="100" cy="100" r={RADIO} />
        {queda > 0 && (
          <circle
            className="esfera-resto"
            cx="100"
            cy="100"
            r={RADIO}
            pathLength={1}
            // Entero va sin trazos: si no, se ve la junta.
            strokeDasharray={queda < 1 ? `${queda} 1` : undefined}
            transform={`rotate(${(1 - queda) * 360 - 90} 100 100)`}
          />
        )}
        <circle
          className="esfera-minutos"
          cx="100"
          cy="100"
          r={74}
          pathLength={minutos * 10}
          strokeDasharray="0.6 9.4"
          strokeDashoffset="0.3"
          transform="rotate(-90 100 100)"
        />
        {!esperando &&
          fase !== 'terminada' &&
          zona.avisos
            .filter((a) => !atendidos.includes(a.id) && a.minuto * MINUTO < zona.duracionMs)
            .map((a) => (
              <circle key={a.id} className="esfera-aviso" r={5.5} {...punto((a.minuto * MINUTO) / zona.duracionMs, RADIO)} />
            ))}
      </svg>
      <div className="esfera-centro">{children}</div>
    </div>
  );
}
