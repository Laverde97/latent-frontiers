# Continuidad del desarrollo — English Fluency Lab

Última actualización: 2026-11-25 (desarrollo en pausa). Este archivo resume el estado del proyecto para retomar el trabajo sin reconstruir el contexto. **Para retomar, empieza por la sección 26**: estado al pausar y siguientes pasos. Las secciones 6 y anteriores son históricas.

## 1. Estado de ramas, PR y publicación

| Elemento | Estado | Commit |
|---|---|---|
| `main` | Sin cambios del laboratorio | `a4ad8c3` |
| PR #12 `feat/english-fluency-lab` → `main` | **Borrador**, abierto, sin fusionar | `42bc304` |
| PR #13 `feat/efl-phase2-accounts` → `feat/english-fluency-lab` | **Borrador**, abierto, sin fusionar | `47015b5` |
| `feat/efl-activity-repeat` (desde `47015b5`) | **Solo local, sin push** | `81144ef` + `11ba8eb` |
| `feat/efl-cinema-english` (desde `11ba8eb`) | **Solo local, sin push** | Cinema English, YouTube y English Assessment Center (secciones 8–26); último commit en la sección 26 |
| GitHub Pages | No publicado | — |

Reglas vigentes:
- No fusionar los PR #12 y #13.
- No modificar `main`.
- No publicar Pages.
- No hacer push sin autorización explícita.

## 2. Etapa 1 (cuentas opcionales y sincronización): funcionalmente aceptada

- **Validación real Chrome ↔ Edge con la cuenta del usuario, completada:**
  - las huellas convergen en las revisiones 28, 42 y 64;
  - Chrome → Edge con `w01-l1/s2`;
  - Edge → Chrome en la revisión 42.
- **Correcciones incluidas en el PR #13:**
  - `f11b478`: sin «null» en el grabador;
  - `47015b5`: el panel y «Mi progreso» no cuentan como práctica, y el diagnóstico registra el inicio y el final.
- **No medido en real** (no declarar verificado):
  - la huella global después de reabrir;
  - la ausencia de errores de consola.
- **Bloquean el lanzamiento público de cuentas:**
  1. SMTP propio. No se contrata ni conecta ningún servicio sin autorización.
  2. Prueba de aislamiento real entre dos cuentas (A ↔ B).
  3. URL de redirección y configuración de producción.
  4. Decisión sobre la fusión de los PR.
- **Configuración local:** solo en `english/_local/config.js`, que está ignorado por git. `english/app/config.js` no se modifica.

## 3. «Repetir actividad»: implementado en `feat/efl-activity-repeat` (`81144ef`, sin push)

**Funciones:**
- **Repetición:**
  - botón «Repetir actividad» en los ejercicios de lecciones y estudios, las rúbricas y la escritura;
  - cada ronda cambia el orden de las opciones (y de las preguntas donde no hay secuencia).
- **Historial:**
  - mejor resultado, último resultado y total de intentos;
  - «Ver intentos» con la fecha y el resultado de cada uno;
  - retroalimentación comparativa (`compareAttempt`).
- **Navegación entre pasos:**
  - «Paso N de M» y barra con número y ✓;
  - aviso «Continúas en el paso N» con enlaces para repetir los pasos hechos;
  - botón «← Paso anterior».
- **Evaluaciones semanales:**
  - conservan el primer resultado (oficial), el último y el mejor;
  - reabrir el resumen ya no crea un intento nuevo.
- **Indicadores y repaso:**
  - `skillSummary` cuenta solo la última evidencia de cada actividad;
  - `reviewOnRepeat` no adelanta tarjetas de repaso que todavía no tocan.

**Decisiones técnicas (estado v3, `core/store.js`, `core/sync.js`, `core/writer.js`):**
- **Contadores por escritor (G-counter):**
  - por actividad, `counts: {escritor: n}`, con `attempts` = suma;
  - **al combinar** se toma el máximo por escritor;
  - el escritor es un UUID completo por carga de página, solo en memoria. No usa `sessionStorage`, que se copia al duplicar una pestaña.
- **Historial:** `history` guarda los últimos 50 intentos, cada uno con su `id` UUID, y se combina por unión de `id`. Las evidencias llevan `aid` y se deduplican por él.
- **Migración v2 → v3:**
  - los intentos previos pasan a `counts.legacy`;
  - no se inventa historial;
  - las evaluaciones reciben `first`, `best` y `counts`.
- **Versiones antiguas:** `migrate()` rechaza versiones futuras, así que un cliente v2 no puede combinar ni sobrescribir datos v3.
- **Pestañas del mismo perfil:**
  - leer → combinar → escribir dentro de un Web Lock (`efl-store:<clave>`), más los eventos `storage`;
  - `replace()` cambia la época (`efl-epoch:<clave>`) para no resucitar datos;
  - `flushNow()` en `pagehide`.

**Pruebas (resultados reales de la sesión del 2026-11-21):**

| Batería | Resultado |
|---|---|
| Unitarias (`npm test`) | 69/69 (20 nuevas en `_tests/unit/repeat.test.js`) |
| PostgreSQL local (RLS/RPC) | 18/18 |
| E2E Playwright | 76/76 (incluye axe) |
| `repeat-tabs.spec.js` con `--repeat-each=3` | 18/18 |
| `quarto render` | sin errores |

**Mediciones:**

| Escenario | Intentos guardados |
|---|---|
| Concurrencia real: 2 pestañas × 100 intentos × 5 rondas | 1000 de 1000 |
| Sin Web Locks | 600 de 600 |
| Control negativo (comportamiento anterior) | 300 de 600: se pierde la mitad |
| Pestaña duplicada sin conexión, al sincronizar | 4 exactos en el servidor; 5 tras recargar; 0 escrituras en reposo |
| Cierre brusco | 5 de 5 |

**Limitaciones documentadas** (en `ARCHITECTURE.md`):
- Sin Web Locks la secuencia no es atómica entre pestañas.
- Si una pestaña se mata en los milisegundos antes de escribir, ese intento puede perderse. No se declara «cero pérdidas».
- `legacy` no recupera intentos paralelos anteriores a v3.
- Las claves de escritor no se compactan.

Capturas de la sesión (temporales; se pueden regenerar con `repeat.spec.js`):
- `nav-es.png`, `nav-en.png`, `foot-es.png`, `foot-en.png`;
- `repeat-vocab-history.png`, `repeat-shadowing-rubric.png`, `repeat-migrated-history.png`.

## 4. Riesgo pendiente: compatibilidad v2/v3 en la cuenta real de Supabase

