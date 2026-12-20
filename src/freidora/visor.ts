// Modelo 3D de la freidora, construido por código sobre Three.js (licencia MIT,
// en public/licencias/three.txt). Se carga solo al entrar en «Mi freidora».
// Medidas en centímetros: 42,4 × 29,8 × 29,4 (ancho, fondo y alto). El eje +Z
// apunta al usuario. La parte trasera y el interior son aproximados.

import * as T from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import foto from '../recursos/freidora/frente.webp';

/** Qué recipientes están fuera: [zona 1, zona 2]. */
export type Cajones = readonly [boolean, boolean];

export interface Visor {
  lienzo: HTMLCanvasElement;
  mostrar(zona1: boolean, zona2: boolean): void;
  dispose(): void;
}

export interface Avisos {
  /** Cambian los recipientes abiertos. */
  alMover(abiertos: Cajones): void;
  /** La vista deja de ser la de partida por un giro, o vuelve a ella. */
  alGirar(girada: boolean): void;
  /** Primer fotograma completo, ya con el panel fotográfico. */
  alListo(): void;
  /** El navegador ha retirado el contexto gráfico. */
  alFallar(): void;
}

/** Alto, ancho, fondo, radio de esquina y desplazamiento en fondo. */
type Seccion = [number, number, number, number, number?];

/**
 * Motor con su lienzo, uno para toda la visita a la app. WebKit no devuelve un
 * contexto gráfico hasta que recoge la memoria y admite pocos a la vez, así que
 * al salir de la pantalla se vacía y se guarda en lugar de crear otro.
 */
let motor: T.WebGLRenderer | null = null;

/** Lanza un error si no hay WebGL2. */
function tomarMotor(): T.WebGLRenderer {
  motor ??= new T.WebGLRenderer({ alpha: true, antialias: true });
  return motor;
}

