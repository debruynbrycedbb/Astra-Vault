// Lobby, header, modals and the Earth view. Reads Game.state, acts through Game.act().
import Game from './game.js?v=7';
import { getMachine, spriteStyle } from './slots.js?v=7';
import { sfx } from './sound.js?v=7';
import { buildBeer, renderBeer, renderBuzzChip, setBeerUI } from './beer.js?v=7';
import { buildBond, renderBond, setBondUI } from './bond.js?v=7';
import { buildMarket, renderMarket, setMarketUI } from './market.js?v=7';
import { startFeed } from './feed.js?v=7';

const $ = (s) => document.querySelector(s);
const fmt = (x) => Game.fmt(x);
let current = null; // machine on screen
let from3d = false; // true while the player is in the 3D station (or a machine opened from it)
let station = null; // the 3D station once loaded

const ui = {
  modal(html) {
    const m = $('#modal');
    m.querySelector('.body').innerHTML = html;
    m.hidden = false;
  },
  closeModal() { $('#modal').hidden = true; },
  toast(text) {
    const t = $('#toast');
    t.textContent = text;
    t.hidden = false;
    clearTimeout(ui._toast);
    ui._toast = setTimeout(() => { t.hidden = true; }, 3200);
  },
  refresh() { renderHeader(); if (!$('#lobby').hidden) renderLobby(); renderBeer($('#beer')); renderBond($('#bond')); renderMarket($('#market')); },
};

// ---------------------------------------------------------------- header
function renderHeader() {
  const shown = current && current.shownWallet != null ? current.shownWallet : Game.state.wallet;
  $('#wallet').textContent = fmt(shown);
  $('#mute').textContent = Game.state.muted ? '🔇' : '🔊';
  renderBuzzChip($('#buzz'));
}

// ---------------------------------------------------------------- lobby
const MACHINE_BLURB = {
  galactic: 'Starfighters, saucers and black-hole wilds on 5 reels × 4 rows. Bonus: 5 free spins with a wild reel.',
  deepsea: 'Marlin, mahi-mahi and golden-lure wilds on 5 reels × 3 rows. Bonus: 7 free spins where bonus cards turn wild.',
};