- **El problema:** la cuenta real del usuario contiene un documento **v2**. El código de `feat/efl-activity-repeat` migra a **v3** todo lo que abre: el `localStorage` y, al sincronizar, la copia de la cuenta.
- **Por qué importa:** después de una migración, cualquier navegador o pestaña que aún ejecute código v2 (la Etapa 1, el PR #13) **rechazará** los datos: aparecerá «Error» en la cuenta o el aviso de datos dañados, con una copia `efl-progress-corrupt-…`.
- **Qué no ocurre:** no se pierden intentos.
- **Exposición durante el desarrollo:** el 2026-11-21, durante unos 90 minutos, la vista previa `localhost:8765` sirvió el `_site` compilado con v3.
  - Después se reconstruyó desde `feat/efl-phase2-accounts`. Se comprobó que sirve `STATE_VERSION = 2` y que `writer.js` devuelve 404.
  - **No se sabe** si el navegador del usuario recargó la vista previa en ese intervalo.
  - Señales que revisar al reabrir: estado «Error» en «Cuenta y perfiles» o aviso de datos dañados. Si aparecen, **no tocar nada** y avisar.
- **Antes de usar v3 con la cuenta real hace falta:**
  1. la autorización explícita del usuario;
  2. una copia JSON exportada;
  3. publicar v3 junto con la Etapa 1, sin mezclar navegadores con versiones anteriores abiertas;
  4. verificar en real.
- No se ejecutan migraciones sobre la cuenta real ni se modifica su progreso.

### Separar las vistas previas de desarrollo y de validación (hecho el 2026-11-23)

Causa del riesgo: tanto la vista previa como las pruebas sirven el mismo `_site`, que está ignorado por git y se reescribe con cada `quarto render`. Propuesta para la próxima sesión, antes de compilar código nuevo:

| Vista previa | Rama | Directorio | Puerto | Config real |
|---|---|---|---|---|
| **Validación** (cuenta real) | `feat/efl-phase2-accounts` | worktree aparte, p. ej. `../lf-validacion` (`git worktree add`) con su propio `_site` | 8765 | Sí (`EFL_LOCAL_CONFIG=1`, con `english/_local/config.js` copiado allí) |
| **Desarrollo** (datos simulados) | `feat/efl-activity-repeat` / `feat/efl-cinema-english` | repositorio actual | 8766 | **No** (sin `EFL_LOCAL_CONFIG`, modo invitado o backend simulado) |

- Las pruebas E2E siguen en el puerto 4173 con su backend simulado.
- Un origen distinto (otro puerto) también separa el `localStorage`, de modo que el desarrollo nunca toca el progreso local guardado en el puerto 8765.

## 5. Etapa 2 — Cinema English: propuesta inicial

Diseño base en `PHASE2_ROADMAP.md` (Etapa 2). Flujo: **Watch → Understand → Repeat → Speak → Remember**.

**Componentes:**
1. **Videos cortos (1–3 min):**
   - `data/cinema/scenes/<id>.json` con `media.provider`: `self` (`<video>` + WebVTT), o `youtube-nocookie` / `vimeo` solo con licencia verificada (`license` completa, `allowsSegments`).
   - Nada de películas comerciales descargadas ni recortadas.
   - Mientras no haya vídeo propio, «modo guion» (TTS + ilustración), declarado en la interfaz.
2. **Subtítulos en inglés:**
   - pistas WebVTT generadas a partir de `cues[]` (`start`, `end`, `speaker`, `text`, `es`);
   - modos: inglés, inglés + español (si `esSupport`) o sin subtítulos;
   - transcripción interactiva: clic en una frase para saltar a ella.
3. **Comprensión auditiva:**
   - ejercicios `understand` (idea general, detalle, intención y contexto) con `exerciseSet`;
   - escuchar de nuevo un segmento y reducir la velocidad (`playbackRate` y TTS `rate`).
4. **Vocabulario contextual:**
   - `vocab[]` y `expressions[]` con significado en inglés y español, registro y nota;
   - resaltados en la transcripción;
   - pasan al SRS (`remember`).
5. **Pronunciación:**
   - `repeat`: escuchar y repetir o shadowing por frase;
   - reutiliza el grabador (`audio.js`), ASR opcional y la rúbrica de shadowing.
6. **Ejercicios interactivos:** se reutilizan los tipos de `exercises.js` (opción múltiple, huecos, orden y dictado de una frase). Todos tienen «Repetir actividad» (por eso conviene partir de la rama v3).
7. **Registro del progreso:**
   - `lessonId = cinema:<id>`, con actividades por fase;
   - evidencias `listening` (auto) y `speaking` (self/asr);
   - historial de intentos v3;
   - aparece en el panel, en «Mi progreso» y en el recomendador.
8. **Primer lote:**
   - 6 escenas originales A1–A2: aeropuerto, restaurante, hotel, universidad, farmacia y entrevista breve;
   - se empieza con **1 escena piloto** (restaurante) en modo guion.
9. **Calidad:** validador de contenido (`content.js`) para escenas y licencias, i18n ES/EN, accesibilidad (axe, teclado y subtítulos) y pruebas unitarias y E2E con datos simulados.

## 6. Primeros pasos para la próxima sesión (histórico, 2026-11-23: ya realizados; véase la sección 26)

1. **Comprobar el estado.** `git status` limpio, `git log -1` y `gh pr view 12/13` (ambos en borrador).
2. **Separar las vistas previas (sección 4):**
   - crear el worktree de validación en `feat/efl-phase2-accounts` con el puerto 8765 y la config real;
   - el desarrollo, en el puerto 8766 sin config real.
3. **Decidir con el usuario** la base de Cinema English. Recomendación: `feat/efl-cinema-english` desde `feat/efl-activity-repeat`, para reutilizar la repetición y el historial v3 sin cambiar el formato otra vez. También hay que decidir si se autoriza el push de `feat/efl-activity-repeat`.
4. **Esquema y validador:**
   - `data/cinema/scenes/*.json` y `validateScene` en `core/content.js` (con licencias y proveedores permitidos);
   - pruebas unitarias de validación.
5. **Escena piloto:** `restaurant-a1.json` con guion propio, `cues` con tiempos, 6–8 expresiones y 4–6 ejercicios. Revisión pedagógica pendiente (`review.status = draft`).
6. **Utilidad pura** `core/cues.js`: `cuesToVTT`, la frase activa según el tiempo y la búsqueda de segmentos. Con pruebas unitarias.
7. **Vista** `ui/views/cinema.js` (lista de escenas y escena con 5 fases):
   - registrarla en `VIEWS`/`NAV` (`main.js`) y en `nav.cinema` de `i18n.js`;
   - el reproductor de modo guion (TTS por frase) primero; `<video>` + VTT después.
8. **Progreso:** `recordActivity('cinema:<id>', fase, …)`, las expresiones al SRS y la integración en el panel y el recomendador.
9. **Pruebas:**
   - E2E `cinema.spec.js`: recorrido de las 5 fases, repetición, axe e interfaz en inglés;
   - regresión con `npm test`, E2E completo y `quarto render`.
10. **Commit local** sin push e informe con capturas.

## 7. Comandos útiles

```bash
cd /mnt/c/Users/USUARIO/Documents/latent-frontiers/english
npm test                                   # unitarias
quarto render ..                           # obligatorio antes de E2E (las pruebas sirven _site)
PW_CHROMIUM_PATH=$HOME/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome npm run test:e2e
```

Restricciones permanentes:
- No usar ni modificar la cuenta real.
- No ejecutar `--delete-test-accounts`.
- No tocar la base de datos manualmente.
- No registrar enlaces mágicos, OTP ni tokens.
- No pedir claves `service_role`.
- No enviar correos repetidamente.
- Commits sin la línea Co-Authored-By.

## 8. Sesión del 2026-11-23: aislamiento y Cinema English

**Aislamiento de vistas previas: hecho y verificado.**
- Worktree de validación `../lf-validacion` en `feat/efl-phase2-accounts` (`47015b5`), con `english/_local/config.js` copiado (ignorado por git) y su propio `_site`.
  - Se sirve con `cd ../lf-validacion/english && PORT=8765 EFL_LOCAL_CONFIG=1 node _tests/serve.js`.
  - Comprobado con `curl`: `STATE_VERSION = 2` y `core/writer.js` → 404.
  - No se abrió la app con la cuenta real ni se escribió nada en ella.
- Desarrollo en el repositorio principal, `PORT=8766 node _tests/serve.js`: v3, `config.js` vacío (invitado). Comprobado con `curl`.
- Salvaguarda nueva en `_tests/serve.js`: con `EFL_LOCAL_CONFIG=1` y un `_site` v3 **se niega a arrancar** (comprobado: sale con código 1 y lo explica).
- El riesgo v2/v3 de la sección 4 sigue igual. Sigue sin saberse si el navegador recargó durante la exposición del 2026-11-21. Si al reabrir `:8765` aparece «Error» o el aviso de datos dañados, no tocar nada y avisar.

**Cinema English (`feat/efl-cinema-english`):**
- Esquema y validador de escenas (`validateScene`, `validateCinemaIndex`) con licencias y proveedores permitidos. Conectados a `npm run validate`.
- `core/cues.js`: líneas, WebVTT (EN y ES), frase activa por tiempo y segmentos.
- `ui/components/video.js`:
  - modo guion: TTS + ilustración + subtítulos;
  - reproductor HTML5 funcional (`provider: self`) con pistas WebVTT, pausa, velocidad, frase anterior/siguiente, repetir frase y transcripción con salto;
  - si el vídeo falla, vuelve al modo guion;
  - YouTube/Vimeo se validan pero no se cargan (no hay iframes).
- `ui/views/cinema.js`:
  - lista A1 → C1: 1 escena disponible y 8 planificadas;
  - escena con 5 fases y la misma navegación que las lecciones;
  - «Repetir actividad» e historial v3.
- Integración: `lessonId = cinema:<id>` y evidencias por habilidad; expresiones al SRS como `cin:<escena>:<expr>` (el repaso las muestra); «Mi progreso» (tabla Cinema English); recomendador R2 (continuar escena) y R8 (probar una escena).
- Escena piloto `restaurant-a1`, en modo guion y `review.status = draft`:
  - guion original de 14 frases, 8 expresiones;
  - 6 ejercicios de comprensión y 4 de recuerdo;
  - reto oral con rúbrica.
- **Vídeo real: pendiente de contenido.** No hay ningún vídeo propio ni con licencia verificada. No se inventó ninguno ni se descargó material protegido. El reproductor se probó con un fixture técnico generado dentro de la prueba (un tono WAV que no se publica). Los pasos para añadir un vídeo autorizado están en `CONTENT_AUTHORING.md`.

**Pruebas (resultados reales del 2026-11-23, todas con datos simulados):**

| Batería | Resultado |
|---|---|
| `npm run validate` | contenido válido, con 1 escena y 10 ejercicios |
| Unitarias | 79/79 (10 nuevas en `_tests/unit/cinema.test.js`) |
| PostgreSQL local (RLS/RPC) | 18/18 |
| `cinema.spec.js` | 8/8 (escritorio + móvil) |
| E2E completo | 83/84 en la ejecución única. Falló `repeat-tabs.spec.js` › «interruptions» (esperaba 3 intentos guardados y leyó 0 en la pestaña observadora). Volvió a ejecutarse sola y pasó. |
| `quarto render` | sin errores |

- El fallo de «interruptions» se trata como **intermitente, sin diagnosticar**. No toca código modificado en esta sesión (lee `localStorage` con la clave de perfil de una pestaña abierta justo después de iniciar sesión). Antes no había aparecido (18/18 con `--repeat-each=3`). Pendiente de investigar; no se declara resuelto.
- No se repitieron las mediciones de concurrencia, ni la prueba Chrome ↔ Edge real, ni `--repeat-each=3`.

**Próximos pasos sugeridos:**
1. Revisión pedagógica de `restaurant-a1`.
2. Las escenas A1–A2 restantes (aeropuerto, hotel, universidad, farmacia y entrevista).
3. Grabar o licenciar el primer vídeo propio.
4. Investigar el fallo intermitente de `repeat-tabs` › «interruptions».
5. Decidir el push y los PR.

## 9. Sesión del 2026-11-23 (2): diálogos con varias voces

- **Reparto de voces:**
  - `audio/voices.js`: tipo de voz deducido **solo** del nombre (nunca garantizado) y reparto determinista por personaje;
  - con pocas voces: misma voz con otro tono y un aviso;
  - niño o niña: voz adulta con tono más agudo, declarado como aproximación;
  - acentos por personaje.
- **Reproducción:** `SegmentPlayer` lleva voz por línea, sin `cancel()` entre líneas, y admite audio pregrabado con licencia (`cue.audio`), con voz sintética de reserva.
- **Interfaz:**
  - reparto con nombre, inicial, color y voz asignada, más «habla ahora» (`aria-current`);
  - subtítulo con el nombre del hablante;
  - opción de sesión «una sola voz»;
  - velocidad sugerida por nivel (A1 0.8×).
- **Restaurant A1:** Waiter (masculina preferida, en-US) y Laura (femenina preferida, en-US). Revisión asistida en `_docs/reviews/restaurant-a1.md`; sigue en `draft`. Decisiones pendientes del autor: «bill»/«check», «Here you are» y la escucha con voces reales.

**Pruebas (2026-11-23, datos simulados):**

| Batería | Resultado |
|---|---|
| Unitarias | 89/89 (9 en `voices.test.js` y 1 caso nuevo en `cinema.test.js`) |
| PostgreSQL local | 18/18 |
| `cinema.spec.js` | 12/12. Comprueba el orden del diálogo, la voz por personaje, 0 `cancel()`, que cada frase empieza después de que termine la anterior, la alternativa con una voz, «una sola voz» y el audio pregrabado con su reserva. |
| E2E completo | 87/88 |

- **Hallazgo (diagnosticado en la sección 10):** `repeat-tabs.spec.js` › «interruptions» fallaba en el E2E completo (2 de 2 ejecuciones completas desde que existe la rama Cinema). Pasa sola (1/1) y con su archivo completo (6/6). Antes de Cinema, el E2E completo daba 76/76. No está diagnosticado: puede ser una interacción con otras pruebas o con la carga de `cinema/index.json` al arrancar. **Conviene investigarlo antes de crear más escenas.**

## 10. Diagnóstico de `repeat-tabs` › «interruptions» (2026-11-24)

**Causa raíz: problema de la prueba, no pérdida de datos.** El paso 1 leía la `localStorage` de la pestaña observadora (`keeper`) justo después de cerrar la pestaña `a`. Cada pestaña lee su propia copia de `localStorage` por proceso, y Chromium la actualiza de forma asíncrona (llega con el evento `storage`). Si la lectura llega antes que el evento, ve 0.

- **No depende de Cinema:** la prueba sola falló 2 de 20 veces (`--repeat-each=20`).
- **Registro instrumentado del fallo** (1 de 30 en el diagnóstico):

  | Tiempo desde el cierre de `a` | Qué pasó |
  |---|---|
  | −3 ms | `a` escribe 3 (su única escritura, tras `flushed()`) |
  | +8 ms | `keeper` lee: almacenamiento 0, memoria 0 |
  | +8 ms | llega el evento `storage` con 3 |
  | +16 ms | `keeper` escribe el estado combinado (3) |
  | +114 ms | almacenamiento 3, memoria 3 |
  | — | una página nueva lee 3 (el valor real del navegador) |

- **No se perdió ningún intento.** Web Locks, `flushed()` y la escritura funcionaron: el retraso es la propagación entre procesos.
- **Corrección, solo en la prueba:**
  - en el paso 1, `expect.poll` espera a que `keeper` refleje el valor (con el límite de 10 s de `expect` que ya estaba configurado);
  - una página recién abierta comprueba el valor real del navegador;
  - los pasos 2 y 3 tenían el mismo patrón: el valor tras el cierre brusco lo lee `c`, que se abre después del cierre, y el valor local final se espera por condición.
  - Una escritura realmente perdida nunca converge, así que la prueba seguiría fallando.
  - No se tocó código de la aplicación ni se aumentó ningún tiempo de espera.
- **Verificación:**
  - la prueba corregida pasó 40 de 40 veces en un mismo worker;
  - el archivo `repeat-tabs.spec.js` completo pasó 6 de 6.
  - El E2E completo **no se ha vuelto a ejecutar** tras la corrección (pendiente, a petición del autor).
- **Los 13 minutos de `--repeat-each=20`:**
  - Playwright crea un worker nuevo por repetición, porque la identidad del worker incluye `repeatEachIndex` (`playwright/lib/common/suiteUtils.js:98`).
  - Cada worker pasa entre 35 y 50 s bloqueado en `p9_client_rpc`, leyendo `node_modules` desde `/mnt/c` (9P de WSL); la prueba en sí tarda unos 4 s.
  - Es un coste del entorno, no de la aplicación.
  - Para repetir muchas veces, conviene declarar la prueba en un bucle dentro de un mismo worker, o tener el repositorio en el sistema de archivos de Linux.
- **Registros conservados** en `_tests/logs/repeat-tabs-interruptions/`: las 2 ejecuciones completas fallidas, la de 20 repeticiones, el diagnóstico instrumentado (`.jsonl`), las 40 repeticiones con la corrección y el archivo completo.

**Cierre del incidente (2026-11-24):** el E2E completo tras la corrección dio **88/88 en 7,7 min**, con `repeat-tabs` › «interruptions» incluida (registro: `_tests/logs/repeat-tabs-interruptions/2026-11-24-full-e2e-after-fix.log`). **Incidente cerrado.** Al terminar no quedaban procesos de prueba; las vistas previas 8765 y 8766 siguen activas.

## 11. Restaurant A1: decisiones del autor aplicadas (2026-11-24)

- **c3:** «Of course. Here's your menu.» / «Claro, aquí tiene la carta.».
- **Dictado r4:**
  - «that's», «that’s» y «that is» son válidas;
  - «thats» sigue siendo incorrecta, pero muestra una explicación breve del apóstrofo (campo `nearMiss`, por ejercicio, con la función pura `nearMissFeedback` en `scoring.js`);
  - la normalización global de respuestas no cambia.
- **Validador:** `nearMiss` solo en `gap` y `dictation`, con `feedback.en`, y sin contradecir `accept`.
- **Pruebas:**
  - unitarias 91/91 (2 nuevas) y base de datos 18/18;
  - `cinema.spec.js` 13/13 (1 nueva: «thats» → explicación en inglés y español, intento fallido; «that's» → correcto en el segundo intento);
  - no se relanzó la batería completa.
- **Pendiente del autor en la revisión de Restaurant A1:**
  - bill o check;
  - «Here you are»;
  - escucha con voces reales en :8766;
  - confirmación final (`review.status` sigue en `draft`).
- **Propuesta de vídeos reales autorizados:** `_docs/PROPUESTA_VIDEOS_REALES.md` (pendiente de decisión del autor).

## 12. Restaurant A1 cerrada pedagógicamente; licencias; grabaciones en Repeat y Remember; acentos (2026-11-24)

- **Decisiones del autor aplicadas:**
  - «check» como forma principal (en-US) y «bill» como variante británica, no penalizada en el reto oral;
  - el dictado de repaso ya no acepta la otra palabra;
  - «Here you are» complementaria, en el bloque «También útil», sin tarjeta.
  - El id `the-bill` se mantiene, para no dejar huérfanas las tarjetas existentes.
- **Estado de la revisión:** completa. `review.status` sigue en `draft` hasta la comprobación de escucha del autor; la lista está en `_docs/reviews/restaurant-a1.md`, sección 5.
- **Grabaciones originales:** `listenButtons(..., {clip})` y `repeatCard(..., {clip})` reproducen `cue.audio` en Repeat y en «Escuchar en la escena». Si falla, se usa la voz sintética del personaje y se avisa.
- **Licencias:**
  - validador: CC exige `attribution` y ND se rechaza;
  - `collectAttributions`;
  - página `english/licencias.qmd` como borrador. Con `draft-mode: gone`, Quarto deja `_site/english/licencias.html` como archivo vacío de 90 bytes, sin búsqueda ni sitemap. Se revisó una vez sin borrador (axe, ES/EN) y se restauró.
- **Pruebas** (solo las necesarias):
  - unitarias 94/94 y base de datos 18/18;
  - `cinema.spec.js` 14/14 (2 nuevas, y 1 expectativa actualizada de «bill» a «check» en la prueba del piloto);
  - no se repitió el E2E completo.
- **Acentos A1–C1:** decisión documentada en `PHASE2_ROADMAP.md` y `CONTENT_AUTHORING.md`. Se implementa con las próximas escenas:
  - `accent` de escena;
  - prioridad en-GB desde B1;
  - «practicar con otro acento», solo de sesión;
  - listening de contracciones y enlaces.
- **Siguiente paso:** airport-a1, hotel-a2 y pharmacy-a2, con varios personajes. hotel-a2 introduce el británico con una recepcionista en-GB.

## 13. Escenas airport-a1, hotel-a2 y pharmacy-a2; acento de escena y «Practicar con otro acento» (2026-11-24)

**Escenas** (guiones originales en modo guion, borradores con revisión asistida en `_docs/reviews/<id>.md`):

| Escena | Acento | Personajes | Duración |
|---|---|---|---|
| airport-a1 | en-US | Agent, Daniel y Announcer | 15 intervenciones, unos 52 s |
| hotel-a2 | en-US, con introducción al británico | Emma (en-GB) y Mark (en-US) | 16 intervenciones, unos 66 s |
| pharmacy-a2 | en-US | Pharmacist (en-US) y Sophie (en-GB) | 16 intervenciones, unos 70 s |

- **Ajustes del autor aplicados:**
  - pharmacy-a2, sin dosis, cantidades ni frecuencias: solo instrucciones generales de seguridad, con una prueba unitaria que rechaza el lenguaje de dosificación;
  - hotel-a2: la equivalencia first floor (UK) = second floor (US) se explica en c6 y c7 antes de evaluarla en u3, con una prueba del orden.
- **Esquema:**
  - `accent` y `accentNote` de escena (opcionales; las escenas nuevas los declaran);
  - `accent` e `introduces` en el índice.
- **Reparto:** `castVoices` con `sceneAccent` y `practiceAccent`.
- **Selector «Practicar con otro acento»:** solo de sesión, sin escribir en el almacén.
- **Ilustraciones:** `data/cinema/img/{airport-a1,hotel-a2,pharmacy-a2}.svg`, generadas con un script y validadas con minidom.
- **Pruebas** (datos simulados; sin E2E completo):
  - unitarias 101/101 y base de datos 18/18;
  - `cinema.spec.js` 18/18: las 5 fases de cada escena nueva con voces diferenciadas y orden del diálogo, más el selector de acento sin cambios en el progreso.
- **Restaurant A1:** sin cambios de contenido; sigue en `draft` hasta la comprobación de escucha del autor.

## 14. Decisiones del autor sobre airport-a1, hotel-a2 y pharmacy-a2 (2026-11-24)

| Escena | Cambio aplicado |
|---|---|
| airport-a1 | Traducciones principales «facturar» y «embarque» (tarjeta de embarque). «documentar», «pase de abordar» y «abordaje» pasan a notas de variantes regionales. Se mantienen el anuncio de embarque, la puerta B12 y la hora. |
| hotel-a2 | c11 «I can't sleep when it's noisy» (evaluada, `cant-sleep-noisy`) sustituye a «I'm a light sleeper», reservada para B1. «Lovely» (c3) como expresión complementaria. |
| pharmacy-a2 | La antigua c10 se divide en c10 y c11; las siguientes se renumeran (c12–c17) sin cambiar los tiempos. Se mantiene el precio. «throat lozenges» es complementaria y no se evalúa. Sin dosis ni frecuencias. |

- Las revisiones `_docs/reviews/{airport-a1,hotel-a2,pharmacy-a2}.md` muestran estas decisiones como aplicadas; solo queda pendiente la escucha del autor.
- Las cuatro escenas siguen en `draft`. Las E2E usan voces simuladas: no verifican las voces reales del navegador.
- Pruebas unitarias nuevas para cada decisión.

## 15. Módulo de vídeos de YouTube (2026-11-24)

- **Implementado:**
  - `youtube-nocookie` reproducible con el IFrame Player API oficial;
  - carga solo tras el consentimiento de sesión;
  - créditos (título, canal, enlace) y aviso de condiciones;
  - repetición de frases mediante `seekTo`/pausa;
  - subtítulos del reproductor con o sin (`cc_load_policy`);
  - enlace oficial si no se puede insertar, sin modo guion;
  - fragmentos por pregunta en Understand y «Ver la frase en el vídeo» en Repeat;
  - filtros de la lista por tema y acento, solo de sesión;
  - `media.clip` para usar un tramo con `start` y `end`.
- **Validación:** `url` coherente con el vídeo, `channel`, `embeddable.checkedAt`, `transcript` verificada por el autor, `ownCaptions` prohibido con licencia estándar, `cue` obligatoria en las preguntas que no son de idea general.
- **Pruebas:**
  - unitarias 107/107 y base de datos 18/18;
  - `youtube.spec.js` 5/5, con la API `YT` simulada y sin red real a YouTube;
  - `cinema.spec.js` 18/18. Ajuste: la prueba de «proveedor pendiente» usa ahora `vimeo`, porque YouTube ya se reproduce.
- **Piloto B1 en-GB:** candidatos en `_docs/reviews/youtube-pilot-b1.md`. Ningún vídeo incorporado: falta que el autor elija uno y aporte la transcripción.

## 16. Piloto YouTube B1: vídeo elegido y comprobación real (2026-11-24)

- **Vídeo elegido por el autor:** candidato 1, BBC Learning English, «Working with someone new? – 36» (`i5KWMkGsPOk`), con un tramo continuo de 2–3 minutos.
- **Plantilla de transcripción:** `_docs/reviews/youtube-pilot-b1-transcripcion.md`, con el diseño de 5–8 preguntas (idea principal, detalles, intención y expresiones británicas) basadas solo en frases verificadas por el autor.
- **Comprobación real del reproductor:** `_tests/e2e/youtube-live.spec.js`, opcional con `YT_LIVE=1` (necesita red), resultado 1/1. Se comprobaron la carga con consentimiento, el host nocookie, la reproducción real, la pausa al final de una frase y los subtítulos con o sin. Resultados en `reviews/youtube-pilot-b1.md`.
- **Pendiente:**
  - la transcripción del autor;
  - después, redactar la escena en `draft` sin entrada en el índice, y las preguntas con su frase de apoyo para la revisión del autor.

## 17. Piloto YouTube B1: obtener la transcripción con tiempos (2026-11-24)

- **Fuente autorizada:** la transcripción que el creador publica en la descripción del vídeo, con hablantes y sin tiempos. El resto está en la página de English at Work de la BBC.
- **YouTube** no ofrece pistas de subtítulos ni panel de transcripción para este vídeo. **Corrección:** el texto que se ve en el vídeo parece incrustado en la imagen, así que el interruptor de subtítulos no lo oculta.
- **Marcador de tiempos:** `english/_tools/yt-timing.html`, servido solo por `_tests/serve.js` y nunca publicado.
  - Reproductor oficial, con carga por clic y `youtube-nocookie`.
  - Divide el texto pegado sin modificarlo y marca como dudosas las líneas con «…», «err» o «mmm».
  - Espacio = inicio de la intervención actual.
  - Incluye «Repetir», ajustes de ±0,2 s y «Fin del tramo».
  - Copia una tabla Markdown para enviarla.
- **Pruebas:** E2E con API simulada 1/1; comprobación real `YT_LIVE=1` 1/1.
- **Pendiente:** que el autor pegue la tabla con tiempos. Después: organizar las intervenciones, proponer el tramo y redactar la escena en borrador, sin entrada en el índice, con 5–8 preguntas para su aprobación.

## 18. Marcador: marcar solo un tramo (2026-11-24)

- **Funciones nuevas:**
  - «▶ Reproducir / ⏸ Pausa» propios, con la API oficial: el foco no entra en el reproductor y Espacio siempre marca, también con el foco en un botón;
  - «Ir a (m:ss)»;
  - «Empezar aquí» (antes «Actual»): con un tiempo ya marcado, retrocede a 3 s antes de él;
  - «Copiar resultado» copia solo el tramo (de la primera a la última línea con tiempo) y conserva con «?» y «Revisar: sí» las líneas sin tiempo que haya dentro.
- **Tramo propuesto para el piloto:** intervenciones 5–24 (Denise, Anna, Paul y Rachel; sin narrador). Dentro del tramo, las dudosas son 11, 12, 14 y 20; la 17 trae «Rache» en el texto del creador.
- **Pruebas:** E2E del marcador con API simulada 2/2; comprobación real `YT_LIVE=1` 1/1.

## 19. Marcador: tiempos repetidos diagnosticados y marcado seguro (2026-11-24)

- **Diagnóstico** (líneas 3, 4 y 5 con 102.8; la 5 perdió su 32.9):
  - `stamp()` marcaba aunque el vídeo estuviera en pausa, así que varias pulsaciones con el vídeo parado dieron el mismo tiempo;
  - sobrescribía sin aviso los tiempos ya registrados;
  - con tiempos iguales no escribía el fin de la línea anterior;
  - la línea actual se recuperaba del borrador (la 3) y no había un tramo que limitara el marcado.
  - «Empezar aquí» nunca registraba tiempos: queda comprobado por una prueba.
- **Corrección:**
  - Espacio solo marca con el vídeo en marcha, nunca sobrescribe, exige tiempos crecientes y avanza una línea por pulsación;
  - tramo explícito «desde / hasta», con las líneas de fuera atenuadas y sin marcar;
  - botones por línea «Borrar» (solo libera el fin anterior si venía de ese inicio) y «Fin aquí»;
  - «−0,2» / «+0,2» solo mueven el fin anterior si estaba enlazado;
  - panel «Comprobaciones» y «Avisos» al copiar: inicios duplicados, intervalos invertidos, inicio o fin pendiente, orden, saltos de más de 6 s y duraciones de menos de 0,5 s o más de 20 s;
  - «Borrar tiempos del tramo» pide confirmación;
  - «Copiar resultado» copia exactamente las líneas del tramo.
- **Pruebas:**
  - E2E con API simulada: `youtube.spec.js` 8/8 (3 del marcador);
  - comprobación real `YT_LIVE=1` 1/1: en pausa no marca; reproduciendo, dos pulsaciones dieron 0:00.7 y 0:02.6.

## 20. Piloto YouTube B1: verificar solo los fragmentos que usan las preguntas (2026-11-24)

- **Cambio de enfoque** pedido por el autor: no se sincroniza toda la conversación. Solo se cronometran los fragmentos que sustentan respuestas, y el tramo de Watch va del inicio del primero al fin del último.
- **Borrador del piloto:** `english/_tools/pilots/work-new-colleague-b1.json`, local y no publicado. Generado con un script a partir del texto publicado por el creador.
  - Contiene solo 8 citas: líneas 5, 6, 9, 18, 19, 21, 22 y 24. No incluye ninguna de las dudosas.
  - Tiempos vacíos (`null`) y una «pista» estimada por recuento de palabras, solo para buscar.
  - 8 preguntas: idea principal, detalles, intención y expresiones británicas.
  - Repeat, Speak y Remember con 8 expresiones.
- **Pantalla única de revisión:** `english/_tools/pilot-review.html?pilot=work-new-colleague-b1`, con el reproductor oficial (reutiliza `loadYouTubeAPI` y `YT_HOST`). Por fragmento:
  - «Ir cerca», «Marcar inicio» y «Marcar fin» con el tiempo real; nunca sobrescribe y el fin debe ser posterior al inicio;
  - «Escuchar fragmento», que pausa en el fin;
  - ajustes de ±0,2 s, que obligan a verificar de nuevo;
  - «Verificado», que solo se activa tras escuchar el fragmento completo.
  - Cada pregunta muestra su respuesta, el botón de su fragmento y una nota del autor.
  - Comprobaciones de tiempos que faltan, intervalos invertidos, orden, duración y fragmentos sin verificar.
  - «Copiar para Claude» exporta solo ids, tiempos, verificación y notas, sin texto de la transcripción.
- **Pruebas:**
  - unitarias 108/108; el borrador es una escena válida en cuanto tenga tiempos;
  - `youtube.spec.js` 9/9 con API simulada;
  - comprobación real `YT_LIVE=1` de la pantalla, 1/1.
- **Pendiente:** el autor marca y verifica los 8 fragmentos y aprueba o corrige las preguntas. Después: escena en `data/`, sin índice ni «revisada» hasta su aprobación.

## 21. Primera escena audiovisual B1 en borrador (2026-11-24)

- **Datos del autor:** los 8 fragmentos con tiempos (tramo 37,7–161,7 s), guardados en `_tools/pilots/work-new-colleague-b1.verified.json` (solo ids y tiempos).
- **Escena:** `_tools/pilots/work-new-colleague-b1.scene.json`, generada con un script.
  - Tiempos exactos, `media.clip` igual al tramo y `transcript.source: "author-verified"`.
  - `review.status: "draft"`; fuera de `data/` y del índice público.
- **Solo contenido verificado:**
  - u1 se apoya en c18, c19 y c21;
  - u3, u4 y u5 no presuponen a quién se refieren «she» o «you two»;
  - los papeles y el objetivo se redactan solo con los fragmentos.
- **Vista previa local:** `EFL_PREVIEW_PILOTS=work-new-colleague-b1 PORT=8766 node _tests/serve.js` añade la entrada al índice solo en memoria y sirve la escena desde `_tools`.
- **Revisión:** `_docs/reviews/work-new-colleague-b1.md`, con la tabla de pregunta, respuesta, justificación y fragmento.
- **Pruebas:**
  - unitarias 109/109 y base de datos 18/18;
  - E2E `youtube.spec.js` y `cinema.spec.js` 28/28 con API simulada, incluido el recorrido de las cinco fases del piloto.
- **Pendiente:** aprobación del autor. Después, la escena pasa a `data/` y al índice.

## 22. English Assessment Center: piloto (2026-11-24)

- **Diseño completo:** `_docs/ASSESSMENT_CENTER.md`.
- **Catálogo externo verificado:** 7 pruebas gratuitas oficiales de Cambridge English, British Council y EF SET.
- **Diagnóstico adaptativo A1–C1:** 40 ítems originales.
- **Examen propio A1:** 6 partes con 2 formas equivalentes.
- **Panel:** nivel estimado, competencias por fuente, evolución, recomendaciones y resultados externos declarados.
- **Datos:** solo en `state.assessments`, sin migración; el progreso de lecciones no cambia. `mergeAssessment` une `history`.
- **Accesibilidad:** contraste del `caption` de `.efl-table` corregido.
- **Pruebas:**
  - unitarias 118/118 y base de datos 18/18;
  - E2E `assessment.spec.js` (5), con `lessons`, `audit`, `no-null-text`, `site` y `practice-time`: 39/39.
- **Pendiente:** aprobación del autor antes de ampliar a A2–C1.

## 23. Assessment Center: validación pedagógica (2026-11-24)

- **Revisión:** `_docs/reviews/assessment-center-a1.md`.
  - Las 40 preguntas del diagnóstico, con nivel, competencia, respuesta, descriptor y observación.
  - El examen A1 completo, con las dos versiones de cada parte.
  - Las observaciones del examen.
  - Los datos de acceso de los exámenes externos.
- **Correcciones:**
  - **Diagnóstico:** a2a-v ambigua, b1b-g demasiado fácil y tres distractores (b2a-g ambiguo; b2b-v y c1b-v triviales).
  - **Examen A1:**
    - distractor «the a» → «some»;
    - instrucciones de Listening (no hay límite de reproducciones);
    - instrucciones de Writing alineadas con las comprobaciones (25–50).
- **En pantalla:** «Qué significa este resultado» en el diagnóstico, en el examen y en el panel. Indica qué se evaluó, qué no, el nivel estimado, las limitaciones (4 preguntas por nivel no demuestran el dominio de un nivel; azar ≈ 1 de cada 9; sin validación psicométrica) y qué practicar.
- **Catálogo:** campos explícitos `registration`, `certificate` y `restrictions`, validados para que el coste del certificado sea coherente con el tipo de resultado.
- **Accesibilidad:** contraste del `summary` corregido.
- **Propuesta A2–C1:** `_docs/ASSESSMENT_CENTER_ROADMAP.md`. No implementada.
- **Pruebas:**
  - unitarias 120/120 y base de datos 18/18;
  - `assessment.spec.js` 5/5.

## 24. Assessment Center: aprobación provisional y propuesta A2 (2026-11-25)

- **Aprobación provisional del autor:**
  - las 40 preguntas del diagnóstico y el examen A1, con sus correcciones;
  - umbrales experimentales que se mantienen: 3/4, 60 % y 2,5/4;
  - todo resultado se presenta como orientativo, no como certificación ni acreditación de un nivel MCER;
  - registrada en `_docs/reviews/assessment-center-a1.md`, sección 0.
- **«She live»:** ga3 y gb3 tienen `nearMiss` («live» y «play» sin -s) y `explanation` con la regla de la tercera persona. La calificación no cambia.
- **Observaciones conservadas:** C1 Listening (ironía con TTS), «a pinch of salt» y la lectura B1. Se revisarán antes de B1 y C1.
- **Propuesta A2:** `_docs/ASSESSMENT_CENTER_A2.md`, sin implementar. Esperando la prueba personal del autor en :8766.
- **Pruebas:**
  - unitarias 121/121 y base de datos 18/18;
  - `assessment.spec.js` 6/6.

## 25. Assessment Center: diseño A2 aprobado provisionalmente (2026-11-25)

- **Aprobado por el autor:** el commit `4fd0e7a`, con las correcciones del examen A1, y el diseño pedagógico de A2 (`_docs/ASSESSMENT_CENTER_A2.md`, sección «Decisiones del autor»).
- **Decisiones sobre A2:**
  - **Listening:** 4 audios en-US y 2 en-GB (Emma), con voces diferenciadas. No se garantiza una pronunciación británica del navegador.
  - **Vocabulario:** las variantes GB y US correctas se aceptan las dos.
  - **Writing:** 50–80 palabras recomendadas; se aceptan hasta 90 sin penalización, explicado en las instrucciones y en las comprobaciones.
  - **Evaluación:** umbrales experimentales y orientativos; formas A y B; seis partes; preguntas originales con retroalimentación.
- **Siguiente etapa:**
  - el autor prueba el diagnóstico y el A1 en :8766;
  - después, el borrador de A2, visible solo en desarrollo local.
  - B1, B2 y C1 no se implementan todavía.

## 26. Estado al pausar el desarrollo y siguientes pasos (2026-11-25)

El desarrollo queda **en pausa** por decisión del autor.
- Todo está en commits locales de `feat/efl-cinema-english`, **sin push**.
- `main` no tiene cambios. Los PR #12 y #13 siguen en borrador, sin fusionar.
- No se publicó GitHub Pages ni se modificó Supabase real.

### Estado por módulo

| Módulo | Estado |
|---|---|
| Etapa 1 (cuentas y sincronización) | Aceptada funcionalmente (sección 2). Sigue vigente el riesgo v2/v3 con la cuenta real (sección 4). |
| «Repetir actividad» (progreso v3) | Implementado en `feat/efl-activity-repeat` (sección 3), base de esta rama. Sin push. |
| Cinema English | 4 escenas en `data/cinema/scenes/` (restaurant-a1, airport-a1, hotel-a2 y pharmacy-a2), todas con `review.status = draft`. Pendientes de la escucha del autor (secciones 11–14). |
| Módulo de YouTube | API IFrame oficial, `youtube-nocookie`, carga solo con consentimiento (sección 15). |
| Piloto audiovisual B1 (BBC, «Working with someone new? – 36») | Escena en borrador **solo en `_tools/pilots/`**: fuera de `data/` y del índice público, sin marcar como revisada. Vista previa local con `EFL_PREVIEW_PILOTS=work-new-colleague-b1`. La transcripción de la BBC sigue siendo una referencia privada. Pendiente de la aprobación del autor (sección 21). |
| English Assessment Center | **Implementados y aprobados provisionalmente:** el diagnóstico adaptativo A1–C1 (40 ítems) y el examen propio A1 (seis partes, formas A y B, explicación de «she live»). Umbrales experimentales: 3/4, 60 % y 2,5/4. Resultados orientativos, con fuentes automática y autoevaluada separadas. Catálogo externo verificado el 2026-11-24 (secciones 22–24). |
| Examen A2 | **Diseño aprobado provisionalmente, no implementado** (`_docs/ASSESSMENT_CENTER_A2.md`, sección 25). |
| B1, B2 y C1 (exámenes propios) | No implementados. Propuesta en `_docs/ASSESSMENT_CENTER_ROADMAP.md`. |

### Incidencia pendiente: el audio no se oye en el portátil del autor

- **Síntomas:** los audios de Listening (voz del navegador, `speechSynthesis`) no se escuchan en el portátil del autor. YouTube también muestra un error de procesamiento de audio.
- **Causa desconocida:** puede ser Windows (salida o controlador de audio), el navegador o la plataforma. No se ha investigado todavía.
- **Las pruebas no lo detectan:** usan TTS y YouTube simulados, así que no prueban el audio real.
- **Primeras comprobaciones propuestas**, sin código nuevo:
  1. ¿Suena otro audio en Windows, por ejemplo un vídeo de YouTube fuera de la app?
  2. ¿Hay salida de audio por defecto y no está silenciada la pestaña?
  3. Probar en otro navegador (Edge o Chrome).
  4. En la consola del navegador, ver si `speechSynthesis.getVoices()` devuelve voces.
  5. Revisar si hay un error visible en la consola al pulsar «Escuchar».
- **Hasta resolverla:** la prueba personal del Listening del diagnóstico y del A1 puede quedar incompleta. Hay que anotarlo y no darla por validada.

### Siguientes pasos para retomar, en orden y sin repetir investigaciones

1. **Comprobar el estado:** `git status` limpio, `git log -1` y la rama `feat/efl-cinema-english`. No hacer push.
2. **Levantar las vistas previas,** si no están activas:
   - 8766 (desarrollo, datos simulados): `PORT=8766 EFL_PREVIEW_PILOTS=work-new-colleague-b1 node _tests/serve.js`, tras `quarto render` desde la raíz del repositorio;
   - 8765 (validación) en `../lf-validacion`.
3. **Diagnosticar la incidencia de audio** con las comprobaciones de arriba, junto con el autor.
4. **Prueba funcional del autor** del diagnóstico y del examen A1 en `http://127.0.0.1:8766/latent-frontiers/english/?view=assess`. Pasos en la sección 24 y en el informe de esa sesión: acertar y fallar, forma B al repetir, «live» en ga3 y borrar los datos del sitio para empezar de cero.
5. **Solo después de esa prueba:** el borrador de A2 visible solo en local, siguiendo los pasos 1–5 de `_docs/ASSESSMENT_CENTER_A2.md`:
   - `mkexam-a2.py` y `exams/a2.json` en `draft`;
   - una variable de vista previa local;
   - la revisión `_docs/reviews/assessment-center-a2.md`;
   - pruebas relacionadas.
6. **Pendientes del autor, sin orden fijo:**
   - la escucha de las 4 escenas de Cinema;
   - la aprobación del piloto B1 de YouTube;
   - la planificación de la primera escena B1 en-GB de Cinema;
   - un piloto con estudiantes para revisar los umbrales.
7. **No hacer:**
   - B1, B2 ni C1 del Assessment Center;
   - publicar escenas en borrador o el piloto B1;
   - push, PR, Pages o Supabase real;
   - baterías extensas de pruebas sin necesidad.

### Referencias rápidas

- **Diseño y revisión:**
  - `_docs/ASSESSMENT_CENTER.md`;
  - `_docs/reviews/assessment-center-a1.md`, con la aprobación en su sección 0;
  - `_docs/ASSESSMENT_CENTER_A2.md`;
  - `_docs/ASSESSMENT_CENTER_ROADMAP.md`.
- **Generadores de datos:** los scripts `mkdiag.py`, `mkexam-a1.py`, `mkexternal.py` y `mkacreview.py` estaban en el directorio temporal de la sesión, que puede borrarse. La fuente de verdad son los JSON de `data/assessment/`.
- **Últimas pruebas** (2026-11-25):
  - unitarias 121/121 y base de datos 18/18;
  - `assessment.spec.js` 6/6;
  - validación de contenido OK.
