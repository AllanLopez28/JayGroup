# Rendimiento web (móvil primero)

Optimización de diciembre de 2026. Regla: no cambiar nada visible; solo cómo se entregan los recursos.

## Cómo se midió

- `next build --webpack` + `next start`, en local.
- **Lighthouse 13 móvil** (Moto G Power emulado, 4G lento simulado, CPU ×4), 3 ejecuciones por página, mediana por LCP.
- **A/B en la misma máquina**: build original y build optimizado servidos a la vez, ejecuciones alternadas (412×915 @2,625 como un Galaxy A55, CPU ×4, ~1,6 Mbps / 150 ms).
- **Capturas píxel a píxel** con `prefers-reduced-motion: reduce` (el hero queda determinista) en móvil y escritorio: hero, Story, Portfolio, Retail y Locations.

Nota: en la página de inicio el LCP de Lighthouse es bimodal (10–11 s o 14,6–14,8 s en ambas versiones, ejecución a ejecución). El LCP es el logo del header, que entra con una animación CSS de opacidad: su tiempo depende de si en ese frame coincide una tarea larga. Para comparar, sirven más el peso, el Speed Index y las tareas largas.

## Línea base (antes)

| Página | Score | FCP | LCP | TBT | CLS | SI | Total | Imágenes | Fuentes | JS | CSS |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `/` | 47 | 1,36 s | 11,17 s | 1394 ms | 0 | 4,43 s | 3680 KB | 3171 KB | 239 KB | 166 KB | 46 KB |
| `/commercial` | 79 | 1,22 s | 5,58 s | 94 ms | 0 | 1,94 s | 948 KB | 480 KB | 204 KB | 171 KB | 46 KB |
| `/commercial/inwood` | 77 | 1,38 s | 5,87 s | 117 ms | 0 | 2,09 s | 965 KB | 492 KB | 204 KB | 171 KB | 46 KB |
| `/news` | 93 | 1,21 s | 3,17 s | 66 ms | 0 | 1,21 s | 609 KB | 240 KB | 101 KB | 170 KB | 46 KB |
| `/news/[slug]` | 99 | 1,21 s | 1,74 s | 68 ms | 0 | 1,21 s | 608 KB | 240 KB | 101 KB | 170 KB | 46 KB |
| `/resident-portal` | 93 | 1,21 s | 1,21 s | 51 ms | 0,156 | 1,36 s | 391 KB | 33 KB | 101 KB | 170 KB | 46 KB |
| `/broker-portal` | 100 | 1,21 s | 1,21 s | 67 ms | 0 | 1,61 s | 407 KB | 50 KB | 101 KB | 170 KB | 46 KB |

Diagnóstico de `/`:
- 3,1 MB de imágenes en la carga inicial: `story/the-fleet.jpg` (766 KB, 1853×2560 para un hueco de ~350 px), `story/construction.jpg`, las siluetas del skyline y las 4 fotos del hero (2400×1350, ya en WebP ≈ q80).
- CPU del chunk de la página: 3,8 s (Lighthouse). Perfil: `buildLayer` del hero 1,2 s, subida de texturas con decodificación síncrona 0,8 s, `skyMask` 0,8 s, bucle de frames 0,4 s.
- INP: Lighthouse en modo navegación no lo mide; el bucle del hero hacía `elementFromPoint` y `getBoundingClientRect` en cada frame aunque no hubiera ratón.

## Resultado (después)

Lighthouse móvil, `/` (A/B alternado, 5 ejecuciones, mediana):

| | Antes | Después |
|---|---|---|
| Peso total | 3680 KB | 2934 KB (−20 %) |
| Speed Index | 6,57 s | 3,73 s |
| Tarea más larga (una ejecución) | 1030 ms | 319 ms |
| CPU del chunk de la página (una ejecución) | 3,8 s | 1,35 s |
| TBT | 831 ms | 1067 ms (ruido: 661–1422 frente a 876–1812) |
| CLS | 0 | 0 |

A/B con emulación de Galaxy A55 (5 ejecuciones): bytes 3472 → 2725 KB, carga completa 17,4 → 13,8 s, tarea más larga 708 → 549 ms, CPU en reposo del hero ≈ 0 (antes redibujaba cada frame).

El resto de páginas no cambia de forma medible (sus imágenes ya pasan por `next/image`).

Capturas: hero, Portfolio, Retail y Locations idénticas píxel a píxel en móvil y escritorio (incluida la máscara de cielo WebGL). Story difiere solo por recompresión (misma media de color y mismo contraste local).

## Qué se cambió

**Imágenes** (`npm run optimize:images`, `scripts/optimize-images.mjs`)
- Fotos de Story servidas como `<img>` (no pasan por `next/image`): JPEG → WebP q82, al tamaño máximo medido ×2. 3,2 MB → 0,57 MB. `construction` con `srcset` 1080/1440 y `sizes` medido.
- Solo se ofrece una variante pequeña si sigue sobremuestreando ≥ 1,5× el hueco de escritorio 1x: con menos, las capturas mostraban algo menos de detalle que el original.
- `width`/`height` desde `src/lib/data/image-variants.ts` (generado), `decoding="async"`, `loading="lazy"` en Story.
- Siluetas del skyline: siguen cargándose de entrada (en móvil el skyline se desliza en horizontal y con `lazy` aparecían al deslizar), con `fetchPriority="low"`, así React ya no las precarga en el `<head>` compitiendo con el hero.
- Originales en `assets-originales/` (fuera de `public/`). Los JPEG del hero (2,2–3,2 MB, no usados) también se movieron ahí.
- Fotos del hero y siluetas: sin tocar. Ya estaban en WebP ≈ q80; recomprimir no reducía peso sin bajar calidad.

