# Arquitectura

> **Update, 2026-12-23:** new modules for the full course. `core/daily-plan.js` builds the Today session and the list of mistakes; `ui/components/whole-video.js` shows a complete official video (`media.provider: "whole-video"`); `ui/components/audio-check.js` tests the sound; `ui/views/mistakes.js` repairs missed questions. Lessons and vocabulary load by week and level. `_tools/drafts.mjs` adds the drafts to the manifests in memory, only in the local server. See [COURSE_GUIDE.md](COURSE_GUIDE.md).

## Decisiones

- **JavaScript modular nativo (ES modules), sin framework ni build.** GitHub Pages sirve los módulos tal cual. Quarto solo genera la página contenedora. React/Vue no aportarían lo suficiente para justificar un paso de build adicional en un sitio Quarto.
- **Contenido en JSON**, separado de la lógica y validado por las mismas funciones en el navegador y en CI (`app/core/content.js`).
- **Rutas por query string** (`?view=lesson&id=w01-l1`), no `#/rutas`, para no interferir con el manejo de anclas de Quarto.
- **Rutas relativas a los módulos** (`new URL('../../data/…', import.meta.url)`), así funcionan bajo `/latent-frontiers/` y en local.
- **Integración mínima con el sitio**: un ítem en la navbar (`_quarto.yml`), un parche de 8 líneas en `assets/js/lang-toggle.js` y una tarjeta en `writings.qmd`. El resto vive en `english/`.

## Estructura

```
english/
  index.qmd                 página Quarto (hero bilingüe + contenedor #efl-app)
  app/
    main.js                 arranque, router, contexto compartido (ctx)
    i18n.js                 textos de la interfaz ES/EN; sigue <html lang> del sitio
    core/                   lógica pura, testeable en Node
      store.js              estado, persistencia, versión, migraciones, import/export
      srs.js                repetición espaciada (SM-2 adaptado)
      scoring.js            normalización, coincidencias, alineación ASR, reglas de escritura, resúmenes
      recommender.js        recomendaciones por reglas transparentes (R1–R8)
      cues.js               Cinema English: frases con tiempos → líneas, WebVTT, frase activa, segmentos
      placement.js          regla de ubicación del diagnóstico
      content.js            validación y carga de contenido (lecciones, currículo, escenas y licencias)
      time.js               modalidades de estudio y medición aproximada del tiempo
    audio/                  APIs del navegador, aisladas
      tts.js                speechSynthesis + reproductor por segmentos
      recorder.js           getUserMedia + MediaRecorder + nivel de entrada (Web Audio)
      recording-db.js       IndexedDB opcional para grabaciones
      asr.js                SpeechRecognition opcional
    ui/
      dom.js                helpers h(), anuncios aria-live
      badges.js             logros (sin rachas ni rankings)
      components/           audio.js, exercises.js, tasks.js (rúbrica, diálogo, escritura, reto oral), video.js (reproductor de escenas)
      views/                lesson, overview (dashboard/ruta/progreso), studios, assess, settings, cinema
    styles/efl.css          estilos con los tokens --lf-* del sitio, aislados en #efl-app
  data/                     contenido educativo (JSON)
  _docs/  _tests/           ignorados por Quarto (prefijo _)
```

## Capas

| Capa | Módulos |
|---|---|
| Presentación | `ui/views/*`, `ui/components/*`, `styles/efl.css` |
| Datos educativos | `data/*.json`, `core/content.js` |
| Estado de aprendizaje | `core/store.js` |
| Evaluación | `core/scoring.js`, `core/placement.js`, `ui/components/tasks.js` (rúbricas) |
| Audio | `audio/tts.js`, `audio/recorder.js`, `audio/recording-db.js` |
| Reconocimiento de voz | `audio/asr.js` |
| Persistencia | `core/store.js` (localStorage), `audio/recording-db.js` (IndexedDB) |
| Analíticas (locales) | `core/time.js`, `core/recommender.js`, `scoring.skillSummary` |
| Configuración | `ui/views/settings.js`, `state.settings` |

## Flujo de una actividad

1. La vista renderiza un paso de la lección a partir del JSON.
2. El componente (ejercicio, grabador, rúbrica, diálogo) llama a `onDone(result)` con `{score, max, source}`.
3. `store.recordActivity` guarda el resultado, cuenta intentos y añade una **evidencia** etiquetada por habilidad y fuente (`auto`, `asr`, `self`, `pending`).
4. `store.save()` persiste en `localStorage['efl-progress']`.
5. Al final, `completeLesson` aplica los criterios de finalización y `recommend` propone la siguiente actividad.

