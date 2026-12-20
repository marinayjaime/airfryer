# Catálogo de Al Punto: cómo añadir y revisar recetas

El contenido vive en ficheros JSON dentro de `catalogo/`. La app los empaqueta al compilar y `npm run validar` los comprueba antes de cada build.

| Fichero | Qué contiene |
| --- | --- |
| `perfil-freidora.json` | Perfil validado de la Ninja CRISPi DualZone DD102EU: funciones, rangos, restricciones, Smart Finish, Match Cook y discrepancias entre fuentes. Es la única fuente de reglas. |
| `fuentes.json` | Índice de fuentes con URL, tipo, si se leyó directamente y si puede respaldar ajustes de cocción. |
| `criterios.json` | Criterios de temperatura interna por tipo de alimento (AESAN). Las recetas solo eligen el tipo. |
| `recetas/<categoria>.json` | Una lista de recetas por categoría. |
| `menus.json` | Menús de dos zonas, que combinan dos recetas del catálogo. |
| `fotos.json` | Fotografías alojadas en `public/fotos/` con autor, licencia y origen. |

El esquema exacto está en `src/catalogo/tipos.ts` y las reglas en `src/catalogo/validar.ts`.

## Reglas de contenido

1. **Español de España**, voz propia y frases cortas. No se copian textos, fotos ni recetarios: se toma el ajuste técnico de la fuente y se enlaza.
2. **Raciones base: 2.** Unidades: minutos, gramos (`g`), mililitros (`ml`), unidades (`ud`) y °C. Las cucharadas se escriben en ml (5 ml una cucharadita, 15 ml una cucharada); la app muestra la equivalencia.
3. **Cada receta necesita una referencia técnica leída** que respalde función, temperatura y tiempo (`fuentes.json` con `"ajustes": true`). En `referencias` se anota el dato que da la fuente y qué se ha adaptado. Sin referencia válida, la ficha no entra en el catálogo.
4. **Solo ajustes que admite el DD102EU.** Temperatura en múltiplos de 10 °C dentro del rango de la función: Air Fry 150–200, Bake y Roast 120–210, Recrisp 130–210, Max Crisp 240 fijo. Minutos enteros. Sin precalentar.
5. **Tiempo programado y punto de revisión.** `minutos` es lo que se programa en el panel. Si la fuente da un intervalo, se guarda en `rangoMin` y `revisarDesdeMin` marca el primer punto de revisión.
6. **Avisos dentro de la fase**, en minutos transcurridos desde el inicio, ordenados y sin repetir (`remover`, `voltear`, `comprobar`, `anadir`).
7. **Carga por zona.** Se indican el peso por recipiente, el grosor cuando importe y la colocación en una capa. `raciones.maxPorZona` son las raciones que caben bien en un recipiente y `raciones.reparto` explica cómo repartir con Match Cook o cuántas tandas hacer. Los tiempos y temperaturas no se multiplican con las raciones.
8. **Temperatura interna.** `criterio.tipo` elige el criterio de `criterios.json` y `criterio.senal` describe la señal de punto del plato. Aves, carne picada, piezas enteras, pescado y sobras tienen criterios distintos. Los congelados preparados llevan `"fabricante": true` y la etiqueta `congelado`.
9. **Origen de los ingredientes.** Cada ingrediente de origen animal declara `origen` (`carne`, `pescado`, `marisco`, `huevo`, `lacteo`, `miel`). Todo plato principal y todo menú llevan carne, pescado o marisco: no hay platos principales vegetarianos. Un producto preparado cuya composición depende del fabricante (croquetas o rebozados congelados) se marca con `elaborado`. No se hacen afirmaciones sobre alérgenos.
10. **Pasta.** El ingrediente indica en la `nota` si se pesa en seco o fresca, y los pasos dicen cuándo poner el agua. Lo que va al recipiente de vidrio se deja templar antes: el manual pide no echar comida caliente en el vidrio frío.
11. **Ingredientes sin cantidad** (al gusto, aceite para pulverizar): `cantidad` y `unidad` a `null`, `escalable` a `false` y una `nota` con la instrucción.
12. **Verificación.** Todas las fichas nacen como `"orientativa"` («Ajustes orientativos»). Solo pasan a `"probada"` («Probada en nuestra freidora») cuando se confirma una prueba real.
13. **Max Crisp** solo funciona en una zona a la vez y no admite Match Cook. Una receta que cambia de programa en marcha tiene varias `fases` y no puede formar parte de un menú.

## Estructura de una receta

`catalogo/recetas/pollo-pavo.json` empieza por «Pollo al limón», que sirve de modelo. Campos:

