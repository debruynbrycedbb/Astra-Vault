// Amplified Market view. Reads Game.marketInfo(), acts through Game.act('open' | 'close').
import Game from './game.js?v=7';
import { sfx } from './sound.js?v=7';

const $ = (s, el = document) => el.querySelector(s);
const fmt = (x) => Game.fmt(x);
const usd = (x) => Game.usd(x);
const sign = (x) => (x >= 0 ? '+' : '−');
let ui = null;
let mult = 10;
export function setMarketUI(u) { ui = u; }

export function buildMarket(root) {
  const M = Game.CONFIG.market;
  root.innerHTML = `
    <div class="mkt-wrap">
      <section class="ticket" aria-label="Open a position">
        <div class="tk-head"><span>AMPLIFIED</span><b>MARKET</b></div>
        <div class="tk-price">
          <small>BTC-USD · real price</small>
          <b id="mk-price">—</b>
          <div id="mk-status" class="mk-status"></div>
          <div id="mk-time" class="mk-time"></div>
        </div>
        <label for="mk-stake">Stake (CR)</label>
        <input id="mk-stake" type="number" inputmode="decimal" min="${M.minStake}" step="1" placeholder="${M.minStake}">
        <div class="quick">
          <button data-q="0.1">10%</button><button data-q="0.25">25%</button><button data-q="0.5">50%</button>
        </div>
        <label>Multiplier</label>
        <div class="mults">${M.mults.map((m) => `<button data-m="${m}" class="${m === mult ? 'on' : ''}">${m}×</button>`).join('')}</div>
        <div id="mk-preview" class="mk-preview"></div>
        <button id="mk-open" class="btn">Open long</button>
      </section>

      <section class="panel mkt-info">
        <div class="chart-wrap"><canvas id="mk-chart" aria-label="BTC-USD price chart"></canvas></div>

        <h3>Open positions</h3>
        <div id="mk-positions"></div>

        <h3>Recent trades</h3>
        <div id="mk-closed"></div>

        <h3>House rules</h3>
        <ul class="beer-rules">
          <li>You bet that the <b>real BTC price goes up</b> (long only). The price comes from Coinbase every ${M.pollMs / 1000} seconds, with its time shown.</li>
          <li><b>Value = stake × (1 + multiplier × price move).</b> At 25×, a 1% rise adds 25% to your stake and a 1% fall takes 25% away.</li>
          <li>If the value reaches 0, the position is <b>wiped out</b> and the whole stake is lost: a 10% fall at 10×, 4% at 25×, 2% at 50×.</li>
          <li>If the price is more than ${M.staleMs / 1000} seconds old, positions <b>freeze</b>: no opening, closing or wipe-outs until a fresh price arrives. With no price feed, the market is closed.</li>
          <li>Positions stay open while the game is closed. When you come back, they're marked at the real price at that moment. If that price is below a position's wipe-out line, it's wiped out.</li>
          <li>Up to ${M.maxPositions} open positions, ${fmt(M.minStake)} CR minimum stake. Credits are fictional; Beer Buzz never affects the market.</li>
        </ul>
      </section>
    </div>`;

  const stake = $('#mk-stake', root);
  stake.addEventListener('input', () => renderMarket(root));
  root.querySelectorAll('.quick button').forEach((b) => b.addEventListener('click', () => {
    sfx.click();
    stake.value = Math.floor(Game.state.wallet * Number(b.dataset.q));
    renderMarket(root);
  }));
  root.querySelectorAll('.mults button').forEach((b) => b.addEventListener('click', () => {
    sfx.click();
    mult = Number(b.dataset.m);
    root.querySelectorAll('.mults button').forEach((x) => x.classList.toggle('on', x === b));
    renderMarket(root);
  }));
  $('#mk-open', root).addEventListener('click', () => {
    const r = Game.act('open', stake.value, mult);
    if (!r.ok) { sfx.error(); ui.toast(r.reason); return; }
    sfx.spin();
    ui.toast(`Opened a ${mult}× long at $${usd(r.pos.entry)}.`);
    stake.value = '';
    ui.refresh();
  });
  $('#mk-positions', root).addEventListener('click', (e) => {
    const b = e.target.closest('[data-close]');
    if (!b) return;
    const r = Game.act('close', Number(b.dataset.close));
    if (!r.ok) { sfx.error(); ui.toast(r.reason); return; }
    sfx.win(r.profit > 0);
    ui.toast(`Closed for ${fmt(r.value)} CR (${sign(r.profit)}${fmt(Math.abs(r.profit))}).`);
    ui.refresh();
  });
}

