import { Icono } from './Icono.tsx';

const ENLACES = [
  { href: '#/', id: 'inicio', texto: 'Inicio', icono: 'inicio' },
  { href: '#/recetas', id: 'recetas', texto: 'Recetas', icono: 'recetas' },
  { href: '#/dos-zonas', id: 'dos-zonas', texto: 'Dos zonas', icono: 'zonas' },
  { href: '#/guardadas', id: 'guardadas', texto: 'Guardadas', icono: 'guardadas' },
];

export function Navegacion({ activa }: { activa: string }) {
  return (
    <nav className="nav" aria-label="Principal">
      <a className="nav-marca" href="#/" aria-label="Al Punto, inicio">
        <img src={`${import.meta.env.BASE_URL}icons/marca.png`} alt="" width="34" height="32" />
      </a>
      <ul className="nav-lista">
        {ENLACES.map((e) => (
          <li key={e.id}>
            <a href={e.href} className="nav-enlace" aria-current={activa === e.id ? 'page' : undefined}>
              <Icono nombre={e.icono} tamano={30} grosor={activa === e.id ? 2.3 : 1.9} />
              <span>{e.texto}</span>
            </a>
          </li>
        ))}
      </ul>
      <a
        className="nav-extra"
        href="#/mi-freidora"
        aria-current={activa === 'mi-freidora' ? 'page' : undefined}
      >
        <Icono nombre="freidora" tamano={22} />
        <span>Mi freidora</span>
      </a>
    </nav>
  );
}
