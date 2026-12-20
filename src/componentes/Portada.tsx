// Cabecera visual de una ficha: fotografía cuando existe y, si no (o si no
// carga sin conexión), una composición tipográfica con los datos del plato.

import { useState } from 'react';
import { fotoDe } from '../catalogo/datos.ts';

interface Props {
  titulo: string;
  foto?: string;
  /** Menú de dos zonas: la foto de cada plato, partida como los dos recipientes. */
  fotos?: [string, string];
  /** Texto corto sobre la portada tipográfica: «Pescado», «Dos zonas»… */
  rotulo: string;
  /** Cifra grande: minutos totales. */
  minutos: number;
  /** Variante de color estable por ficha. */
  tono?: number;
  grande?: boolean;
  prioridad?: boolean;
  /** Muestra autor y licencia bajo la foto, si los tiene. */
  conCredito?: boolean;
  /** En una tarjeta el nombre ya va escrito al lado: la foto no se anuncia. */
  decorativa?: boolean;
}

export function tonoDe(slug: string): number {
  let suma = 5381;
  for (const c of slug) suma = ((suma << 5) + suma + c.charCodeAt(0)) >>> 0;
  return (suma >>> 3) % 5;
}

export function Portada({
  titulo,
  foto,
  fotos,
  rotulo,
  minutos,
  tono = 0,
  grande = false,
  prioridad = false,
  conCredito = false,
  decorativa = false,
}: Props) {
  const creditos = (fotos ?? [foto]).map(fotoDe);
  const [fallo, setFallo] = useState(false);
  const clase = `portada${grande ? ' portada-grande' : ''}${fotos ? ' portada-doble' : ''}`;

  if (!fallo && creditos.every((c) => c !== undefined)) {
    const imagen = (
      <div className={clase}>
        {creditos.map((credito) => (
          <img
            key={credito.archivo}
            src={`${import.meta.env.BASE_URL}fotos/${credito.archivo}`}
            alt={decorativa ? '' : credito.alt}
            width={960}
            height={720}
            loading={prioridad ? 'eager' : 'lazy'}
            decoding="async"
            onError={() => setFallo(true)}
          />
        ))}
      </div>
    );
    if (!conCredito) return imagen;
    // Las licencias Creative Commons obligan a citar al autor; las imágenes propias van sin pie.
    const ajenas = creditos.filter((c) => !c.generada);
    return (
      <figure className="portada-figura">
        {imagen}
        {ajenas.length > 0 && (
          <figcaption className="texto-secundario">
            {ajenas.map((c, i) => (
              <span key={c.archivo}>
                {i === 0 ? (ajenas.length > 1 ? 'Fotos: ' : 'Foto: ') : ' · '}
                {c.autor},{' '}
                <a href={c.origen} target="_blank" rel="noreferrer">
                  {c.licencia}
                </a>
              </span>
            ))}
          </figcaption>
        )}
      </figure>
    );
  }

  return (
    <div
      className={`${clase} portada-tipo portada-tono-${tono}`}
      role={decorativa ? undefined : 'img'}
      aria-label={decorativa ? undefined : `${titulo}, ${minutos} minutos`}
      aria-hidden={decorativa || undefined}
    >
      <span className="portada-rotulo" aria-hidden="true">
        {rotulo}
      </span>
      <span className="portada-cifra" aria-hidden="true">
        {minutos}
        <small>min</small>
      </span>
    </div>
  );
}
