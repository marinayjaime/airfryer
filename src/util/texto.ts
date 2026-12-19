export function minutosTexto(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export function plural(n: number, uno: string, varios: string): string {
  return `${n} ${n === 1 ? uno : varios}`;
}

const ACCIONES: Record<string, string> = {
  remover: 'Remover',
  voltear: 'Dar la vuelta',
  comprobar: 'Comprobar',
  anadir: 'Añadir',
};

export const nombreAccion = (accion: string): string => ACCIONES[accion] ?? 'Aviso';

export function horaLocal(ms: number): string {
  return new Date(ms).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
}