- `id` (único, p. ej. `PP01`), `slug` (único, minúsculas y guiones, sin tildes), `titulo`, `descripcion` (una o dos frases), `categoria` (igual que el nombre del fichero), `etiquetas`.
- `raciones`: `base`, `min`, `max`, `maxPorZona`, `reparto` y, si lo que se cuenta no son raciones, `unidad` («magdalenas», «porciones»). `paso` fija el salto del ajuste cuando no tiene sentido ir de uno en uno (un queso entero, una hornada).
- `preparacionMin`, `reposoMin` (opcional) y `aparte` (opcional, obligatorio en `pasta`): qué se cocina fuera de la freidora y con qué cacharros. La ficha lo avisa antes de empezar.
- `preparacionMin` cuenta todo el trabajo previo a poner en marcha la freidora, incluida el agua de la pasta. Lo que se hace a la vez que la freidora no se suma otra vez.
- `ingredientes[]`: `nombre`, `cantidad`, `unidad`, `escalable`, `nota`, `origen` y, si la unidad es `ud`, `formas` con el singular y el plural que se muestran junto a la cantidad (`["Diente de ajo", "Dientes de ajo"]`).
- `preparacion[]`: pasos antes de programar la freidora. El último deja la comida colocada en el recipiente.
- `coccion`: `rejilla`, `carga` (`pesoPorZonaG`, `grosorCm`, `colocacion`) y `fases[]` (`funcion`, `temperaturaC`, `minutos`, `revisarDesdeMin`, `rangoMin`, `avisos[]`, `nota`). El paso «en el panel» lo genera la app a partir de estos datos, así que no se escribe a mano.
- `final[]`: reposo y servicio.
- `criterio`: `tipo`, `senal`, `fabricante`.
- `referencias[]`: `fuente`, `dato`, `adaptacion`.
- `verificacion` y `foto`: el nombre del fichero de `public/fotos/` sin extensión. Es obligatoria y debe tener su crédito en `fotos.json` (`autor`, `licencia`, `origen` y `alt`; si la imagen está generada con IA, `generada: true` y sin `origen`).

El selector de «¿Qué tienes en casa?» busca en los `nombre` de los ingredientes (`INGREDIENTES_CLAVE`, en `src/catalogo/buscar.ts`): «Pollo» encuentra «Pechugas de pollo» pero no «Caldo de pollo» ni el pavo, y «Patata» encuentra «Patatas baby» pero no el boniato ni la fécula. Nombra los ingredientes con la palabra habitual para que aparezcan donde toca.

## Estructura de un menú

- `id`, `slug`, `titulo`, `descripcion`, `raciones`, `preparacionMin`.
- `estrategia`: `smart-finish` (ajustes distintos, final sincronizado) o `match-cook` (mismos ajustes en las dos zonas).
- `zonas[2]`: `zona`, `receta` (slug), `plato`, `cantidad`, `pesoG`, `funcion`, `temperaturaC`, `minutos`, `avisos[]` y `modificaciones` respecto a la receta individual («Sin cambios» si coinciden).
- `preparacion[]`, `final[]`, `referencias[]`, `verificacion` y `foto` (obligatoria; lo habitual es la del plato de la zona 1).

La duración total, la espera de la zona corta y la hora de cada aviso se calculan en la app (`src/cocina/plan.ts`); no se guardan.

## Cómo añadir una receta

1. Localiza una referencia técnica fiable y, si es nueva, añádela a `fuentes.json` con `acceso: "leida"` solo si la has leído.
2. Añade la ficha al fichero de su categoría copiando la estructura del modelo, con su foto en `public/fotos/` (WebP, 960 px de ancho, sin metadatos) y el crédito en `fotos.json`.
3. Ejecuta `npm run validar`. Corrige todos los `ERROR`.
4. Abre la ficha en `npm run dev` y recorre el modo cocina.
5. Cuando la cocinéis, ajustad tiempos si hace falta y cambiad `verificacion` a `probada`.

## Qué comprueba el validador

Campos obligatorios, ids, slugs y títulos duplicados, categoría y fichero, unidades, ingredientes repetidos, origen animal no declarado, función, temperatura y tiempo compatibles con el perfil, avisos dentro de la fase, intervalo y punto de revisión, criterio de cocción acorde a la categoría y a los ingredientes, congelados con remisión al fabricante, referencias existentes y leídas, menús con dos recetas reales de una sola fase, raciones del menú dentro de la carga por zona, Max Crisp en una sola zona y fuera de Match Cook, foto con crédito en cada receta y cada menú, y recuento por categoría frente al objetivo.

`npm run validar -- --estricto` falla también si no se alcanza el objetivo de 108 recetas y 20 menús.