export function renderMarket(root) {
  if (!root || root.hidden || !root.firstChild) return;
  const i = Game.marketInfo();
  const M = Game.CONFIG.market;
  const st = i.status.state;

  $('#mk-price', root).textContent = i.price ? `$${usd(i.price)}` : '—';
  const badge = $('#mk-status', root);
  badge.className = `mk-status s-${st}`;
  badge.textContent = st === 'live' ? '● LIVE' : st === 'frozen' ? '❄ FROZEN' : '■ CLOSED';
  $('#mk-time', root).textContent = i.price
    ? `Last trade ${new Date(i.time).toLocaleTimeString()} · received ${Math.round((Date.now() - i.at) / 1000)} s ago`
    : i.status.text;

  const s = Number($('#mk-stake', root).value);
  const p = i.price;
  $('#mk-preview', root).innerHTML = p && s > 0
    ? `<div><span>Wiped out at</span><b class="down">$${usd(p * (1 - 1 / mult))}</b> <small>(${(100 / mult).toFixed(0)}% fall)</small></div>
       <div><span>Each 1% move</span><b>${fmt(s * mult / 100)} CR</b></div>
       <div><span>Doubles at</span><b class="up">$${usd(p * (1 + 1 / mult))}</b> <small>(${(100 / mult).toFixed(0)}% rise)</small></div>`
    : `<div class="muted">${st === 'live' ? `Enter a stake (at least ${fmt(M.minStake)} CR) to see where it doubles or is wiped out.` : i.status.text}</div>`;
  $('#mk-open', root).disabled = st !== 'live';

  const pos = i.positions.length
    ? `<table class="odds pos"><thead><tr><th>Position</th><th>Entry → wipe-out</th><th>Value</th><th></th></tr></thead><tbody>${i.positions.map((x) => `
        <tr><td><b>${x.mult}×</b> · ${fmt(x.stake)} CR</td>
        <td>$${usd(x.entry)} → <span class="down">$${usd(x.wipe)}</span><br><small>${sign(x.move)}${Math.abs(x.move * 100).toFixed(3)}%</small></td>
        <td><b class="${x.profit >= 0 ? 'up' : 'down'}">${fmt(x.value)} CR</b><br><small>${sign(x.profit)}${fmt(Math.abs(x.profit))}</small></td>
        <td><button class="chip" data-close="${x.id}" ${st !== 'live' ? 'disabled' : ''}>Close</button></td></tr>`).join('')}</tbody></table>`
    : '<p class="muted">No open positions.</p>';
  const pEl = $('#mk-positions', root);
  if (pEl.dataset.sig !== pos) { pEl.innerHTML = pos; pEl.dataset.sig = pos; }

  const closed = i.closed.length
    ? `<p class="muted">${i.trades} trades · total ${sign(i.profit)}${fmt(Math.abs(i.profit))} CR · ${i.wipeouts} wiped out</p>
       <table class="odds pos"><tbody>${i.closed.slice(0, 6).map((x) => `<tr><td>${x.mult}× · ${fmt(x.stake)} CR</td><td>$${usd(x.entry)} → $${usd(x.exit)}</td><td class="${x.profit >= 0 ? 'up' : 'down'}">${x.how === 'wiped' ? 'Wiped out' : `${sign(x.profit)}${fmt(Math.abs(x.profit))}`}</td></tr>`).join('')}</tbody></table>`
    : '<p class="muted">No trades yet.</p>';
  const cEl = $('#mk-closed', root);
  if (cEl.dataset.sig !== closed) { cEl.innerHTML = closed; cEl.dataset.sig = closed; }

  drawChart($('#mk-chart', root), i);
}