## Estado y migraciones

`STATE_VERSION = 3`. Cada documento lleva `version`; `migrate()` aplica pasos `N → N+1` (`MIGRATIONS` en `store.js`). Para cambiar el formato: sube `STATE_VERSION`, añade el paso de migración y una prueba en `_tests/unit/core.test.js`. Si los datos no se pueden leer, se guarda una copia en `efl-progress-corrupt-<timestamp>` y se empieza de cero con un aviso.

### Repetición de actividades (v3)

- **Por actividad:**
  - `attempts`: el total;
  - `counts: { [escritor]: n }`: un contador que solo crece;
  - `history`: los últimos 50 intentos, cada uno con su `id` UUID;
  - `best`: la mejor nota de todas;
  - `score`, `ratio` y `lastAt`: el último intento.
- **Escritor:** es un UUID nuevo en cada carga de página (`core/writer.js`), solo en memoria. Dos pestañas, aunque una esté duplicada, nunca lo comparten.
- **Al combinar** dispositivos o pestañas (`mergeStates`):
  - `counts`: el máximo por escritor;
  - total = suma;
  - `history`: unión por `id`.

  El total es exacto aunque haya más de 50 intentos o se trabaje sin conexión.
- **v2 → v3:** los intentos previos pasan a `counts.legacy` y no se inventa historial. Las evaluaciones semanales conservan `first` (resultado oficial), `best` y `counts`.
- **Versiones antiguas:** `migrate()` rechaza una versión futura, así que un cliente antiguo no puede combinar ni sobrescribir un documento v3 (el motor de sincronización lee y combina antes de guardar).
- **Pestañas del mismo perfil:** `Store` con `merge` hace leer → combinar → escribir dentro de un Web Lock (`navigator.locks`) y combina los eventos `storage` de las demás pestañas. Si a una pestaña le falta algo, lo reescribe.
  - `replace()` (importar, usar la copia de la cuenta, reiniciar) cambia la época (`efl-epoch:<clave>`): las demás pestañas adoptan el estado nuevo en lugar de resucitar datos.
- **Límites conocidos:**
  - sin Web Locks, la secuencia no es atómica entre pestañas, y la reparación depende del evento `storage`;
  - si una pestaña se cierra a la fuerza en los milisegundos entre registrar un intento y escribirlo, ese intento puede perderse. En `pagehide` se intenta un último guardado síncrono.
  - Ver `_tests/e2e/repeat-tabs.spec.js` para las mediciones.

## Cinema English (Etapa 2)

- **Rutas:** `?view=cinema` (lista A1 → C1) y `?view=cinema&id=<id>` (escena). Datos en `data/cinema/index.json` y `data/cinema/scenes/<id>.json`; las escenas se cargan bajo demanda (`ctx.data.getScene`).
- **Fases:** Watch → Understand → Repeat → Speak → Remember (`SCENE_PHASES`). Cada fase es una actividad del registro v3 con `lessonId = cinema:<id>`, así que hereda el historial de intentos, «Repetir actividad», la combinación entre dispositivos y `completeLesson`. El estado **no cambia de versión**.
  - Evidencias: `understand` y `remember` → listening/auto; `repeat` (rúbrica de shadowing) y `speak` → speaking/self; ASR por frase → speaking/asr. `watch` no se califica (sin evidencia).
  - Repaso espaciado: las expresiones pasan al SRS como `cin:<escena>:<expresión>`. `main.js` las añade al mapa de vocabulario (`registerSceneVocab`, `loadSceneVocab`), de modo que el repaso muestra exactamente las tarjetas que cuenta el panel. En las repeticiones se aplica la misma guarda `reviewOnRepeat` que en las lecciones.
  - Recomendador: R2 también continúa una escena empezada y R8 propone una escena disponible tras completar la primera lección (parámetro opcional `{ scenes }`).
