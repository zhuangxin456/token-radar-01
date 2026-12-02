// Token Radar dashboard: a static page over window.RADAR (../data.js). No fetch, no network.
// Views: the ranked board (filterable, sortable), one detail view per protocol with the model's
// arithmetic and the farm plan, a live-token view priced by the market itself, and a model lab
// that re-ranks the board live under changed constants.
(function () {
  'use strict';
  var DATA = window.RADAR;
  var app = document.getElementById('board');
  if (!DATA || !app) return;

  // ---------- formatting ----------
  function fmtUsd(n) {
    if (n === null || n === undefined) return '—';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + Math.round(n);
  }
  function fmtFull(n) {
    return n === null || n === undefined ? '—' : '$' + Math.round(n).toLocaleString('en-US');
  }
  function fmtPct(n) {
    if (n === null || n === undefined) return '—';
    return (n > 0 ? '+' : '') + n.toFixed(1) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days < 30) return days + 'd';
    if (days < 365) return Math.round(days / 30.4) + ' mo';
    return (days / 365).toFixed(1) + ' yrs';
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  // ---------- the model, recomputed in the page for the lab ----------
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function impliedOf(row, m) {
    var g = clamp(row.change_7d === null ? 0 : row.change_7d, m.growth_floor, m.growth_cap);
    var gm = 1 + (g / 100) * m.growth_weight;
    var age = row.age_days === null ? m.unknown_age_days : row.age_days;
    var mm = m.maturity_floor + (clamp(age, 0, m.maturity_days) / m.maturity_days) * m.maturity_range;
    var bm = 1 + Math.min(Math.max(row.chains.length - 1, 0), m.breadth_cap_chains) * m.breadth_per_chain;
    return Math.max(1, Math.round(row.tvl_usd * row.peer_multiple * gm * mm * bm));
  }

  // ---------- farm plans: the same derivation lib/model.ts writes into board.json ----------
  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) return 'Deposit $' + capital + ' of USDC into a ' + name + ' curated vault on ' + chain + '; vault shares are the position curators reward first.';
    if (c.indexOf('lend') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ', then borrow a small amount once against it so both sides of the market see the wallet.';
    if (c.indexOf('cdp') >= 0) return 'Open a $' + capital + ' collateral position on ' + name + ' on ' + chain + ' and mint a small amount of its stablecoin against it.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Provide $' + capital + " of liquidity to " + name + "'s main pool on " + chain + ' and make a few swaps through the same interface.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and put the bridged funds to work in one app on the far side.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return "Stake $" + capital + " of the chain's staking asset through " + name + ' and keep the liquid receipt in the wallet.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ', open one small hedged trade and leave the account funded.';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' and take one position in a liquid market on ' + name + '.';
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + ' and hold it in the wallet.';
    if (c.indexOf('rwa') >= 0) return 'Mint $' + capital + ' of ' + name + "'s yield asset on " + chain + ' and hold it; real-world-asset holders are counted by balance and by days held.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy to expiry.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function weeklyFor(p) {
    var c = (p.category || '').toLowerCase();
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) return ' rebalance between two of its vaults or top the position up by a few dollars';
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return ' adjust the position once: repay a little, borrow a little, or add collateral';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0) return ' make one swap and re-add the proceeds to the pool';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return ' open and close one small trade so the account stays active';
    if (c.indexOf('bridge') >= 0) return ' bridge a small amount in the other direction';
    return ' repeat the core action with a small amount';
  }
  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s += ' Hold the position and check the protocol\'s own page.';
    return s;
  }
  function farmSteps(p) {
    var chain = chainOf(p);
    var second = p.chains && p.chains.length > 1 ? p.chains[1] : null;
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    return [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm with, keep its seed phrase offline, and never farm from a wallet that holds your savings.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
      { text: actionFor(p, capital, chain), cost: '$' + capital + ' of capital and about $' + (capital >= 150 ? 8 : 4) + ' of gas', time: '15 minutes to set up' },
      { text: second !== null ? 'Repeat a smaller version of the same position on ' + second + ", the protocol's second chain: multi-chain users are the cohort most launches describe in their criteria." : 'Stay on ' + chain + ' and deepen the same position rather than spreading thin: one chain, done properly, beats five dust balances.', cost: 'about $' + Math.max(25, Math.round(capital / 2)) + ' of capital and a few dollars of gas', time: '10 minutes' },
      { text: 'Once a week,' + weeklyFor(p) + ", and open the protocol's own points or rewards page to confirm the wallet is being counted.", cost: 'about $2 of gas a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity appears in more than one snapshot, and screenshot the position monthly as your own record.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
      { text: 'When a launch is announced, claim only from the link the protocol publishes on its own site or verified account, and log the wallet, dates and transactions so you can unwind cleanly.', cost: 'no fee to check, and never pay anyone to claim', time: '10 minutes' }
    ].map(stepText);
  }

  // ---------- state (one object for every view; the hash mirrors it so
  // screenshots and shared links can deep-link a view, sort included) ----------
  var SORT_KEYS = ['name', 'tvl', 'change', 'mult', 'implied', 'age'];
  var state = {
    q: '', category: 'all', chain: 'all', tab: 'pre', sort: 'implied', dir: -1, slug: null,
    labW: {
      growth_weight: DATA.model.growth_weight,
      maturity_floor: DATA.model.maturity_floor,
      breadth_per_chain: DATA.model.breadth_per_chain
    },
    boardScroll: 0
  };
  var R = {}; // live references to the controls and regions that update in place
  function readHash() {
    var h = location.hash.replace(/^#\/?/, '');
    var parts = h.split('/');
    state.slug = null;
    if (parts[0] === 'protocol' && parts[1]) { state.slug = decodeURIComponent(parts[1]); return; }
    var params = new URLSearchParams(h.indexOf('?') >= 0 ? h.slice(h.indexOf('?')) : '');
    state.q = params.get('q') || '';
    state.category = params.get('cat') || 'all';
    state.chain = params.get('chain') || 'all';
    state.tab = params.get('tab') || 'pre';
    var sk = params.get('sort');
    state.sort = SORT_KEYS.indexOf(sk) >= 0 ? sk : 'implied';
    var d = parseInt(params.get('dir') || '', 10);
    state.dir = (d === 1 || d === -1) ? d : -1;
  }
  function boardHash() {
    var p = new URLSearchParams();
    if (state.q) p.set('q', state.q);
    if (state.category !== 'all') p.set('cat', state.category);
    if (state.chain !== 'all') p.set('chain', state.chain);
    if (state.tab !== 'pre') p.set('tab', state.tab);
    if (state.sort !== 'implied') p.set('sort', state.sort);
    if (state.dir !== -1) p.set('dir', String(state.dir));
    var s = p.toString();
    return '#/' + (s ? '?' + s : '');
  }
  function syncHash() {
    // replaceState can throw on file:// pages in some browsers; the URL is a
    // mirror of state, never the source of truth, so a failure is harmless.
    try {
      history.replaceState(null, '', state.slug ? '#/protocol/' + state.slug : boardHash());
    } catch (e) { /* keep the state, drop the mirror */ }
  }
  function goDetail(slug) {
    state.boardScroll = window.scrollY || 0;
    location.hash = '#/protocol/' + slug;
  }
  function isFiltered() {
    return !!state.q || state.category !== 'all' || state.chain !== 'all';
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined) return;
      if (k === 'text') node.textContent = v;
      else if (k === 'html') node.innerHTML = v;
      else if (k.indexOf('on') === 0 && typeof v === 'function') node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v);
    });
    if (children) (Array.isArray(children) ? children : [children]).forEach(function (c) {
      if (c === null || c === undefined) return;
      node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return node;
  }

  function filtered() {
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && r.chains.indexOf(state.chain) < 0) return false;
      if (state.q && (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().indexOf(state.q.toLowerCase()) < 0) return false;
      return true;
    });
  }
  function sorted(list) {
    var key = state.sort, dir = state.dir;
    return list.slice().sort(function (a, b) {
      if (key === 'name') {
        var va = a.name.toLowerCase(), vb = b.name.toLowerCase();
        return (va < vb ? -1 : va > vb ? 1 : 0) * (dir === -1 ? 1 : -1);
      }
      var x, y;
      if (key === 'change') { x = a.change_7d === null ? -9999 : a.change_7d; y = b.change_7d === null ? -9999 : b.change_7d; }
      else if (key === 'tvl') { x = a.tvl_usd; y = b.tvl_usd; }
      else if (key === 'mult') { x = a.peer_multiple; y = b.peer_multiple; }
      else if (key === 'age') { x = a.age_days === null ? -1 : a.age_days; y = b.age_days === null ? -1 : b.age_days; }
      else { x = a.implied_value_usd; y = b.implied_value_usd; }
      return (x - y) * (dir === -1 ? -1 : 1);
    });
  }

  // ---------- header ----------
  function stat(v, label) {
    return el('div', { class: 'stat' }, [el('span', { class: 'stat-v', text: v }), el('span', { class: 'stat-l', text: label })]);
  }
  function header() {
    var totalImplied = DATA.rows.reduce(function (s, r) { return s + r.implied_value_usd; }, 0);
    var totalTvl = DATA.rows.reduce(function (s, r) { return s + r.tvl_usd; }, 0);
    return el('header', { class: 'masthead' }, [
      el('div', { class: 'brand' }, [
        el('div', { class: 'radar-mark', 'aria-hidden': 'true', text: '◎' }),
        el('div', {}, [
          el('h1', { text: 'TOKEN RADAR' }),
          el('p', { class: 'tagline', text: 'Pre-token protocols, priced before they launch.' })
        ])
      ]),
      el('p', { class: 'lede', html: 'Every protocol DefiLlama tracks that still has <strong>no token</strong> — found, priced off the market its traded peers already set, and ranked by what its launch would be worth. Each row carries the arithmetic and a farm plan, so the board can be checked, not just believed.' }),
      el('div', { class: 'stats' }, [
        stat(String(DATA.watchlist_size), 'on the $50M+ watchlist'),
        stat(String(DATA.board_size), 'pre-token rows ranked'),
        stat(String(DATA.early_size), 'found below the floor'),
        stat(fmtUsd(totalTvl), 'TVL under watch'),
        stat(fmtUsd(totalImplied), 'total implied launch value')
      ]),
      el('p', { class: 'source', text: 'Snapshot: ' + DATA.source + ' · Model ' + DATA.model_version + ' · Renders offline; every figure recomputes from the snapshot.' })
    ]);
  }

  // ---------- podium (the top three of the rows the current filter leaves,
  // so it can never quietly show protocols the user just filtered out) ----------
  function podiumEl() {
    var top = filtered().slice().sort(function (a, b) { return b.implied_value_usd - a.implied_value_usd; }).slice(0, 3);
    if (top.length === 0) return el('div', {});
    var cards = top.map(function (r, i) {
      return el('article', { class: 'podium-card rank-' + (i + 1), tabindex: '0', 'data-fslug': r.slug, onclick: function () { goDetail(r.slug); }, onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goDetail(r.slug); } } }, [
        el('div', { class: 'podium-rank', text: '#' + r.rank }),
        el('h3', { text: r.name }),
        el('p', { class: 'podium-cat', text: (r.category || 'Other') + ' · ' + r.chains.length + ' chains' }),
        el('p', { class: 'podium-val', text: fmtUsd(r.implied_value_usd) }),
        el('p', { class: 'podium-sub', text: 'implied launch value on ' + fmtUsd(r.tvl_usd) + ' TVL' }),
        el('p', { class: 'podium-chg ' + (r.change_7d !== null && r.change_7d < 0 ? 'neg' : 'pos'), text: '7d TVL ' + fmtPct(r.change_7d) })
      ]);
    });
    var wrap = el('div', {}, []);
    if (isFiltered()) wrap.appendChild(el('p', { class: 'podium-note', text: 'Top three in the current filter' }));
    wrap.appendChild(el('section', { class: 'podium', 'aria-label': 'Top three' }, cards));
    return wrap;
  }

  // ---------- controls (built once per board mount and never rebuilt, so
  // the search box keeps focus and an IME composition is never interrupted;
  // only the podium and the table region update when state changes) ----------
  function controls() {
    var cats = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chains = Array.from(new Set(DATA.rows.reduce(function (a, r) { return a.concat(r.chains); }, []))).sort();
    var search = el('input', { type: 'search', placeholder: 'Search protocols…', value: state.q, 'aria-label': 'Search protocols' });
    var deb = null;
    function applySearch() {
      if (deb) { clearTimeout(deb); deb = null; }
      state.q = search.value;
      syncHash();
      updateBoard();
    }
    search.addEventListener('input', function () {
      if (deb) clearTimeout(deb);
      deb = setTimeout(applySearch, 140);
    });
    search.addEventListener('compositionend', applySearch);
    var catSel = el('select', { 'aria-label': 'Filter by category' },
      [el('option', { value: 'all', text: 'All categories' })].concat(cats.map(function (c) {
        return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null });
      })));
    catSel.value = state.category;
    catSel.addEventListener('change', function () { state.category = catSel.value; syncHash(); updateBoard(); });
    var chainSel = el('select', { 'aria-label': 'Filter by chain' },
      [el('option', { value: 'all', text: 'All chains' })].concat(chains.map(function (c) {
        return el('option', { value: c, text: c, selected: c === state.chain ? 'selected' : null });
      })));
    chainSel.value = state.chain;
    chainSel.addEventListener('change', function () { state.chain = chainSel.value; syncHash(); updateBoard(); });
    var preBtn = el('button', { type: 'button', class: 'tab' + (state.tab === 'pre' ? ' on' : ''), text: 'Pre-token board', onclick: function () { if (state.tab !== 'pre') { state.tab = 'pre'; syncHash(); updateBoard(); } } });
    var liveBtn = el('button', { type: 'button', class: 'tab' + (state.tab === 'live' ? ' on' : ''), text: 'Live tokens (the peer market)', onclick: function () { if (state.tab !== 'live') { state.tab = 'live'; syncHash(); updateBoard(); } } });
    var filters = el('span', { class: 'filters' + (state.tab === 'live' ? ' off' : '') }, [search, catSel, chainSel]);
    R.search = search; R.catSel = catSel; R.chainSel = chainSel;
    R.preBtn = preBtn; R.liveBtn = liveBtn; R.filters = filters;
    return el('div', { class: 'controls' }, [filters, el('div', { class: 'tabs' }, [preBtn, liveBtn])]);
  }
  function clearFilters() {
    state.q = ''; state.category = 'all'; state.chain = 'all';
    if (R.search) R.search.value = '';
    if (R.catSel) R.catSel.value = 'all';
    if (R.chainSel) R.chainSel.value = 'all';
    syncHash();
    updateBoard();
  }

  // ---------- board table ----------
  function sortTh(key, label) {
    var active = state.sort === key;
    // 'name' with dir -1 sorts A→Z (ascending); every numeric key with dir -1
    // sorts largest first (descending). The arrow and aria-sort must say the
    // same thing the sort actually does.
    var ascending = active && ((key === 'name' && state.dir === -1) || (key !== 'name' && state.dir === 1));
    var arrow = active ? (ascending ? ' ↑' : ' ↓') : '';
    var thAttrs = active ? { 'aria-sort': ascending ? 'ascending' : 'descending' } : {};
    return el('th', thAttrs, el('button', { type: 'button', class: 'sortbtn', 'data-fkey': 'sort:' + key, text: label + arrow, onclick: function () {
      if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; }
      syncHash();
      updateBoard();
    } }));
  }
  function boardTable() {
    var list = sorted(filtered());
    if (list.length === 0) {
      return el('div', { class: 'empty' }, [
        el('p', { text: 'No protocol matches those filters.' }),
        el('button', { type: 'button', class: 'button', text: 'Clear filters', onclick: function () { clearFilters(); } })
      ]);
    }
    var maxImplied = Math.max.apply(null, DATA.rows.map(function (r) { return r.implied_value_usd; }));
    var table = el('table', { class: 'board' }, [
      el('thead', {}, el('tr', {}, [
        el('th', { text: '#' }), sortTh('name', 'Protocol'), sortTh('tvl', 'TVL'), sortTh('change', '7d'),
        sortTh('mult', 'Peer ×'), sortTh('implied', 'Implied value'), sortTh('age', 'Age'), el('th', { text: 'Chains' })
      ])),
      el('tbody', {}, list.map(function (r) {
        return el('tr', { tabindex: '0', 'data-slug': r.slug, onclick: function () { goDetail(r.slug); }, onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goDetail(r.slug); } } }, [
          el('td', { class: 'rank', text: String(r.rank) }),
          el('td', { class: 'proto' }, [el('span', { class: 'pname', text: r.name }), el('span', { class: 'pcat', text: r.category || 'Other' })]),
          el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
          el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d < 0 ? 'neg' : 'pos'), text: fmtPct(r.change_7d) }),
          el('td', { class: 'num', text: r.peer_multiple.toFixed(2) + '×' }),
          el('td', { class: 'num implied' }, [
            el('span', { class: 'ival', text: fmtUsd(r.implied_value_usd) }),
            el('span', { class: 'bar' }, el('span', { class: 'bar-fill', style: 'width:' + Math.max(1.5, (r.implied_value_usd / maxImplied) * 100) + '%' }))
          ]),
          el('td', { class: 'num', text: fmtAge(r.age_days) }),
          el('td', { class: 'num', text: String(r.chains.length) })
        ]);
      }))
    ]);
    return el('div', {}, [
      el('p', { class: 'count', text: list.length + ' of ' + DATA.board_size + ' rows · click a row for its detail and farm plan' }),
      el('div', { class: 'table-wrap' }, [table])
    ]);
  }

  // ---------- live table ----------
  function liveTable() {
    return el('div', {}, [
      el('p', { class: 'count', text: 'These protocols already trade. The radar does not price them — the market does — but their mcap/TVL ratios are the peer evidence the pre-token board is priced from. Search and filters apply to the pre-token board only, so they are hidden here.' }),
      el('div', { class: 'table-wrap' }, [el('table', { class: 'board' }, [
        el('thead', {}, el('tr', {}, [el('th', { text: 'Protocol' }), el('th', { text: 'Status' }), el('th', { text: 'Market cap' }), el('th', { text: 'TVL' }), el('th', { text: 'mcap × TVL' }), el('th', { text: '7d' })])),
        el('tbody', {}, DATA.live.map(function (r) {
          return el('tr', {}, [
            el('td', { class: 'proto' }, [el('span', { class: 'pname', text: r.name }), el('span', { class: 'pcat', text: r.category || 'Other' })]),
            el('td', { text: 'live' }),
            el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
            el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
            el('td', { class: 'num', text: r.mcap_usd && r.tvl_usd ? (r.mcap_usd / r.tvl_usd).toFixed(2) + '×' : '—' }),
            el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d < 0 ? 'neg' : 'pos'), text: fmtPct(r.change_7d) })
          ]);
        }))
      ])
      ])
    ]);
  }

  // ---------- detail ----------
  function fact(k, v) { return el('div', { class: 'fact' }, [el('dt', { text: k }), el('dd', { text: v })]); }
  function backBtn() {
    return el('button', { type: 'button', class: 'button back', text: '← Back to the board', onclick: function () { location.hash = boardHash(); } });
  }
  function detail(slug) {
    var r = null;
    DATA.rows.forEach(function (x) { if (x.slug === slug) r = x; });
    if (!r) return el('div', { class: 'empty' }, [el('p', { text: 'That protocol is not on the board.' }), backBtn()]);
    var base = r.tvl_usd * r.peer_multiple;
    var steps = farmSteps(r);
    function multRow(label, value, note) {
      return el('div', { class: 'mult-row' }, [
        el('span', { class: 'mult-label', text: label }),
        el('span', { class: 'mult-bar' }, el('span', { class: 'mult-fill', style: 'width:' + Math.min(100, Math.max(4, value * 50)) + '%' })),
        el('span', { class: 'mult-val', text: value.toFixed(3) + '×' }),
        el('span', { class: 'mult-note', text: note })
      ]);
    }
    return el('section', { class: 'detail' }, [
      backBtn(),
      el('div', { class: 'detail-head' }, [
        el('div', {}, [
          el('p', { class: 'detail-rank', text: 'RANK #' + r.rank + ' OF ' + DATA.board_size }),
          el('h2', { text: r.name }),
          el('p', { class: 'detail-cat', text: (r.category || 'Other') + ' · pre-token · tracked since ' + (r.listed_at || 'unknown') + ' · ' + fmtAge(r.age_days) + ' old' })
        ]),
        el('div', { class: 'detail-val' }, [
          el('span', { class: 'dv-v', text: fmtFull(r.implied_value_usd) }),
          el('span', { class: 'dv-l', text: 'implied launch value' })
        ])
      ]),
      el('div', { class: 'detail-grid' }, [
        el('div', { class: 'card' }, [
          el('h3', { text: 'Why this price' }),
          el('p', { class: 'arith', html: 'TVL <strong>' + fmtFull(r.tvl_usd) + '</strong> × peer multiple <strong>' + r.peer_multiple.toFixed(2) + '×</strong> (median of ' + r.peers + ' traded ' + esc(r.category || 'peer') + ' protocols) = <strong>' + fmtFull(Math.round(base)) + '</strong> before adjustments.' }),
          multRow('Growth (7d TVL ' + fmtPct(r.change_7d) + ')', r.growth_multiplier, 'one week of momentum, weighted ' + DATA.model.growth_weight),
          multRow('Maturity (' + fmtAge(r.age_days) + ')', r.maturity_multiplier, 'older protocols launch likelier, and price as going concerns'),
          multRow('Breadth (' + r.chains.length + ' chains)', r.breadth_multiplier, 'each extra chain is distribution a launch can price in'),
          el('p', { class: 'arith total', html: 'Implied value: <strong>' + fmtFull(r.implied_value_usd) + '</strong>' })
        ]),
        el('div', { class: 'card' }, [
          el('h3', { text: 'The protocol' }),
          el('dl', { class: 'facts' }, [
            fact('TVL', fmtFull(r.tvl_usd)), fact('7d change', fmtPct(r.change_7d)),
            fact('Category', r.category || 'Other'), fact('Age', fmtAge(r.age_days) + (r.age_days !== null ? ' (' + r.age_days + ' days)' : '')),
            fact('Chains (' + r.chains.length + ')', r.chains.join(', ') || '—'),
            fact('DefiLlama slug', r.slug)
          ]),
          el('p', { class: 'hint', text: 'Look the protocol up on DefiLlama by its slug for live figures; this board prices the frozen snapshot dated ' + DATA.as_of + '.' })
        ])
      ]),
      el('div', { class: 'card farm' }, [
        el('h3', { text: 'Farm plan — how to be counted if ' + r.name + ' launches' }),
        el('ol', { class: 'steps' }, steps.map(function (s) { return el('li', { text: s }); })),
        el('p', { class: 'hint', text: 'A plan is a hypothesis about criteria, not a promise of an airdrop. Never farm with money you cannot leave in place for months.' })
      ])
    ]);
  }

  // ---------- methodology + lab ----------
  function methodology() {
    var m = DATA.model;
    return el('section', { class: 'method card' }, [
      el('h3', { text: 'How the radar prices a launch (' + DATA.model_version + ')' }),
      el('p', { html: '<strong>Peer multiple.</strong> Protocols that already trade set the price of TVL: within each category, the median market-cap ÷ TVL of traded protocols is what one dollar of TVL is worth there. A pre-token protocol is priced at its own category\'s median — never a single flat guess, and never its own name.' }),
      el('p', { html: '<strong>Three adjustments.</strong> Momentum: 7-day TVL change, clamped to [' + m.growth_floor + '%, +' + m.growth_cap + '%] and weighted ' + m.growth_weight + '. Maturity: ' + m.maturity_floor + '–' + (m.maturity_floor + m.maturity_range).toFixed(2) + ' over three years of tracked history. Breadth: +' + (m.breadth_per_chain * 100).toFixed(1) + '% per extra chain, up to ' + m.breadth_cap_chains + '.' }),
      el('p', { html: '<strong>Coverage.</strong> The board ranks all ' + DATA.watchlist_size + ' watchlist protocols (TVL ≥ ' + fmtUsd(DATA.floor_usd) + ', no token, not a wrapped or staked product) plus the ' + DATA.early_size + ' largest pre-token protocols below that floor — the early radar. Wrapped, staked, bridged and exchange products of tokens that already trade are excluded: they are not launches waiting to happen.' }),
      el('p', { class: 'hint', text: 'Every figure on this page recomputes from the sealed snapshot. Implied value is a model, stated so it can be argued with — the lab below lets you change its weights and watch the board re-rank.' })
    ]);
  }
  function labModel() {
    var m = {};
    Object.keys(DATA.model).forEach(function (k) { m[k] = DATA.model[k]; });
    Object.keys(state.labW).forEach(function (k) { m[k] = state.labW[k]; });
    return m;
  }
  function drawLab() {
    if (!R.labOut) return;
    var m = labModel();
    var ranked = DATA.rows.map(function (r) { return { name: r.name, slug: r.slug, v: impliedOf(r, m) }; })
      .sort(function (a, b) { return b.v - a.v; }).slice(0, 10);
    R.labOut.innerHTML = '';
    R.labOut.appendChild(el('ol', { class: 'lab-list' }, ranked.map(function (r, i) {
      return el('li', {}, [
        el('span', { class: 'lab-rank', text: '#' + (i + 1) }),
        el('a', { href: '#/protocol/' + r.slug, text: r.name }),
        el('span', { class: 'lab-ival', text: fmtUsd(r.v) })
      ]);
    })));
  }
  function lab() {
    var out = el('div', { class: 'lab-out' });
    R.labOut = out;
    function slider(label, key, min, max, step, fmt) {
      var val = el('span', { class: 'lab-val', text: fmt(state.labW[key]) });
      var input = el('input', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(state.labW[key]), 'aria-label': label });
      input.addEventListener('input', function () { state.labW[key] = parseFloat(input.value); val.textContent = fmt(state.labW[key]); drawLab(); });
      return el('label', { class: 'lab-row' }, [el('span', { class: 'lab-label', text: label }), input, val]);
    }
    var box = el('section', { class: 'method card lab' }, [
      el('h3', { text: 'Model lab — argue with the weights' }),
      slider('Growth weight', 'growth_weight', 0, 1, 0.05, function (v) { return v.toFixed(2); }),
      slider('Maturity floor', 'maturity_floor', 0.3, 1, 0.05, function (v) { return v.toFixed(2); }),
      slider('Breadth per chain', 'breadth_per_chain', 0, 0.05, 0.002, function (v) { return (v * 100).toFixed(1) + '%'; }),
      out
    ]);
    drawLab();
    return box;
  }

  function footer() {
    return el('footer', { class: 'foot' }, [
      el('p', { text: 'Token Radar · ' + DATA.model_version + ' · Data: ' + DATA.source + ' · Nothing here is financial advice; implied values are a stated model\'s output, not a forecast.' })
    ]);
  }

  // ---------- rendering: the skeleton is mounted once per view; board
  // interactions update only the podium and the table region in place, so
  // focus, IME composition, scroll and lab weights all survive them ----------
  var view = null; // 'board' | 'detail'
  function updateBoard() {
    if (view !== 'board' || !R.main) return;
    var ae = document.activeElement;
    var fkey = ae && ae.getAttribute ? ae.getAttribute('data-fkey') : null;
    var fslug = ae && ae.getAttribute ? ae.getAttribute('data-fslug') : null;
    R.podium.innerHTML = '';
    R.podium.appendChild(podiumEl());
    R.main.innerHTML = '';
    R.main.appendChild(state.tab === 'live' ? liveTable() : boardTable());
    if (R.preBtn) R.preBtn.className = 'tab' + (state.tab === 'pre' ? ' on' : '');
    if (R.liveBtn) R.liveBtn.className = 'tab' + (state.tab === 'live' ? ' on' : '');
    if (R.filters) R.filters.className = 'filters' + (state.tab === 'live' ? ' off' : '');
    var inert = state.tab === 'live';
    if (R.search) R.search.disabled = inert;
    if (R.catSel) R.catSel.disabled = inert;
    if (R.chainSel) R.chainSel.disabled = inert;
    if (fkey) {
      var n = R.main.querySelector('[data-fkey="' + fkey + '"]');
      if (n) n.focus({ preventScroll: true });
    } else if (fslug) {
      var c = R.podium.querySelector('[data-fslug="' + fslug + '"]');
      if (c) c.focus({ preventScroll: true });
    }
  }
  function mountBoard() {
    app.innerHTML = '';
    R = {};
    app.appendChild(header());
    R.podium = el('div', {});
    app.appendChild(R.podium);
    app.appendChild(controls());
    R.main = el('div', {});
    app.appendChild(R.main);
    app.appendChild(methodology());
    app.appendChild(lab());
    app.appendChild(footer());
    view = 'board';
    updateBoard();
  }
  function mountDetail() {
    app.innerHTML = '';
    R = {};
    app.appendChild(header());
    app.appendChild(detail(state.slug));
    app.appendChild(footer());
    view = 'detail';
  }
  function route() {
    readHash();
    if (state.slug) {
      mountDetail();
      window.scrollTo(0, 0);
    } else {
      var restore = view === 'detail';
      mountBoard();
      window.scrollTo(0, restore ? state.boardScroll : 0);
    }
    app.setAttribute('aria-busy', 'false');
  }
  window.addEventListener('hashchange', route);
  route();
})();
