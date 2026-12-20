// Registro del service worker y aviso de versión nueva. Que la app ya funciona
// sin conexión se anota sin avisar: se consulta en «Mi freidora».
// Una actualización nunca se aplica con una cocción en marcha.

import { useEffect } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { cocinando } from '../cocina/sesion.ts';
import { SESION, SIN_CONEXION, escribir, useAlmacen } from '../util/almacen.ts';

export function EstadoPWA() {
  const [sesion] = useAlmacen(SESION);
  const {
    needRefresh: [hayActualizacion, setHayActualizacion],
    offlineReady: [lista],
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
    if (lista) escribir(SIN_CONEXION, true);
  }, [lista]);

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

  return null;
}
