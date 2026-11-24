# Revisión pedagógica — Cinema English · `airport-a1` (A1)

**Estado:** `draft`. Revisión **asistida**, preparada por Claude el 2026-11-24, para que el autor la confirme o la corrija. No sustituye la revisión del autor: la escena pasa a `reviewed` solo cuando el autor la confirme y compruebe la escucha.

Leyenda: ✅ cumple · ⚠️ propuesta que requiere decisión del autor · ❌ error objetivo.

**Checking in at the airport** · A1 · acento principal `en-US`

**Objetivo:** Hacer el check-in de un vuelo: mostrar el pasaporte, facturar una maleta, elegir asiento y entender la puerta y la hora de embarque.

## 1. Personajes y voces

| Personaje | Papel | Voz preferida |
|---|---|---|
| Agent | La agente de facturación de la aerolínea. | female, adult, `en-US` |
| Daniel | Un viajero que vuela a Chicago. | male, adult, `en-US` |
| Announcer | La voz del anuncio de la puerta de embarque. | any, adult, `en-US` |

El tipo de voz se deduce del nombre que publica el navegador y no se garantiza. El acento `en-GB` se asigna solo si el navegador tiene una voz con esa etiqueta.

## 2. Guion (Watch)

| # | Habla | Inglés | Español | Tiempo |
|---|---|---|---|---|
| c1 | Agent | Good morning! Where are you flying today? | ¡Buenos días! ¿A dónde vuela hoy? | 0.0–3.7 s |
| c2 | Daniel | To Chicago. | A Chicago. | 3.9–6.1 s |
| c3 | Agent | Can I see your passport, please? | ¿Me permite su pasaporte, por favor? | 6.3–9.7 s |
| c4 | Daniel | Sure. Here you go. | Claro. Aquí tiene. | 9.9–12.5 s |
| c5 | Agent | Thank you. Do you have any bags to check? | Gracias. ¿Tiene maletas para facturar? | 12.7–17.1 s |
| c6 | Daniel | Just one. And this is my carry-on. | Solo una. Y este es mi equipaje de mano. | 17.3–21.0 s |
| c7 | Agent | OK. Window or aisle? | Bien. ¿Ventanilla o pasillo? | 21.2–23.8 s |
| c8 | Daniel | An aisle seat, please. | Pasillo, por favor. | 24.0–26.6 s |
| c9 | Agent | Here's your boarding pass. Your gate is B12. | Aquí tiene su tarjeta de embarque. Su puerta es la B12. | 26.8–30.9 s |
| c10 | Daniel | What time does boarding start? | ¿A qué hora empieza el embarque? | 31.1–34.1 s |
| c11 | Agent | Boarding starts at ten fifteen. | El embarque empieza a las diez y cuarto. | 34.3–37.3 s |
| c12 | Daniel | Great. Thank you! | Perfecto. ¡Gracias! | 37.5–39.8 s |
| c13 | Agent | You're welcome. Have a nice flight! | De nada. ¡Que tenga buen vuelo! | 40.0–43.4 s |
| c14 | Announcer | Flight 304 to Chicago is now boarding at gate B12. | El vuelo 304 a Chicago está embarcando en la puerta B12. | 43.6–48.4 s |
| c15 | Announcer | Please have your boarding pass ready. | Por favor, tengan lista su tarjeta de embarque. | 48.6–52.0 s |

## 3. Nivel, lenguaje y acento

| Criterio | Resultado | Observación |
|---|---|---|
| Situación A1 (MCER: viajar, trámites sencillos) | ✅ | Facturación predecible, con preguntas cerradas y respuestas cortas («To Chicago.», «Just one.»). |
| Longitud de las frases | ✅ | Todas tienen 9 palabras o menos, salvo el anuncio de embarque (c14), que es un anuncio público con un formato fijo. |
| Acento | ✅ | Solo inglés estadounidense (en-US), como corresponde a A1. |
| Vocabulario contextual | ✅ | 8 expresiones evaluadas (pasaporte, maletas para facturar, equipaje de mano, ventanilla o pasillo, tarjeta de embarque, embarque y despedida) y 2 complementarias («Here you go» y «is now boarding»). |
| Errores previsibles | ✅ | «isle» en lugar de «aisle» y «your welcome» en lugar de «you're welcome» reciben una explicación específica sin aceptarse. |
| Traducciones | ✅ | Decisión del autor: «facturar» y «embarque» (tarjeta de embarque) como términos principales; «documentar», «pase de abordar» y «abordaje» aparecen como variantes regionales en las notas. |
| Anuncio de embarque | ✅ | Decisión del autor: se mantiene (c14, 10 palabras; c15, 6 palabras). La puerta B12 y la hora siguen evaluándose (u4, u5). |

## 4. Understand: qué se oye y dónde

