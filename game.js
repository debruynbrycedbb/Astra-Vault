// Astra Vault: rules and state.
// Everything that decides money lives here. The views (ui.js, slots.js) only read
// Game.state and change it through Game.act(action, ...args).
// All credits are fictional. Nothing here can be bought or cashed out for real money.

// ---------------------------------------------------------------- CONFIG
const CONFIG = {
  saveKey: 'astra-vault-v1',
  saveEveryMs: 3000,
  startCredits: 10000,
  bets: [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000], // total bet per spin
  defaultBet: 25,
  lines: 50, // fixed paylines per slot, read left to right, 3+ in a row
  stipend: { amount: 1000, cooldownMs: 60 * 60 * 1000, below: 5 }, // safety net when broke
  bigWinX: 10, // a win of 10x the bet or more is a "big win"
  logWinX: 25, // wins of 25x the bet or more go in the station log
  jackpot: {
    share: 0.01, // 1% of every bet grows the jackpots of that slot
    split: { mini: 0.5, major: 0.3, grand: 0.2 },
    seed: { mini: 500, major: 10000, grand: 250000 },
    // Chance per spin = bet x this. Bigger bets have a bigger chance, so the
    // jackpot value per credit bet is the same at every bet size.
    chancePerCredit: { mini: 1 / 200000, major: 1 / 5000000, grand: 1 / 200000000 },
  },
  slots: {
    galactic: {
      name: 'Galactic Reels',
      theme: 'space',
      cols: 5, rows: 4,
      payScale: 10, // multiplies every pay below; tuned for ~94.5% base payback (see README)
      wild: 'wild', wildReels: [1, 2, 3], // wilds land on reels 2-4 only
      // pays: line-bet multiples for 3, 4, 5 in a row. w: weight on every reel.
      symbols: {
        wild:      { name: 'Black Hole Wild', pays: [10, 50, 250], w: 6 },
        astronaut: { name: 'Astronaut',  pays: [10, 50, 250], w: 2 },
        ship:      { name: 'Starfighter', pays: [8, 40, 150], w: 3 },
        ufo:       { name: 'Saucer',     pays: [6, 30, 120], w: 3 },
        saturn:    { name: 'Ringed Giant', pays: [5, 25, 100], w: 4 },
        planet:    { name: 'Violet World', pays: [5, 20, 80], w: 4 },
        meteor:    { name: 'Meteor',     pays: [4, 15, 60], w: 5 },
        comet:     { name: 'Comet',      pays: [4, 15, 60], w: 5 },
        crystal:   { name: 'Star Crystal', pays: [3, 12, 50], w: 6 },
        A:         { name: 'A', pays: [2, 8, 30], w: 8 },
        K:         { name: 'K', pays: [2, 8, 30], w: 8 },
        Q:         { name: 'Q', pays: [1, 5, 20], w: 9 },
        J:         { name: 'J', pays: [1, 5, 20], w: 9 },
        ten:       { name: '10', pays: [1, 4, 15], w: 10 },
      },
    },
    deepsea: {
      name: 'Deep Sea Reels: Big Catch',
      theme: 'sea',
      cols: 5, rows: 3,
      payScale: 8.8, // tuned for ~94.5% base payback
      wild: 'wild', wildReels: [1, 2, 3],
      symbols: {
        wild:     { name: 'Golden Lure Wild', pays: [10, 50, 250], w: 6 },
        marlin:   { name: 'Blue Marlin', pays: [10, 50, 250], w: 2 },
        sailfish: { name: 'Sailfish',  pays: [8, 40, 150], w: 3 },
        mahi:     { name: 'Mahi-Mahi', pays: [6, 30, 120], w: 3 },
        tuna:     { name: 'Yellowfin', pays: [5, 25, 100], w: 4 },
        tackle:   { name: 'Tackle Box', pays: [4, 15, 60], w: 5 },
        rod:      { name: 'Rod & Reel', pays: [4, 15, 60], w: 5 },
        finder:   { name: 'Fish Finder', pays: [3, 12, 50], w: 6 },
        compass:  { name: 'Compass',   pays: [2, 8, 30], w: 7 },
        ring:     { name: 'Life Ring', pays: [2, 8, 30], w: 8 },
        anchor:   { name: 'Anchor',    pays: [1, 5, 20], w: 9 },
        hook:     { name: 'Hook',      pays: [1, 5, 20], w: 9 },
        ten:      { name: '10',        pays: [1, 4, 15], w: 10 },
      },
    },
  },
};

