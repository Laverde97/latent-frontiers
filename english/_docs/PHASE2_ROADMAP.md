# Fase 2 — Arquitectura y plan por etapas

Principio: cada etapa entrega funciones reales y probadas. Se reutiliza el motor existente (lecciones JSON validadas, componentes de audio, ejercicios, rúbricas, diálogos, SRS, evidencias por fuente y recomendador por reglas).

| Etapa | Contenido | Estado |
|---|---|---|
| 1 | Perfiles locales, cuentas opcionales (Supabase Auth + PostgreSQL + RLS), migración voluntaria, sincronización | **Implementada** (pendiente de activar en un proyecto real) |
| 2 | Cinema English | **En desarrollo** (`feat/efl-cinema-english`, local): motor, reproductor, varias voces, selector de acento de práctica y 4 escenas en modo guion: restaurant-a1 (revisión pedagógica completa; falta la comprobación de escucha del autor), airport-a1, hotel-a2 y pharmacy-a2 (borradores con revisión asistida). Vídeo real: producción propia aprobada, pendiente de grabación |
| 3 | Professional English + biblioteca de vocabulario | Diseñada |
| 4 | Speaking interactivo ampliado, adaptación y tutor IA opcional | Diseñada |
| 5 | Ampliación de contenidos por lotes revisados | Proceso definido |

## Etapa 2 — Cinema English: *Learn English Through Real Conversations*

**Flujo**: Watch → Understand → Repeat → Speak → Remember.

**Datos** `data/cinema/scenes/<id>.json`:
```
id, title, level, goal{en,es}, minutes, topic, register (formal|informal),
media: { provider: "self"|"youtube-nocookie"|"vimeo", src|videoId, license: {type, holder, url, verifiedAt}, allowsSegments: bool, captions: "captions/<id>.vtt" },
cues[]: { start, end, speaker, text, es },        ← diálogo propio o autorizado
vocab[], expressions[]: { text, meaning{en,es}, register, note },
understand: exercises[] (comprensión + contexto + intención),
repeat: cue ids para escuchar y repetir/shadowing,
speak: challenge + rubric (reutiliza speakingChallenge),
remember: ids de vocab/expresiones → SRS,
review: { status, reviewer, date }
```

- **Reproductor por proveedor**:
  - `self` usa `<video>` + WebVTT, con segmentos exactos y velocidad.
  - YouTube/Vimeo usan sus *iframes* oficiales y APIs públicas (`seekTo`, `playbackRate`) solo si la licencia lo permite (`allowsSegments`).
  - Si no se permite, se reproduce la escena completa y la práctica por frases usa el TTS del diálogo, indicándolo.
- **Licencias**: no se descargan ni recortan películas comerciales. El validador exige `license` completa y bloquea `provider` no permitidos.
- **Primer lote**: 6 escenas originales A1–A2 (aeropuerto, restaurante, hotel, universidad, farmacia, entrevista breve). Se producen como guion propio + audio/vídeo propios; hasta tenerlos, la escena funciona en «modo guion» (TTS + ilustración) y se declara así.
- **Seguimiento**: evidencias `listening` (auto) y `speaking` (self/asr) con `lessonId = cinema:<id>`; las expresiones pasan al SRS.

### Progresión de acentos A1–C1 (decisión del autor, 2026-11-24)

| Nivel | Acento principal | Velocidad y habla |
|---|---|---|
| **A1** | Inglés estadounidense claro (en-US) | Adaptada a principiantes: frases cortas y voz sintética a 0.8× sugerida. |
| **A2** | en-US con introducción gradual al británico | Uno o dos personajes en-GB por escena y diferencias de vocabulario explicadas (check/bill, apartment/flat). |
| **B1** | **Inglés británico estándar** (Standard Southern British English, en-GB) como prioridad | Diálogos naturales; velocidad progresivamente más auténtica (1.0× por defecto). |
| **B2** | en-GB estándar combinado con variedades regionales del Reino Unido | Por ejemplo, norte de Inglaterra, Escocia o Gales, siempre con grabaciones reales: la síntesis del navegador no las ofrece de forma fiable. |
| **C1** | Acentos británicos e internacionales | Lenguaje espontáneo, expresiones idiomáticas, solapamientos y conversaciones complejas. |

- **Declaración:** cada escena declara su acento principal (`accent`), y cada personaje el suyo (`voice.accent`).
- **Reservado para B1** (decisión del autor, 2026-11-24): «I'm a light sleeper», retirada de hotel-a2 y sustituida por «I can't sleep when it's noisy».
- **Escenas A1 actuales:** no se modifican; ya declaran en-US por personaje. El acento de escena se añadirá con las próximas escenas.
- **Síntesis de voz:** a partir de B1, el reparto prioriza voces en-GB cuando el navegador las tiene. La interfaz nunca afirma que la pronunciación esté garantizada, porque depende de las voces instaladas.
- **Velocidad:** la dificultad viene del habla natural (contracciones, enlaces entre palabras, ritmo), no de acelerar una voz. El ajuste de velocidad sirve para bajar el ritmo y no se usa como sustituto de la autenticidad.
- **Voces diferenciadas por personaje** en todos los niveles.
- **Grabaciones reales:** con hablantes del acento correspondiente.
- **Listening específico:**
  - reconocer contracciones (*I'm*, *wouldn't*, *gonna*);
  - enlaces entre palabras (*want to* → /ˈwɒnə/, *a cup of* → /əˈkʌpəv/);
  - formas débiles y pronunciación natural;
  - diferencias de vocabulario británico y estadounidense.
