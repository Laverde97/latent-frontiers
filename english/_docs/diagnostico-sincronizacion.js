/* English Fluency Lab — evidencia de sincronización (SOLO LECTURA).
   Uso: en «Cuenta y perfiles», F12 → Console, pega TODO el bloque y Enter.
   Toma una foto del estado al INICIO, vigila 60 s cuántas escrituras y
   lecturas al servidor ocurren y toma otra foto al FINAL. Las claves de
   primer nivel son los valores FINALES; «inicio» guarda los del principio y
   «cambioDuranteLaMedicion» indica si algo cambió en esos 60 s.
   Si Chrome y Edge muestran la misma huella y la misma revisión, tienen
   exactamente el mismo progreso. En reposo las escrituras deben ser 0.
   No lee la sesión ni tokens, no imprime correos ni enlaces, no envía nada
   y no cambia nada. El resultado se copia al portapapeles. */
(async () => {
  const efl = window.__efl;
  if (!efl || !efl.store) { return 'Abre English Fluency Lab (página de la app) y vuelve a pegarlo.'; }
  const { canonicalJSON, summarize } = await import(new URL('app/core/sync.js', document.baseURI).href);
  const { todayKey } = await import(new URL('app/core/store.js', document.baseURI).href);
  const id = efl.ctx.profileId;
  const snapshot = async () => {
    const state = efl.store.state;
    const shared = canonicalJSON({ ...state, settings: undefined, updatedAt: undefined });
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(shared));
    let meta = null;
    try { meta = JSON.parse(localStorage.getItem(`efl-sync:${id}`) || 'null'); } catch { meta = null; }
    const practice = state.practice || {};
    const acts = Object.values(state.lessons || {}).reduce((n, l) => n + Object.keys(l.activities || {}).length, 0);
    return {
      vista: new URLSearchParams(location.search).get('view') || 'dashboard',
      revision: meta ? meta.rev : null,
      cambiosSinSubir: meta ? !!meta.dirty : null,
      ultimaSincronizacion: meta && meta.lastSyncedAt ? new Date(meta.lastSyncedAt).toLocaleString() : null,
      huella: [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 12),
      minutosExactos: Math.round(Object.values(practice).reduce((a, b) => a + b, 0) * 100) / 100,
      minutosHoy: Math.round((practice[todayKey()] || 0) * 100) / 100,
      resumen: { ...summarize(state), actividades: acts }
    };
  };
  const perfil = efl.ctx.profiles.active();
  const head = {
    navegador: /Edg\//.test(navigator.userAgent) ? 'Edge' : /Chrome\//.test(navigator.userAgent) ? 'Chrome' : 'otro',
    perfil: perfil && perfil.name,
    vinculado: !!(perfil && perfil.account),
    estado: efl.ctx.account ? efl.ctx.account.status : 'sin cuentas'
  };
  const inicio = await snapshot();
  console.log(JSON.stringify({ ...head, hora: new Date().toLocaleString(), inicio, escriturasEn60s: 'midiendo…' }, null, 2));
  /* count server writes/reads for 60 s (resource timing: URL path only, never printed) */
  const isWrite = (u) => /\/rest\/v1\/rpc\/efl_save_state|\/rest\/v1\/rpc\/efl_delete/.test(u);
  const isRead = (u) => /\/rest\/v1\/efl_learner_state/.test(u);
  let writes = 0; let reads = 0;
  const po = new PerformanceObserver((list) => { for (const e of list.getEntries()) { if (isWrite(e.name)) { writes++; } else if (isRead(e.name)) { reads++; } } });
  po.observe({ type: 'resource', buffered: false });
  await new Promise((r) => setTimeout(r, 60000));
  po.disconnect();
  const final = await snapshot();
  const out = {
    ...head,
    estado: efl.ctx.account ? efl.ctx.account.status : 'sin cuentas',
    hora: new Date().toLocaleString(),
    ...final,
    escriturasEn60s: writes,
    lecturasEn60s: reads,
    cambioDuranteLaMedicion: inicio.huella !== final.huella || inicio.revision !== final.revision,
    inicio
  };
  const text = JSON.stringify(out, null, 2);
  try { copy(text); } catch { /* copy() only exists in DevTools */ }
  console.log(text);
  return 'Listo: resultado copiado al portapapeles';
})();