// ---------------------------------------------------------------- helpers
const round2 = (x) => Math.round(x * 100) / 100;
const params = new URLSearchParams(location.search);
const SPEED = Math.max(1, Number(params.get('speed')) || 1); // speeds up animations for testing
let rng = Math.random;

// 50 paylines: every left-to-right path that moves at most one row per reel,
// straightest first.
function makeLines(rows, n) {
  const paths = [];
  const walk = (p) => {
    if (p.length === 5) { paths.push(p.slice()); return; }
    for (let r = 0; r < rows; r++) {
      if (p.length && Math.abs(r - p[p.length - 1]) > 1) continue;
      p.push(r); walk(p); p.pop();
    }
  };
  walk([]);
  const bends = (p) => p.slice(1).reduce((s, r, i) => s + (r !== p[i] ? 1 : 0), 0);
  const spread = (p) => Math.max(...p) - Math.min(...p);
  paths.sort((a, b) => bends(a) - bends(b) || spread(a) - spread(b) || a.join('').localeCompare(b.join('')));
  return paths.slice(0, n);
}
const LINES = {};
for (const id in CONFIG.slots) LINES[id] = makeLines(CONFIG.slots[id].rows, CONFIG.lines);

function reelWeights(slot, reel) {
  const list = [];
  for (const [id, s] of Object.entries(slot.symbols)) {
    if (id === slot.wild && !slot.wildReels.includes(reel)) continue;
    list.push([id, s.w]);
  }
  const total = list.reduce((t, [, w]) => t + w, 0);
  return { list, total };
}
const WEIGHTS = {};
for (const id in CONFIG.slots) {
  const s = CONFIG.slots[id];
  WEIGHTS[id] = Array.from({ length: s.cols }, (_, c) => reelWeights(s, c));
}

function drawSymbol(slotId, reel) {
  const { list, total } = WEIGHTS[slotId][reel];
  let x = rng() * total;
  for (const [id, w] of list) { if ((x -= w) < 0) return id; }
  return list[list.length - 1][0];
}

function randomGrid(slotId) {
  const s = CONFIG.slots[slotId];
  return Array.from({ length: s.cols }, (_, c) => Array.from({ length: s.rows }, () => drawSymbol(slotId, c)));
}

// grid[col][row] -> line wins (amounts in credits for the given total bet)
function evaluate(slotId, grid, bet) {
  const s = CONFIG.slots[slotId];
  const lineBet = bet / CONFIG.lines;
  const wins = [];
  LINES[slotId].forEach((line, li) => {
    const syms = line.map((r, c) => grid[c][r]);
    let target = syms.find((x) => x !== s.wild) || s.wild;
    let count = 0;
    while (count < 5 && (syms[count] === target || syms[count] === s.wild)) count++;
    // A run of leading wilds may pay more on its own than with the symbol after it.
    let wildRun = 0;
    while (wildRun < 5 && syms[wildRun] === s.wild) wildRun++;
    const pay = (sym, n) => (n >= 3 ? s.symbols[sym].pays[n - 3] * s.payScale * lineBet : 0);
    let best = { sym: target, count, win: pay(target, count) };
    const w = { sym: s.wild, count: wildRun, win: pay(s.wild, wildRun) };
    if (w.win > best.win) best = w;
    if (best.win > 0) wins.push({ line: li, cells: line.slice(0, best.count), sym: best.sym, count: best.count, win: round2(best.win) });
  });
  return wins;
}