function renderLobby() {
  const st = Game.state;
  $('#stats').innerHTML = `
    <div class="stat"><span>Wallet</span><b>${fmt(st.wallet)} CR</b></div>
    <div class="stat"><span>In bond</span><b>${fmt(Game.bondTotal())} CR</b></div>
    <div class="stat"><span>Biggest win</span><b>${fmt(st.stats.biggestWin)} CR</b></div>
    <div class="stat"><span>Spins</span><b>${st.stats.spins.toLocaleString('en-US')}</b></div>`;

  const cards = Object.entries(Game.CONFIG.slots).map(([id, s]) => `
    <button class="card machine-card" data-go="${id}">
      <div class="thumb thumb-${id}" style="background-image:url('${id === 'galactic' ? 'assets/img/galactic-reels.jpg?v=1' : 'assets/img/deep-sea-reels.jpg?v=1'}')"></div>
      <h3>${s.name}</h3>
      <p>${MACHINE_BLURB[id]}</p>
      <div class="jp-row"><span>Grand</span><b>${fmt(st.jackpots[id].grand)}</b><span>Major</span><b>${fmt(st.jackpots[id].major)}</b></div>
      <div class="play">PLAY ▶</div>
    </button>`).join('');
  const box = $('#machines');
  if (box.dataset.sig !== cards) { box.innerHTML = cards; box.dataset.sig = cards; }

  // safety net
  const sp = $('#stipend');
  const broke = st.wallet < Game.CONFIG.stipend.below;
  sp.hidden = !broke;
  if (broke) {
    const wait = Game.stipendWait();
    sp.innerHTML = wait > 0
      ? `<b>Wallet empty.</b> The crew stipend of ${fmt(Game.CONFIG.stipend.amount)} CR is ready in <b>${clock(wait)}</b>.`
      : `<b>Wallet empty.</b> The station crew can spot you ${fmt(Game.CONFIG.stipend.amount)} CR (once an hour). <button class="btn" id="take-stipend">Take stipend</button>`;
    const b = $('#take-stipend');
    if (b) b.onclick = () => { const r = Game.act('stipend'); if (!r.ok) ui.toast(r.reason); sfx.win(); ui.refresh(); };
  }

  const bo = Game.bondInfo();
  $('#bond-card-state').innerHTML = bo.total > 0
    ? `<b class="on">${fmt(bo.total)} CR in the bond</b> · next payout ${fmt(bo.perPeriod)} CR in ${Game.clock(bo.nextPayoutMs)}`
    : `Your tier: <b>${bo.tier.name} · ${(bo.tier.rate * 100).toFixed(1).replace(/\.0$/, '')}%</b> per 15 min`;

  const mi = Game.marketInfo();
  const mst = mi.status.state;
  $('#market-card-state').innerHTML = (mi.price ? `BTC <b>$${Game.usd(mi.price)}</b> · ${mst === 'live' ? '<b class="on">live</b>' : mst}` : mi.status.text)
    + (mi.positions.length ? ` · ${mi.positions.length} open, worth <b>${fmt(mi.openValue)} CR</b>` : '');

  const bi = Game.beerInfo();
  $('#beer-card-state').innerHTML = bi.level
    ? `<b class="on">Buzz ×${bi.level} active</b> · wears off in ${Game.clock(bi.timers[0])}`
    : bi.atLimit ? `Limit reached · next beer in ${Game.clock(bi.waitMs)}` : `Next beer: <b>${fmt(bi.price)} CR</b> · ${bi.inWindow}/${Game.CONFIG.beer.maxPerWindow} in the last 30 min`;

  const feed = st.feed.slice(0, 12).map((f) => `<div class="row ${f.kind || ''}"><time>${new Date(f.t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time><span>${escapeHTML(f.text)}</span></div>`).join('');
  if ($('#feed').dataset.sig !== feed) { $('#feed').innerHTML = feed; $('#feed').dataset.sig = feed; }
}

function clock(ms) {
  const s = Math.ceil(ms / 1000), m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}
const escapeHTML = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------------------------------------------------------------- routing
function show(route) {
  if (current) { current.stop(); current.el.remove(); current = null; }
  ui.closeModal();
  const id = Game.CONFIG.slots[route] ? route : null;
  const beer = route === 'beer';
  const bond = route === 'bond';
  const market = route === 'market';
  const in3d = route === 'station';
  if (in3d) from3d = true;
  else if (!id && !beer && !bond && !market) from3d = false;
  document.body.classList.toggle('in-3d', from3d);
  $('#world').hidden = !from3d;
  $('#world').classList.toggle('dim', from3d && !in3d);
  if (in3d) openStation3d(); else if (station) station.pause();
  $('#market').hidden = !market;
  $('#lobby').hidden = !!id || beer || bond || market || in3d;
  $('#bond').hidden = !bond;
  $('#machine').hidden = !id;
  $('#beer').hidden = !beer;
  $('#back').hidden = !id && !beer && !bond && !market && !in3d;
  $('#back').textContent = from3d && !in3d ? '◀ Station' : '◀ Lobby';
  document.body.classList.toggle('in-machine', !!id);
  if (market) {
    if (!$('#market').firstChild) buildMarket($('#market'));
    scrollTo(0, 0);
    renderMarket($('#market'));
  }
  if (bond) {
    if (!$('#bond').firstChild) buildBond($('#bond'));
    renderBond($('#bond'));
    scrollTo(0, 0);
  }
  if (beer) {
    if (!$('#beer').firstChild) buildBeer($('#beer'));
    renderBeer($('#beer'));
    scrollTo(0, 0);
  }
  if (id) {
    current = getMachine(id, ui);
    $('#machine').appendChild(current.el);
    current.render();
    current.fit();
    requestAnimationFrame(() => current && current.fit());
  } else if (!beer && !bond && !market && !in3d) {
    renderLobby();
    scrollTo(0, 0);
  }
  renderHeader();
}

addEventListener('hashchange', () => show(location.hash.slice(1)));
addEventListener('resize', () => current && current.fit());

