# Cómo crear contenido

Todo el contenido está en `english/data/`. Después de cualquier cambio ejecuta `cd english && npm run validate`.

## Añadir una lección

1. Crea `data/lessons/wNN-lK.json` (copia una lección de la Semana 1 como plantilla).
2. Campos obligatorios: `id`, `kind` (`core` | `review`), `title`, `level`, `week`, `minutes`, `objectives[]` ({en, es}), `prerequisites[]`, `prerequisitesText`, `vocabIds[]`, `completion.reviewThreshold`, `review` {status, author, date}, `feedback`, `steps[]`.
3. `steps` debe incluir, en este orden recomendado: `vocab`, `listening`, `grammar`, `pronunciation`, `speaking`, `interaction`, `reading`, `writing`, `retrieval`. Las sesiones integradoras (`kind: review`) requieren `listening`, `speaking`, `interaction`, `reading`, `writing`.
4. En `data/curriculum.json` cambia el `status` de esa lección a `"available"`.
5. `npm run validate`, `npm run test:unit`, `quarto render` y `npm run test:e2e` (el E2E resuelve todas las lecciones disponibles de la Semana 1; añade las nuevas a `lessons.spec.js`).

## Tipos de paso

| Tipo | Campos | Se guarda como |
|---|---|---|
| `vocab` | `items[]` (ids de vocabulario), `exercises[]` | auto (sin habilidad) |
| `listening` | `lines[]` {speaker, text, es}, `exercises[]` | auto · listening |
| `grammar` | `explanation` {en, es}, `table` {head, rows}, `examples[]`, `watchOut`, `exercises[]` | auto (sin habilidad) |
| `pronunciation` | `focus`, `tip` {en, es}, `repeat[]`, `exercises[]` (pares mínimos) | auto · listening (percepción) |
| `speaking` | `repeat[]` {text, ipa?, es}, `challenge` {prompt, promptEs, seconds:[min,max], prepare[], model}, `rubric[]` | self · speaking (+ asr si se usa) |
| `interaction` | `dialogue` (id), `difficulty` (`guided`/`challenge`), `followUp` | auto · listening (adecuación de la respuesta) |
| `reading` | `text` (párrafos separados por línea en blanco), `glossary`, `exercises[]` | auto · reading |
| `writing` | `prompt`, `promptEs`, `checks[]`, `rubric[]`, `model` | self · writing + auto · writing (reglas) |
| `retrieval` | `exercises[]` (≥3; usa `vocab` para alimentar el SRS) | auto |

## Tipos de ejercicio

| Tipo | Campos | Corrección |
|---|---|---|
| `mcq` | `prompt`, `options[]`, `answer` (índice), `audio?`, `explanation?` | opciones barajadas de forma determinista |
| `gap` | `prompt`, `accept[]` | normaliza mayúsculas, acentos, puntuación y contracciones |
| `dictation` | `audio`, `accept[]` | igual que `gap` |
| `minimalPair` | `pair[2]`, `say`, `ipa` | un solo intento |
| `order` | `words[]`, `accept[]` | las palabras deben formar `accept[0]` |

Campo opcional `vocab`: id de vocabulario cuyo repaso espaciado se actualiza con el resultado.

## Reglas de escritura (`checks`)

`minWords {n}`, `maxWords {n}`, `includesAny {patterns}`, `excludes {patterns}` (errores típicos de transferencia como «I have 25 years»), `capitalized {words}`, `sentenceCase`, `endsWithPunctuation`, `capitalI`. Cada una lleva `label` {en, es} y opcionalmente `hint`. El validador exige que la respuesta `model` cumpla todas las reglas.

## Vocabulario

