# English Assessment Center: propuesta para los exámenes A2, B1, B2 y C1

**Estado:** propuesta (2026-11-24). No se implementa hasta que el autor apruebe el diagnóstico y el examen A1. La arquitectura ya admite estos niveles: `data/assessment/exams/index.json` (en `planned`), `validateExam`, formas equivalentes y regla de decisión.

## Principios comunes (iguales que en A1)

- **Seis partes:** Reading, Listening, Grammar, Vocabulary, Writing y Speaking. Cada una con dos o más formas equivalentes, para que las repeticiones usen preguntas distintas.
- **Fuentes separadas:**
  - automática para las partes objetivas;
  - en Writing, las comprobaciones de forma (automáticas) y la rúbrica (autoevaluación);
  - en Speaking, la rúbrica (autoevaluación).
  - Nunca una media mezclada.
- **Resultado orientativo** con «Qué significa este resultado»: qué se evaluó, qué no, limitaciones y qué practicar. Sin validación psicométrica no se habla de nivel oficial.
- **Contenido original.** Audio sintético declarado como tal, o grabaciones propias o con licencia compatible.
- **Privacidad:** la voz se graba solo en el dispositivo, sin reconocimiento de voz.

## Propuesta por nivel

| Nivel | Reading | Listening (acento) | Grammar y Vocabulary | Writing (palabras) | Speaking | Tiempo orientativo |
|---|---|---|---|---|---|---|
| **A2** | 2–3 textos cotidianos (correo, anuncio, horario) de 80–120 palabras; detalle e intención simple | Diálogos de 30–45 s en **en-US**, con un personaje en-GB como introducción, igual que en Cinema A2 | Pasado simple, comparativos, *going to*; vocabulario de viajes, compras y salud | Mensaje o correo, 50–80 palabras | Describir una experiencia pasada; 45–90 s | 35–40 min |
| **B1** | Texto informativo y opinión, 200–250 palabras; idea principal, detalle e inferencia | **en-GB prioritario (inglés británico estándar)**, con algún otro acento; diálogos y monólogos de 1–2 min | Presente perfecto frente a pasado, condicionales 1 y 2, verbos frasales frecuentes | Correo informal o texto de opinión, 100–150 palabras, con conectores | Contar, opinar y justificar; 1–2 min, con preparación | 45–50 min |
| **B2** | 2 textos de 300–400 palabras (artículo y reseña); postura del autor | **en-GB** con variedades regionales del Reino Unido; entrevistas y debates de 2–3 min | Pasiva, estilo indirecto, modales de deducción, colocaciones | Ensayo o informe, 150–200 palabras: argumentar y contrastar | Discutir un problema y proponer soluciones; 2–3 min | 60 min |
| **C1** | Textos extensos y complejos; sentido implícito, tono e ironía | **Acentos británicos e internacionales**, habla natural con solapamientos; 3–4 min | Inversión, cleft sentences, matiz léxico y registro | Texto argumentativo o propuesta, 220–260 palabras | Exponer y defender una postura con matices; 3–4 min | 75 min |

## Listening desde B1: audio

- **Voz sintética:** se usaría solo como reserva, declarada. La entonación, la ironía y los solapamientos de B2 y C1 la hacen insuficiente.
- **Preferencia:** grabaciones propias con hablantes adultos del acento declarado y cesión firmada, como en Cinema English. También fragmentos de vídeo con permiso verificado (módulo de YouTube), que se usan solo con frases verificadas por el autor.
- **Escala de acentos:** la misma que en Cinema (`PHASE2_ROADMAP.md`). B1 en-GB estándar; B2 añade variedades del Reino Unido; C1 añade acentos internacionales.

## Rúbricas (escala 1–4, inspiradas en el CEFR Companion Volume)

- **Writing:** cumplimiento de la tarea, organización y cohesión, rango y precisión del vocabulario, rango y precisión gramatical, registro adecuado. Desde B2 también la argumentación.
- **Speaking:** cumplimiento de la tarea, fluidez, coherencia, rango lingüístico e inteligibilidad (el acento no se penaliza). Desde B1 también la interacción simulada (responder a preguntas de seguimiento grabadas).
- **Umbrales iniciales iguales a A1:** 60 % en cada parte automática y 2,5/4 de autoevaluación. Se revisarán tras un piloto con estudiantes.

## Implementación gradual

1. **Validación de A1 y del diagnóstico,** por parte del autor (`_docs/reviews/assessment-center-a1.md`), y piloto con 5–10 estudiantes para revisar los umbrales y los distractores.
2. **A2:** contenido escrito y audio sintético en en-US, con un personaje en-GB. Revisión pedagógica y pruebas, igual que en A1. Propuesta concreta en `ASSESSMENT_CENTER_A2.md`: **diseño aprobado provisionalmente por el autor (2026-11-25)**. El borrador local se hará después de su prueba de A1 en :8766. B1–C1 no se implementan todavía.
3. **B1:** primeras grabaciones en-GB, o vídeo con permiso, para Listening. Revisión y pruebas.
4. **B2 y C1:** solo con audio grabado o con permiso y revisión de un especialista. Ampliar también el banco del diagnóstico: más ítems por nivel y bloques de 6, para reducir el efecto del azar.
5. **En cada nivel:**
   - validación del contenido con `validateExam`;
   - pruebas unitarias de la regla;
   - E2E del recorrido completo con datos simulados;
   - revisión del autor antes de pasarlo a `available`.