// Line chart of the last 2 hours, with entry (gold) and wipe-out (red) lines when they fit.
function drawChart(cv, i) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = cv.clientWidth, h = cv.clientHeight;
  if (!w || !h) return;
  if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const now = Date.now();
  const pts = i.history.filter((x) => x.t > now - 2 * 3600e3);
  if (pts.length < 2) {
    g.fillStyle = '#8fa3c8'; g.font = '14px system-ui'; g.textAlign = 'center';
    g.fillText(i.price ? 'Collecting prices…' : i.status.text, w / 2, h / 2);
    return;
  }
  let lo = Math.min(...pts.map((x) => x.p)), hi = Math.max(...pts.map((x) => x.p));
  for (const p of i.positions) { lo = Math.min(lo, p.entry); hi = Math.max(hi, p.entry); }
  const pad = (hi - lo) * 0.12 || hi * 0.001;
  lo -= pad; hi += pad;
  const L = 8, R = w - 74, T = 10, B = h - 22;
  const t0 = pts[0].t, t1 = Math.max(now, pts[pts.length - 1].t);
  const X = (t) => L + ((t - t0) / (t1 - t0 || 1)) * (R - L);
  const Y = (p) => B - ((p - lo) / (hi - lo)) * (B - T);
  // grid + price labels
  g.strokeStyle = 'rgba(140,170,220,0.12)'; g.fillStyle = '#8fa3c8'; g.font = '11px system-ui'; g.textAlign = 'left';
  for (let k = 0; k <= 4; k++) {
    const p = lo + ((hi - lo) * k) / 4, y = Y(p);
    g.beginPath(); g.moveTo(L, y); g.lineTo(R, y); g.stroke();
    g.fillText(`$${Math.round(p).toLocaleString('en-US')}`, R + 6, y + 4);
  }
  g.textAlign = 'center';
  for (const back of [120, 90, 60, 30, 0]) {
    const t = now - back * 60e3;
    if (t < t0) continue;
    g.fillText(back ? `−${back} min` : 'now', Math.min(R - 14, X(t)), h - 6);
  }
  // price line + fill
  const up = pts[pts.length - 1].p >= pts[0].p;
  g.beginPath();
  pts.forEach((x, k) => (k ? g.lineTo(X(x.t), Y(x.p)) : g.moveTo(X(x.t), Y(x.p))));
  g.strokeStyle = up ? '#5ef2a0' : '#ff8a7a'; g.lineWidth = 2; g.stroke();
  g.lineTo(X(pts[pts.length - 1].t), B); g.lineTo(X(pts[0].t), B); g.closePath();
  const grd = g.createLinearGradient(0, T, 0, B);
  grd.addColorStop(0, up ? 'rgba(94,242,160,0.25)' : 'rgba(255,138,122,0.25)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fill();
  // position lines
  g.setLineDash([5, 4]); g.lineWidth = 1.2; g.textAlign = 'left';
  for (const p of i.positions) {
    for (const [v, c, label] of [[p.entry, '#ffd24a', `${p.mult}× in`], [p.wipe, '#ff6a5a', `${p.mult}× out`]]) {
      if (v < lo || v > hi) continue;
      const y = Y(v);
      g.strokeStyle = c; g.beginPath(); g.moveTo(L, y); g.lineTo(R, y); g.stroke();
      g.fillStyle = c; g.fillText(label, L + 4, y - 4);
    }
  }
  g.setLineDash([]);
  const last = pts[pts.length - 1];
  g.fillStyle = '#fff'; g.beginPath(); g.arc(X(last.t), Y(last.p), 3.5, 0, Math.PI * 2); g.fill();
}
