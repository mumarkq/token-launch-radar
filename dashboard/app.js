// Launch Radar's page: the board, its filters, and every protocol's detail.
// Data is window.RADAR (data.js), in compact tuples: row: [rank, slug, name, category, chains, tvl,
// change7d, age, implied, catMult, growthMult, matMult, chainMult, watch]; live: [slug, name, category,
// chains, tvl, mcap, change7d]; comp: [category, n, median, multiple]. Chains is one comma-joined
// string; the multipliers are integers, the value times 10000 (0.7917 is 7917), divided back here.
// The page recomputes each row's implied value from the row's own numbers (shown in the detail view);
// the farm plan comes from FarmPlan.stepsFor, the same rules that built board.json.
// Deep links: #p=<slug> opens a detail, #q= searches, #category= and #chain= filter, #tab=live.

(function () {
  'use strict';

  var D = window.RADAR;
  if (!D) { document.body.innerHTML = '<p class="err">No data: data.js did not load.</p>'; return; }

  function rowObj(t) {
    return { rank: t[0], slug: t[1], name: t[2], category: t[3], chains: t[4] ? t[4].split(',') : [], tvl: t[5], change: t[6], age: t[7], implied: t[8], catMult: t[9] / 10000, growthMult: t[10] / 10000, matMult: t[11] / 10000, chainMult: t[12] / 10000, watch: t[13] };
  }
  function liveObj(t) {
    return { slug: t[0], name: t[1], category: t[2], chains: t[3], tvl: t[4], mcap: t[5], change: t[6] };
  }
  var ROWS = D.rows.map(rowObj);
  var LIVE = D.live.map(liveObj);
  var BY_SLUG = {};
  ROWS.forEach(function (r) { BY_SLUG[r.slug] = r; });

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function money(n) {
    if (n == null) return '—';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(2) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + Math.round(n);
  }
  function pct(n) {
    if (n == null) return '—';
    return (n > 0 ? '+' : '') + n.toFixed(1) + '%';
  }
  function ageText(n) {
    if (n == null) return 'unknown';
    return n + (n === 1 ? ' day' : ' days');
  }
  function catText(c) { return c == null ? 'Other' : c; }
  function chainText(chains) { return chains && chains.length ? chains.join(', ') : '—'; }

  var state = { tab: 'board', q: '', category: '', chain: '', watchOnly: false, sort: 'rank', dir: 1 };

  var $ = function (id) { return document.getElementById(id); };
  var tbody = $('tbody'), countLine = $('count'), detail = $('detail'), detailBody = $('detail-body');

  function fillMeta() {
    $('meta-line').textContent = 'Snapshot ' + D.as_of + ' · ' + D.source + ' · watchlist floor ' + money(D.floor_usd) + ' TVL · model ' + D.model_version;
    $('stat-board').textContent = D.board_size;
    $('stat-watch').textContent = D.watchlist_size;
    $('stat-early').textContent = D.early_size;
    $('stat-live').textContent = D.live_size;
    $('stat-top').textContent = ROWS.length ? ROWS[0].name + ' · ' + money(ROWS[0].implied) : '—';
    var total = ROWS.reduce(function (n, r) { return n + r.implied; }, 0);
    $('stat-total').textContent = money(total);
  }

  function fillOptions() {
    var cats = {}, chains = {};
    ROWS.forEach(function (r) {
      cats[catText(r.category)] = true;
      r.chains.forEach(function (c) { chains[c] = true; });
    });
    var catSel = $('f-category'), chainSel = $('f-chain');
    Object.keys(cats).sort().forEach(function (c) {
      var o = document.createElement('option'); o.value = c; o.textContent = c; catSel.appendChild(o);
    });
    Object.keys(chains).sort().forEach(function (c) {
      var o = document.createElement('option'); o.value = c; o.textContent = c; chainSel.appendChild(o);
    });
  }

  function renderModel() {
    var m = D.model;
    $('formula').textContent =
      'implied = TVL × category multiple × (1 + clamp(change_7d, ' + m.growth_floor + ', ' + m.growth_cap + ') / 100 × ' + m.growth_weight + ')' +
      ' × (' + m.maturity_floor + ' + min(age, ' + m.maturity_days + ') / ' + m.maturity_days + ' × ' + m.maturity_range + ')' +
      ' × (1 + ' + m.chain_step + ' × min(chains − 1, ' + m.chain_max_steps + '))';
    $('model-note').textContent =
      'The category multiple is the median market-cap-to-TVL ratio of the snapshot\'s tokenized protocols in that category, shrunk toward the global median ' +
      D.global_median + ' with a prior weight of ' + m.prior_weight + ' and clamped to [' + m.multiple_floor + ', ' + m.multiple_cap + ']. ' +
      'A category with no tokenized protocol takes the global median. No protocol name is ever special-cased; the same function scores every row.';
    var html = '';
    D.comps.forEach(function (c) {
      html += '<tr><td>' + esc(c[0]) + '</td><td class="num">' + c[1] + '</td><td class="num">' + (c[2] == null ? '—' : (c[2] / 10000).toFixed(3)) + '</td><td class="num">' + (c[3] / 10000).toFixed(3) + '</td></tr>';
    });
    $('comps-body').innerHTML = html;
  }

  function filtered() {
    var q = state.q.trim().toLowerCase();
    var list = state.tab === 'board' ? ROWS : LIVE;
    return list.filter(function (r) {
      if (q && r.name.toLowerCase().indexOf(q) === -1 && r.slug.toLowerCase().indexOf(q) === -1) return false;
      if (state.category && catText(r.category) !== state.category) return false;
      if (state.chain && (!r.chains || r.chains.indexOf(state.chain) === -1)) return false;
      if (state.watchOnly && state.tab === 'board' && !r.watch) return false;
      return true;
    });
  }

  function sorted(list) {
    var key = state.sort, dir = state.dir;
    function val(r) {
      if (key === 'rank') return r.rank == null ? 1e9 : r.rank;
      if (key === 'name') return r.name.toLowerCase();
      if (key === 'category') return catText(r.category).toLowerCase();
      if (key === 'tvl') return r.tvl;
      if (key === 'change') return r.change == null ? -1e9 : r.change;
      if (key === 'implied') return r.implied != null ? r.implied : (r.mcap != null ? r.mcap : -1);
      if (key === 'mcap') return r.mcap == null ? -1 : r.mcap;
      return r.rank == null ? 1e9 : r.rank;
    }
    return list.slice().sort(function (a, b) {
      var va = val(a), vb = val(b);
      if (va < vb) return -dir;
      if (va > vb) return dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function renderTable() {
    var list = sorted(filtered());
    var board = state.tab === 'board';
    var html = '';
    list.forEach(function (r) {
      if (board) {
        html += '<tr data-slug="' + esc(r.slug) + '" tabindex="0"><td class="num">' + r.rank + '</td>' +
          '<td><span class="name">' + esc(r.name) + '</span>' + (r.watch ? ' <span class="badge">Watchlist</span>' : '') + '<br><span class="slug">' + esc(r.slug) + '</span></td>' +
          '<td>' + esc(catText(r.category)) + '</td>' +
          '<td>' + esc(chainText(r.chains)) + '</td>' +
          '<td class="num">' + money(r.tvl) + '</td>' +
          '<td class="num ' + (r.change == null ? '' : r.change >= 0 ? 'up' : 'down') + '">' + pct(r.change) + '</td>' +
          '<td class="num strong">' + money(r.implied) + '</td></tr>';
      } else {
        html += '<tr><td class="num">—</td>' +
          '<td><span class="name">' + esc(r.name) + '</span><br><span class="slug">' + esc(r.slug) + '</span></td>' +
          '<td>' + esc(catText(r.category)) + '</td>' +
          '<td>' + esc(chainText(r.chains)) + '</td>' +
          '<td class="num">' + money(r.tvl) + '</td>' +
          '<td class="num ' + (r.change == null ? '' : r.change >= 0 ? 'up' : 'down') + '">' + pct(r.change) + '</td>' +
          '<td class="num strong">' + money(r.mcap) + '</td></tr>';
      }
    });
    tbody.innerHTML = html || '<tr><td colspan="7" class="empty">No protocols match these filters.</td></tr>';
    countLine.textContent = 'Showing ' + list.length + ' of ' + (board ? D.board_size : D.live_size) + (board ? ' pre-token protocols' : ' live-token protocols');
    var heads = document.querySelectorAll('#board-table th[data-sort]');
    heads.forEach(function (th) {
      var k = th.getAttribute('data-sort');
      var label = th.id === 'col-implied' ? (board ? 'Implied value' : 'Market cap') : th.getAttribute('data-label');
      th.classList.toggle('sorted', state.sort === k);
      th.textContent = label + (state.sort === k ? (state.dir === 1 ? ' ▲' : ' ▼') : '');
    });
  }

  function openDetail(slug) {
    var r = BY_SLUG[slug];
    if (!r) return;
    var recomputed = Math.max(1, Math.round(r.tvl * r.catMult * r.growthMult * r.matMult * r.chainMult));
    var comp = null;
    D.comps.forEach(function (c) { if (c[0] === catText(r.category)) comp = c; });
    var steps = window.FarmPlan ? window.FarmPlan.stepsFor(r) : [];
    var stepsHtml = steps.map(function (s, i) { return '<li><span class="step-n">' + (i + 1) + '</span><span>' + esc(s) + '</span></li>'; }).join('');
    detailBody.innerHTML =
      '<h2>' + esc(r.name) + ' <span class="rank-badge">#' + r.rank + '</span>' + (r.watch ? ' <span class="badge">Watchlist</span>' : '') + '</h2>' +
      '<p class="slug-line">' + esc(r.slug) + ' · ' + esc(catText(r.category)) + ' · ' + esc(chainText(r.chains)) + '</p>' +
      '<div class="facts">' +
      '<div><span>TVL</span><strong>' + money(r.tvl) + '</strong></div>' +
      '<div><span>7-day change</span><strong class="' + (r.change == null ? '' : r.change >= 0 ? 'up' : 'down') + '">' + pct(r.change) + '</strong></div>' +
      '<div><span>Age, no token</span><strong>' + ageText(r.age) + '</strong></div>' +
      '<div><span>Implied value</span><strong class="amber">' + money(r.implied) + '</strong></div>' +
      '</div>' +
      '<h3>How the implied value is built</h3>' +
      '<table class="breakdown"><tbody>' +
      '<tr><td>TVL</td><td class="num">' + money(r.tvl) + '</td></tr>' +
      '<tr><td>Category multiple · ' + esc(catText(r.category)) + ' (' + (comp ? (comp[1] === 1 ? '1 comparable' : comp[1] + ' comparables') : '0 comparables') + (comp && comp[2] != null ? ', median ' + (comp[2] / 10000).toFixed(3) : ', no comparables — global median') + ')</td><td class="num">× ' + r.catMult.toFixed(3) + '</td></tr>' +
      '<tr><td>Growth · 7-day ' + pct(r.change) + '</td><td class="num">× ' + r.growthMult.toFixed(3) + '</td></tr>' +
      '<tr><td>Maturity · ' + ageText(r.age) + ' with no token</td><td class="num">× ' + r.matMult.toFixed(3) + '</td></tr>' +
      '<tr><td>Chains · ' + r.chains.length + ' (' + esc(chainText(r.chains)) + ')</td><td class="num">× ' + r.chainMult.toFixed(3) + '</td></tr>' +
      '<tr><td>Implied value</td><td class="num strong">= ' + money(r.implied) + '</td></tr>' +
      '</tbody></table>' +
      '<p class="check">' + (recomputed === r.implied
        ? 'Recomputed from the numbers above: ' + money(recomputed) + ' — matches the board.'
        : 'Recomputed from the numbers above: ' + money(recomputed) + ' — differs from the board by ' + money(Math.abs(recomputed - r.implied)) + '.') + '</p>' +
      '<p class="note">Pre-token in the snapshot: no market cap, no CoinGecko id, no symbol recorded.</p>' +
      '<h3>Farm plan</h3>' +
      '<ol class="steps">' + stepsHtml + '</ol>';
    detail.showModal();
    setHash({ p: slug });
  }

  function closeDetail() {
    if (detail.open) detail.close();
    setHash({ p: null });
  }

  function parseHash() {
    var h = location.hash.replace(/^#/, '');
    var out = {};
    h.split('&').forEach(function (part) {
      var kv = part.split('=');
      if (kv.length === 2) out[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1]);
    });
    return out;
  }

  function setHash(patch) {
    var cur = parseHash();
    Object.keys(patch).forEach(function (k) {
      if (patch[k] == null) delete cur[k];
      else cur[k] = patch[k];
    });
    var s = Object.keys(cur).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(cur[k]); }).join('&');
    history.replaceState(null, '', s ? '#' + s : location.pathname + location.search);
  }

  function applyHash() {
    var h = parseHash();
    if (h.q != null) { state.q = h.q; $('f-search').value = h.q; }
    if (h.category != null) { state.category = h.category; $('f-category').value = h.category; }
    if (h.chain != null) { state.chain = h.chain; $('f-chain').value = h.chain; }
    if (h.tab === 'live' || h.tab === 'board') { state.tab = h.tab; }
    renderTable();
    syncTabs();
    if (h.p) openDetail(h.p);
  }

  function syncTabs() {
    $('tab-board').classList.toggle('active', state.tab === 'board');
    $('tab-live').classList.toggle('active', state.tab === 'live');
    $('f-watch').disabled = state.tab !== 'board';
  }

  function bind() {
    $('f-search').addEventListener('input', function (e) { state.q = e.target.value; renderTable(); setHash({ q: state.q || null }); });
    $('f-category').addEventListener('change', function (e) { state.category = e.target.value; renderTable(); setHash({ category: state.category || null }); });
    $('f-chain').addEventListener('change', function (e) { state.chain = e.target.value; renderTable(); setHash({ chain: state.chain || null }); });
    $('f-watch').addEventListener('change', function (e) { state.watchOnly = e.target.checked; renderTable(); });
    $('tab-board').addEventListener('click', function () { state.tab = 'board'; state.sort = 'rank'; state.dir = 1; syncTabs(); renderTable(); setHash({ tab: null }); });
    $('tab-live').addEventListener('click', function () { state.tab = 'live'; state.sort = 'implied'; state.dir = -1; syncTabs(); renderTable(); setHash({ tab: 'live' }); });
    document.querySelectorAll('#board-table th[data-sort]').forEach(function (th) {
      th.addEventListener('click', function () {
        var k = th.getAttribute('data-sort');
        if (state.sort === k) state.dir = -state.dir;
        else { state.sort = k; state.dir = (k === 'name' || k === 'category' || k === 'rank') ? 1 : -1; }
        renderTable();
      });
    });
    tbody.addEventListener('click', function (e) {
      var tr = e.target.closest('tr[data-slug]');
      if (tr) openDetail(tr.getAttribute('data-slug'));
    });
    tbody.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      var tr = e.target.closest('tr[data-slug]');
      if (tr) openDetail(tr.getAttribute('data-slug'));
    });
    $('detail-close').addEventListener('click', closeDetail);
    detail.addEventListener('click', function (e) { if (e.target === detail) closeDetail(); });
    detail.addEventListener('close', function () { setHash({ p: null }); });
    window.addEventListener('hashchange', applyHash);
  }

  fillMeta();
  fillOptions();
  renderModel();
  bind();
  applyHash();
})();
