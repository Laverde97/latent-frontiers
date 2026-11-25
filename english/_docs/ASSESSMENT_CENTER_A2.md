# English Assessment Center: propuesta concreta del examen A2

**Estado:** diseño pedagógico **aprobado provisionalmente por el autor (2026-11-25)**. **No implementado.** El borrador de A2, visible solo en desarrollo local, se preparará después de que el autor pruebe personalmente el diagnóstico y el examen A1 en :8766. B1, B2 y C1 no se implementan todavía.

## Base

- **Arquitectura:** la misma que A1, sin cambios de código:
  - `validateExam`, `pickForms` (formas A y B alternadas por intento) y `scoreExam`;
  - fuentes separadas: automática para las partes objetivas, y en Writing comprobaciones de forma (automáticas) más rúbrica (autoevaluación);
  - `nearMiss` y `explanation` para los errores típicos, como en «she live».
- **Umbrales:** los mismos que A1 y también experimentales: 60 % en cada parte objetiva y 2,5/4 de media autoevaluada. Resultado «A2 alcanzado (orientativo)».
- **Contenido:** original. Audio sintético declarado como tal.
- **Tiempo orientativo:** 35–40 min.

## Introducción gradual al inglés británico

- **Listening:** de 6 mensajes por forma, **4 en en-US y 2 en en-GB.**
- **Personaje en-GB recurrente:** Emma, una compañera de piso de Londres. La pregunta indica «acento británico».
- **Voz:** `voiceForAccent('en-GB')`. Si el navegador no tiene voz británica, se usa otra y se avisa; no se presenta como pronunciación garantizada.
- **Vocabulary:** 1 ítem por forma con un par británico y estadounidense explicado (*flat/apartment*, *queue/line*). Ambas variantes se presentan como correctas, cada una en su contexto.
- El nivel B1 ya será **en-GB prioritario** (roadmap).

## Especificación por parte (por cada forma, A y B)

| Parte | Ítems | Contenido y descriptor A2 (paráfrasis) | Fuente |
|---|---|---|---|
| Reading | 2 textos de 80–120 palabras (correo personal; anuncio u horario) y 6 MCQ | Encontrar información concreta y previsible en textos cotidianos breves: detalle, hora o precio, intención simple | automática |
| Listening | 6 mensajes de 20–40 s (4 en-US y 2 en-GB) y 6 MCQ | Captar lo esencial de mensajes claros y sencillos: anuncios, indicaciones, compras | automática |
| Grammar | 6: 4 MCQ y 2 huecos con `nearMiss` | Pasado simple regular e irregular, comparativos, *going to*, *have to* y contables/incontables (*some/any*, *much/many*) | automática |
| Vocabulary | 6 MCQ o huecos | Viajes, compras, salud y tiempo libre; 1 par GB/US | automática |
| Writing | Correo o mensaje de 50–80 palabras | Narrar algo pasado y proponer un plan, con conectores básicos (*and, but, because, then*) | comprobaciones automáticas y rúbrica autoevaluada |
| Speaking | 45–90 s, con preparación | Describir una experiencia pasada y decir qué te gustó | rúbrica autoevaluada; grabación local, sin reconocimiento de voz |

- **Formas equivalentes:** mismas estructuras y misma dificultad en A y B, con distinto tema; por ejemplo, el pasado de *go* en A y el de *buy* en B.
- **Comprobaciones de Writing:**
  - mínimo 50 y máximo 90 palabras (las instrucciones lo dirán, como en A1);
  - I mayúscula;
  - frases con mayúscula;
  - palabras de la tarea;
  - **al menos un conector** y **al menos un pasado** (`includesAny` con una lista de formas frecuentes: *went, was, were, visited, -ed…*). Solo comprueba la forma, no la corrección.
- **Rúbricas, de 1 a 4:**
  - Writing: tarea, organización y conectores, vocabulario, pasado y frases.
  - Speaking: tarea, fluidez, vocabulario e inteligibilidad. El acento no se penaliza.

## Ítems de muestra (borrador para valorar el estilo)

**Reading** (forma A, correo):
> *Hi Ana, I'm back from Edinburgh! The weather was cold, but the city was beautiful. On Saturday we visited the castle and on Sunday we took a bus tour. The hotel was small and quite expensive, but the breakfast was great. Next month I'm going to visit my cousin in Dublin. Do you want to come? Love, Kate*

