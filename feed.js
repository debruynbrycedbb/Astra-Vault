// Live BTC-USD price feed for the Amplified Market (Coinbase's public exchange API,
// no key needed). Every price goes into the rules through Game.act('price', ...).
// If the feed fails, the market freezes or closes; the rest of the game is unaffected.
// Test mode: ?feed=off turns the feed off so __astra.price(p) can set prices by hand.
import Game from './game.js?v=7';

const M = Game.CONFIG.market;
const off = new URLSearchParams(location.search).get('feed') === 'off';
let timer = null;
let busy = false;

async function poll() {
  if (busy) return;
  busy = true;
  try {
    const r = await fetch(M.feedUrl, { cache: 'no-store' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j = await r.json();
    const t = Date.parse(j.time);
    Game.act('price', Number(j.price), Number.isFinite(t) ? t : Date.now());
  } catch (e) {
    Game.feedError(e && e.message);
  } finally {
    busy = false;
  }
}

// Seed the chart with the last few hours of 1-minute closes (best effort).
async function seedHistory() {
  try {
    const r = await fetch(M.candlesUrl, { cache: 'no-store' });
    if (!r.ok) return;
    const rows = await r.json(); // [time s, low, high, open, close, volume], newest first
    const h = Game.marketInfo().history;
    const pts = rows.map((c) => ({ t: c[0] * 1000, p: c[4] })).filter((x) => x.p > 0).reverse();
    const firstLive = h.length ? h[0].t : Infinity;
    h.unshift(...pts.filter((x) => x.t < firstLive));
  } catch (e) { /* chart just starts empty */ }
}

export function startFeed() {
  if (off || timer) return;
  seedHistory();
  poll();
  timer = setInterval(poll, M.pollMs);
  // a tab coming back to the front gets a fresh price at once
  document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
}