| Id | Tipo | Pregunta | Respuesta | Se oye en |
|---|---|---|---|---|
| u1 | gist | What is happening in the scene? | A passenger checks in for a flight | —: «toda la escena (idea general)» |
| u2 | detail | Where is Daniel flying? | To Chicago | c2: «To Chicago.» |
| u3 | detail | Which seat does Daniel choose? | An aisle seat | c8: «An aisle seat, please.» |
| u4 | detail | Listen to line 9. Daniel's gate is ___. | B12 / B 12 / B twelve | c9: «Here's your boarding pass. Your gate is B12.» |
| u5 | detail | Listen to line 11. Boarding starts at ___. | ten fifteen / 10:15 / 10.15 / 10 15 | c11: «Boarding starts at ten fifteen.» |
| u6 | intention | The agent asks 'Do you have any bags to check?'. What does she want to know? | If Daniel has a suitcase for the plane's hold | c5: «Thank you. Do you have any bags to check?» |

Las respuestas de hueco aparecen literalmente en su frase (comprobado por una prueba unitaria). Las de opción múltiple tienen un único distractor plausible que el audio descarta.

## 5. Repeat, Speak y Remember

- **Repeat** (con la voz de cada personaje): c4 «Sure. Here you go.»; c6 «Just one. And this is my carry-on.»; c8 «An aisle seat, please.»; c10 «What time does boarding start?».
- **Reto oral:** Estás en el mostrador de facturación. Di a dónde vuelas, entrega el pasaporte, di cuántas maletas llevas, elige asiento y pregunta a qué hora empieza el embarque.
  - Modelo: «Good morning. I'm flying to Miami. Here you go. I have one bag to check, and this is my carry-on. A window seat, please. What time does boarding start? Thank you!»
  - Rúbrica: Dije mi destino, entregué el pasaporte, hablé de mis maletas, elegí asiento y pregunté por el embarque.; Usé formas corteses («please», «Could I…?», «thank you»).; Hablé sin pausas largas (las pausas cortas están bien).; Una agente me entendería a la primera.
- **Expresiones evaluadas** (pasan al repaso espaciado):
  - «Where are you flying»: Pregunta por tu destino: «¿a dónde vuela?».
  - «Can I see your passport»: Petición cortés para que muestres el pasaporte.
  - «Do you have any bags to check»: ¿Tiene maletas para facturar (que viajan en la bodega del avión)? *Nota:* «Check a bag» = facturar una maleta; no es «check» = revisar. En partes de América Latina se dice «documentar».
  - «carry-on»: El equipaje de mano que llevas contigo en la cabina.
  - «Window or aisle»: Asiento de ventanilla o de pasillo. *Nota:* «Aisle» suena como «I'll»: la s no se pronuncia.
  - «boarding pass»: El documento (en papel o en pantalla) para subir al avión: la tarjeta de embarque. *Nota:* En América Latina también se dice «pase de abordar».
  - «Boarding starts at»: La hora a la que empieza el embarque. *Nota:* En partes de América Latina se dice «abordaje».
  - «Have a nice flight»: Despedida amable: «¡que tenga buen vuelo!».
- **Complementarias** («También útil», sin tarjeta):
  - «Here you go»: Se dice al entregar algo; más informal que «Here you are».
  - «is now boarding»: Anuncio: los pasajeros ya pueden embarcar.
- **Ejercicios de Remember:**
  - r1 (gap): The agent asks about your seat: Window or ___? → «aisle». Error previsible explicado sin aceptarlo: «isle».
  - r2 (mcq): You want to know if a passenger has a suitcase for the plane's hold. You ask: → «Do you have any bags to check?».
  - r3 (order): Build the sentence. → «Boarding starts at ten fifteen.».
  - r4 (dictation): Dictado: You're welcome. Have a nice flight! → «you're welcome. have a nice flight». Error previsible explicado sin aceptarlo: «your welcome have a nice flight».

## 6. Ficha de grabación (vídeo real posterior)

- **Reparto:** 3 adultos con acento en-US: agente (mujer), viajero (hombre) y una voz de anuncio (cualquiera, puede grabarse aparte).
- **Lugar y objetos:** Mostrador o mesa con un letrero de aerolínea, una maleta mediana y una mochila; anuncio grabado como audio aparte.
- **Duración aproximada:** unos 52 s, con 15 intervenciones.
- Personas adultas con cesión firmada de imagen y voz, sin música ni marcas de terceros. El modo guion queda como alternativa.

## 7. Decisiones del autor aplicadas (2026-11-24)

1. Traducciones principales «facturar» y «embarque»; «documentar» y «abordaje» como variantes regionales explicadas.
2. Se mantiene el anuncio de embarque, breve y claro; la puerta B12 y la hora siguen como comprensión auditiva.

**Pendiente del autor:**

3. Escuchar la escena en :8766 (voces distinguibles, claridad a 0.8×, subtítulos sincronizados y, si procede, la voz en-GB).
4. Confirmar la revisión: `review` pasa a `{"status": "reviewed", "reviewer": "<autor>", "date": "<fecha>"}`.

No se encontraron errores objetivos (❌).
