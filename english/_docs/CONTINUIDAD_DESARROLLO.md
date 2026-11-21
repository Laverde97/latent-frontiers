# Continuidad del desarrollo — English Fluency Lab

Última actualización: 2026-11-21. Este archivo resume el estado del proyecto para retomar el trabajo sin reconstruir el contexto.

## 1. Estado de ramas, PR y publicación

| Elemento | Estado | Commit |
|---|---|---|
| `main` | Sin cambios del laboratorio | `a4ad8c3` |
| PR #12 `feat/english-fluency-lab` → `main` | **Borrador**, abierto, sin fusionar | `42bc304` |
| PR #13 `feat/efl-phase2-accounts` → `feat/english-fluency-lab` | **Borrador**, abierto, sin fusionar | `47015b5` |
| `feat/efl-activity-repeat` (desde `47015b5`) | **Solo local, sin push** | `81144ef` + commit de este archivo |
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

### Separar las vistas previas de desarrollo y de validación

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

## 6. Primeros pasos para la próxima sesión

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
