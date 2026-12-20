import { useEffect, useRef, useState } from 'react';
import type { Cajones, Visor } from '../freidora/visor.ts';
import frente from '../recursos/freidora/frente.webp';
import { Icono } from './Icono.tsx';

type Estado = 'cargando' | 'listo' | 'sin-3d';

const CERRADOS: Cajones = [false, false];
const ETIQUETA =
  'Freidora en 3D. Desliza o usa las flechas para girarla, Inicio para restablecer la vista. Toca un recipiente para sacarlo.';

/**
 * Freidora interactiva. El motor 3D se descarga aparte; mientras llega, y si
 * el dispositivo no puede dibujarla, se ve la fotografía frontal.
 */
export function VisorFreidora({ modelo, cajones }: { modelo: string; cajones: Cajones }) {
  const marco = useRef<HTMLDivElement>(null);
  const visor = useRef<Visor | null>(null);
  const [estado, setEstado] = useState<Estado>('cargando');
  const [abiertos, setAbiertos] = useState<Cajones>(CERRADOS);

  useEffect(() => {
    const contenedor = marco.current;
    if (!contenedor) return;
    let vivo = true;
    const fallar = () => {
      if (!vivo) return;
      visor.current?.dispose();
      visor.current = null;
      contenedor.querySelector('canvas')?.remove();
      setEstado('sin-3d');
    };
    import('../freidora/visor.ts')
      .then(({ montar }) => {
        if (!vivo) return;
        const montado = montar(contenedor, {
          alMover: setAbiertos,
          alListo: () => {
            // Hasta aquí el lienzo no recibe foco ni se anuncia.
            const { lienzo } = montado;
            lienzo.tabIndex = 0;
            lienzo.setAttribute('role', 'application');
            lienzo.setAttribute('aria-label', ETIQUETA);
            setEstado('listo');
          },
          alFallar: fallar,
        });
        visor.current = montado;
      })
      .catch(fallar);
    return () => {
      vivo = false;
      visor.current?.dispose();
      visor.current = null;
    };
  }, []);

  // Cada apartado de la pantalla coloca los recipientes a su manera.
  useEffect(() => {
    if (estado === 'listo') visor.current?.mostrar(...cajones);
  }, [cajones, estado]);

  const listo = estado === 'listo';
  const alguno = abiertos[0] || abiertos[1];
  const alternar = (zona: 0 | 1) =>
    visor.current?.mostrar(zona === 0 ? !abiertos[0] : abiertos[0], zona === 1 ? !abiertos[1] : abiertos[1]);

  return (
    <>
      <div className="visor" data-estado={estado} ref={marco}>
        <img src={frente} alt={listo ? '' : modelo} width={1600} height={1600} />
      </div>
      {estado !== 'sin-3d' && (
        <div className="visor-controles" style={listo ? undefined : { visibility: 'hidden' }}>
          <button type="button" onClick={() => visor.current?.girar(Math.PI / 2)}>
            <Icono nombre="girar" tamano={22} grosor={1.7} />
            Girar
          </button>
          <button
            type="button"
            className={alguno ? 'visor-control-activo' : undefined}
            onClick={() => visor.current?.mostrar(!alguno, !alguno)}
          >
            <Icono nombre="cajones" tamano={19} grosor={1.8} />
            {alguno ? 'Cerrar cajones' : 'Abrir cajones'}
          </button>
          <button type="button" aria-label="Restablecer vista" onClick={() => visor.current?.mostrar(false, false)}>
            <Icono nombre="reiniciar" tamano={20} grosor={1.9} />
          </button>
          {/* Con el dedo se toca cada recipiente; con teclado o lector, estos botones hacen lo mismo. */}
          <div className="visor-zonas">
            {([0, 1] as const).map((z) => (
              <button key={z} type="button" aria-pressed={abiertos[z]} onClick={() => alternar(z)}>
                Sacar zona {z + 1}
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