- **Reproductor** (`ui/components/video.js`), con despacho por `media.provider`:
  - `script`: modo guion. TTS frase a frase (`segmentPlayerUI`, con los nuevos ganchos `onSegment`/`onState`), ilustración y franja de subtítulos. Se declara en la interfaz.
  - `self`: `<video>` HTML5 con pistas WebVTT en inglés y español, generadas desde `cues` (`cuesToVTT`, Blob URL) o tomadas de `media.captions`. Ofrece pausa, velocidad, frase anterior/siguiente, repetir frase (se detiene al final de la frase), reinicio y transcripción con salto por clic. Si el archivo no carga, vuelve al modo guion y lo dice. Si `allowsSegments` es `false`, se reproduce completo.
  - `youtube-nocookie` / `vimeo`: el esquema los acepta (con licencia), pero esta versión **no carga iframes de terceros**: muestra un aviso y usa el modo guion.
  - Los subtítulos (`en` | `en-es` | `off`) se dibujan en una franja propia; las pistas nativas solo se muestran en pantalla completa. El modo se guarda solo durante la sesión de la página: no es progreso, así que no se escribe en el estado.
- **Licencias:** `validateScene` exige, para todo proveedor que no sea `script`, `license {type, holder, url https, verifiedAt}` y `allowsSegments`, rechaza proveedores no listados y rutas `src` externas o con `..`. No se descargan ni recortan películas comerciales.
- **Pendiente de contenido:** la reproducción de vídeos reales está implementada y probada con un fixture técnico generado en la prueba (un tono WAV, sin contenido didáctico, nunca publicado), pero **no hay todavía ningún vídeo propio o con licencia verificada**: todas las escenas publicadas están en modo guion.

### Acento de escena y «Practicar con otro acento»

- **Acentos en `castVoices`:**
  - `sceneAccent`: el acento de la escena (`scene.accent`) es la reserva de los personajes sin acento, y sus voces se prefieren antes que cualquier otra voz en inglés (en-GB desde B1);
  - `practiceAccent`: la elección del estudiante sustituye el acento de todos los personajes y mantiene sus preferencias de género, así que las voces siguen diferenciadas;
  - cada entrada indica `accent` y `accentMatch`, que dice si la etiqueta de idioma de la voz coincide; nunca garantiza la pronunciación.
- **Selector** (`ui/components/video.js`, panel de reparto):
  - estado solo de sesión, por escena (`practiceAccents`), que se pierde al recargar;
  - no escribe en el almacén: los ejercicios, la puntuación y el progreso no cambian;
  - solo ofrece los acentos con al menos una voz en el navegador.

### Varias voces en un diálogo

- **Reparto** (`audio/voices.js`, lógica pura): `castVoices(characters, voices)` asigna a cada personaje una voz en inglés del navegador.
  - Es determinista: ordena por nombre, así que el mismo conjunto de voces da siempre el mismo reparto.
  - Prioridad: el acento pedido y el tipo de voz deseado, luego una voz libre y, si no quedan, reutiliza una voz con otro tono.
  - La voz elegida en Ajustes solo se aplica a un personaje sin preferencia de tipo (por ejemplo, un narrador).
  - `quality` = `distinct` | `pitch-only` | `single` | `none` decide el aviso que se muestra.
- **Límites declarados:** `SpeechSynthesisVoice` no da el género ni la edad.
  - `inferVoiceProfile` deduce el tipo **solo** a partir de nombres conocidos («Guy», «Jenny», «… Female»…). Si no reconoce el nombre, devuelve `null` y no adivina. La interfaz lo marca como «no garantizado».
  - Un niño o una niña recibe una voz adulta con tono más agudo (`pitch` ≥ 1.35), declarada como aproximación.
- **Consistencia:** `sceneCast(scene, ctx)` (`ui/components/video.js`) calcula el reparto **una vez por escena** y lo comparte durante la sesión entre el reproductor, las tarjetas de Repeat y las expresiones. Por eso `listenButtons` y `repeatCard` aceptan `voice` (un objeto o una función).
  - «Usar una sola voz» también vale solo para la sesión: no se escribe en el estado.
- **Reproducción:** `speak(text, { voiceURI, pitch })` y `SegmentPlayer` con voz por línea.
  - Las líneas se encadenan al terminar la anterior: **no se llama a `cancel()` entre líneas**, de modo que el cambio de voz no corta nada. `stop()` solo cancela si algo está sonando.
  - Una línea con `audioSrc` (voz pregrabada con licencia) se reproduce con `HTMLAudioElement` a la misma velocidad. Si falla, usa TTS con la voz del personaje y lo avisa una vez.
