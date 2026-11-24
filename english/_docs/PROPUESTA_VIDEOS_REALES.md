# Propuesta — primeros vídeos reales autorizados para Cinema English

**Estado (actualizado el 2026-11-24):** propuesta **aprobada por el autor** en sus líneas principales. No se ha descargado ni incorporado ningún vídeo. Este documento no es asesoría jurídica: los modelos de autorización deben revisarse antes de usarse.

## 0. Estado actual

| Punto | Estado |
|---|---|
| Producción propia con adultos que autorizan imagen y voz, como vía principal | ✅ **Aprobado** |
| Primero inglés estadounidense; después otras variedades | ✅ **Aprobado**. Progresión de acentos A1–C1: en-US en A1–A2 y prioridad en-GB desde B1 (ver `PHASE2_ROADMAP.md`). Las grabaciones reales usarán hablantes del acento declarado. |
| Licencias abiertas compatibles como complemento, verificadas archivo por archivo | ✅ **Aprobado**. El validador exige atribución en CC y rechaza ND. |
| Página pública de licencias y atribuciones | ✅ **Preparada sin publicar**: `english/licencias.qmd` (`draft: true`), con tabla generada desde los datos. Revisada en local (axe, ES/EN) y restaurada como borrador. |
| Fragmentos originales en Repeat y Remember, con la voz sintética como alternativa | ✅ **Implementado** y probado con un fixture técnico (no hay grabaciones reales todavía). |
| Restaurant A1 lista para grabar | ✅ Guion cerrado (check, «Here you are», «Here's your menu»). Falta la comprobación de escucha del autor. |
| Modelo de cesión de imagen y voz | ⏳ Pendiente: redactarlo y que lo revise un profesional. |
| Quién graba (personas adultas, hablantes en-US) y cuándo | ⏳ Pendiente de decisión del autor. |
| Publicar la página de licencias | ⏳ Cuando exista el primer vídeo, por decisión del autor. |
| Vídeos de YouTube (módulo) | ✅ Implementado y probado con una API simulada. Piloto B1 en-GB: candidatos en `reviews/youtube-pilot-b1.md`, pendiente de la elección y la transcripción del autor. |

## 1. Principios

1. **Cada vídeo tiene una autorización documentada:** autoría propia, contrato o cesión firmada, o una licencia abierta verificada en la fuente. La infraestructura ya lo exige: `media.license {type, holder, url https, verifiedAt}` y `allowsSegments`. El validador rechaza la escena si falta algo.
2. **No se usan películas, series ni programas protegidos**, aunque estén en abierto en internet. Tampoco valen:
   - un aviso de «uso educativo» o *fair use*: no sustituye una autorización;
   - un vídeo insertable (*embed*): no autoriza por sí mismo a repetir fragmentos, a subtitular ni a extraer frases.
3. **También cuentan los derechos de las personas que aparecen:** imagen y voz. Una licencia sobre el vídeo no basta si las personas grabadas no consintieron. Al principio, solo personas adultas; con menores haría falta el consentimiento de sus tutores y una revisión adicional.
4. **La música y los elementos de terceros que se oigan o vean también cuentan:** se graba sin música de fondo, carteles con marca ni pantallas de televisión.

## 2. Fuentes, por orden de prioridad

| Prioridad | Fuente | Ventajas | Requisitos y riesgos |
|---|---|---|---|
| **1 (recomendada)** | **Producción propia:** escenas grabadas por el autor con personas adultas | Control total, autenticidad ajustable por nivel, sin dudas de licencia, se puede repetir y cortar | Cesión firmada de imagen y voz (finalidad, plazo, ámbito, revocación). Coste: tiempo y un teléfono con buen micrófono. |
| 2 | **Encargo** a hablantes nativos o fluidos (actores, profesores, estudiantes adultos) | Variedad de acentos (US, UK, IN, AU…) y de edades adultas | Contrato con cesión o licencia explícita para alojar, mostrar, fragmentar y subtitular. Pago. |
| 3 | **Licencias abiertas** (CC BY, CC BY-SA o CC0), por ejemplo en Wikimedia Commons o Internet Archive | Material ya existente y a veces auténtico (entrevistas, conversaciones) | **Verificar cada archivo:** que la licencia figure en la página de origen; que quien lo publica sea el titular; que las personas consintieran; que no haya música de terceros. **Evitar ND** (sin obras derivadas), porque cortar y subtitular puede ser adaptación. **NC** solo mientras el laboratorio no sea comercial. **BY-SA** obliga a compartir con la misma licencia los subtítulos derivados. Las licencias no se presuponen por la plataforma. |
| 4 | **Dominio público** (por ejemplo, algunas obras del gobierno federal de EE. UU.) | Sin coste | Verificar archivo por archivo: suelen incluir material de terceros (agencias, música) que no es de dominio público. |
| 5 | **Inserción autorizada** (`youtube-nocookie` o `vimeo`) | No hay que alojar el vídeo | YouTube: **implementado** con el reproductor oficial (IFrame Player API), carga con consentimiento y modo `youtube-nocookie`; repetición de frases solo mediante la API, sin descargar ni modificar; subtítulos propios solo con licencia abierta o permiso del titular. Vimeo: no implementado (pasa a modo guion). |

**Recomendación:** empezar con producción propia (1). Es la única vía que garantiza a la vez autenticidad controlada, permiso para segmentar y subtítulos exactos. Las fuentes 3 y 4 sirven como complemento, solo tras verificar cada archivo con la lista de la sección 6.

## 3. Autenticidad de las conversaciones

- **Guion abierto (*semi-scripted*):** los participantes conocen la situación y las expresiones objetivo, pero hablan con naturalidad. Tras grabar, la transcripción se ajusta a lo que realmente dijeron (vacilaciones, «um», reformulaciones). La transcripción es la fuente de las `cues`.
- **Dos tomas por escena:**
  - una a ritmo claro (A1–A2): habla natural, sin exagerar la vocalización;
  - una a ritmo natural (B1 en adelante, o «reto» opcional en A2).
- **Acentos:** al menos dos variedades en las primeras escenas. Se declaran por personaje (`accent`) y se muestran.
- **Restaurant A1 como piloto:** el guion ya está revisado (pendiente de tu confirmación), con dos personajes, unos 50 s y lugar fácil de recrear.

## 4. Voces, subtítulos y actividades con vídeo real

- **Voces diferenciadas por personaje:** en vídeo real son las voces de las personas grabadas. El reparto de la escena muestra personaje y papel; el hablante actual se resalta igual que hoy, porque se basa en las `cues`.
- **La voz sintética queda para:**
  - el modo guion (si el vídeo falla o no carga), con el mismo reparto por personaje;
  - la repetición de frases sueltas fuera del reproductor, salvo que se active la mejora siguiente.
- **Mejora propuesta:** en las fases Repeat y Remember, reproducir el **fragmento original del vídeo o del audio** de la frase (la grabación de la persona real) en lugar de la voz sintética.
  - El esquema ya lo permite con `cue.audio` y `recorded.license`.
  - Basta con exportar el audio de cada frase desde la misma grabación.
- **Subtítulos:** WebVTT en inglés (y en español opcional), generado desde las `cues` con el nombre del hablante (`<v Waiter>`). Los tiempos se ajustan a mano o con una herramienta de alineación que funcione sin conexión, y siempre se revisan a mano.
- **Actividades:** Watch, Understand, Repeat, Speak y Remember no cambian. Las preguntas se reescriben si la transcripción real difiere del guion.

## 5. Proceso técnico (por escena)

1. **Grabar:** horizontal, 1080p, micrófono cercano (de solapa o el del teléfono a menos de 1 m), sin música y con fondo neutro.
2. **Editar:** 45–90 s. Exportar en **MP4 (H.264 + AAC)** y **WebM (VP9 + Opus)**, cada uno de 3 MB o menos si es posible, más un póster `.jpg`.
3. **Transcribir y crear las `cues`** (id, inicio, fin, hablante, texto y traducción). Si se usan grabaciones por frase, exportar también un `.webm` por cada `cue`.
4. **Guardar** en `data/cinema/media/<escena>/`. Definir `media.provider: "self"`, `allowsSegments: true` y `license`:
   - `type` (por ejemplo `"own-production"` o `"CC-BY-4.0"`) y `holder`;
   - `url` (https): página pública con la licencia o la declaración de autoría, por ejemplo una página «Licencias de los vídeos» del sitio;
   - `verifiedAt`.
5. **Guardar las cesiones firmadas fuera del repositorio**, porque contienen datos personales. El repositorio solo guarda la referencia.
6. **Validar:** `npm run validate` (licencia, archivos y `cues`), una E2E de la escena con el vídeo real, y que el autor lo vea y escuche.
7. **Revisión pedagógica:** misma plantilla que `reviews/restaurant-a1.md`, con una sección nueva de «derechos».

## 6. Lista de verificación de derechos (por vídeo)

- [ ] El titular de los derechos está identificado (persona u organización) y consta su autorización o licencia.
- [ ] La licencia permite alojar el vídeo, mostrarlo, fragmentarlo (repetición de frases) y subtitularlo/traducirlo.
- [ ] Todas las personas que aparecen o se oyen consintieron por escrito (imagen y voz) y son adultas, o hay consentimiento de sus tutores.
- [ ] No hay música, marcas ni pantallas de terceros reconocibles.
- [ ] Están anotados el enlace (https) y la fecha de verificación en `media.license`.
- [ ] La atribución exigida (CC BY o BY-SA) se muestra en la escena (línea de licencia del reproductor).

## 7. Primeros pasos propuestos

1. **Piloto:** grabar Restaurant A1 con dos personas adultas (camarero y clienta), tras tu confirmación del guion (bill o check, «Here you are»).
2. Preparar la página pública «Licencias de los vídeos» y el modelo de cesión de imagen y voz, que deberá revisar un profesional.
3. Implementar el uso del fragmento original en Repeat y Remember. Se haría después de que exista el primer vídeo real, para no probarlo solo con datos simulados.
4. Escenas A1–A2 siguientes, en modo guion y escritas ya pensando en ser grabadas: airport-a1, hotel-a2, pharmacy-a2.

## 8. Decisiones del autor

1. ¿Producción propia como vía principal para los primeros vídeos?
2. ¿Quiénes graban (adultos de tu entorno, encargo pagado)? ¿Qué acentos quieres priorizar?
3. ¿Se usa material con licencia abierta como complemento? ¿Se aceptan NC y BY-SA?
4. ¿Dónde se publica la página de licencias? Propuesta: `english/licencias-videos`.