// ---------------------------------------------------------------- state
function freshJackpots() {
  const j = {};
  for (const id in CONFIG.slots) j[id] = { ...CONFIG.jackpot.seed };
  return j;
}

function freshState() {
  const st = {
    v: 1,
    wallet: CONFIG.startCredits,
    stats: { spins: 0, wagered: 0, won: 0, biggestWin: 0, jackpots: 0 },
    bets: {},
    grids: {},
    jackpots: freshJackpots(),
    stipendAt: 0,
    muted: false,
    feed: [{ t: Date.now(), text: 'Welcome aboard Astra Vault. 10,000 station credits loaded to your wallet.' }],
  };
  for (const id in CONFIG.slots) { st.bets[id] = CONFIG.defaultBet; st.grids[id] = randomGrid(id); }
  return st;
}

function load() {
  try {
    const raw = localStorage.getItem(CONFIG.saveKey);
    if (!raw) return freshState();
    const saved = JSON.parse(raw);
    const st = freshState();
    // Merge so that new fields added in later versions get their defaults.
    Object.assign(st, saved);
    st.stats = { ...freshState().stats, ...saved.stats };
    for (const id in CONFIG.slots) {
      if (!CONFIG.bets.includes(st.bets[id])) st.bets[id] = CONFIG.defaultBet;
      st.jackpots[id] = { ...CONFIG.jackpot.seed, ...(saved.jackpots || {})[id] };
      const g = st.grids[id];
      if (!Array.isArray(g) || g.length !== CONFIG.slots[id].cols) st.grids[id] = randomGrid(id);
    }
    return st;
  } catch (e) {
    console.warn('Astra Vault: save could not be read, starting fresh.', e);
    return freshState();
  }
}

const state = load();
let lastSaved = 0;
function save() {
  try { localStorage.setItem(CONFIG.saveKey, JSON.stringify(state)); lastSaved = Date.now(); } catch (e) { /* storage full or blocked */ }
}

const listeners = new Set();
function emit(evt) { for (const fn of listeners) fn(evt); }

function log(text, kind = 'info') {
  state.feed.unshift({ t: Date.now(), text, kind });
  state.feed.length = Math.min(state.feed.length, 40);
}

const fmt = (x, dp = 2) => Number(x).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp });

// ---------------------------------------------------------------- actions
const actions = {
  spin(slotId) {
    const s = CONFIG.slots[slotId];
    if (!s) return { ok: false, reason: 'No such machine.' };
    const bet = state.bets[slotId];
    if (state.wallet + 1e-9 < bet) return { ok: false, reason: 'Not enough credits for this bet.' };
    state.wallet = round2(state.wallet - bet);
    state.stats.spins++;
    state.stats.wagered = round2(state.stats.wagered + bet);

    // grow jackpots
    const jp = state.jackpots[slotId];
    for (const k in CONFIG.jackpot.split) jp[k] = round2(jp[k] + bet * CONFIG.jackpot.share * CONFIG.jackpot.split[k]);

    const grid = forced.shift() || randomGrid(slotId);
    state.grids[slotId] = grid;
    const wins = evaluate(slotId, grid, bet);
    let total = round2(wins.reduce((t, w) => t + w.win, 0));

    // jackpot roll (at most one per spin, biggest first)
    let jackpot = null;
    for (const k of ['grand', 'major', 'mini']) {
      if (rng() < bet * CONFIG.jackpot.chancePerCredit[k]) {
        jackpot = { tier: k, amount: jp[k] };
        jp[k] = CONFIG.jackpot.seed[k];
        total = round2(total + jackpot.amount);
        state.stats.jackpots++;
        log(`${k.toUpperCase()} JACKPOT on ${s.name}: ${fmt(jackpot.amount)} CR!`, 'jackpot');
        break;
      }
    }

    state.wallet = round2(state.wallet + total);
    state.stats.won = round2(state.stats.won + total);
    if (total > state.stats.biggestWin) state.stats.biggestWin = total;
    const big = total >= bet * CONFIG.bigWinX;
    if (total >= bet * CONFIG.logWinX && !jackpot) log(`Big win on ${s.name}: ${fmt(total)} CR (${Math.round(total / bet)}x the bet).`, 'win');
    const result = { ok: true, slotId, grid, wins, total, bet, jackpot, big };
    emit({ type: 'spin', ...result });
    return result;
  },

  setBet(slotId, dir) {
    const i = CONFIG.bets.indexOf(state.bets[slotId]);
    const j = Math.max(0, Math.min(CONFIG.bets.length - 1, i + dir));
    state.bets[slotId] = CONFIG.bets[j];
    emit({ type: 'bet', slotId });
    return { ok: true, bet: state.bets[slotId] };
  },

  maxBet(slotId) {
    const affordable = CONFIG.bets.filter((b) => b <= state.wallet);
    state.bets[slotId] = affordable.length ? affordable[affordable.length - 1] : CONFIG.bets[0];
    emit({ type: 'bet', slotId });
    return { ok: true, bet: state.bets[slotId] };
  },

  stipend() {
    const left = stipendWait();
    if (state.wallet >= CONFIG.stipend.below) return { ok: false, reason: 'The crew stipend is only for empty wallets.' };
    if (left > 0) return { ok: false, reason: 'The next stipend is not ready yet.' };
    state.wallet = round2(state.wallet + CONFIG.stipend.amount);
    state.stipendAt = Date.now();
    log(`Crew stipend received: ${fmt(CONFIG.stipend.amount)} CR.`, 'info');
    emit({ type: 'wallet' });
    return { ok: true };
  },

  mute(on) {
    state.muted = on === undefined ? !state.muted : !!on;
    emit({ type: 'mute' });
    return { ok: true, muted: state.muted };
  },

  reset() {
    localStorage.removeItem(CONFIG.saveKey);
    Object.keys(state).forEach((k) => delete state[k]);
    Object.assign(state, freshState());
    save();
    emit({ type: 'reset' });
    return { ok: true };
  },
};

function stipendWait() {
  return Math.max(0, state.stipendAt + CONFIG.stipend.cooldownMs - Date.now());
}

function act(name, ...args) {
  const fn = actions[name];
  if (!fn) return { ok: false, reason: `Unknown action ${name}` };
  const res = fn(...args);
  save();
  return res;
}

// ---------------------------------------------------------------- testing
const forced = []; // grids queued by __astra.force() for the next spins

// Simulate n spins without touching the player's state. Returns payback figures.
function simulate(slotId, n = 200000, bet = 50) {
  let paid = 0, hits = 0, big = 0;
  for (let i = 0; i < n; i++) {
    const w = evaluate(slotId, randomGrid(slotId), bet);
    const t = w.reduce((s, x) => s + x.win, 0);
    paid += t; if (t > 0) hits++; if (t >= bet * CONFIG.bigWinX) big++;
  }
  const jpEV = Object.keys(CONFIG.jackpot.seed).reduce((s, k) => s + CONFIG.jackpot.seed[k] * CONFIG.jackpot.chancePerCredit[k], 0) + CONFIG.jackpot.share;
  return { slotId, spins: n, baseRTP: paid / (n * bet), hitRate: hits / n, bigWinRate: big / n, jackpotRTPapprox: jpEV, totalRTPapprox: paid / (n * bet) + jpEV };
}

// ---------------------------------------------------------------- loop
setInterval(() => { if (Date.now() - lastSaved > CONFIG.saveEveryMs) save(); }, 1000);
addEventListener('pagehide', save);
addEventListener('visibilitychange', () => { if (document.hidden) save(); });

const Game = {
  CONFIG, LINES, SPEED, state, act, fmt,
  on: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
  stipendWait,
  evaluate, simulate,
};
window.Game = Game;
window.__astra = {
  Game,
  force: (grid) => forced.push(grid),
  give: (n) => { state.wallet = round2(state.wallet + n); emit({ type: 'wallet' }); save(); },
  seed: (fn) => { rng = fn; },
};
export default Game;