- **Interfaz:** reparto con inicial, nombre, color, papel y voz asignada. El personaje que habla se marca con `aria-current` y «habla ahora». El subtítulo muestra el nombre del personaje y cambia con cada intervención. Velocidad sugerida por nivel (`LEVEL_RATE`), ajustable.

## Vistas previas y entornos

| Vista previa | Rama | Directorio | Puerto | Configuración |
|---|---|---|---|---|
| Validación (cuenta real, documento v2) | `feat/efl-phase2-accounts` | worktree `../lf-validacion` con su propio `_site` | 8765 | `EFL_LOCAL_CONFIG=1` |
| Desarrollo (v3, datos simulados) | `feat/efl-activity-repeat`, `feat/efl-cinema-english` | repositorio principal | 8766 | ninguna (modo invitado) |
| Pruebas E2E | la rama actual | repositorio principal | 4173 | backend simulado |

`_tests/serve.js` **se niega a arrancar** con `EFL_LOCAL_CONFIG=1` si el `_site` servido es v3 (contiene `core/writer.js`). Así un `quarto render` del código v3 nunca puede llegar a la cuenta real, que sigue en v2.

## Idioma

`lang-toggle.js` (del sitio) cambia `<html lang>` y oculta todo `[data-lang]` que no coincida. La app **no** usa `[data-lang]` dentro de `#efl-app`: observa `<html lang>` con un `MutationObserver` y vuelve a renderizar con `i18n.js`. Las ayudas pedagógicas en español son otro ajuste (`settings.esSupport`).

## Extender

- **Nueva vista**: crea `ui/views/x.js` que exporte `renderX(ctx, params)`, regístrala en `VIEWS`/`NAV` de `main.js` y añade `nav.x` en ES y EN (`i18n.test.js` falla si falta).
- **Nuevo tipo de ejercicio**: añade el caso en `renderExercise` (`exercises.js`), su validación en `content.js` (`EXERCISE_TYPES`) y el resolvedor en `_tests/e2e/helpers.js`.
- **Nueva semana**: ver CONTENT_AUTHORING.md.
- **Nueva escena de Cinema English**: ver CONTENT_AUTHORING.md («Escenas de Cinema English»). No requiere código.

## Modo avanzado con IA (diseño, no implementado)

Requisitos para implementarlo sin comprometer la seguridad:

1. Un backend propio (p. ej. función serverless) que guarde la clave del proveedor como secreto del servidor. **Nunca** en el JavaScript público ni en el repositorio.
2. El navegador envía solo el texto transcrito y el contexto de la tarea, con consentimiento explícito y un aviso de que el texto sale del dispositivo.
3. Límite de uso por sesión, sin cuentas obligatorias, y registro mínimo.
4. Las respuestas de IA se etiquetan como tales en la interfaz y en la evidencia (`source: 'ai'`), separadas de `auto` y `self`.
5. El modo local guionizado sigue siendo el predeterminado y gratuito.

Mientras no exista esa infraestructura, la interfaz dice explícitamente que el modo IA no está disponible.

### Reproductor de YouTube (`app/ui/components/youtube.js`)

- **Uso:** `scenePlayer` lo usa para `youtube-nocookie`.
- **Privacidad:**
  - No se pide nada a YouTube hasta que el estudiante pulsa «Cargar el vídeo de YouTube».
  - El consentimiento es de sesión: se guarda en una variable del módulo, nunca en el progreso ni en localStorage.
  - Usa el host `youtube-nocookie.com`.
- **Carga:** `iframe_api` oficial, una sola vez, con tiempo límite.
- **Controles,** fuera del reproductor:
  - reproducir y pausar;
  - línea anterior, repetir y siguiente (`seekTo` y pausa en `cue.end`, con sondeo cada 100 ms);
  - velocidad, solo con las que ofrece el vídeo;
  - subtítulos con o sin, que recrean el reproductor con `cc_load_policy`.
- **Errores** 100, 101 o 150, o la API no carga: enlace oficial y «vuelve a responder», sin modo guion.
- **Fases:**
  - Understand muestra botones de fragmento por pregunta;
  - Repeat añade «Ver la frase en el vídeo»;
  - el progreso v3 no cambia.
- **Pruebas:** `_tests/e2e/youtube.spec.js` simula la API `YT` y falla si sale cualquier petición real a YouTube.