document.addEventListener('click', (e) => {
  const go = e.target.closest('[data-go]');
  if (go) { sfx.click(); location.hash = go.dataset.go; }
});
$('#back').onclick = () => { sfx.click(); location.hash = from3d && location.hash !== '#station' ? 'station' : ''; };

// ---------------------------------------------------------------- 3D station
// Loaded only when asked for; the 2D game never depends on it.
let loading3d = false;
async function openStation3d() {
  if (station) { station.resume(); return; }
  if (loading3d) return;
  loading3d = true;
  const load = $('#world-load');
  load.hidden = false;
  load.textContent = 'Docking with Astra Vault… 0%';
  try {
    const m = await import('./station3d.js?v=7');
    station = await m.openStation($('#world'), {
      onUse: (route) => { sfx.click(); location.hash = route; },
      onProgress: (f) => { load.textContent = `Docking with Astra Vault… ${Math.round(f * 100)}%`; },
    });
    load.hidden = true;
    if (location.hash !== '#station') station.pause();
  } catch (e) {
    console.error(e);
    load.hidden = true;
    ui.toast('The 3D station could not load on this device. The 2D lobby still works.');
    location.hash = '';
  } finally { loading3d = false; }
}
$('#mute').onclick = () => { Game.act('mute'); renderHeader(); };
$('#reset').onclick = () => {
  if (confirm('Reset your Astra Vault save? Your wallet goes back to 10,000 CR and all stats and jackpots restart.')) { Game.act('reset'); location.hash = ''; show(''); }
};
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal' || e.target.closest('.close')) ui.closeModal(); });
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!$('#modal').hidden) ui.closeModal();
    else if (from3d && location.hash !== '#station') location.hash = 'station';
  }
  if (e.code === 'Space' && current && $('#modal').hidden) { e.preventDefault(); current.press('spin'); }
});

Game.on(() => renderHeader());
setInterval(() => { renderHeader(); if (!$('#lobby').hidden) renderLobby(); renderBeer($('#beer')); renderBond($('#bond')); renderMarket($('#market')); }, 1000);
Game.on((e) => {
  if (e.type === 'price' || e.type === 'market') { renderMarket($('#market')); if (!$('#lobby').hidden) renderLobby(); }
  if (e.type === 'market' && e.settled && e.settled.how === 'wiped') { sfx.error(); ui.toast(`Your ${e.settled.mult}× position was wiped out. ${fmt(e.settled.stake)} CR lost.`); }
  if (e.type === 'marketReturn') ui.toast(`Welcome back. Open positions are worth ${fmt(e.value)} CR at the real price now (staked ${fmt(e.stake)}).`);
});
setMarketUI(ui);
try { startFeed(); } catch (e) { /* the casino still runs without the market */ }
Game.on((e) => { if (e.type === 'bond' || e.type === 'bondPaid') ui.refresh(); if (e.type === 'bondPaid') { sfx.win(false); ui.toast(`Station Bond paid ${fmt(e.amount)} CR interest to your wallet.`); } });
setBondUI(ui);
setBeerUI(ui);

// ---------------------------------------------------------------- Earth view
// A procedural Earth turning below the station, drawn on a 2D canvas.
const sky = $('#sky');
const g = sky.getContext('2d');
let W = 0, H = 0, stars = [], tex = null;