- **Práctica con otro acento:** el estudiante puede elegir otro acento disponible para practicar una escena. Solo cambia las voces de su sesión: el progreso y la evaluación oficial no cambian.
- **Plan de implementación** (con las próximas escenas, sin reabrir lo aprobado):
  1. campo `accent` de escena en el esquema y el índice;
  2. preferencia de voces en-GB desde B1 en `castVoices`;
  3. selector «Practicar con otro acento», solo de sesión;
  4. tipo de ejercicio de listening para contracciones y enlaces, con pruebas;
  5. las escenas airport-a1 y pharmacy-a2 en en-US (pharmacy-a2 con un personaje en-GB), y hotel-a2 con una recepcionista en-GB como introducción al británico.


## Etapa 3 — English for Every Career + biblioteca de vocabulario

**Motor por datos** (añadir un sector = añadir carpetas, sin código):
```
data/careers/index.json                      ← sectores, especialidades, estado
data/careers/<sector>/<specialty>/
  terms.json         lema, pos, IPA, definición clara, traducción contextual, colocaciones, ejemplo real, nivel, tags
  expressions.json   frases completas por función comunicativa (explicar un proceso, dar malas noticias…)
  competencies.json  can-do profesionales por nivel (p. ej. "B1: explicar un tratamiento al paciente")
  dialogues/*.json   diálogos situacionales (reutiliza el formato ramificado)
  units/*.json       unidades con los mismos pasos que una lección (listening, speaking, reading, writing, retrieval)
  review.json        revisor especialista, fecha, alcance
```

- **Separación**: términos ≠ expresiones ≠ competencias; las unidades se construyen alrededor de competencias, no de listas.
- **Revisión obligatoria**: `review.status` ∈ `draft | linguist-reviewed | specialist-reviewed`. La interfaz muestra «borrador» y no presenta como validado nada sin revisión de especialista.
- **Primeros módulos completos** (propuesta): Medicine & Healthcare (consulta clínica A2–B1), Data Science (describir un modelo e interpretar resultados B1), Software Engineering (stand-up y revisión de código B1).
- **Biblioteca general** `data/vocab/<area>/*.json` con el formato actual ampliado: `senses[]`, `tags[]`, `related[]`, `audio?`.
  - Lotes de 50–100 entradas revisadas, con validador de duplicados e IPA presente.
  - Interfaz: búsqueda, filtros por nivel y tema, **favoritos** y «mi selección» (en el estado del estudiante, sincronizable).
  - Sin entradas vacías para inflar cobertura.

## Etapa 4 — Speaking interactivo y adaptación

- **Modalidades etiquetadas siempre**: `scripted` (guionizado) · `asr` (reconocimiento) · `self` (autoevaluación) · `ai` (generativo).
- **Nuevas actividades** (reutilizan grabador, rúbrica y diálogos):
  - role-play con objetivos;
  - descripción de imágenes propias o con licencia;
  - presentaciones profesionales cronometradas;
  - entrevistas con preguntas de seguimiento;
  - debates B2–C1;
  - contrastes de pronunciación;
  - ritmo y entonación con shadowing por frases.
- **Tutor IA opcional**:
  - Función serverless (p. ej. Supabase Edge Function) con la clave del proveedor como secreto del servidor.
  - Solo usuarios con cuenta y consentimiento.
  - Límite diario por usuario y tope de gasto global.
  - Registro mínimo y etiqueta «IA» en la interfaz y en la evidencia.
  - Nunca se simula con respuestas predefinidas; lo esencial sigue siendo gratuito sin IA.
- **Recomendador por evidencia**:
  - Amplía R1–R7 con: errores recurrentes por etiqueta (p. ej. `/θ/`, orden de preguntas), dificultad auditiva vs. oral (fuentes separadas), vocabulario vencido, objetivos profesionales elegidos y tiempo disponible.
  - El dominio exige umbrales por habilidad y evidencia reciente, no solo ejercicios terminados.
  - Ruta general + rutas especializadas complementarias.

## Etapa 5 — Ampliación de contenidos

El proceso por lote es:

1. Autoría (plantilla JSON).
2. `npm run validate`.
3. Revisión lingüística.
4. Revisión de especialista (si es contenido profesional).
5. Marcar `available`.

El orden de lotes:

1. Semanas 2–4 (A1).
2. Escenas Cinema A1–A2.
3. Primer sector profesional.
4. Semanas 5–8.
5. Etc.

Ningún lote se publica como validado sin las revisiones correspondientes.
