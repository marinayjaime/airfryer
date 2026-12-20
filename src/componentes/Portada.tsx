// Cabecera visual de una ficha: fotografía cuando existe y, si no (o si no
// carga sin conexión), una composición tipográfica con los datos del plato.

import { useState } from 'react';
import { fotoDe } from '../catalogo/datos.ts';

interface Props {
  titulo: string;
  foto?: string;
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

export function Portada({ titulo, foto, rotulo, minutos, tono = 0, grande = false, prioridad = false, conCredito = false, decorativa = false }: Props) {
  const credito = fotoDe(foto);
  const [fallo, setFallo] = useState(false);
  const clase = `portada${grande ? ' portada-grande' : ''}`;

  if (credito && !fallo) {
    const imagen = (
      <div className={clase}>
        <img
          src={`${import.meta.env.BASE_URL}fotos/${credito.archivo}`}
          alt={decorativa ? '' : credito.alt}
          width={960}
          height={720}
          loading={prioridad ? 'eager' : 'lazy'}
          decoding="async"
          onError={() => setFallo(true)}
        />
      </div>
    );
    if (!conCredito) return imagen;
    return (
      <figure className="portada-figura">
        {imagen}
        {/* Las licencias Creative Commons obligan a citar al autor; las imágenes propias van sin pie. */}
        {!credito.generada && (
          <figcaption className="texto-secundario">
            Foto: {credito.autor},{' '}
            <a href={credito.origen} target="_blank" rel="noreferrer">
              {credito.licencia}
            </a>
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
