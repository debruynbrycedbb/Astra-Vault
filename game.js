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
  // Station Bond (stage 3). Interest is paid to the wallet and never compounds.
  // Your tier comes from your wallet balance just before a deposit, and each deposit
  // keeps the rate it was made at. The tier's cap is the most the whole bond can hold.
  // Interest builds up every second the game is open and is paid every periodMs of
  // play time; nothing builds up while the game is closed.
  bond: {
    periodMs: 15 * 60 * 1000,
    withdrawCooldownMs: 60 * 60 * 1000, // one withdrawal per hour (real time)
    tiers: [
      { id: 'starter', name: 'Starter', min: 0, rate: 0.025, cap: 25000 },
      { id: 'bronze', name: 'Bronze', min: 25000, rate: 0.04, cap: 125000 },
      { id: 'silver', name: 'Silver', min: 100000, rate: 0.06, cap: 500000 },
      { id: 'gold', name: 'Gold', min: 500000, rate: 0.08, cap: 2500000 },
      { id: 'elite', name: 'Elite', min: 2000000, rate: 0.10, cap: 10000000 },
    ],
  },
  // Amplified Market (stage 4). Fictional long or short positions on the real BTC-USD price.
  // long: value = stake x (1 + multiplier x % move); short: stake x (1 - multiplier x % move).
  // At 0 the position is wiped out.
  // A price older than staleMs freezes positions (no open, close or wipe-out checks);
  // with no price at all the market is closed.
  market: {
    feedUrl: 'https://api.exchange.coinbase.com/products/BTC-USD/ticker',
    candlesUrl: 'https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=60',
    pollMs: 5000,
    staleMs: 30000,
    mults: [10, 25, 50, 100],
    minStake: 100,
    maxPositions: 5,
  },
  // Beer Machine (stage 2). Buzz affects casino games only, never the bond or the market.
  beer: {
    name: 'Zero-G Lager',
    buzzMs: 5 * 60 * 1000, // each beer's Buzz lasts 5 minutes, on its own timer
    maxPerWindow: 3, windowMs: 30 * 60 * 1000, // at most 3 beers per rolling 30 minutes
    // Buzz trades win chance for big wins: each beer takes hitDrop off the chance a
    // spin wins, while big wins (bigWinX or more) become bigBoost[level] times as likely.
    // bigBoost is set so payback dips only slightly per beer (see README).
    hitDrop: 0.07,
    bigBoost: [1, 2.05, 3.1, 4.1],
    pricePct: 0.02, minPrice: 50, // price follows the wallet: 2%, at least 50 CR
  },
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
      payScale: 7.00, // multiplies every pay below; with the bonus, total payback ~96% (see README)
      // Measured with no Buzz (600k-2M spins); used for Buzz odds. Win sizes are in multiples of the bet.
      baseHitRate: 0.2877, baseLineRTP: 0.597, bigRate: 0.0075, bigMean: 15.70, smallMean: 1.710, triggerRate: 0.0200, bonusRTP: 0.345,
      wild: 'wild', wildReels: [1, 2, 3], // wilds land on reels 2-4 only
      // Bonus: 3+ bonus cards anywhere start 5 free spins; in each free spin one random
      // reel (of reels 2-4, where wilds land) turns into all wilds.
      bonus: { need: 3, spins: 5, mode: 'wildReel', reels: [1, 2, 3], betFactor: 1 },
      // pays: line-bet multiples for 3, 4, 5 in a row. w: weight on every reel.
      symbols: {
        bonus:     { name: 'Bonus Card', pays: [0, 0, 0], w: 2.40 }, // tuned for a bonus about 1 spin in 50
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
      payScale: 6.15, // with the bonus, total payback ~96%
      baseHitRate: 0.2593, baseLineRTP: 0.570, bigRate: 0.0075, bigMean: 15.72, smallMean: 1.790, triggerRate: 0.0200, bonusRTP: 0.374,
      wild: 'wild', wildReels: [1, 2, 3],
      // Bonus: 3+ bonus cards anywhere start 7 free spins at the same bet; during free
      // spins bonus cards land more often (freeWeight) and every one turns into a wild.
      bonus: { need: 3, spins: 7, mode: 'cardsWild', freeWeight: 6, betFactor: 1 },
      symbols: {
        bonus:    { name: 'Bonus Card', pays: [0, 0, 0], w: 3.1 }, // tuned for a bonus about 1 spin in 50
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

function reelWeights(slot, reel, free = false) {
  const list = [];
  for (const [id, s] of Object.entries(slot.symbols)) {
    if (id === slot.wild && !slot.wildReels.includes(reel)) continue;
    list.push([id, free && id === 'bonus' && slot.bonus.freeWeight ? slot.bonus.freeWeight : s.w]);
  }
  const total = list.reduce((t, [, w]) => t + w, 0);
  return { list, total };
}
const WEIGHTS = {}, FREE_WEIGHTS = {};
for (const id in CONFIG.slots) {
  const s = CONFIG.slots[id];
  WEIGHTS[id] = Array.from({ length: s.cols }, (_, c) => reelWeights(s, c));
  FREE_WEIGHTS[id] = Array.from({ length: s.cols }, (_, c) => reelWeights(s, c, true));
}

function drawSymbol(slotId, reel, free = false) {
  const { list, total } = (free ? FREE_WEIGHTS : WEIGHTS)[slotId][reel];
  let x = rng() * total;
  for (const [id, w] of list) { if ((x -= w) < 0) return id; }
  return list[list.length - 1][0];
}

function randomGrid(slotId, free = false) {
  const s = CONFIG.slots[slotId];
  return Array.from({ length: s.cols }, (_, c) => Array.from({ length: s.rows }, () => drawSymbol(slotId, c, free)));
}

// [col, row] of every bonus card on a grid
function bonusCells(grid) {
  const out = [];
  grid.forEach((col, c) => col.forEach((sym, r) => { if (sym === 'bonus') out.push([c, r]); }));
  return out;
}

// One free spin's grid. Galactic: a random row turns into wilds. Deep Sea: bonus
// cards land more often and each turns into a wild. 'changed' lists the wild cells
// the bonus made, so the view can light them up.
function freeGrid(slotId) {
  const s = CONFIG.slots[slotId];
  const grid = randomGrid(slotId, true);
  const changed = [];
  let reel = null;
  if (s.bonus.mode === 'wildReel') {
    reel = s.bonus.reels[Math.floor(rng() * s.bonus.reels.length)];
    for (let r = 0; r < s.rows; r++) { grid[reel][r] = s.wild; changed.push([reel, r]); }
  } else {
    for (const [c, r] of bonusCells(grid)) { grid[c][r] = s.wild; changed.push([c, r]); }
  }
  return { grid, changed, reel };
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

function freshBond() {
  // lots: deposits grouped by the tier (and rate) they were made at
  return { lots: [], accrued: 0, progressMs: 0, lastWithdrawAt: 0, paidTotal: 0, payouts: 0 };
}

function freshMarket() {
  // positions: open trades; closed: the last 20 finished trades (newest first)
  return { positions: [], closed: [], nextId: 1, trades: 0, profit: 0, wipeouts: 0 };
}

function freshState() {
  const st = {
    v: 1,
    wallet: CONFIG.startCredits,
    stats: { spins: 0, wagered: 0, won: 0, biggestWin: 0, jackpots: 0, beers: 0, beerSpend: 0, bonuses: 0, bonusWon: 0 },
    free: {}, // slotId -> { bet, left, total, won } while a bonus round is waiting or running
    drinks: [], // times beers were drunk (ms), kept for the rolling 30-minute window
    bond: freshBond(),
    market: freshMarket(),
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
    if (!Array.isArray(st.drinks)) st.drinks = [];
    st.free = {};
    for (const [id, f] of Object.entries(saved.free || {})) {
      if (CONFIG.slots[id] && f && f.left > 0 && f.bet > 0) st.free[id] = { bet: f.bet, left: f.left, total: f.total || f.left, won: f.won || 0, wins: Array.isArray(f.wins) ? f.wins : [] };
    }
    st.bond = { ...freshBond(), ...(saved.bond || {}) };
    if (!Array.isArray(st.bond.lots)) st.bond.lots = [];
    st.market = { ...freshMarket(), ...(saved.market || {}) };
    if (!Array.isArray(st.market.positions)) st.market.positions = [];
    if (!Array.isArray(st.market.closed)) st.market.closed = [];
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
    if (state.free[slotId]) return freeSpin(slotId);
    const bet = state.bets[slotId];
    if (state.wallet + 1e-9 < bet) return { ok: false, reason: 'Not enough credits for this bet.' };
    state.wallet = round2(state.wallet - bet);
    state.stats.spins++;
    state.stats.wagered = round2(state.stats.wagered + bet);

    // grow jackpots
    const jp = state.jackpots[slotId];
    for (const k in CONFIG.jackpot.split) jp[k] = round2(jp[k] + bet * CONFIG.jackpot.share * CONFIG.jackpot.split[k]);

    const buzz = beerInfo().level;
    const played = playGrid(slotId, bet, buzz, forced.shift());
    const grid = played.grid;
    state.grids[slotId] = grid;
    const wins = played.wins;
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
    // bonus trigger: 3+ bonus cards anywhere
    const cards = bonusCells(grid);
    let trigger = null;
    if (cards.length >= s.bonus.need) {
      state.free[slotId] = { bet, left: s.bonus.spins, total: s.bonus.spins, won: 0, wins: [] };
      state.stats.bonuses++;
      trigger = { spins: s.bonus.spins, cells: cards };
      log(`BONUS on ${s.name}: ${s.bonus.spins} free spins at ${fmt(bet)} CR.`, 'win');
    }

    const result = { ok: true, slotId, grid, wins, total, bet, jackpot, big, buzz, trigger, cards };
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
    if (bondTotal() > 0) return { ok: false, reason: 'You still have credits in the Station Bond. Withdraw those first.' };
    if (state.market.positions.length) return { ok: false, reason: 'You still have open market positions. Close those first.' };
    if (left > 0) return { ok: false, reason: 'The next stipend is not ready yet.' };
    state.wallet = round2(state.wallet + CONFIG.stipend.amount);
    state.stipendAt = Date.now();
    log(`Crew stipend received: ${fmt(CONFIG.stipend.amount)} CR.`, 'info');
    emit({ type: 'wallet' });
    return { ok: true };
  },

  drink() {
    const b = CONFIG.beer;
    const info = beerInfo();
    if (info.atLimit) return { ok: false, reason: `Limit reached: ${b.maxPerWindow} beers per 30 minutes. The next one is available in ${clock(info.waitMs)}.` };
    if (!info.canAfford) return { ok: false, reason: `A beer costs ${fmt(info.price)} CR and your wallet has ${fmt(state.wallet)} CR.` };
    const now = Date.now();
    state.wallet = round2(state.wallet - info.price);
    state.drinks = state.drinks.filter((t) => now - t < b.windowMs);
    state.drinks.push(now);
    state.stats.beers++;
    state.stats.beerSpend = round2(state.stats.beerSpend + info.price);
    const level = beerInfo(now).level;
    log(`Drank a ${b.name} for ${fmt(info.price)} CR. Buzz ×${level}: ${buzzText(level)}.`, 'beer');
    emit({ type: 'drink' });
    return { ok: true, price: info.price, level };
  },

  deposit(amount) {
    amount = round2(Number(amount));
    if (!(amount > 0)) return { ok: false, reason: 'Enter an amount to deposit.' };
    if (amount > state.wallet + 1e-9) return { ok: false, reason: `Your wallet only has ${fmt(state.wallet)} CR.` };
    const tier = tierFor(state.wallet); // tier from the wallet BEFORE the deposit
    const room = Math.max(0, tier.cap - bondTotal());
    if (amount > room + 1e-9) return { ok: false, reason: room > 0 ? `Your ${tier.name} tier lets the bond hold up to ${fmt(tier.cap)} CR. You can add ${fmt(room)} CR more.` : `The bond is at your ${tier.name} limit of ${fmt(tier.cap)} CR. A bigger wallet unlocks a higher tier.` };
    state.wallet = round2(state.wallet - amount);
    const lot = state.bond.lots.find((l) => l.tier === tier.id);
    if (lot) lot.amount = round2(lot.amount + amount);
    else state.bond.lots.push({ tier: tier.id, rate: tier.rate, amount });
    state.bond.lots.sort((a, b) => b.rate - a.rate);
    log(`Deposited ${fmt(amount)} CR in the Station Bond at ${tier.name} rate (${pct1(tier.rate)} per 15 min).`, 'bond');
    emit({ type: 'bond' });
    return { ok: true, amount, tier: tier.id };
  },

  withdraw(amount) {
    amount = round2(Number(amount));
    const total = bondTotal();
    if (!(amount > 0)) return { ok: false, reason: 'Enter an amount to withdraw.' };
    if (amount > total + 1e-9) return { ok: false, reason: `The bond holds ${fmt(total)} CR.` };
    const wait = withdrawWait();
    if (wait > 0) return { ok: false, reason: `One withdrawal per hour. The next one is possible in ${clock(wait)}.` };
    // take from the lowest-rate deposits first, so the best rates keep earning
    let left = amount;
    for (const lot of [...state.bond.lots].sort((a, b) => a.rate - b.rate)) {
      const take = Math.min(lot.amount, left);
      lot.amount = round2(lot.amount - take);
      left = round2(left - take);
      if (left <= 0) break;
    }
    state.bond.lots = state.bond.lots.filter((l) => l.amount > 0);
    state.wallet = round2(state.wallet + amount);
    state.bond.lastWithdrawAt = Date.now();
    log(`Withdrew ${fmt(amount)} CR from the Station Bond.`, 'bond');
    emit({ type: 'bond' });
    return { ok: true, amount };
  },

  // A new price from the feed (or a test). time = the trade's own time (ms).
  price(price, time) {
    price = Number(price);
    if (!(price > 0)) return { ok: false };
    const first = !feed.price;
    feed.price = price; feed.time = time || Date.now(); feed.at = Date.now(); feed.error = null;
    feed.history.push({ t: feed.time, p: price });
    if (feed.history.length > 2000) feed.history.splice(0, feed.history.length - 2000);
    if (first && state.market.positions.length) welcomeBackMarket();
    checkWipeouts();
    emit({ type: 'price' });
    return { ok: true };
  },

  open(stake, mult, side = 'long') {
    const m = CONFIG.market;
    stake = round2(Number(stake)); mult = Number(mult);
    if (side !== 'long' && side !== 'short') return { ok: false, reason: 'Pick long or short.' };
    const live = marketStatus();
    if (live.state !== 'live') return { ok: false, reason: live.text };
    if (!m.mults.includes(mult)) return { ok: false, reason: `Pick ${m.mults.map((x) => x + '×').join(', ')}.` };
    if (!(stake >= m.minStake)) return { ok: false, reason: `The smallest stake is ${fmt(m.minStake)} CR.` };
    if (stake > state.wallet + 1e-9) return { ok: false, reason: `Your wallet only has ${fmt(state.wallet)} CR.` };
    if (state.market.positions.length >= m.maxPositions) return { ok: false, reason: `At most ${m.maxPositions} open positions at a time.` };
    state.wallet = round2(state.wallet - stake);
    const pos = { id: state.market.nextId++, side, stake, mult, entry: feed.price, openedAt: Date.now() };
    state.market.positions.push(pos);
    log(`Opened a ${mult}× ${side}: ${fmt(stake)} CR at $${usd(feed.price)}. Wiped out at $${usd(wipePrice(pos))}.`, 'market');
    emit({ type: 'market' });
    return { ok: true, pos };
  },

  close(id) {
    const live = marketStatus();
    if (live.state !== 'live') return { ok: false, reason: live.text };
    const pos = state.market.positions.find((p) => p.id === id);
    if (!pos) return { ok: false, reason: 'That position is already closed.' };
    const value = posValue(pos, feed.price);
    settle(pos, value, 'closed');
    return { ok: true, value, profit: round2(value - pos.stake) };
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

// ---------------------------------------------------------------- Beer Machine
const JP_EV = Object.keys(CONFIG.jackpot.seed).reduce((s, k) => s + CONFIG.jackpot.seed[k] * CONFIG.jackpot.chancePerCredit[k], 0) + CONFIG.jackpot.share;

function clock(ms) {
  const sec = Math.ceil(ms / 1000), m = Math.floor(sec / 60);
  return `${m}:${String(sec % 60).padStart(2, '0')}`;
}

// Buzz level, timers, the 30-minute limit and the current price.
function beerInfo(now = Date.now()) {
  const b = CONFIG.beer;
  const drinks = state.drinks || [];
  const active = drinks.filter((t) => now - t < b.buzzMs).sort((x, y) => x - y);
  const inWindow = drinks.filter((t) => now - t < b.windowMs).sort((x, y) => x - y);
  const atLimit = inWindow.length >= b.maxPerWindow;
  const nextAt = atLimit ? inWindow[0] + b.windowMs : now;
  const price = Math.max(b.minPrice, Math.round(state.wallet * b.pricePct));
  return {
    level: Math.min(b.maxPerWindow, active.length),
    timers: active.map((t) => t + b.buzzMs - now), // ms left on each active beer, soonest first
    inWindow: inWindow.length, atLimit, nextAt, waitMs: Math.max(0, nextAt - now),
    price, canAfford: state.wallet >= price,
  };
}

// What a Buzz level does to one machine: chance a spin wins, chance of a big win
// (bigWinX or more), and long-run payback.
function odds(slotId, level) {
  const s = CONFIG.slots[slotId], b = CONFIG.beer;
  const hit = Math.max(0, s.baseHitRate - b.hitDrop * level);
  const big = Math.min(hit, s.bigRate * b.bigBoost[level]);
  const small = hit - big;
  return { level, hitRate: hit, bigRate: big, smallRate: small, bigBoost: b.bigBoost[level], payback: small * s.smallMean + big * s.bigMean + s.bonusRTP + JP_EV };
}

function buzzText(level) {
  const b = CONFIG.beer;
  return `win chance −${Math.round(b.hitDrop * level * 100)} points, big wins (${CONFIG.bigWinX}×+) ×${b.bigBoost[level]} as likely`;
}

// A free spin of a waiting bonus round: no cost, no jackpot roll, no Buzz.
function freeSpin(slotId) {
  const s = CONFIG.slots[slotId], f = state.free[slotId];
  const fg = forced.length ? { grid: forced.shift(), changed: [], reel: null } : freeGrid(slotId);
  const wins = evaluate(slotId, fg.grid, f.bet * s.bonus.betFactor);
  const total = round2(wins.reduce((t, w) => t + w.win, 0));
  state.grids[slotId] = fg.grid;
  f.left--;
  f.won = round2(f.won + total);
  (f.wins = f.wins || []).push(total);
  state.wallet = round2(state.wallet + total);
  state.stats.won = round2(state.stats.won + total);
  state.stats.bonusWon = round2(state.stats.bonusWon + total);
  if (total > state.stats.biggestWin) state.stats.biggestWin = total;
  const free = { n: f.total - f.left, of: f.total, reel: fg.reel, changed: fg.changed };
  let done = null;
  if (f.left <= 0) {
    done = { won: f.won, bet: f.bet, spins: f.total, wins: f.wins.slice() };
    delete state.free[slotId];
    if (f.won > state.stats.biggestWin) state.stats.biggestWin = f.won;
    log(`Bonus on ${s.name} paid ${fmt(f.won)} CR over ${f.total} free spins (${Math.round(f.won / f.bet)}x the bet).`, 'win');
  }
  const result = { ok: true, slotId, grid: fg.grid, wins, total, bet: f.bet, jackpot: null, big: total >= f.bet * CONFIG.bigWinX, buzz: 0, free, done, cards: [] };
  emit({ type: 'spin', ...result });
  return result;
}

// Outcome class of a spin's total win, in multiples of the bet.
const classOf = (total, bet) => (total <= 0 ? 'loss' : total >= bet * CONFIG.bigWinX ? 'big' : 'small');

// One spin's grid and line wins with Buzz applied. With no Buzz the grid is a plain
// random draw. With Buzz, the outcome class (loss / small win / big win) is picked
// with the Buzz odds first, then grids are drawn until one of that class lands, so
// every pay still comes from a real reel result.
function playGrid(slotId, bet, level, forcedGrid) {
  let grid = forcedGrid || randomGrid(slotId);
  let wins = evaluate(slotId, grid, bet);
  if (level > 0 && !forcedGrid) {
    const o = odds(slotId, level);
    const r = rng();
    const want = r < o.bigRate ? 'big' : r < o.hitRate ? 'small' : 'loss';
    // Buzz never changes the bonus chance: whether this spin triggers is rolled
    // with the normal chance and kept while the outcome class is matched.
    const s = CONFIG.slots[slotId];
    const wantBonus = rng() < s.triggerRate;
    for (let i = 0; i < 3000; i++) {
      const total = wins.reduce((t, w) => t + w.win, 0);
      const trig = bonusCells(grid).length >= s.bonus.need;
      // a bonus spin keeps whatever line wins it naturally has; other spins match the class
      if (wantBonus ? trig : !trig && classOf(total, bet) === want) break;
      grid = randomGrid(slotId);
      wins = evaluate(slotId, grid, bet);
    }
  }
  return { grid, wins };
}

// ---------------------------------------------------------------- Station Bond
const pct1 = (x) => `${(x * 100).toFixed(1).replace(/\.0$/, '')}%`;
function bondTotal() { return round2(state.bond.lots.reduce((t, l) => t + l.amount, 0)); }
function tierFor(wallet) {
  const tiers = CONFIG.bond.tiers;
  let t = tiers[0];
  for (const x of tiers) if (wallet >= x.min) t = x;
  return t;
}
function withdrawWait() { return Math.max(0, state.bond.lastWithdrawAt + CONFIG.bond.withdrawCooldownMs - Date.now()); }
function perPeriod() { return state.bond.lots.reduce((t, l) => t + l.amount * l.rate, 0); }

// Everything the bond screen shows.
function bondInfo() {
  const tiers = CONFIG.bond.tiers;
  const tier = tierFor(state.wallet);
  const next = tiers[tiers.indexOf(tier) + 1] || null;
  const total = bondTotal();
  const b = state.bond;
  return {
    tier, next, toNext: next ? Math.max(0, next.min - state.wallet) : 0,
    total, cap: tier.cap, room: Math.max(0, tier.cap - total),
    perPeriod: round2(perPeriod()), accrued: b.accrued,
    // play time left until the next payout, in real ms at the current test speed
    nextPayoutMs: (CONFIG.bond.periodMs - b.progressMs) / SPEED, earning: total > 0 || b.accrued > 0,
    withdrawWait: withdrawWait(), lots: b.lots.map((l) => ({ ...l, name: tiers.find((t) => t.id === l.tier)?.name || l.tier, perPeriod: round2(l.amount * l.rate) })),
    paidTotal: b.paidTotal, payouts: b.payouts,
  };
}

// Advances bond play time by dt ms. Only runs while the page is open.
function bondTick(dt) {
  const b = state.bond;
  if (!(bondTotal() > 0 || b.accrued > 0)) { b.progressMs = 0; return; }
  const period = CONFIG.bond.periodMs;
  while (dt > 0) {
    const step = Math.min(dt, period - b.progressMs);
    b.accrued += perPeriod() * (step / period);
    b.progressMs += step;
    dt -= step;
    if (b.progressMs >= period - 1e-6) {
      b.progressMs = 0;
      const pay = round2(b.accrued);
      b.accrued = 0;
      if (pay > 0) {
        state.wallet = round2(state.wallet + pay);
        b.paidTotal = round2(b.paidTotal + pay);
        b.payouts++;
        log(`Station Bond paid ${fmt(pay)} CR interest.`, 'bond');
        emit({ type: 'bondPaid', amount: pay });
      }
      if (!(bondTotal() > 0)) break;
    }
  }
}

// ---------------------------------------------------------------- Amplified Market
// Live price data is not saved: it comes from the feed (feed.js) through act('price').
const feed = { price: 0, time: 0, at: 0, error: null, history: [] };
const usd = (x) => x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// Positions saved before shorts existed have no side: they are longs.
const sideOf = (pos) => (pos.side === 'short' ? 'short' : 'long');
const dirOf = (pos) => (sideOf(pos) === 'short' ? -1 : 1);
function posValue(pos, price) { return Math.max(0, round2(pos.stake * (1 + dirOf(pos) * pos.mult * (price - pos.entry) / pos.entry))); }
function wipePrice(pos) { return pos.entry * (1 - dirOf(pos) / pos.mult); }
function isWiped(pos, price) { return dirOf(pos) > 0 ? price <= wipePrice(pos) : price >= wipePrice(pos); }

function marketStatus() {
  if (!feed.price) return { state: 'closed', text: feed.error ? 'Market closed: no price feed. Positions wait until it comes back.' : 'Market opening: waiting for the first price.' };
  const age = Date.now() - feed.at;
  if (age > CONFIG.market.staleMs) return { state: 'frozen', age, text: `Price is ${Math.round(age / 1000)} s old. Positions are frozen until a fresh price arrives.` };
  return { state: 'live', age, text: 'Live' };
}

function settle(pos, value, how) {
  const mk = state.market;
  mk.positions = mk.positions.filter((p) => p !== pos);
  state.wallet = round2(state.wallet + value);
  const profit = round2(value - pos.stake);
  mk.trades++; mk.profit = round2(mk.profit + profit);
  if (how === 'wiped') mk.wipeouts++;
  mk.closed.unshift({ ...pos, side: sideOf(pos), exit: feed.price, value, profit, how, closedAt: Date.now() });
  mk.closed.length = Math.min(mk.closed.length, 20);
  log(how === 'wiped'
    ? `Market: a ${pos.mult}× ${sideOf(pos)} from $${usd(pos.entry)} was wiped out at $${usd(feed.price)}. Lost ${fmt(pos.stake)} CR.`
    : `Market: closed a ${pos.mult}× ${sideOf(pos)} at $${usd(feed.price)} for ${fmt(value)} CR (${profit >= 0 ? '+' : ''}${fmt(profit)}).`, 'market');
  emit({ type: 'market', settled: { ...pos, value, profit, how } });
}

// Wipe-out checks run only on a fresh price, never on a frozen one.
function checkWipeouts() {
  if (marketStatus().state !== 'live') return;
  for (const pos of [...state.market.positions]) if (isWiped(pos, feed.price)) settle(pos, 0, 'wiped');
}

// The first price after loading re-marks positions left open while the game was closed.
function welcomeBackMarket() {
  const n = state.market.positions.length;
  const before = state.market.positions.reduce((t, p) => t + p.stake, 0);
  const now = state.market.positions.reduce((t, p) => t + posValue(p, feed.price), 0);
  log(`Welcome back. Your ${n} open position${n > 1 ? 's' : ''} ${n > 1 ? 'are' : 'is'} marked at the real price of $${usd(feed.price)}: ${fmt(now)} CR (staked ${fmt(before)}).`, 'market');
  emit({ type: 'marketReturn', value: now, stake: before });
}

function marketInfo() {
  const st = marketStatus();
  const positions = state.market.positions.map((p) => {
    const value = feed.price ? posValue(p, feed.price) : p.stake;
    return { ...p, side: sideOf(p), value, profit: round2(value - p.stake), move: feed.price ? (feed.price - p.entry) / p.entry : 0, wipe: wipePrice(p) };
  });
  return { status: st, price: feed.price, time: feed.time, at: feed.at, history: feed.history, positions,
    openValue: round2(positions.reduce((t, p) => t + p.value, 0)), closed: state.market.closed,
    trades: state.market.trades, profit: state.market.profit, wipeouts: state.market.wipeouts };
}
function feedError(err) { feed.error = String(err || 'error'); emit({ type: 'price' }); }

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
function simulate(slotId, n = 200000, bet = 50, buzz = 0) {
  const s = CONFIG.slots[slotId];
  let paid = 0, hits = 0, big = 0, bigSum = 0, triggers = 0, bonusPaid = 0, bonusMax = 0;
  for (let i = 0; i < n; i++) {
    const g = playGrid(slotId, bet, buzz);
    const t = g.wins.reduce((a, x) => a + x.win, 0);
    paid += t; if (t > 0) hits++; if (t >= bet * CONFIG.bigWinX) { big++; bigSum += t; }
    if (bonusCells(g.grid).length >= s.bonus.need) {
      triggers++;
      let b = 0;
      for (let k = 0; k < s.bonus.spins; k++) b += evaluate(slotId, freeGrid(slotId).grid, bet * s.bonus.betFactor).reduce((a, x) => a + x.win, 0);
      bonusPaid += b; bonusMax = Math.max(bonusMax, b);
    }
  }
  const base = paid / (n * bet), bonus = bonusPaid / (n * bet);
  return { slotId, buzz, spins: n, baseRTP: base, hitRate: hits / n, bigWinRate: big / n,
    bigMean: big ? bigSum / big / bet : 0, smallMean: hits - big ? (paid - bigSum) / (hits - big) / bet : 0,
    triggerRate: triggers / n, oneIn: triggers ? n / triggers : Infinity, bonusRTP: bonus, avgBonusX: triggers ? bonusPaid / triggers / bet : 0, maxBonusX: bonusMax / bet,
    jackpotRTPapprox: JP_EV, totalRTPapprox: base + bonus + JP_EV };
}

// ---------------------------------------------------------------- loop
// Play-time clock for the bond. A background tab only ticks about once a minute, so
// gaps up to 70 s count; longer gaps (a sleeping computer) don't, and time with the
// game closed never does, so the bond pauses while the game is closed.
let lastTick = performance.now();
setInterval(() => {
  const now = performance.now();
  const gap = now - lastTick;
  const dt = gap > 70000 ? 0 : gap;
  lastTick = now;
  bondTick(dt * SPEED);
  if (Date.now() - lastSaved > CONFIG.saveEveryMs) save();
}, 1000);
addEventListener('pagehide', save);
addEventListener('visibilitychange', () => { if (document.hidden) save(); });

const Game = {
  CONFIG, LINES, SPEED, state, act, fmt,
  on: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
  stipendWait, beerInfo, odds, clock, buzzText, bonusCells, bondInfo, tierFor, bondTotal,
  marketInfo, marketStatus, feedError, posValue, usd,
  evaluate, simulate, randomGrid,
};
window.Game = Game;
window.__astra = {
  Game,
  force: (grid) => forced.push(grid),
  give: (n) => { state.wallet = round2(state.wallet + n); emit({ type: 'wallet' }); save(); },
  seed: (fn) => { rng = fn; },
  // e.g. __astra.drinksAgo([1, 4, 26]) = beers drunk 1, 4 and 26 minutes ago
  // Station Bond: skip play time, or clear the withdrawal cooldown
  bondSkip: (minutes) => { bondTick(minutes * 60000); emit({ type: 'bond' }); save(); },
  bondReady: () => { state.bond.lastWithdrawAt = 0; emit({ type: 'bond' }); save(); },
  // Amplified Market: push a test price (use ?feed=off so the live feed doesn't overwrite it)
  price: (p) => Game.act('price', p, Date.now()),
  staleFeed: () => { feed.at = Date.now() - 31000; emit({ type: 'price' }); },
  drinksAgo: (mins) => { state.drinks = mins.map((m) => Date.now() - m * 60000); emit({ type: 'drink' }); save(); },
};
export default Game;
