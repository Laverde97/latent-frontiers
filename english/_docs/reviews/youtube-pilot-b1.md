# Piloto YouTube B1 (inglés británico estándar): candidatos para el autor

**Estado:** propuesta. **No se ha incorporado ningún vídeo:** no existe aún el archivo de escena y el índice no lo menciona.

**Qué comprobó Claude (2026-11-24):**
- solo datos públicos, mediante el endpoint oficial oEmbed de YouTube y la página pública del vídeo;
- en esas consultas solo se envió el identificador del vídeo.

**Qué no comprobó:** Claude **no puede ver ni escuchar vídeos**, así que el contenido audible está sin verificar: frases, acentos, tiempos y adecuación real al nivel.

## 1. Candidatos

| # | Vídeo | Canal | Duración | Inserción | Licencia indicada |
|---|---|---|---|---|---|
| 1 | [Working with someone new? – 36 – English at Work](https://www.youtube.com/watch?v=i5KWMkGsPOk) | [BBC Learning English](https://www.youtube.com/@bbclearningenglish) | 6:58 | Permitida (`playableInEmbed: true`; oEmbed 200) | Estándar de YouTube (no se indica Creative Commons) |
| 2 | [Keeping things professional – 28 – English at Work](https://www.youtube.com/watch?v=zS2bmhmGCsI) | BBC Learning English | 6:12 | Permitida (`playableInEmbed: true`; oEmbed 200) | Estándar de YouTube |
| 3 | [Do you work in an English-speaking environment? English at Work is the series for you](https://www.youtube.com/watch?v=Aj-EnsvU5Q0) | BBC Learning English | 3:58 | Permitida (`playableInEmbed: true`; oEmbed 200) | Estándar de YouTube |

Los tres están marcados como aptos para todos los públicos (`isFamilySafe: true`).

**Descartado:** «BBC Learning English English at Work An Introduction» (`8-WyPYDDHic`). Lo subió un usuario particular, no BBC Learning English, y no consta que sea el titular de los derechos.

**Por qué encajan, a falta de verlos:**
- son conversaciones cotidianas de oficina de una serie de enseñanza del inglés de la BBC;
- la producción es británica;
- la serie se dirige a quien trabaja en un entorno de habla inglesa, lo que encaja con B1;
- hay que confirmar el acento de cada personaje.

**Recomendación:** el candidato 1 (personas que trabajan juntas por primera vez), o el 2 como alternativa.

## 2. Duración

Los tres superan los 3 minutos previstos. La actividad puede usar solo un tramo de 2–3 minutos con `media.clip {start, end}`:
- son los parámetros oficiales `start` y `end` del reproductor;
- no se corta ni se descarga nada;
- el validador exige que todas las frases queden dentro del tramo.

## 3. Lo que necesito del autor

1. **Elegir el vídeo** (1, 2 o 3) y, si quieres, el tramo (minuto inicial y final).
2. **Verlo y escribir o corregir la transcripción del tramo:**
   - una línea por intervención, con hablante y tiempos `mm:ss–mm:ss` del vídeo original;
   - el acento de cada personaje, si lo identificas.
3. **Con ese texto, y solo con él, Claude redactará:**
   - la escena `data/cinema/scenes/<id>.json` en `draft`;
   - las preguntas de Understand, cada una con la frase y el intervalo que sustenta la respuesta;
   - Repeat, Speak y Remember;
   - la ficha pedagógica.
4. **Tú revisas** las preguntas y respuestas. Solo entonces la escena pasa a `available` en el índice.

## 4. Reglas que aplica el módulo

- **Reproductor:** solo el oficial (IFrame Player API), con `youtube-nocookie.com`. No se carga nada de YouTube hasta que el estudiante lo pide; esa decisión dura solo la sesión.
- **Créditos:** título, canal, enlace original y aviso de las Condiciones de servicio de YouTube. El uso educativo no se presenta como autorización.
- **Subtítulos:** con licencia estándar se usan los del propio reproductor (con o sin). No se muestra nuestra propia franja de subtítulos ni la transcripción completa (`ownCaptions: false`). Las frases cortas de los ejercicios sí se citan.
- **Si el vídeo deja de admitir inserción:** se ofrece el enlace oficial para verlo en YouTube y volver a responder. Nunca se usa voz sintética para reproducir el diálogo.