/** Dibuja la freidora en un lienzo que añade a `marco`. Lanza un error si no hay WebGL2. */
export function montar(marco: HTMLElement, avisos: Avisos): Visor {
  const renderer = tomarMotor();
  const canvas = renderer.domElement;
  canvas.className = 'visor-lienzo';
  marco.append(canvas);
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(26, 1, 1, 300);
  const pm = new T.PMREMGenerator(renderer),
    room = new RoomEnvironment();
  const env = pm.fromScene(room, 0.04);
  scene.environment = env.texture;
  room.dispose();
  pm.dispose();
  const group = (parent: T.Object3D, x = 0, y = 0, z = 0) => {
    const g = new T.Group();
    parent.add(g);
    g.position.set(x, y, z);
    return g;
  };
  const body = group(scene);
  function mesh(parent: T.Object3D, geo: T.BufferGeometry, mat: T.Material, x = 0, y = 0, z = 0) {
    const m = new T.Mesh(geo, mat);
    parent.add(m);
    m.position.set(x, y, z);
    return m;
  }
  function finish(
    color: number,
    metalness = 0.25,
    roughness = 0.45,
    extra: T.MeshStandardMaterialParameters = {},
  ) {
    return new T.MeshStandardMaterial({ color, metalness, roughness, ...extra });
  }
  const navy = finish(0x293345, 0.45, 0.36),
    slate = finish(0x424a55, 0.42, 0.4),
    steel = finish(0xdedede, 0.9, 0.22),
    black = finish(0x11151c),
    grip = finish(0x272b30, 0.2, 0.39),
    glass = finish(0xdee5eb, 0.27, 0.12, {
      transparent: true,
      opacity: 0.115,
      depthWrite: false,
      side: T.DoubleSide,
    }),
    rim = finish(0x9caab1, 0.6, 0.16, { transparent: true, opacity: 0.59, depthWrite: false });
  // Reflejos verticales del estudio en las paredes curvas del cristal.
  glass.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float edge = pow(1.0-abs(dot(normal,normalize(vViewPosition))),2.0);
      float stripe = smoothstep(.967,1.,abs(dot(normal,normalize(vec3(.64,.06,.77)))));
      diffuseColor.a += edge*.38 + stripe*.21;
      outgoingLight = mix(outgoingLight,vec3(1.),stripe*.82);
      #include <opaque_fragment>
    `,
    );
  };
  const sun = new T.DirectionalLight(0xfffaf3, 1.7);
  sun.position.set(-30, 60, 40);
  scene.add(sun);
  // Secciones redondeadas, con biseles y transiciones entre distintos anchos.
  function shell(
    parent: T.Object3D,
    mat: T.Material,
    x: number,
    y: number,
    z: number,
    sections: Seccion[],
    caps = true,
  ) {
    const pos: number[] = [],
      idx: number[] = [],
      n = 44;
    sections.forEach(([h, w, d, r, offset = 0], j) => {
      for (let k = 0; k < 4; k++)
        for (let i = 0; i <= 10; i++) {
          const a = ((k + i / 10) * Math.PI) / 2;
          const b = pos.length / 3,
            c = j * n + ((b + 1) % n);
          pos.push(
            (k === 0 || k === 3 ? 1 : -1) * (w / 2 - r) + r * Math.cos(a),
            h,
            (k < 2 ? 1 : -1) * (d / 2 - r) + r * Math.sin(a) + offset,
          );
          if (j) idx.push(b - n, b, c, c, c - n, b - n);
        }
    });
    if (caps) {
      const end = (sections.length - 1) * n;
      for (let i = 1; i < n - 1; i++) idx.push(0, i, i + 1, end, end + i + 1, end + i);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return mesh(parent, geo, mat, x, y, z);
  }
  function block(
    parent: T.Object3D,
    mat: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r: number,
    b = 0.08,
  ) {
    b = Math.min(b, h * 0.35, r * 0.8);
    return shell(parent, mat, x, y, z, [
      [0, w - 2 * b, d - 2 * b, r - b],
      [b, w, d, r],
      [h - b, w, d, r],
      [h, w - 2 * b, d - 2 * b, r - b],
    ]);
  }
  block(body, black, 0, 0, 0, 38.7, 1, 26, 4);
  block(body, steel, 0, 0.92, 0, 39.6, 0.68, 26.8, 4.2);
  block(body, navy, 0, 1.57, 0, 39.6, 0.32, 26.8, 4.2);
  block(body, navy, 0, 1.85, -12.1, 18, 16, 3.8, 1.6);
  block(body, steel, 0, 2, -11.2, 15, 15, 2.4, 1);
  block(body, navy, 0, 1.9, -4, 0.56, 15, 15, 0.25);
  block(body, black, 0, 16.9, 0, 41.9, 0.52, 29, 5);
  block(body, steel, 0, 17.4, 0, 42.22, 0.74, 29.52, 5.1);
  shell(body, navy, 0, 18.1, 0, [
    [0, 42.2, 29.5, 5],
    [0.12, 42.4, 29.8, 5],
    [3.92, 42.4, 29.8, 5],
    [4.1, 42.25, 29.6, 5],
    [4.3, 41.5, 29, 5],
    [5.3, 30.5, 20.2, 3.5, -1],
    [5.6, 29.6, 19.8, 3.4, -1],
  ]);
  block(body, slate, 0, 23.65, -1, 29.6, 5.63, 19.8, 3.3, 0.16);
  block(body, black, 0, 29.23, -1, 29.1, 0.12, 19.3, 3.2);
  block(body, steel, 0, 29.34, -1, 28.8, 0.06, 19, 3.1);
  for (let i = -12; i <= 12; i++) block(body, black, i * 0.75, 24, -10.9, 0.32, 3.9, 0.12, 0.05);
  let conPanel = false,
    listo = false;
  const face = new Image();
  function decal(
    rect: [number, number, number, number],
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    kind: 'logo' | 'panel' | 'dial',
  ) {
    const [sx, sy, sw, sh] = rect,
      c = document.createElement('canvas');
    c.width = sw / 2;
    c.height = sh / 2;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(face, sx / 2, sy / 2, sw / 2, sh / 2, 0, 0, c.width, c.height);
    const im = ctx.getImageData(0, 0, c.width, c.height);
    for (let i = 0; i < im.data.length; i += 4) {
      const u = ((i / 4) % c.width) / c.width - 0.5,
        v = Math.floor(i / 4 / c.width) / c.height - 0.5;
      if (kind === 'logo') im.data[i + 3] = (im.data[i] - 86) * 6;
      if (kind === 'dial') im.data[i + 3] = (0.5 - Math.hypot(u, v)) * 12000;
      if (kind === 'panel')
        im.data[i + 3] =
          255 *
          Math.min(1, (0.5 - Math.abs(u)) * 14, (0.5 - Math.abs(v)) * 8) *
          (Math.abs(u) < 0.04 || (Math.abs(u) > 0.066 && Math.abs(u) < 0.47 && v < 0.05) ? 1 : 0.5);
    }
    ctx.putImageData(im, 0, 0);
    const map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
    mesh(body, new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map, transparent: true }), x, y, z);
  }
  const dial = mesh(body, new T.CylinderGeometry(1.38, 1.4, 0.85, 64), steel, 0, 27.7, 9.3);
  dial.rotation.x = Math.PI / 2;
  face.onload = () => {
    decal([1340, 928, 480, 238], 6.6, 3.24, 0, 20.18, 14.96, 'logo');
    decal([620, 338, 1920, 404], 22.9, 5.22, 0, 26.53, 8.92, 'panel');
    decal([1480, 356, 200, 200], 2.7, 2.7, 0, 27.7, 9.74, 'dial');
    conPanel = true;
    draw();
  };
  face.src = foto;
  const grid = document.createElement('canvas');
  grid.width = 512;
  grid.height = 640;
  const ctx = grid.getContext('2d')!;
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, 512, 640);
  ctx.globalCompositeOperation = 'destination-out';
  for (let x = 28; x < 500; x += 24)
    for (let y = 32; y < 640; y += 52) {
      if (Math.hypot(x - 256, y - 320) < 100) continue;
      ctx.beginPath();
      ctx.roundRect(x - 6, y - 19, 12, 38, 6);
      ctx.fill();
    }
  ctx.translate(256, 320);
  ctx.beginPath();
  ctx.arc(0, 0, 23, 0, 7);
  ctx.fill();
  for (let i = 0; i < 18; i++) {
    ctx.rotate(Math.PI / 9);
    ctx.beginPath();
    ctx.roundRect(-6, 45, 12, 32, 5);
    ctx.fill();
  }
  const rack = finish(0x0d1117, 0.15, 0.65, {
    alphaMap: new T.CanvasTexture(grid),
    alphaTest: 0.5,
    side: T.DoubleSide,
  });
  const drawers = [-9.78, 9.78].map((x, i) => {
    block(body, black, x, 1.88, 1, 11, 1, 14, 4);
    block(body, black, x, 16.5, 1, 18.9, 0.6, 24.5, 3.4);
    const g = group(body, x, 2.62, 1);
    g.userData.zone = i;
    shell(
      g,
      glass,
      0,
      0,
      0,
      [
        [0.28, 15.4, 21, 3],
        [0.58, 16.1, 21.7, 3],
        [1.4, 16.7, 22.3, 3],
        [14.1, 18.6, 24.2, 3.4],
      ],
      false,
    );
    shell(
      g,
      rim,
      0,
      0,
      0,
      [
        [13.82, 18.6, 24.2, 3.4],
        [14.1, 18.6, 24.2, 3.4],
        [14.1, 18.12, 23.72, 3.2],
      ],
      false,
    );
    block(g, black, 0, 0, 0, 16.8, 0.55, 22.6, 3);
    mesh(g, new T.PlaneGeometry(15.1, 20.6), rack, 0, 2.4, 0).rotation.x = -Math.PI / 2;
    for (const s of [-1, 1]) {
      const handle = group(g, 0, 0, 0);
      if (s < 0) handle.rotation.y = Math.PI;
      shell(handle, grip, 0, 0, 11, [
        [0, 12, 1.6, 0.6],
        [0.6, 11.8, 1.4, 0.45],
        [4.6, 10.6, 0.69, 0.32, 0.6],
        [5.1, 10, 0.63, 0.3, 0.62],
        [5.22, 9.5, 0.57, 0.27, 0.62],
      ]);
      shell(handle, grip, 0, 0.45, 12.6, [
        [0, 11.7, 3, 1],
        [0.3, 11.85, 3.25, 1],
        [1.6, 11.35, 2.8, 1, -0.15],
        [2.12, 10.7, 2.36, 0.9, -0.35],
        [2.3, 10, 2, 0.8, -0.52],
      ]);
      block(g, grip, s * 8.34, 0.14, 0, 0.47, 3.4, 7, 0.22);
    }
    return g;
  });
  // Sombra suave en el plano de apoyo.
  const pad = document.createElement('canvas');
  pad.width = pad.height = 256;
  const brush = pad.getContext('2d')!,
    grad = brush.createRadialGradient(128, 128, 20, 128, 128, 128);
  grad.addColorStop(0, '#0007');
  grad.addColorStop(0.64, '#0002');
  grad.addColorStop(1, '#0000');
  brush.fillStyle = grad;
  brush.fillRect(0, 0, 256, 256);
  mesh(
    body,
    new T.PlaneGeometry(52, 43),
    new T.MeshBasicMaterial({ map: new T.CanvasTexture(pad), transparent: true, depthWrite: false }),
    0,
    -0.05,
    0,
  ).rotation.x = -Math.PI / 2;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let angle = -0.32,
    target = angle,
    open = [0, 0],
    slide = [0, 0],
    frame = 0,
    last = 0;
  let drag: { x: number; y: number; start: number } | null = null;
  function draw() {
    if (!frame) frame = requestAnimationFrame(render);
  }
  function render(now: number) {
    frame = 0;
    const ease = reduced.matches ? 1 : 1 - Math.exp(-Math.min(50, now - last) / 105);
    last = now;
    angle += (target - angle) * ease;
    slide = slide.map((v, i) => v + (open[i] - v) * ease);
    const extent = Math.max(...slide);
    drawers.forEach((g, i) => {
      g.position.z = 1 + slide[i] * 21;
      g.position.y = 2.62 - 0.26 * slide[i];
    });
    body.rotation.y = angle;
    body.position.set(-Math.sin(angle) * extent * 10, -12.95, -Math.cos(angle) * extent * 10);
    const pitch = 0.115 + 0.32 * extent,
      dist = Math.max(91 + extent * 41, (126 + extent * 38) / camera.aspect);
    camera.position.set(0, dist * Math.sin(pitch), dist * Math.cos(pitch));
    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
    if (conPanel && !listo) {
      listo = true;
      avisos.alListo();
    }
    if (Math.abs(target - angle) > 0.0005 || slide.some((v, i) => Math.abs(v - open[i]) > 0.0005)) draw();
  }
  const resize = new ResizeObserver(() => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    draw();
  });
  resize.observe(canvas);
  function show(a: boolean, b: boolean) {
    open = [+a, +b];
    target = Math.round(angle / (Math.PI * 2)) * Math.PI * 2 + (a && !b ? 0.46 : -0.32);
    avisos.alMover([a, b]);
    avisos.alGirar(false);
    draw();
  }
  function spin(step: number) {
    target += step;
    avisos.alGirar(true);
    draw();
  }
  const events = new AbortController();
  function listen<K extends keyof HTMLElementEventMap>(type: K, fn: (e: HTMLElementEventMap[K]) => void) {
    canvas.addEventListener(type, fn, { signal: events.signal });
  }
  canvas.addEventListener(
    'webglcontextlost',
    () => {
      // Un contexto perdido no se recupera: la próxima visita empieza con otro.
      motor = null;
      avisos.alFallar();
    },
    { signal: events.signal },
  );
  listen('pointerdown', (e) => {
    if (!e.isPrimary) return;
    canvas.setPointerCapture(e.pointerId);
    target = angle;
    drag = { x: e.clientX, y: e.clientY, start: angle };
  });
  listen('pointermove', (e) => {
    if (!drag || !e.isPrimary) return;
    target = angle = drag.start + ((e.clientX - drag.x) * 5) / canvas.clientWidth;
    if (Math.abs(e.clientX - drag.x) >= 6) avisos.alGirar(true);
    draw();
  });
  listen('pointercancel', () => {
    drag = null;
  });
  listen('pointerup', (e) => {
    if (!drag || !e.isPrimary) return;
    const tap = Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6;
    drag = null;
    if (!tap) return;
    const rect = canvas.getBoundingClientRect(),
      ray = new T.Raycaster();
    ray.setFromCamera(
      new T.Vector2(
        (2 * (e.clientX - rect.left)) / rect.width - 1,
        1 - (2 * (e.clientY - rect.top)) / rect.height,
      ),
      camera,
    );
    let obj: T.Object3D | null | undefined = ray.intersectObject(body, true)[0]?.object;
    while (obj && obj.userData.zone === undefined) obj = obj.parent;
    if (obj) {
      const z = obj.userData.zone as number;
      show(z === 0 ? !open[0] : !!open[0], z === 1 ? !open[1] : !!open[1]);
    }
  });
  listen('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      spin(e.key === 'ArrowLeft' ? -0.55 : 0.55);
    }
    if (e.key === 'Home') {
      e.preventDefault();
      show(false, false);
    }
  });
  return {
    lienzo: canvas,
    mostrar: show,
    dispose() {
      events.abort();
      resize.disconnect();
      cancelAnimationFrame(frame);
      face.onload = null;
      frame = -1;
      scene.traverse((o) => {
        if (!(o instanceof T.Mesh)) return;
        o.geometry.dispose();
        const m = o.material as T.MeshStandardMaterial;
        m.map?.dispose();
        m.alphaMap?.dispose();
        m.dispose();
      });
      env.dispose();
      canvas.remove();
      if (motor === renderer) {
        renderer.renderLists.dispose();
        renderer.setSize(1, 1, false);
      } else {
        renderer.dispose();
      }
    },
  };
}
