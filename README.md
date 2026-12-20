# Al Punto

Recetario en español para cocinar con la **Ninja CRISPi DualZone DD102EU** (dos recipientes de vidrio de 3,8 L). Es una aplicación web instalable (PWA) que funciona sin conexión, sin cuentas y sin servidor: todo lo que guardas se queda en tu dispositivo.

- **108 recetas** para dos, repartidas en siete categorías, y **20 menús de dos zonas** que combinan dos recetas del catálogo con cantidades y pasos propios.
- **«¿Qué tienes en casa?»**: eliges un ingrediente entre dieciséis (pollo, ternera, merluza, huevo, patata…) y ves las recetas y menús que lo llevan de verdad, las caseras antes que los congelados. Sin elegir nada, hay una fila por categoría. La búsqueda por nombre o ingrediente ignora mayúsculas y tildes, y las categorías están a la vista y los filtros de tiempo y zonas se abren desde el botón de la cabecera. Todo queda en la dirección, así que el estado se puede compartir: `#/recetas?ingrediente=pollo&orden=tiempo`.
- **Raciones ajustables** con explicación del reparto: un recipiente, los dos con Match Cook o varias tandas. El tiempo y la temperatura nunca se multiplican.
- **Modo cocina** con pasos grandes, los ingredientes de cada paso con su cantidad, la freidora en 3D con el recipiente fuera y un reloj por zona que se va vaciando, pensado para Smart Finish. Qué ingrediente toca en cada paso se deduce del texto en `src/cocina/ingredientes.ts`; una prueba comprueba que no se quede ninguno sin sitio.
- **Mi freidora**: funciones, rangos, Smart Finish, Match Cook, criterios de cocción segura y el índice de fuentes.

Al Punto **no controla la freidora**. El reloj que manda es siempre el del aparato; la app solo te recuerda qué programar y cuándo remover, dar la vuelta o comprobar.

## Ponerla en marcha

Hace falta Node.js 24 (la versión está fijada en `.nvmrc`) y npm.

```bash
npm ci
npm run dev        # desarrollo en http://localhost:5173/
```

| Orden | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo, con la app en la raíz (`/`). |
| `npm run validar` | Valida el catálogo: esquema, ajustes frente al perfil de la freidora, menús, fuentes y fotos. |
| `npm run typecheck` | Comprueba los tipos de TypeScript. |
| `npm test` | Pruebas unitarias (reloj, Smart Finish, perfil, búsqueda, raciones, almacenamiento). |
| `npm run build` | Compila en `dist/` para producción, bajo `/airfryer/`. |
| `npm run preview` | Sirve `dist/` en `http://localhost:4173/airfryer/`, igual que en GitHub Pages. |
| `npm run comprobar` | Validación, tipos, pruebas y build, en ese orden. Es lo mismo que ejecuta la integración continua. |
| `npm run e2e` | Pruebas en navegador sobre el build (ver más abajo). |
| `npm run revision` | Compara Recetas con la imagen de diseño aprobada y captura todas las pantallas (ver «Diseño»). |

## Comprobaciones

Antes de publicar un cambio:

```bash
npm run comprobar
npx playwright install chromium webkit   # solo la primera vez
npm run e2e
```

`npm run e2e` compila, sirve `dist/` bajo `/airfryer/` y recorre la app en Chromium y WebKit:

1. Navegación y enlace directo a una ficha a 320, 390 y 1440 px, sin desbordes horizontales ni objetivos táctiles de menos de 44 px.
2. Buscar «salmon» y encontrar «salmón» (cada resultado lo lleva en el título o entre los ingredientes), combinar filtros en la hoja inferior, cerrarla con Escape y recuperar el foco. Selector de ingredientes: selección, deselección, orden ascendente por tiempo y por nombre, enlace compartido, corazón que guarda sin navegar y vuelta de una ficha con la misma consulta y el mismo desplazamiento. Abrir una ficha, cambiar raciones, y que favoritos, raciones e ingredientes marcados sigan ahí tras recargar. Recuperación de un almacenamiento dañado.
3. Uso solo con teclado y tema oscuro.
4. Menú «Pollo al limón con patatas baby»: 35 min en total, 20 de cocción y el pollo con 18 min y 2 de espera. Reloj de dos zonas con 22 y 14 minutos: la segunda zona espera 8 y las dos terminan a la vez. También empate, pausa y reanudación, vuelta del segundo plano, avisos por zona, ajuste de minutos, sesión restaurada tras recargar y rechazo de Max Crisp en dos zonas o con Match Cook.
5. Manifest e iconos, que se guarda sin avisar al abrir, recarga sin red, apertura de una ficha no visitada y actualización que espera a que termine la sesión de cocina.