**Videos** (`FFMPEG=… npm run optimize:videos`, `scripts/optimize-videos.mjs`)
- H.264 CRF 27, `+faststart`, sin audio; versión `-mobile` (720p/480p) servida con `<source media="(max-width: 900px)">`. 13,7 MB → 5,1 MB.
- Ninguna página renderiza video hoy (`HeroReel` no se usa; el hero es `HeroFacadeReel`). Los videos sin referencias se movieron a `assets-originales/videos/`.

**Hero WebGL** (mismo resultado visual, verificado píxel a píxel)
- `img.decode()` antes de subir la textura: la decodificación de 2400 px sale del hilo principal.
- `buildLayer` en móvil se salta los canvas de título y sombra (el título es HTML ahí, esos canales eran todo ceros).
- Una tarea por capa en lugar de las cuatro seguidas; la máscara se calcula al construir la capa.
- `skyMask`: suavizado 3×3 separable (mismas sumas) y relleno sin crear un array por píxel.
- Solo redibuja cuando cambia algún uniform o textura (el shader no depende del tiempo; el canvas conserva el último frame).
- Estilos en línea cacheados; `elementFromPoint` solo con ratón dentro; el cursor no se posiciona en táctil (es `display: none`).
- El rAF ya se pausaba fuera de pantalla y con la pestaña oculta (IntersectionObserver + `visibilitychange`).

**Animación de entrada del hero** (iba trabada, también en la versión original)
- Causa: durante la intro (1,9 s) llegaban las 4 fotos y cada una disparaba en el hilo principal la subida de textura, la máscara de cielo y la capa del título (70–450 ms por foto en móvil), mientras corría la animación.
- En reposo solo se ve la foto 0 (el shader dibuja `floor(x + uPos)` y la intro no mueve `uPos`): las fotos 1–3 se procesan al terminar la intro, de a una por tarea, o al instante si el usuario arrastra, usa el teclado o la rueda. El autoplay sigue esperando a las cuatro, igual que antes.
- En móvil la capa no se construye: sin título en canvas, la máscara (canal G) solo mezcla letras que valen cero, así que el resultado es idéntico.
- La capa del título (escritorio) se construye en pasos (máscara, título, sombra, mezcla), uno por tarea.
- Frames durante la intro (A/B, 4 ejecuciones): móvil con CPU ×4 de 5–24 fps a 39–61 fps, con hueco máximo entre frames de 570–890 ms a 140–390 ms. Escritorio: hueco máximo de 280–460 ms a 140–160 ms. Las 4 fotos se ven idénticas píxel a píxel al original en móvil y escritorio.

**Caché**: `/images/*` y `/videos/*` con `public, max-age=31536000, immutable` (`next.config.ts`). `/_next/static` ya lo trae Next. Importante: una imagen o video nuevo debe llevar un nombre nuevo.

**Sin cambios, ya correctos**: PrimeReact se importa por componente y solo en admin/portal (división por ruta); JS de `/` ≈ 165 KB gzip, casi todo framework; next/font con `latin`, `display: swap` y fuentes variables (un archivo sirve todos los pesos); listeners de scroll ya `passive` con rAF; ningún origen de terceros carga recursos, así que no hace falta `preconnect`.

## Propuestas (cambiarían algo visible o requieren decisión)

1. **Limitar el DPR del canvas del hero en móvil** (hoy `min(dpr, 2)`): es el mayor coste restante de GPU, pero baja la nitidez del grano y de los bordes.
2. **Precargar las fuentes del primer render**: next/font no emite ninguna precarga (`next-font-manifest.json` vacío, porque las fuentes se definen en `src/lib/fonts.ts`). Precargar Anton, Bodoni itálica, Jakarta y Archivo acortaría el texto con fuente de respaldo: cambia el tiempo del intercambio.
3. **CLS 0,156 en `/resident-portal`** (ya existía): hay que reservar el espacio del elemento que se desplaza.
4. **Archivos sin uso en `public/`** (no afectan a la carga, sí al repo/despliegue): `story/401_W_207th_St_Living_Dining_3_Correctecd_4.jpg` (10,7 MB), `…_7_Corrected_1.jpg` (1,3 MB), `commercial/Photo Nov 30 2026, 11 02 45 AM (4).png` (3,2 MB), `commercial/Letrero Golden Era.png` (2,7 MB), `commercial/the-dome.jpeg`, `buildings/the-fleet-h.jpg`, `brand/presentacion-12.png`, entre otros.
5. **Logo del header**: `next/image` sin `sizes` sirve la variante de 3840 px (11 KB en AVIF): un `sizes` ajustado ahorraría pocos bytes.
6. **CSS no usado**: 46 KB gzip bloqueantes en 4 archivos; purgarlo con seguridad exige revisar clases dinámicas en `globals.css` (8 268 líneas).