function makeEarthTexture() {
  const tw = 1024, th = 512;
  const c = document.createElement('canvas'); c.width = tw; c.height = th;
  const x = c.getContext('2d');
  // value noise
  const N = 64, grid = Array.from({ length: N * N }, () => Math.random());
  const at = (i, j) => grid[((j % N + N) % N) * N + ((i % N + N) % N)];
  const smooth = (t) => t * t * (3 - 2 * t);
  const noise = (u, v) => { const i = Math.floor(u), j = Math.floor(v), fu = smooth(u - i), fv = smooth(v - j);
    return at(i, j) * (1 - fu) * (1 - fv) + at(i + 1, j) * fu * (1 - fv) + at(i, j + 1) * (1 - fu) * fv + at(i + 1, j + 1) * fu * fv; };
  const fbm = (u, v) => noise(u, v) * 0.5 + noise(u * 2, v * 2) * 0.25 + noise(u * 4, v * 4) * 0.125 + noise(u * 8, v * 8) * 0.0625;
  const img = x.createImageData(tw, th);
  for (let py = 0; py < th; py++) for (let px = 0; px < tw; px++) {
    const u = (px / tw) * 16, v = (py / th) * 8;
    const h = fbm(u, v), cl = fbm(u * 1.7 + 40, v * 2.4 + 9);
    const lat = Math.abs(py / th - 0.5) * 2;
    let r, gg, b;
    if (h > 0.53) { const k = (h - 0.53) * 4; r = 60 + k * 90; gg = 110 + k * 50 - lat * 30; b = 50 + k * 20; if (lat > 0.82) { r = gg = b = 235; } }
    else { const k = h / 0.53; r = 8 + k * 20; gg = 40 + k * 60; b = 90 + k * 90; }
    const cloud = Math.max(0, (cl - 0.5) * 3.2);
    r += (240 - r) * Math.min(1, cloud); gg += (245 - gg) * Math.min(1, cloud); b += (255 - b) * Math.min(1, cloud);
    const o = (py * tw + px) * 4; img.data[o] = r; img.data[o + 1] = gg; img.data[o + 2] = b; img.data[o + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return c;
}

function resizeSky() {
  W = sky.width = innerWidth; H = sky.height = innerHeight;
  stars = Array.from({ length: Math.round(W * H / 3500) }, () => ({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.3 + 0.2, a: Math.random() }));
}

let skyFrame = 0;
function drawSky(t) {
  // Earth turns slowly, so every other frame is enough; skipped entirely while a machine is open.
  if (document.body.classList.contains('in-machine') || document.body.classList.contains('in-3d') || (skyFrame++ % 2)) { requestAnimationFrame(drawSky); return; }
  g.fillStyle = '#03040c'; g.fillRect(0, 0, W, H);
  const neb = g.createRadialGradient(W * 0.8, H * 0.15, 0, W * 0.8, H * 0.15, W * 0.6);
  neb.addColorStop(0, 'rgba(120,60,200,.22)'); neb.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = neb; g.fillRect(0, 0, W, H);
  for (const s of stars) { g.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t / 1600 + s.a * 9)); g.fillStyle = '#fff'; g.fillRect(s.x, s.y, s.r, s.r); }
  g.globalAlpha = 1;

  if (!tex) tex = makeEarthTexture();
  const R = Math.max(W, H) * 0.9, cx = W * 0.5, cy = H + R * 0.62;
  g.save(); g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.clip();
  const scale = (2 * R) / tex.height, tw = tex.width * scale;
  const off = ((t / 1000) * 6) % tw; // slow turn
  for (let x0 = cx - R - off; x0 < cx + R; x0 += tw) g.drawImage(tex, x0, cy - R, tw, 2 * R);
  const shade = g.createRadialGradient(cx - R * 0.3, cy - R * 0.5, R * 0.2, cx, cy, R);
  shade.addColorStop(0, 'rgba(0,0,0,0)'); shade.addColorStop(0.75, 'rgba(0,0,20,.25)'); shade.addColorStop(1, 'rgba(0,0,10,.85)');
  g.fillStyle = shade; g.fillRect(cx - R, cy - R, 2 * R, 2 * R);
  g.restore();
  const atm = g.createRadialGradient(cx, cy, R * 0.98, cx, cy, R * 1.06);
  atm.addColorStop(0, 'rgba(110,190,255,.55)'); atm.addColorStop(1, 'rgba(60,120,255,0)');
  g.fillStyle = atm; g.beginPath(); g.arc(cx, cy, R * 1.06, 0, Math.PI * 2); g.fill();
  requestAnimationFrame(drawSky);
}
addEventListener('resize', resizeSky);
resizeSky();
try { requestAnimationFrame(drawSky); } catch (e) { /* the game still plays without the view */ }

// ---------------------------------------------------------------- start
show(location.hash.slice(1));
window.__ui = { ui, show, spriteStyle, get current() { return current; }, get station() { return station; } };