`data/vocab/*.json` → `items[]` con `id`, `word`, `ipa` (entre barras, General American, transcripción amplia), `pos`, `es`, `example`, `collocations[]`, `trap` {en, es} (errores frecuentes de hispanohablantes) y `accept[]` opcional. Verifica la IPA con un diccionario de referencia (Cambridge, Oxford Learner's o Merriam-Webster).

## Diálogos

`data/dialogues/<id>.json`: `start`, `nodes` {id: {say, es, options[] | end:true}}. Cada opción tiene `text`, `next` y `fit` (`good` | `ok` | `off`); las opciones que no son `good` necesitan `feedback`. El validador comprueba que no haya nodos sin salida ni referencias rotas, que haya un final alcanzable y que cada nodo tenga una respuesta adecuada. Registra el id en `curriculum.json → dialogues`. Usa `[corchetes]` para lo que el estudiante completa con su información.

## Audio

Esta entrega usa la síntesis de voz del navegador (`speechSynthesis`), así que cualquier texto del JSON se puede escuchar. Para incorporar grabaciones reales:

1. Usa solo audio original o con licencia que permita su uso, alojado en el repositorio (`english/data/audio/…`). No enlaces audio externo.
2. Formato recomendado: AAC `.m4a` o Opus `.webm`, mono, 64–96 kbps, normalizado.
3. Añade `audioSrc` a la línea o ejercicio y amplía `SegmentPlayer`/`listenButtons` para preferir `<audio>` cuando exista (mantén TTS como alternativa).
4. Documenta la variedad (en-US, en-GB…) solo si está verificada; nunca atribuyas un acento a una voz sintética.

## Escenas de Cinema English

`data/cinema/scenes/<id>.json` (el id en kebab-case, igual que el nombre del archivo) y una entrada en `data/cinema/index.json` con `status: "available"`. Las escenas sin archivo van como `planned`. El validador (`npm run validate`) comprueba ambas cosas.

| Campo | Contenido |
|---|---|
| `id`, `title`, `level` (A1–C1), `topic`, `minutes`, `register` | `formal` · `informal` · `neutral` |
| `goal` | `{en, es}` |
| `media` | ver «Medios y licencias» |
| `cues[]` | `{id, start, end, speaker, text, es}`, en segundos, ordenadas y sin solaparse. Son a la vez guion, subtítulos (WebVTT) y transcripción |
| `expressions[]` | `{id, text, cue?, register, meaning{en,es}, note?{en,es}, example?, accept?[]}`. Si lleva `cue`, el `text` tiene que aparecer en esa frase |
| `understand` | `{intro?, exercises[]}`: idea general, detalle, intención y contexto (`kind`), con los tipos de ejercicio de las lecciones; `cue` opcional |
| `repeat` | `{intro?, cues[]}`: ids de frases para escuchar y repetir |
| `speak` | `{challenge{prompt, promptEs, seconds[min,max], prepare[], model}, rubric[≥3]}` |
| `remember` | `{intro?, items[]` (ids de expresiones → SRS), `exercises[≥2]}`. Cada ejercicio puede llevar `expr` |
| `review` | `{status: draft | reviewed, reviewer, date}`. `reviewed` exige revisor y fecha; mientras sea `draft`, la interfaz lo indica |

### Personajes y voces

`characters[]` es obligatorio cuando hay dos hablantes o más, y cada `cue.speaker` debe ser uno de ellos:

```json
{ "name": "Waiter", "role": { "en": "…", "es": "…" },
  "voice": { "gender": "male | female | any", "age": "adult | child", "accent": "en-US | en-GB | en-AU | en-CA | en-IE | en-IN | en-NZ | en-ZA", "pitch": 1.0 } }
```

- `voice` es una **preferencia**, no una garantía: el navegador decide qué voces hay. Usa `child` solo cuando el diálogo lo justifique; se reproducirá con una voz adulta con tono más agudo, y así se indica.
- **Voces pregrabadas:** el personaje declara `recorded: { license: {type, holder, url https, verifiedAt} }` y cada frase grabada lleva `cue.audio` (ruta relativa, por ejemplo `cinema/audio/<escena>/<cue>.webm`). El validador exige la licencia y que exista el archivo. Las frases sin `audio` usan la voz sintética del personaje. Solo se admiten grabaciones propias o con permiso de uso verificado; los acentos se declaran por personaje (`accent`).
- Las revisiones pedagógicas se documentan en `_docs/reviews/<id>.md`.

- **Respuestas casi correctas con explicación** (`nearMiss`, solo en `gap` y `dictation`): `"nearMiss": [{ "answers": ["no thats all thank you"], "feedback": { "en": "…", "es": "…" } }]`.
  - La respuesta sigue siendo **incorrecta** (cuenta como intento), pero el estudiante ve la explicación específica.
  - Se usa para errores previsibles, como el apóstrofo omitido; no sirve para ampliar lo aceptado.
  - El validador exige `feedback.en` y rechaza que una respuesta de `nearMiss` coincida con `accept`.
  - La normalización global de respuestas no se cambia por un caso concreto.

### Medios y licencias

- **Modo guion** (`provider: "script"`): no hay vídeo. La escena se reproduce con TTS frase a frase, con `illustration` (SVG dentro de `data/`) e `illustrationAlt {en, es}`. Es el modo de todas las escenas actuales.
- **Vídeo propio o con licencia** (`provider: "self"`): `src` relativo dentro de `data/` (por ejemplo `cinema/media/<id>.webm`), `captions` opcional (`.vtt`; si falta, se generan desde `cues`), `poster` opcional, `allowsSegments` (true/false) y `license {type, holder, url (https), verifiedAt (AAAA-MM-DD)}`.
- `youtube-nocookie` / `vimeo` con `videoId` están reservados: se validan, pero esta versión no los reproduce (la escena cae en modo guion y lo indica).

Pasos para incorporar un vídeo real **con derechos de uso verificados**:

1. Comprueba la licencia (autoría propia o una licencia que permita alojarlo, mostrarlo y, si `allowsSegments`, reproducir fragmentos). Guarda el enlace y la fecha de verificación.
2. Exporta un vídeo corto (1–3 min) en WebM (VP9 + Opus) o MP4 (H.264 + AAC), con un peso razonable (idealmente menos de 15 MB).
3. Ajusta los tiempos de `cues` al vídeo (o añade un `.vtt` en `captions`) y revisa la sincronía.
4. Cambia `media` a `self` y ejecuta `npm run validate` y `cinema.spec.js`.

**Nunca** se descargan, recortan ni redistribuyen fragmentos de películas o series sin autorización. Mientras no haya un vídeo autorizado, la escena sigue en modo guion: es una versión completa de la experiencia, no un error.