1. *What was the weather like in Edinburgh?* — **Cold** / Hot / Rainy
2. *What did Kate do on Sunday?* — **She took a bus tour** / She visited the castle / She went to Dublin
3. *Why is Kate writing?* — **To tell Ana about her trip and invite her** / To book a hotel / To ask for directions

**Listening:**
- en-US: *«The train to Boston leaves from platform four at ten forty.»* → *Which platform?* — **4** / 14 / 40
- en-GB (Emma): *«I'm popping to the shop — do we need anything? We're out of milk, aren't we?»* → *What does Emma think they need?* — **Milk** / Bread / Nothing

**Grammar:**
- *Yesterday I ___ (go) to the cinema.* → **went**. `nearMiss` «goed»: *go is irregular: went.*
- *My sister is ___ than me.* → **taller** / more tall / tallest
- *We ___ to wear a uniform at school.* → **have** / must / has
- *There isn't ___ milk in the fridge.* → **any** / some / many

**Vocabulary:**
- *You need a ___ to fly to another country.* → **passport** / ticket office / suitcase key
- *In British English, an apartment is often called a ___.* → **flat** / block / room

**Writing** (forma A):
> Escribe a un amigo sobre tu último fin de semana (qué hiciste, con quién) y proponle un plan para el próximo.

**Speaking** (forma A):
> Habla de un viaje o una salida reciente: adónde fuiste, con quién, qué hiciste y qué te gustó más.

## Pasos de implementación (tras tu prueba en :8766 y tu aprobación)

1. **Generar el examen:**
   - `mkexam-a2.py` produce `data/assessment/exams/a2.json` con las dos formas completas;
   - en `exams/index.json`, A2 pasa a `draft`;
   - validación con `validateExam`; el modelo de escritura debe superar sus comprobaciones.
2. **Vista previa solo local:** con una variable del servidor de pruebas (como `EFL_PREVIEW_PILOTS`), A2 se muestra en :8766 marcado «en revisión». En el sitio normal sigue en «Próximamente».
3. **Revisión:** `_docs/reviews/assessment-center-a2.md`, con la tabla de ítems de las dos formas (nivel, competencia, respuesta, descriptor y observación), como en A1.
4. **Pruebas relacionadas:**
   - unitarias: validador de A2, formas equivalentes y `nearMiss`;
   - E2E: recorrido A2 (forma A y repetición con forma B), escucha en-GB con TTS simulado y axe.
5. **Publicación:** pasa a `available` solo con tu aprobación.

## Decisiones del autor (2026-11-25)

- **Listening:**
  - 4 audios en en-US y 2 en en-GB: introducción gradual al inglés británico en A2. Desde B1, el inglés británico estándar será el acento prioritario.
  - **Voces diferenciadas y lo más naturales posible.** Cada personaje recibe una voz distinta cuando el navegador ofrece varias (`castVoices`, `app/audio/voices.js`); si solo hay una, se diferencian con tono y velocidad.
  - Nunca se afirma que el navegador garantiza una pronunciación británica concreta: la voz es sintética y depende del dispositivo, y se declara así.
- **Personajes y contenidos:**
  - Emma es el personaje británico recurrente.
  - Temas: viajes, compras, salud, tiempo libre y situaciones cotidianas.
  - Dificultad alineada con los descriptores MCER de A2.
  - **Variantes británicas y estadounidenses:** se enseñan las diferencias útiles. Cuando las dos son correctas (p. ej., *flat/apartment* o *holiday/vacation* en un hueco), **ambas se aceptan** (`accept`) y la explicación indica cuál es más británica o más estadounidense. Se penaliza solo cuando la pregunta pide expresamente la variante británica.
- **Writing:**
  - Extensión recomendada: 50–80 palabras. **Se aceptan hasta 90 sin penalización automática** (`maxWords` 90).
  - Instrucción: «50–80 palabras recomendadas; las comprobaciones aceptan hasta 90 sin penalización».
  - Etiqueta de la comprobación: «No más de 90 palabras (recomendado: 50–80)».
  - Comprobaciones automáticas y rúbrica autoevaluada, siempre separadas.
- **Evaluación:**
  - Mismos umbrales experimentales que A1 (60 % y 2,5/4), con resultado orientativo.
  - Formas A y B equivalentes, seis partes, preguntas originales y retroalimentación pedagógica (`nearMiss` y `explanation`) para los errores frecuentes.
- **Próxima etapa:** borrador local de A2 tras la prueba de A1 por el autor (pasos 1–5 de la sección anterior). No se publica ni pasa a `available` sin su aprobación.
