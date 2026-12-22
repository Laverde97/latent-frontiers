/* Atlas directory: filter and search over an embedded JSON list. No dependencies.
   Markup: <div class="atlas-directory" data-atlas-lang="es|en"> (not data-lang: the site lang-toggle hides [data-lang] blocks) with
   <script type="application/json" class="atlas-data">[...]</script> inside. */
(function () {
  'use strict';
  var L = {
    es: { all: 'Todos', search: 'Buscar', region: 'Región', country: 'País', institution: 'Institución',
          cancer: 'Tipo de cáncer', modality: 'Modalidad', method: 'Metodología', funding: 'Financiación doctoral',
          status: 'Estado', university: 'Universidad', group: 'Grupo', topic: 'Tema', type: 'Tipo de financiación',
          funded: 'Totalmente financiada', salaried: 'Contrato con salario', colombia: 'Elegible desde Colombia',
          deadline: 'Cierre', english: 'Requisito de inglés', pathway: 'Ruta', kind: 'Clase',
          count: function (n, t, noun) { return n + ' de ' + t + ' ' + (noun || 'grupos'); },
          none: 'Ningún elemento coincide con los filtros.' },
    en: { all: 'All', search: 'Search', region: 'Region', country: 'Country', institution: 'Institution',
          cancer: 'Cancer type', modality: 'Modality', method: 'Method', funding: 'Doctoral funding',
          status: 'Status', university: 'University', group: 'Group', topic: 'Topic', type: 'Funding type',
          funded: 'Fully funded', salaried: 'Salaried contract', colombia: 'Eligible from Colombia',
          deadline: 'Deadline', english: 'English requirement', pathway: 'Pathway', kind: 'Kind',
          count: function (n, t, noun) { return n + ' of ' + t + ' ' + (noun || 'groups'); },
          none: 'Nothing matches the filters.' }
  };
  var FIELDS = ['region', 'country', 'institution', 'cancer', 'modality', 'method', 'funding', 'status'];

  function el(tag, attrs, text) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text != null) e.textContent = text;
    return e;
  }
  function values(item, f) { var v = item[f]; return Array.isArray(v) ? v : (v ? [v] : []); }

  function init(root) {
    var lang = root.getAttribute('data-atlas-lang') === 'en' ? 'en' : 'es';
    var t = L[lang];
    var dataNode = root.querySelector('script.atlas-data');
    if (!dataNode) return;
    var items = JSON.parse(dataNode.textContent);
    var fields = (root.getAttribute('data-filters') || FIELDS.join(',')).split(',');
    var form = el('form', { 'class': 'atlas-filters', role: 'search' });
    form.addEventListener('submit', function (e) { e.preventDefault(); });
    var controls = {};
    var sid = 'q-' + Math.random().toString(36).slice(2, 8);
    var sw = el('div'); sw.appendChild(el('label', { 'for': sid }, t.search));
    var search = el('input', { id: sid, type: 'search', autocomplete: 'off' });
    sw.appendChild(search); form.appendChild(sw);
    fields.forEach(function (f) {
      var opts = {};
      items.forEach(function (it) { values(it, f).forEach(function (v) { opts[v] = true; }); });
      var keys = Object.keys(opts).sort(function (a, b) { return a.localeCompare(b, lang); });
      if (keys.length < 2) return;
      var id = sid + '-' + f;
      var w = el('div'); w.appendChild(el('label', { 'for': id }, t[f] || f));
      var s = el('select', { id: id });
      s.appendChild(el('option', { value: '' }, t.all));
      keys.forEach(function (k) { s.appendChild(el('option', { value: k }, k)); });
      w.appendChild(s); form.appendChild(w); controls[f] = s;
    });
    var count = el('p', { 'class': 'atlas-count', 'aria-live': 'polite' });
    var list = root.querySelector('.atlas-dir');
    root.insertBefore(form, list); root.insertBefore(count, list);
    var cards = Array.prototype.slice.call(list.querySelectorAll('article[data-id]'));
    var byId = {}; items.forEach(function (it) { byId[it.id] = it; });

    function apply() {
      var q = search.value.trim().toLowerCase();
      var shown = 0;
      cards.forEach(function (c) {
        var it = byId[c.getAttribute('data-id')];
        var ok = !q || c.textContent.toLowerCase().indexOf(q) !== -1;
        Object.keys(controls).forEach(function (f) {
          var v = controls[f].value;
          if (ok && v && values(it, f).indexOf(v) === -1) ok = false;
        });
        c.hidden = !ok; if (ok) shown++;
      });
      count.textContent = shown ? t.count(shown, cards.length, root.getAttribute('data-noun')) : t.none;
    }
    form.addEventListener('input', apply);
    form.addEventListener('change', apply);
    apply();
  }

  // Map pins: SVG <a> elements break Quarto's link rewriting, so pins are focusable <g role="link"> with data-href.
  function pins() {
    Array.prototype.forEach.call(document.querySelectorAll('.atlas-pin[data-href]'), function (p) {
      var go = function () { window.location.href = p.getAttribute('data-href'); };
      p.addEventListener('click', go);
      p.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    });
  }

  function boot() { Array.prototype.forEach.call(document.querySelectorAll('.atlas-directory'), init); pins(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
