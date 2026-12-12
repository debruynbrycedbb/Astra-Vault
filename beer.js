// Beer Machine view and the Buzz chip in the header. Reads Game.state, acts through Game.act('drink').
import Game from './game.js?v=7';
import { sfx } from './sound.js?v=7';

const $ = (s, el = document) => el.querySelector(s);
const fmt = (x) => Game.fmt(x);
const pct = (x) => `${(x * 100).toFixed(x > 0 && x < 0.1 ? 1 : 0)}%`;
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const MACHINES = () => Object.entries(Game.CONFIG.slots);

export function buildBeer(root) {
  const b = Game.CONFIG.beer;
  root.innerHTML = `
    <div class="beer-wrap">
      <section class="vend" aria-label="Beer Machine">
        <div class="vend-top"><span>ORBITAL</span><b>BREW</b></div>
        <div class="vend-window">
          ${[0, 1, 2].map((i) => `<div class="can c${i}"><i></i><span>ZERO-G</span><b>LAGER</b><em>5 MIN BUZZ</em></div>`).join('')}
          <div class="vend-glass"></div>
        </div>
        <div class="vend-panel">
          <div class="vend-price"><span>Price</span><b id="beer-price"></b><small>${pct(b.pricePct)} of your wallet, at least ${fmt(b.minPrice)} CR</small></div>
          <button id="beer-buy" class="vend-btn">DRINK</button>
          <div id="beer-limit" class="vend-limit"></div>
        </div>
      </section>

      <section class="panel beer-info">
        <h2>Your Buzz</h2>
        <div id="beer-level" class="beer-level"></div>
        <div id="beer-timers" class="beer-timers"></div>

        <h3>Before you drink: what the next beer changes</h3>
        <table class="odds" id="beer-odds"></table>

        <h3>House rules</h3>
        <ul class="beer-rules">
          <li>Each beer gives a <b>Buzz for ${b.buzzMs / 60000} minutes</b>, on its own timer.</li>
          <li>Per active beer, a spin is <b>${Math.round(b.hitDrop * 100)} percentage points less likely to win</b>, but <b>big wins (${Game.CONFIG.bigWinX}× the bet or more) get more likely</b>: ×${b.bigBoost[1]}, ×${b.bigBoost[2]} and ×${b.bigBoost[3]} for 1, 2 and 3 beers. Up to ${b.maxPerWindow} beers stack.</li>
          <li>Fewer wins, bigger ones: the small wins are what you give up. Payback dips only a little per beer.</li>
          <li><b>At most ${b.maxPerWindow} beers in any 30 minutes.</b> At the limit, the machine shows when the next one is available.</li>
          <li>Buzz only changes casino games (both slots). Jackpot chances don't change. It will never touch the Station Bond or the Amplified Market.</li>
          <li>Drinking is optional: every game plays normally without it.</li>
        </ul>
      </section>
    </div>`;
  $('#beer-buy', root).addEventListener('click', () => confirmDrink());
}

function oddsTable(level, next) {
  const head = `<thead><tr><th>Machine</th><th>Now (Buzz ×${level})</th>${next !== null ? `<th>After this beer (×${next})</th>` : ''}</tr></thead>`;
  const rows = MACHINES().map(([id, s]) => {
    const a = Game.odds(id, level);
    const cell = (o, cmp) => `<td><div>Any win: <b class="${cmp ? 'down' : ''}">${pct(o.hitRate)}</b> of spins</div><div>Big win (${Game.CONFIG.bigWinX}×+): <b class="${cmp ? 'up' : ''}">${pct(o.bigRate)}</b></div><div>Payback <b>${pct(o.payback)}</b></div></td>`;
    return `<tr><td>${s.name}</td>${cell(a)}${next !== null ? cell(Game.odds(id, next), a) : ''}</tr>`;
  }).join('');
  return head + `<tbody>${rows}</tbody>`;
}

