// Aviso sonoro opcional con WebAudio. Los navegadores solo permiten sonido
// después de un gesto del usuario, así que el contexto se prepara al activar
// la opción o al iniciar el reloj.

let contexto: AudioContext | null = null;

export function prepararSonido(): boolean {
  try {
    const Clase =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Clase) return false;
    contexto ??= new Clase();
    if (contexto.state === 'suspended') void contexto.resume();
    return true;
  } catch {
    return false;
  }
}

/** Un aviso sonoro que falla nunca debe interrumpir el reloj: se ignora. */
export function pitido(veces = 2): void {
  try {
    // WebKit puede dar una hora no válida justo después de reanudar el audio.
    if (!contexto || contexto.state !== 'running' || !Number.isFinite(contexto.currentTime)) return;
    const inicio = contexto.currentTime + 0.02;
    for (let i = 0; i < veces; i += 1) {
      const oscilador = contexto.createOscillator();
      const volumen = contexto.createGain();
      const t = inicio + i * 0.32;
      oscilador.type = 'sine';
      oscilador.frequency.setValueAtTime(880, t);
      volumen.gain.setValueAtTime(0.0001, t);
      volumen.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
      volumen.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      oscilador.connect(volumen).connect(contexto.destination);
      oscilador.start(t);
      oscilador.stop(t + 0.26);
    }
  } catch {
    // Sin sonido esta vez: quedan el aviso en pantalla y la vibración.
  }
}

export function vibrar(): void {
  try {
    navigator.vibrate?.([120, 80, 120]);
  } catch {
    // Sin vibración en este dispositivo.
  }
}
