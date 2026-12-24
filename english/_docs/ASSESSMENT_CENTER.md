# English Assessment Center: diseño pedagógico (piloto)

> **Update, 2026-12-23:** A1, A2, B1, B2 and C1 now have forms A and B, as local drafts in `_drafts/data/assessment/exams/`. Exam answers are locked: the second try worth 0.5 described below applies only to earlier attempts. See [COURSE_GUIDE.md](COURSE_GUIDE.md).

**Estado:** piloto local (2026-11-24), **aprobado provisionalmente por el autor el 2026-11-25** (diagnóstico y examen A1). Incluye el catálogo externo verificado, el diagnóstico adaptativo A1–C1 y el examen propio A1. A2, B1, B2 y C1 están preparados en la arquitectura (`exams/index.json`, `planned`), pero no tienen contenido.

Todo resultado es **orientativo**: no es una certificación ni un nivel oficial, y no tiene validación psicométrica. Los umbrales (3/4, 60 % y 2,5/4) son **experimentales** y no acreditan por sí solos el dominio de un nivel MCER.

## Dónde está

| Pieza | Archivo |
|---|---|
| Vista | `?view=assess`, en el bloque «English Assessment Center» (`app/ui/views/assessment-center.js`). El diagnóstico de ubicación y las evaluaciones semanales anteriores no cambian. |
| Lógica pura | `app/core/assessment.js`: motor adaptativo, formas equivalentes, puntuación, fortalezas, recomendaciones y validadores. |
| Datos | `data/assessment/diagnostic-bank.json`, `exams/index.json`, `exams/a1.json` y `external.json`. |
| Pruebas | `_tests/unit/assessment.test.js` y `_tests/e2e/assessment.spec.js`. |

## 1. Exámenes gratuitos externos

- **Datos:** `external.json` contiene 7 pruebas oficiales: Cambridge English (Test your English · General English y Write & Improve), British Council (LearnEnglish level test y EnglishScore) y EF SET (50 min, 4 destrezas y Quick check).
- **Verificación:** cada dato se comprobó en la página oficial el 2026-11-24 (`verifiedAt`). Lo que la página no indica aparece como «no indicado».
- **Validador:** exige `https` en dominios oficiales, el tipo de resultado (`indicative`, `free-certificate` o `paid-certificate`) y textos en español e inglés. EnglishScore figura como **prueba gratuita con certificado de pago**.
- **Uso:**
  - se abre el sitio oficial en una pestaña nueva;
  - no se copia ninguna pregunta ni se envía nada;
  - el estudiante puede **registrar voluntariamente** su resultado, que se guarda como «declarado, no verificado».

## 2. Diagnóstico adaptativo A1–C1

- **Banco:** 40 ítems originales, 4 por bloque (grammar, vocabulary, reading y listening).
  - Cada nivel tiene dos juegos equivalentes (a y b). Cada intento usa otro juego, así que una repetición no repite preguntas.
  - Cada ítem indica el descriptor MCER al que apunta, en paráfrasis breve.
- **Listening:** guiones propios leídos por la voz del navegador. Se usa en-US en A1–A2 y se prefiere en-GB desde B1, si el navegador tiene esa voz; nunca se garantiza la pronunciación.
- **Regla:**
  - empieza en B1;
  - un bloque se supera con 3 de 4 respuestas correctas al primer intento;
  - si se supera, se sube un nivel; si no, se baja;
  - termina en el límite (un nivel superado y el siguiente no) o en los extremos. Son como máximo 3 bloques.
- **Resultado:** el nivel más alto superado, «anterior a A1» o «C1 o superior».
  - **Confianza «media»** solo si el límite es nítido: 4/4 en el nivel y 1 o menos en el siguiente.
  - **Confianza «baja»** en los demás casos. Nunca «alta».
  - Se informa de que no mide la expresión oral ni la escrita.

## 3. Examen propio A1

- **Seis partes:** Reading (2 textos, 6 preguntas), Listening (6 mensajes en en-US), Grammar (6), Vocabulary (6), Writing (mensaje de 25–40 palabras) y Speaking (30–60 s).
- **Dos formas equivalentes (A y B)** por parte, que se alternan en cada intento.
- **Fuentes, siempre separadas:**
  - las partes objetivas son automáticas: 1 al primer intento y 0,5 al segundo;
  - Writing muestra por separado sus comprobaciones automáticas de forma y su rúbrica autoevaluada (4 criterios);
  - Speaking se autoevalúa con su rúbrica (4 criterios).
  - Ninguna pantalla muestra una media que mezcle fuentes.
- **Decisión transparente, «A1 alcanzado (orientativo)»:** cada parte automática con un 60 % o más, y una media autoevaluada de Writing y Speaking de 2,5/4 o más. La regla y las partes por debajo del mínimo se muestran siempre.
- **Validación:** el modelo de escritura de cada forma supera sus propias comprobaciones.

## 4. Retroalimentación y panel

- **Fortalezas:** 80 % o más. **Por reforzar:** menos del 60 %.
- **Recomendaciones:**
  - la siguiente lección no completada del nivel (cada lección practica todas las destrezas);
  - para Listening o Speaking, también escenas de Cinema English del nivel o del anterior.
- **El panel muestra:**
  - nivel estimado, confianza y fecha;
  - tabla por competencia (último y mejor) con su fuente;
  - evolución con todos los intentos (diagnóstico, exámenes y resultados externos declarados);
  - recomendaciones y preparación para el siguiente nivel.

## 5. Datos y privacidad

- **Almacenamiento:** los resultados se guardan solo en `state.assessments` (progreso v3, sin migración), con las claves `center:diag`, `center:exam:<id>` y `center:ext:<id>`. Guardan `first` (oficial), `best`, `attempts` e `history` (máximo 50).
- **Fusión entre dispositivos:** `mergeAssessment` une `history` por `id`.
- **El progreso no cambia:** no se llama a `recordActivity`, así que las lecciones, las evidencias y el nivel por lecciones quedan igual (lo comprueban las pruebas).
- **Speaking:** la grabación es opcional y se queda en el dispositivo. No se usa reconocimiento de voz, porque el del navegador puede enviar audio a terceros. Nada se envía a terceros.

## 6. Límites

- Sin validación psicométrica: no hay calibración de dificultad ni fiabilidad medida. Los umbrales son decisiones pedagógicas transparentes.
- Writing y Speaking dependen de la autoevaluación.
- El diagnóstico es corto.
- **Antes de ampliar a A2–C1:**
  - revisión pedagógica del autor;
  - un piloto con estudiantes para ajustar los umbrales.
  - Desde B1, el Listening necesitará audio en-GB grabado con licencia, o voces del navegador declaradas como sintéticas.