export function renderBeer(root) {
  if (!root || root.hidden || !root.firstChild) return;
  const info = Game.beerInfo();
  const b = Game.CONFIG.beer;
  const next = info.atLimit ? null : Math.min(b.maxPerWindow, info.level + 1);
  $('#beer-price', root).textContent = `${fmt(info.price)} CR`;
  const btn = $('#beer-buy', root);
  btn.disabled = info.atLimit || !info.canAfford;
  btn.textContent = info.atLimit ? 'LIMIT REACHED' : !info.canAfford ? 'NOT ENOUGH CREDITS' : 'DRINK';
  $('#beer-limit', root).innerHTML = info.atLimit
    ? `${info.inWindow}/${b.maxPerWindow} beers in the last 30 min.<br>Next beer at <b>${new Date(info.nextAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</b> (in <b>${Game.clock(info.waitMs)}</b>)`
    : `${info.inWindow}/${b.maxPerWindow} beers in the last 30 min`;
  $('#beer-level', root).innerHTML = info.level
    ? `<b>Buzz ×${info.level}</b><span>${cap(Game.buzzText(info.level))}</span>`
    : `<b>Sober</b><span>No Buzz active. The slots play at their normal odds.</span>`;
  $('#beer-timers', root).innerHTML = Array.from({ length: b.maxPerWindow }, (_, i) => {
    const t = info.timers[i];
    return `<div class="glass ${t ? 'on' : ''}"><div class="fill" style="height:${t ? (t / b.buzzMs) * 100 : 0}%"></div><span>${t ? Game.clock(t) : '—'}</span></div>`;
  }).join('');
  const html = oddsTable(info.level, next);
  const tbl = $('#beer-odds', root);
  if (tbl.dataset.sig !== html) { tbl.innerHTML = html; tbl.dataset.sig = html; }
}

let ui = null;
export function setBeerUI(u) { ui = u; }

function confirmDrink() {
  const info = Game.beerInfo();
  const b = Game.CONFIG.beer;
  if (info.atLimit || !info.canAfford) { sfx.error(); return; }
  sfx.click();
  const next = Math.min(b.maxPerWindow, info.level + 1);
  ui.modal(`<h2>Drink a ${b.name}?</h2>
    <p>Costs <b>${fmt(info.price)} CR</b>. Buzz goes from ×${info.level} to <b>×${next}</b> for the next ${b.buzzMs / 60000} minutes (this beer's own timer).</p>
    <table class="odds">${oddsTable(info.level, next)}</table>
    <p class="warn">Fewer spins win, but more of the wins are big ones. The payback figures are the long-run average of every credit you bet.</p>
    <div class="modal-actions"><button class="btn" id="drink-yes">Drink for ${fmt(info.price)} CR</button><button class="chip" id="drink-no">Not now</button></div>`);
  $('#drink-yes').onclick = () => {
    const r = Game.act('drink');
    ui.closeModal();
    if (!r.ok) { sfx.error(); ui.toast(r.reason); return; }
    sfx.drink();
    ui.toast(`Buzz ×${r.level} for 5 minutes: ${Game.buzzText(r.level)}.`);
    ui.refresh();
  };
  $('#drink-no').onclick = () => ui.closeModal();
}

// Header chip: always visible while a Buzz is active, on every screen.
export function renderBuzzChip(el) {
  const info = Game.beerInfo();
  const b = Game.CONFIG.beer;
  el.hidden = info.level === 0;
  if (!info.level) return;
  const t = info.timers[0];
  el.innerHTML = `<span class="mug">🍺×${info.level}</span><span class="fx">big wins ×${b.bigBoost[info.level]} · win chance −${Math.round(b.hitDrop * info.level * 100)}pt</span><span class="tm">${Game.clock(t)}</span>`;
  el.title = `Buzz ×${info.level}. Next beer wears off in ${Game.clock(t)}${info.timers.length > 1 ? `; the last in ${Game.clock(info.timers[info.timers.length - 1])}` : ''}. Tap for the Beer Machine.`;
}