Las capturas quedan en `e2e/capturas/` (no se versionan). Para un solo navegador: `npm run e2e -- chromium`.

**Lo que estas pruebas no cubren.** WebKit de Playwright en un ordenador no es Safari en un iPhone. Queda por comprobar a mano, en el teléfono: la instalación en la pantalla de inicio, las áreas seguras, que la pantalla se mantenga encendida, el sonido de los avisos (depende del interruptor de silencio) y la vuelta a la app después de bloquear el teléfono.

## Instalarla en el iPhone

1. Abre la dirección de la app en **Safari** con conexión a internet. La primera visita necesita red para descargar la app y el catálogo.
2. Espera unos segundos a que termine de cargar y de guardarse.
3. **Safari → Compartir → Añadir a pantalla de inicio.**

A partir de ahí se abre a pantalla completa y funciona sin conexión. Las fotos se guardan según se van viendo; el catálogo, los pasos, los favoritos y el reloj no necesitan red. Cuando hay una versión nueva, la app lo avisa y deja aplicarla al terminar de cocinar, nunca a mitad de una cocción.

Los favoritos, los ingredientes marcados, las raciones elegidas y la sesión de cocina se guardan en el almacenamiento local del navegador. Si se borran los datos del sitio, se pierden.

## Publicar en GitHub Pages

El proyecto está preparado para `marinayjaime/airfryer`, con la dirección `https://marinayjaime.github.io/airfryer/`.

1. Crea el repositorio y sube la rama `main`.
2. En **Settings → Pages**, elige **GitHub Actions** como origen.
3. El flujo `.github/workflows/pages.yml` valida el catálogo, comprueba tipos, pasa las pruebas, compila y publica `dist/` en cada envío a `main`.

La ruta base sale del nombre del repositorio (`BASE_PATH=/<repositorio>/`), así que con otro nombre no hay que tocar el código. Para compilar a mano con otra base: `BASE_PATH=/otro-nombre/ npm run build`.

Ten en cuenta que un sitio de GitHub Pages es público aunque el repositorio sea privado (según el plan de la cuenta).

## Diseño

La identidad visual sale de una imagen aprobada de la pantalla de Recetas: fondo blanco, texto negro, un único rojo de acento, titular de dos líneas, fotografías grandes en dos columnas y barra inferior de cuatro pestañas. Dentro de la app la marca es solo el icono del corazón, sin el nombre. El resto de pantallas aplica la misma identidad; en tableta y escritorio la rejilla pasa a tres y cuatro columnas, y el tema oscuro usa un gris casi negro.

La imagen de referencia y las capturas viven en `propuesta-al-punto/`, que no se versiona. `npm run revision` compila la app y escribe en `propuesta-al-punto/revision/` (si falta la imagen de referencia, omite la comparación):

- `recetas-426.png`: captura a 426 × 923 px con densidad 2 (852 × 1846 px, como la referencia).
- `comparacion-lado.png` y `comparacion-superpuesta.png`: referencia y captura, lado a lado y al 50 %.
- `medidas.json`: posición de los bloques principales frente a la referencia, en px.
- `secciones/`: todas las pantallas, en claro y oscuro, a 320, 390, 426, 768 y 1440 px, y con el texto ampliado.

La primera fila de la referencia enseña dos fichas concretas con rótulos de muestra. Para comparar esa fila, el guion las coloca al principio sobre la página ya cargada; la aplicación siempre ordena y rotula con los datos del catálogo.

