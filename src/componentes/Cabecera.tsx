import { Icono } from './Icono.tsx';

/** Marca y acción de la pantalla. La acción por defecto lleva a «Mi freidora». */
export function Cabecera({ accion }: { accion?: React.ReactNode }) {
  return (
    <div className="cabecera">
      <a className="marca" href="#/" aria-label="Al Punto, inicio">
        <img src={`${import.meta.env.BASE_URL}icons/marca.png`} alt="" width="40" height="38" />
      </a>
      <div className="cabecera-accion">
        {accion ?? (
          <a className="boton-icono" href="#/mi-freidora" aria-label="Mi freidora">
            <Icono nombre="freidora" tamano={30} />
          </a>
        )}
      </div>
    </div>
  );
}

/** Titular de pantalla en dos líneas: la primera en negro y la segunda en rojo. */
export function Titular({ negro, rojo }: { negro: string; rojo: string }) {
  return (
    <h1 className="titular" tabIndex={-1}>
      <span>{negro}</span> <span className="titular-rojo">{rojo}</span>
    </h1>
  );
}
