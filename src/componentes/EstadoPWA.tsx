// Registro del service worker, aviso de «lista sin conexión» y actualizaciones.
// Una actualización nunca se aplica con una cocción en marcha.

import { useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { cocinando } from '../cocina/sesion.ts';
import { SESION, SIN_CONEXION, escribir, useAlmacen } from '../util/almacen.ts';

export function EstadoPWA() {
  const [sesion] = useAlmacen(SESION);
  const [verListo, setVerListo] = useState(false);
  const {
    needRefresh: [hayActualizacion, setHayActualizacion],
    offlineReady: [lista, setLista],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registro) {
      if (!registro) return;
      // Busca versiones nuevas al volver a la app.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') registro.update().catch(() => undefined);
      });
    },
  });

  useEffect(() => {
    if (!lista) return;
    escribir(SIN_CONEXION, true);
    setVerListo(true);
    const temporizador = window.setTimeout(() => {
      setVerListo(false);
      setLista(false);
    }, 8000);
    return () => window.clearTimeout(temporizador);
  }, [lista, setLista]);

  const enCocina = cocinando(sesion);

  const aplicar = () => {
    void updateServiceWorker(true);
    // Si la página aún no estaba controlada por el service worker (primera
    // visita), no llega el aviso de cambio de controlador: se recarga igualmente.
    window.setTimeout(() => window.location.reload(), 2500);
  };

  if (hayActualizacion) {
    return (
      <div className="aviso-app" role="status">
        {enCocina ? (
          <p>Hay una versión nueva. Podrás aplicarla cuando termines de cocinar.</p>
        ) : (
          <>
            <p>Hay una versión nueva.</p>
            <div className="aviso-app-acciones">
              <button type="button" className="boton boton-primario" onClick={aplicar}>
                Actualizar
              </button>
              <button type="button" className="boton boton-texto" onClick={() => setHayActualizacion(false)}>
                Ahora no
              </button>
            </div>
          </>
        )}
      </div>
    );
  }

  if (verListo) {
    return (
      <div className="aviso-app" role="status">
        <p>Lista para usarse sin conexión.</p>
        <button type="button" className="boton boton-texto" onClick={() => setVerListo(false)}>
          Entendido
        </button>
      </div>
    );
  }
  return null;
}