## Cómo está organizado

```
catalogo/            Datos: recetas por categoría, menús, perfil de la freidora,
                     criterios de cocción, fuentes y créditos de las fotos
docs/CATALOGO.md     Cómo añadir y revisar recetas
scripts/             Validador del catálogo (npm run validar)
src/catalogo/        Tipos, validador, búsqueda y ajuste de raciones
src/cocina/          Plan de Smart Finish, reloj por marcas de tiempo y sesión
src/paginas/         Inicio, Recetas, Ficha, Dos zonas, Modo cocina, Guardadas, Mi freidora
src/componentes/     Piezas compartidas
src/estilos/app.css  Estilos, con variables para tema claro y oscuro
tests/               Pruebas unitarias
e2e/                 Pruebas en navegador y guion de revisión del diseño
public/icons/        Iconos de la app
public/fotos/        Fotografías de los platos, optimizadas
public/ingredientes/ Recortes del selector de ingredientes
assets/              Original del icono
```

Tecnología: React, TypeScript, Vite y `vite-plugin-pwa`. Rutas con hash (`/#/recetas/pollo-al-limon`) para que los enlaces directos funcionen en GitHub Pages sin configuración de servidor.

## Sobre las recetas

- Todas las fichas están **redactadas con voz propia**. Los ajustes de cocción parten de referencias técnicas enlazadas en cada ficha («De dónde salen los ajustes») y en el índice de `catalogo/fuentes.json`.
- La guía rápida propia del DD102EU no se pudo consultar. La base principal es la guía oficial de una Ninja de dos cajones de 3,8 L con las mismas funciones, tratada como preparación equivalente, y recetas de referencia para algunos platos. Por eso los ajustes son **orientativos**: cada ficha da un intervalo y el minuto desde el que conviene revisar.
- **«Probada en nuestra freidora»** solo se marca cuando lo confirmáis vosotros tras cocinarla (campo `verificacion` de la receta; ver `docs/CATALOGO.md`).
- Los rangos de temperatura por función y las reglas de Smart Finish, Match Cook y Max Crisp viven en un único fichero, `catalogo/perfil-freidora.json`. El validador rechaza cualquier receta o menú que se salga de ahí. Las discrepancias y los datos por confirmar en el panel se ven en «Mi freidora».
- Los criterios de temperatura interna siguen a AESAN. En congelados y precocinados mandan las instrucciones del fabricante.
- Las fichas **no son una declaración de alérgenos**: mira siempre el envase.

## El visor 3D de «Mi freidora»

`src/freidora/visor.ts` construye la freidora por código con [Three.js](https://threejs.org) (licencia MIT, en `public/licencias/three.txt`). Es ilustrativo: la escala es la real (42,4 × 29,8 × 29,4 cm), pero la parte trasera y el interior son aproximados. El motor va en un fichero aparte que solo se carga en esa pantalla y queda guardado para usarlo sin conexión. Si el dispositivo no tiene WebGL2 se ve la fotografía frontal y el resto de la pantalla funciona igual.

El **manual** (`#/manual`) son las páginas 40 a 52 de la guía del fabricante, las que están en español, como imágenes en `src/recursos/manual/`. El documento es de SharkNinja; el original completo, en todos los idiomas, está enlazado en `catalogo/fuentes.json`.

## Fotos e icono

**Todas las recetas y todos los menús llevan foto**: el validador y las pruebas fallan si falta alguna. Son imágenes de referencia, no platos hechos en esta freidora. La mayoría, y los recortes del selector de ingredientes, están generadas con IA: llevan `generada: true` en `catalogo/fotos.json` y van sin pie. El resto tienen licencia libre (Wikimedia Commons), recortadas y optimizadas; su autor, su licencia y el enlace de origen están en `catalogo/fotos.json` y se muestran en la ficha y en «Mi freidora».

El original del icono está en `assets/icono-al-punto.png`; los tamaños de `public/icons/` y `public/favicon.ico` se generan a partir de él.
