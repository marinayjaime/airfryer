import { Cabecera, Titular } from '../componentes/Cabecera.tsx';
import { Icono } from '../componentes/Icono.tsx';
import { useTitulo } from '../util/hooks.ts';

// Páginas 40 a 52 de la guía del fabricante: la parte en español.
const PAGINAS = [
  'Registro y especificaciones técnicas',
  'Guía del usuario e instrucciones de seguridad',
  'Instrucciones de seguridad, continuación',
  'Piezas y accesorios',
  'Características y antes del primer uso',
  'Guía de uso y cuidado',
  'Cómo se usa: funciones de cocinado',
  'Cómo se usa: Match Cook y Smart Finish',
  'Limpieza, mantenimiento y recambios',
  'Consejos útiles',
  'Resolución de problemas y preguntas frecuentes',
  'Garantía',
  'Garantía, continuación',
];
const imagenes = import.meta.glob<string>('../recursos/manual/*.webp', { eager: true, query: '?url', import: 'default' });

export function Manual() {
  useTitulo('Manual');
  return (
    <div className="pagina freidora">
      <div className="encabezado">
        <Cabecera
          accion={
            <a className="boton-icono" href="#/mi-freidora" aria-label="Cerrar y volver a Mi freidora">
              <Icono nombre="cerrar" tamano={28} />
            </a>
          }
        />
        <Titular negro="El" rojo="manual" enLinea />
      </div>
      <div className="manual-paginas">
        {PAGINAS.map((titulo, i) => (
          <img
            key={titulo}
            src={imagenes[`../recursos/manual/${40 + i}.webp`]}
            alt={titulo}
            width={1280}
            height={1881}
            loading={i < 2 ? 'eager' : 'lazy'}
          />
        ))}
      </div>
    </div>
  );
}
