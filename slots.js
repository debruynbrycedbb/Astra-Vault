// Slot machine view. Draws each machine over Bryce's reference picture:
// the picture is the cabinet, the reel cells are cut from it as sprites, and the
// number boxes and buttons sit exactly over the ones painted in the picture.
// All coordinates are pixels of the 1920 x 1080 picture.
import Game from './game.js?v=8';
import { sfx } from './sound.js?v=8';

export const ART = {
  galactic: {
    img: 'assets/img/galactic-reels.jpg?v=1',
    cols: [[257, 537], [537, 820], [820, 1101], [1101, 1383], [1383, 1666]],
    rows: [[205, 376], [376, 548], [548, 719], [719, 891]],
    // symbol -> [col, row] cells in the picture (several = alternate looks)
    sym: {
      ship: [[0, 0]], ufo: [[1, 0]], meteor: [[2, 0]], saturn: [[3, 0]], planet: [[4, 0]],
      A: [[0, 1]], wild: [[1, 1], [2, 1]], comet: [[4, 1]],
      K: [[0, 2]], ten: [[1, 2]], astronaut: [[3, 2]],
      Q: [[0, 3]], crystal: [[1, 3]], J: [[3, 3]],
      bonus: [[3, 1]], // the picture's SCATTER cell; its text is covered with "BONUS" (style.css)
    },
    // [x, y, w, h] boxes that cover the painted numbers, with the box colour
    fields: {
      grand: { r: [668, 142, 198, 40], bg: 'rgb(46,36,30)', cls: 'jp gold' },
      major: { r: [1004, 142, 162, 40], bg: 'rgb(39,20,75)', cls: 'jp' },
      mini: { r: [1274, 142, 140, 40], bg: 'rgb(14,47,50)', cls: 'jp' },
      credits: { r: [342, 960, 132, 34], bg: 'rgb(17,37,58)', cls: 'val' },
      bet: { r: [628, 960, 78, 34], bg: 'rgb(16,34,55)', cls: 'val' },
      win: { r: [808, 990, 304, 74], bg: 'radial-gradient(ellipse at 50% 85%, rgb(150,110,58) 0%, rgb(80,64,52) 55%, rgb(52,46,48) 100%)', cls: 'win' },
    },
    buttons: {
      info: [241, 1014, 233, 48, '8px'], paytable: [494, 1014, 237, 48, '8px'],
      auto: [1207, 957, 182, 43, '8px'], minus: [1194, 1014, 49, 46, '6px'], plus: [1335, 1014, 50, 46, '6px'],
      spin: [1408, 920, 150, 150, '50%'], max: [1584, 954, 97, 112, '10px'],
    },
    lineColors: ['#5ef2ff', '#ff6bf2', '#ffd65e', '#7dff8a', '#a98bff', '#ff8a5e'],
  },
  deepsea: {
    img: 'assets/img/deep-sea-reels.jpg?v=1',
    cols: [[287, 548], [563, 820], [833, 1088], [1103, 1360], [1374, 1632]],
    rows: [[231, 451], [458, 678], [686, 906]],
    sym: {
      marlin: [[0, 0]], tuna: [[1, 0]], mahi: [[2, 0]], sailfish: [[3, 0]],
      tackle: [[0, 1]], rod: [[1, 1]], wild: [[2, 1]], finder: [[4, 1]],
      ring: [[0, 2]], compass: [[1, 2]], anchor: [[2, 2]], hook: [[3, 2]], ten: [[4, 2]],
      bonus: [[4, 0]], // the boat BONUS card
    },
    fields: {
      grand: { r: [278, 100, 298, 44], bg: 'rgb(8,42,70)', cls: 'jp gold' },
      major: { r: [1302, 102, 184, 42], bg: 'rgb(6,40,66)', cls: 'jp' },
      mini: { r: [1528, 102, 164, 42], bg: 'rgb(3,38,65)', cls: 'jp' },
      credits: { r: [258, 1016, 174, 42], bg: 'rgb(11,31,52)', cls: 'val c' },
      bet: { r: [556, 1016, 96, 42], bg: 'rgb(10,31,52)', cls: 'val c' },
      win: { r: [790, 994, 340, 76], bg: 'radial-gradient(ellipse at 50% 50%, rgb(12,64,92) 0%, rgb(10,58,84) 70%, rgb(9,52,78) 100%)', cls: 'win' },
    },
    buttons: {
      info: [103, 984, 84, 72, '10px'], paytable: [1304, 986, 118, 36, '6px'],
      auto: [1204, 986, 80, 76, '8px'], minus: [1304, 1030, 30, 36, '5px'], plus: [1392, 1030, 30, 36, '5px'],
      spin: [1454, 930, 140, 140, '50%'], max: [1616, 986, 84, 78, '8px'],
    },
    lineColors: ['#ffe07a', '#7ae8ff', '#ff8f7a', '#9dff7a', '#ffffff', '#ffb6f0'],
  },
};

const IMG_W = 1920, IMG_H = 1080;
const $ = (sel, el = document) => el.querySelector(sel);
const fmt = (x) => Game.fmt(x);
const fmtBet = (x) => Game.fmt(x, x % 1 ? 2 : 0);

// A sprite cut out of the picture, stretched to w x h.
export function spriteStyle(slotId, sym, w, h, variant = 0) {
  const a = ART[slotId];
  const cells = a.sym[sym];
  const [c, r] = cells[((variant % cells.length) + cells.length) % cells.length];
  const [x0, x1] = a.cols[c], [y0, y1] = a.rows[r];
  const sx = w / (x1 - x0), sy = h / (y1 - y0);
  return `background-image:url('${a.img}');background-size:${IMG_W * sx}px ${IMG_H * sy}px;background-position:${-x0 * sx}px ${-y0 * sy}px;width:${w}px;height:${h}px`;
}

function fitText(el, max) {
  el.style.fontSize = max + 'px';
  let s = max;
  while (el.scrollWidth > el.clientWidth && s > 10) { s -= 1; el.style.fontSize = s + 'px'; }
}

class Machine {
  constructor(slotId, ui) {
    this.id = slotId;
    this.ui = ui;
    this.cfg = Game.CONFIG.slots[slotId];
    this.art = ART[slotId];
    this.spinning = false;
    this.auto = false;
    this.shownWallet = null; // wallet shown while reels spin (win not yet revealed)
    this.lastWin = 0;
    this.symIds = Object.keys(this.cfg.symbols);
    this.build();
  }

  geom() {
    const a = this.art, rows = this.cfg.rows;
    const top = a.rows[0][0], bottom = a.rows[rows - 1][1];
    return { top, height: bottom - top, pitch: (bottom - top) / rows };
  }

  build() {
    const a = this.art, g = this.geom();
    const el = document.createElement('div');
    el.className = `machine m-${this.id}`;
    el.innerHTML = `
      <div class="stage-wrap"><div class="stage" style="background-image:url('${a.img}')">
        <div class="reels"></div>
        <svg class="paylines" viewBox="0 0 ${IMG_W} ${IMG_H}" preserveAspectRatio="none"></svg>
        <div class="fields"></div>
        <div class="hots"></div>
        <div class="wildrow" hidden></div>
        <div class="freebar" hidden></div>
        <div class="lineinfo" hidden></div>
        <div class="banner" hidden></div>
        <div class="bsum" hidden></div>
      </div></div>
      <div class="mbar">
        <div class="mstats"><div><span>Credits</span><b class="m-credits"></b></div><div><span>Bet</span><b class="m-bet"></b></div><div><span>Win</span><b class="m-win"></b></div></div>
        <div class="mbtns">
          <button data-b="minus">−</button><button data-b="plus">+</button><button data-b="max">Max</button>
          <button data-b="spin" class="mspin">SPIN</button>
          <button data-b="auto">Auto</button><button data-b="paytable">Pays</button><button data-b="info">Info</button>
        </div>
      </div>`;
    this.el = el;
    this.stage = $('.stage', el);
    this.wrap = $('.stage-wrap', el);

    // reels
    const reels = $('.reels', el);
    this.reels = a.cols.map(([x0, x1], c) => {
      const r = document.createElement('div');
      r.className = 'reel';
      r.style.cssText = `left:${x0}px;top:${g.top}px;width:${x1 - x0}px;height:${g.height}px`;
      const strip = document.createElement('div');
      strip.className = 'strip';
      r.appendChild(strip);
      reels.appendChild(r);
      return { el: r, strip, w: x1 - x0 };
    });
    this.drawGrid(Game.state.grids[this.id]);

    // number boxes
    const fields = $('.fields', el);
    this.fields = {};
    for (const [k, f] of Object.entries(a.fields)) {
      const d = document.createElement('div');
      d.className = `field ${f.cls} f-${k}`;
      d.style.cssText = `left:${f.r[0]}px;top:${f.r[1]}px;width:${f.r[2]}px;height:${f.r[3]}px`;
      d.innerHTML = `<i class="patch" style="background:${f.bg}"></i><span></span>`;
      fields.appendChild(d);
      this.fields[k] = d.querySelector('span');
      this.fields[k].dataset.max = Math.round(f.r[3] * (k === 'win' ? 0.8 : 0.78));
    }

    // buttons over the painted ones
    const hots = $('.hots', el);
    const labels = { info: 'Info', paytable: 'Paytable', auto: 'Auto spin', minus: 'Lower bet', plus: 'Raise bet', spin: 'Spin', max: 'Max bet' };
    this.hot = {};
    for (const [k, [x, y, w, h, rad]] of Object.entries(a.buttons)) {
      const b = document.createElement('button');
      b.className = `hot h-${k}`;
      b.setAttribute('aria-label', labels[k]);
      b.title = labels[k];
      b.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:${rad}`;
      b.addEventListener('click', () => this.press(k));
      hots.appendChild(b);
      this.hot[k] = b;
    }
    el.querySelectorAll('.mbtns button').forEach((b) => b.addEventListener('click', () => this.press(b.dataset.b)));
    $('.banner', el).addEventListener('click', () => this.hideBanner());

    this.unsub = Game.on((e) => { if (e.type !== 'spin') this.render(); });
  }

  // grid[col][row] -> reel strips at rest
  drawGrid(grid) {
    const g = this.geom();
    this.reels.forEach((reel, c) => {
      reel.strip.style.transition = 'none';
      reel.strip.style.transform = 'translateY(0)';
      reel.strip.innerHTML = grid[c].map((s, r) => this.cellHTML(s, reel.w, g.pitch, c, r)).join('');
    });
  }

  cellHTML(sym, w, h, c, r, variant) {
    const v = variant ?? ((c + r) % 2);
    return `<div class="cell s-${sym}" data-c="${c}" data-r="${r}" style="${spriteStyle(this.id, sym, w, h, v)}"></div>`;
  }

  randomSym() { return this.symIds[(Math.random() * this.symIds.length) | 0]; }

  inBonus() { return !!Game.state.free[this.id]; }

  press(k) {
    if (k !== 'spin') sfx.click();
    if (this.inBonus() && ['minus', 'plus', 'max', 'auto'].includes(k)) {
      this.ui.toast('Free spins are running at the bet that won them. Finish the bonus first.');
      return;
    }
    switch (k) {
      case 'spin': this.spinOrStop(); break;
      case 'minus': if (!this.spinning) Game.act('setBet', this.id, -1); break;
      case 'plus': if (!this.spinning) Game.act('setBet', this.id, +1); break;
      case 'max': if (!this.spinning) Game.act('maxBet', this.id); break;
      case 'auto': this.setAuto(!this.auto); break;
      case 'paytable': this.ui.modal(this.paytableHTML()); break;
      case 'info': this.ui.modal(this.infoHTML()); break;
    }
    this.render();
  }

  setAuto(on) {
    this.auto = on;
    this.hot.auto.classList.toggle('on', on);
    this.el.querySelector('.mbtns [data-b="auto"]').classList.toggle('on', on);
    if (on && !this.spinning) this.spin();
  }

  spinOrStop() {
    if (this.spinning) { this.slam(); return; }
    if (!$('.bsum', this.el).hidden) { this.hideSummary(); return; } // Spin first closes the bonus summary
    this.spin();
  }

  spin() {
    if (this.spinning) return;
    clearTimeout(this.freeTimer);
    this.lastDone = null;
    this.hideSummary();
    this.hideBanner(true);
    this.clearBonusFx();
    const res = Game.act('spin', this.id);
    if (!res.ok) {
      sfx.error();
      this.setAuto(false);
      this.ui.toast(Game.state.wallet < Game.CONFIG.bets[0] ? 'Out of credits. Head back to the lobby for a crew stipend.' : `${res.reason} Lower your bet.`);
      return;
    }
    sfx.spin();
    this.result = res;
    this.spinning = true;
    this.shownWallet = Game.state.wallet - res.total;
    this.lastWin = 0;
    this.clearWins();
    this.render();
    if (res.free && res.free.reel != null) this.showWildReel(res.free.reel);

    const g = this.geom();
    const rows = this.cfg.rows;
    const tease = this.teasePlan(res);
    let done = 0;
    this.reels.forEach((reel, c) => {
      const current = [...reel.strip.children].slice(0, rows).map((n) => n.outerHTML);
      const t = tease[c];
      const filler = 10 + c * 4 + Math.round(t.extra / 45);
      const parts = [this.cellHTML(this.randomSym(), reel.w, g.pitch, c, -1)];
      this.landGrid(res)[c].forEach((s, r) => parts.push(this.cellHTML(s, reel.w, g.pitch, c, r)));
      for (let i = 0; i < filler; i++) parts.push(this.cellHTML(this.randomSym(), reel.w, g.pitch, c, -1, i % 2));
      parts.push(...current.map((h) => h.replace(/data-r="\d+"/, 'data-r="-1"')));
      reel.strip.style.transition = 'none';
      reel.strip.innerHTML = parts.join('');
      reel.strip.style.transform = `translateY(${-(1 + rows + filler) * g.pitch}px)`;
      reel.strip.classList.add('blur');
      void reel.strip.offsetHeight; // reflow so the transition runs
      const dur = (650 + c * 230 + t.extra) / Game.SPEED;
      // a teased reel eases in slowly at the end, so the last rows crawl past
      reel.strip.style.transition = `transform ${dur}ms ${t.on ? 'cubic-bezier(.2,.55,.12,1)' : 'cubic-bezier(.33,.02,.3,1.04)'}`;
      reel.strip.style.transform = `translateY(${-g.pitch}px)`;
      if (t.on) {
        // the glow starts when the reel before it stops
        reel.teaseTimer = setTimeout(() => {
          if (!this.spinning) return;
          reel.el.classList.add('tease');
          this.teaseCards(c);
          sfx.tease(t.n);
        }, t.start / Game.SPEED);
      }
      reel.timer = setTimeout(() => {
        reel.strip.classList.remove('blur');
        reel.el.classList.remove('tease');
        sfx.stop(c);
        if (++done === this.reels.length) this.finish();
      }, dur);
    });
  }

  // Bonus tension: on a paid spin, once 2 bonus cards have landed on the stopped reels,
  // every reel still turning spins longer (one after another) and glows.
  teasePlan(res) {
    const need = this.cfg.bonus.need, cols = this.reels.length, base = (c) => 650 + c * 230;
    const plan = this.reels.map(() => ({ on: false, extra: 0, start: 0, n: 0 }));
    if (res.free) return plan;
    let cards = 0, extra = 0, n = 0;
    for (let c = 0; c < cols; c++) {
      if (cards >= need - 1) {
        n++;
        plan[c] = { on: true, start: base(c - 1) + extra, extra: extra + 1300, n };
        extra += 1300;
      } else plan[c].extra = extra;
      cards += res.grid[c].filter((s) => s === 'bonus').length;
    }
    return plan;
  }

  // pulse the bonus cards already showing on the stopped reels
  teaseCards(upTo) {
    for (let c = 0; c < upTo; c++) this.reels[c].strip.querySelectorAll('.cell.s-bonus').forEach((n) => { if (+n.dataset.r >= 0) n.classList.add('card'); });
  }

  slam() {
    this.reels.forEach((r) => { clearTimeout(r.timer); clearTimeout(r.teaseTimer); r.el.classList.remove('tease'); });
    this.finish();
  }

  // What the reels land on: in a Deep Sea free spin the cards land as cards, then flip.
  landGrid(res) {
    if (!res.free || this.cfg.bonus.mode !== 'cardsWild' || !res.free.changed.length) return res.grid;
    const g = res.grid.map((col) => col.slice());
    res.free.changed.forEach(([c, r]) => { g[c][r] = 'bonus'; });
    return g;
  }

  finish() {
    if (!this.spinning) return;
    const res = this.result;
    if (this.landGrid(res) !== res.grid && !this.flipping) {
      // show the cards for a moment, then turn them into wilds
      this.flipping = true;
      this.reels.forEach((r) => clearTimeout(r.timer));
      this.drawGrid(this.landGrid(res));
      res.free.changed.forEach(([c, r]) => this.cellAt(c, r)?.classList.add('card'));
      sfx.click();
      this.flipTimer = setTimeout(() => this.finish(), 650 / Game.SPEED);
      return;
    }
    clearTimeout(this.flipTimer);
    this.flipping = false;
    this.spinning = false;
    this.drawGrid(res.grid);
    this.shownWallet = null;
    this.lastWin = res.total;
    this.render();
    if (res.wins.length) this.showWins(res.wins);
    if (res.free) res.free.changed.forEach(([c, r]) => this.cellAt(c, r)?.classList.add('turned'));
    if (res.trigger) {
      // bonus won: light the cards, stop auto spin, wait for one press of Spin
      this.setAuto(false);
      res.trigger.cells.forEach(([c, r]) => this.cellAt(c, r)?.classList.add('card'));
      sfx.jackpot();
      const f = Game.state.free[this.id], b = this.cfg.bonus;
      const how = b.mode === 'wildReel'
        ? `On every free spin one of reels 2, 3 or 4 turns into wilds. Free spins play at your bet of ${fmtBet(f.bet)} CR.`
        : `Every bonus card that lands turns into a wild. Free spins play at your bet of ${fmtBet(f.bet)} CR.`;
      this.showBanner(`BONUS! ${res.trigger.spins} FREE SPINS`, null, 'bonus', `${how}<br><b>Press SPIN to start</b>`);
    }
    else if (res.done) { sfx.jackpot(); this.showSummary(res.done); }
    else if (res.jackpot) { sfx.jackpot(); this.showBanner(`${res.jackpot.tier.toUpperCase()} JACKPOT`, res.total, 'jackpot'); }
    else if (res.big) { sfx.win(true); this.showBanner('BIG WIN', res.total, 'big'); }
    else if (res.total > 0) sfx.win(false);
    this.lastDone = res.done;
    this.ui.refresh();
    this.render();
    if (res.free && !res.done) {
      // free spins play themselves
      const wait = (res.big ? 2600 : res.total > 0 ? 1500 : 800) / Game.SPEED;
      this.freeTimer = setTimeout(() => { if (!this.spinning && this.el.isConnected && this.inBonus()) this.spin(); }, wait);
      return;
    }
    if (this.auto && !res.trigger) {
      const wait = (res.jackpot || res.big ? 2600 : res.total > 0 ? 900 : 350) / Game.SPEED;
      this.autoTimer = setTimeout(() => { if (this.auto && !this.spinning && this.el.isConnected) this.spin(); }, wait);
    }
  }

  cellAt(c, r) { return this.reels[c].strip.querySelector(`.cell[data-r="${r}"]`); }

  clearWins() {
    clearInterval(this.cycleTimer);
    $('.paylines', this.el).innerHTML = '';
    $('.lineinfo', this.el).hidden = true;
    this.el.classList.remove('has-win');
    this.el.querySelectorAll('.cell.hit').forEach((n) => n.classList.remove('hit'));
  }

  linePath(line) {
    const a = this.art, g = this.geom();
    return line.map((r, c) => `${(a.cols[c][0] + a.cols[c][1]) / 2},${g.top + (r + 0.5) * g.pitch}`).join(' ');
  }

  showWins(wins) {
    const svg = $('.paylines', this.el);
    const info = $('.lineinfo', this.el);
    const colors = this.art.lineColors;
    const buzz = this.result && this.result.free ? ` · Free spin ${this.result.free.n}/${this.result.free.of}` : this.result && this.result.buzz ? ` · Buzz ×${this.result.buzz}` : '';
    this.el.classList.add('has-win');
    const drawAll = () => {
      svg.innerHTML = wins.map((w, i) => `<polyline points="${this.linePath(Game.LINES[this.id][w.line])}" stroke="${colors[i % colors.length]}" />`).join('');
      this.el.querySelectorAll('.cell').forEach((n) => n.classList.remove('hit'));
      wins.forEach((w) => w.cells.forEach((r, c) => this.cellAt(c, r)?.classList.add('hit')));
      info.hidden = false;
      info.textContent = `${wins.length} winning line${wins.length > 1 ? 's' : ''} · ${fmt(wins.reduce((t, w) => t + w.win, 0))} CR${buzz}`;
    };
    drawAll();
    let i = -1;
    clearInterval(this.cycleTimer);
    this.cycleTimer = setInterval(() => {
      i = (i + 1) % (wins.length + 1);
      if (i === wins.length) { drawAll(); return; }
      const w = wins[i];
      svg.innerHTML = `<polyline points="${this.linePath(Game.LINES[this.id][w.line])}" stroke="${colors[i % colors.length]}" />`;
      this.el.querySelectorAll('.cell').forEach((n) => n.classList.remove('hit'));
      w.cells.forEach((r, c) => this.cellAt(c, r)?.classList.add('hit'));
      info.textContent = `Line ${w.line + 1} · ${w.count} × ${this.cfg.symbols[w.sym].name} · ${fmt(w.win)} CR${buzz}`;
    }, 1400 / Math.min(Game.SPEED, 4));
  }

  showBanner(title, amount, kind, sub) {
    const b = $('.banner', this.el);
    b.className = `banner ${kind}`;
    b.innerHTML = `<div class="t">${title}</div>${amount == null ? '' : '<div class="a">0.00</div>'}<div class="s">${sub || 'CR · tap to continue'}</div>`;
    b.hidden = false;
    clearTimeout(this.bannerTimer);
    if (amount == null) return; // stays until Spin is pressed
    const el = $('.a', b), t0 = performance.now(), dur = 1400 / Game.SPEED;
    const step = (t) => {
      const k = Math.min(1, (t - t0) / dur);
      el.textContent = fmt(amount * (1 - Math.pow(1 - k, 3)));
      if (k < 1 && !b.hidden) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    this.bannerTimer = setTimeout(() => this.hideBanner(), (kind === 'bonus' ? 4200 : 2600) / Game.SPEED);
  }

  hideBanner() { $('.banner', this.el).hidden = true; }

  // Pop-up at the end of a bonus round: total won, times the bet, and every free spin.
  showSummary(d) {
    const el = $('.bsum', this.el);
    const best = Math.max(0, ...d.wins);
    const x = d.won / d.bet;
    el.innerHTML = `<div class="bs-card">
        <div class="bs-t">BONUS COMPLETE</div>
        <div class="bs-sub">${this.cfg.name} · ${d.spins} free spins at ${fmtBet(d.bet)} CR</div>
        <div class="bs-a">0.00</div>
        <div class="bs-cr">CR WON · ${x >= 10 ? Math.round(x) : x.toFixed(1)}× your bet</div>
        <div class="bs-spins">${d.wins.map((w, i) => `<div class="${w > 0 && w === best ? 'best' : w > 0 ? 'won' : ''}"><span>Spin ${i + 1}</span><b>${w > 0 ? fmt(w) : '—'}</b></div>`).join('')}</div>
        <button class="bs-ok">COLLECT</button>
      </div>`;
    el.hidden = false;
    el.querySelector('.bs-ok').addEventListener('click', (e) => { e.stopPropagation(); sfx.click(); this.hideSummary(); });
    const a = el.querySelector('.bs-a'), t0 = performance.now(), dur = 1800 / Game.SPEED;
    const step = (t) => {
      const k = Math.min(1, (t - t0) / dur);
      a.textContent = fmt(d.won * (1 - Math.pow(1 - k, 3)));
      if (k < 1 && !el.hidden) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  hideSummary() { const el = $('.bsum', this.el); el.hidden = true; el.innerHTML = ''; }

  showWildReel(c) {
    const a = this.art, g = this.geom(), w = $('.wildrow', this.el);
    w.style.cssText = `left:${a.cols[c][0]}px;top:${g.top}px;width:${a.cols[c][1] - a.cols[c][0]}px;height:${g.height}px`;
    w.innerHTML = '<span>WILD REEL</span>';
    w.hidden = false;
  }

  clearBonusFx() {
    $('.wildrow', this.el).hidden = true;
    this.el.querySelectorAll('.cell.turned, .cell.card').forEach((n) => n.classList.remove('turned', 'card'));
  }

  // counter above the reels while a bonus is waiting or running
  renderFree() {
    const bar = $('.freebar', this.el), f = Game.state.free[this.id];
    if (!f) {
      bar.hidden = !this.lastDone;
      if (this.lastDone) bar.innerHTML = `<b>BONUS COMPLETE</b> · ${fmt(this.lastDone.won)} CR`;
      return;
    }
    const played = f.total - f.left;
    const won = f.won - (this.spinning && this.result ? this.result.total : 0);
    const waiting = !this.spinning && !this.freeTimerLive();
    bar.hidden = false;
    bar.innerHTML = played === 0
      ? `<b>BONUS</b> · ${f.total} free spins${waiting ? ' · press SPIN to start' : ''}`
      : `<b>FREE SPIN ${played} / ${f.total}</b> · bonus win ${fmt(won)} CR${waiting ? ' · press SPIN' : ''}`;
  }

  render() {
    const st = Game.state;
    const wallet = this.shownWallet ?? st.wallet;
    const jp = st.jackpots[this.id];
    const set = (k, text) => { const f = this.fields[k]; if (f.textContent !== text) { f.textContent = text; fitText(f.parentNode, +f.dataset.max); } };
    set('credits', fmt(wallet));
    const free = st.free[this.id];
    set('bet', fmtBet(free ? free.bet : st.bets[this.id]));
    set('grand', fmt(jp.grand));
    set('major', fmt(jp.major));
    set('mini', fmt(jp.mini));
    set('win', this.spinning ? '' : this.lastWin > 0 ? fmt(this.lastWin) : '0.00');
    this.fields.win.parentNode.classList.toggle('zero', !(this.lastWin > 0) || this.spinning);
    $('.m-credits', this.el).textContent = fmt(wallet);
    $('.m-bet', this.el).textContent = fmtBet(free ? free.bet : st.bets[this.id]);
    this.renderFree();
    $('.m-win', this.el).textContent = this.spinning ? '…' : fmt(this.lastWin);
    const broke = !free && st.wallet < st.bets[this.id];
    this.hot.spin.classList.toggle('dim', broke && !this.spinning);
    this.el.querySelector('.mspin').textContent = this.spinning ? 'STOP' : 'SPIN';
  }

  freeTimerLive() { return this.result && this.result.free && !this.result.done && this.inBonus(); }

  fit() {
    const top = document.getElementById('top').offsetHeight;
    const mbar = $('.mbar', this.el);
    const mobile = innerWidth < 760;
    const availW = innerWidth;
    const availH = innerHeight - top - (mobile ? mbar.offsetHeight : 0);
    const k = Math.max(0.1, Math.min(availW / IMG_W, availH / IMG_H));
    this.stage.style.transform = `scale(${k})`;
    this.wrap.style.width = IMG_W * k + 'px';
    this.wrap.style.height = IMG_H * k + 'px';
  }

  paytableHTML() {
    const bet = Game.state.bets[this.id], lineBet = bet / Game.CONFIG.lines;
    const rows = Object.entries(this.cfg.symbols).map(([id, s]) => {
      const p = s.pays.map((x) => fmt(x * this.cfg.payScale * lineBet));
      const pic = `<div class="pt-sym s-${id}${this.id === 'galactic' ? ' gx' : ''}" style="${spriteStyle(this.id, id, 84, 84 * this.geom().pitch / ((this.art.cols[0][1] - this.art.cols[0][0])))}"></div>`;
      if (id === 'bonus') return `<tr><td>${pic}</td><td>${s.name}<small>${this.bonusText()}</small></td><td colspan="3">Starts the bonus</td></tr>`;
      return `<tr><td>${pic}</td><td>${s.name}${id === this.cfg.wild ? '<small>Replaces every symbol except the bonus card. Reels 2, 3 and 4 only.</small>' : ''}</td><td>${p[0]}</td><td>${p[1]}</td><td>${p[2]}</td></tr>`;
    }).join('');
    const bz = Game.beerInfo().level, o = Game.odds(this.id, bz);
    const buzzNote = bz ? `<p class="warn"><b>Buzz ×${bz} active.</b> Pays are unchanged, but right now ${(o.hitRate * 100).toFixed(1)}% of spins win (normally ${(this.cfg.baseHitRate * 100).toFixed(1)}%) and ${(o.bigRate * 100).toFixed(1)}% win ${Game.CONFIG.bigWinX}× the bet or more (normally ${(this.cfg.bigRate * 100).toFixed(1)}%).</p>` : '';
    return `<h2>${this.cfg.name}: paytable</h2>${buzzNote}
      <p>Wins in credits at your current bet of <b>${fmtBet(bet)} CR</b> (${fmt(lineBet)} per line). Matching symbols must start on reel 1 and run left to right along one of the ${Game.CONFIG.lines} lines.</p>
      <table class="pt"><thead><tr><th></th><th>Symbol</th><th>3×</th><th>4×</th><th>5×</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  bonusText() {
    const b = this.cfg.bonus;
    const start = `${b.need} or more anywhere start ${b.spins} free spins (about 1 spin in ${Math.round(1 / this.cfg.triggerRate)}).`;
    return b.mode === 'wildReel'
      ? `${start} In every free spin one of reels 2, 3 or 4 turns completely wild. Free spins play at the bet that won them and cost nothing.`
      : `${start} During free spins bonus cards land more often and every one turns into a wild. Free spins play at the bet that won them and cost nothing.`;
  }

  infoHTML() {
    const jp = Game.CONFIG.jackpot;
    const lines = Game.LINES[this.id];
    const rows = this.cfg.rows;
    const mini = (l) => `<svg viewBox="0 0 50 ${rows * 10}" class="ln">${Array.from({ length: rows * 5 }, (_, i) => { const c = i % 5, r = (i / 5) | 0; return `<rect x="${c * 10 + 1}" y="${r * 10 + 1}" width="8" height="8" class="${l[c] === r ? 'on' : ''}"/>`; }).join('')}</svg>`;
    return `<h2>${this.cfg.name}: how it works</h2>
      <ul>
        <li>${this.cfg.cols} reels × ${rows} rows, ${Game.CONFIG.lines} fixed lines. Your total bet is split evenly across all lines.</li>
        <li>A line pays when 3, 4 or 5 matching symbols run from the leftmost reel. Only the best win on each line pays; wins on different lines add up.</li>
        <li><b>Wild</b> stands in for any symbol except the bonus card and lands on reels 2, 3 and 4 only.</li>
        <li><b>Bonus card:</b> ${this.bonusText()} The bonus pays on average about ${Math.round(this.cfg.bonusRTP / this.cfg.triggerRate)}× the bet that won it. A waiting bonus is saved if you leave or close the page. Beer Buzz never changes the bonus chance.</li>
        <li><b>Jackpots:</b> 1% of every bet grows this machine's Mini, Major and Grand. Each spin has a small chance to win one, and the chance grows with your bet (Mini about 1 in ${Math.round(1 / (jp.chancePerCredit.mini * Game.state.bets[this.id])).toLocaleString('en-US')} spins at your current bet). A won jackpot restarts at ${fmt(jp.seed.mini)} / ${fmt(jp.seed.major)} / ${fmt(jp.seed.grand)} CR.</li>
        <li><b>Beer Buzz</b> (Bar Deck): each active beer makes a spin ${Math.round(Game.CONFIG.beer.hitDrop * 100)} percentage points less likely to win (normally about ${Math.round(this.cfg.baseHitRate * 100)}% of spins win here), while big wins of ${Game.CONFIG.bigWinX}× the bet or more get ×${Game.CONFIG.beer.bigBoost.slice(1).join(' / ×')} as likely for 1 / 2 / 3 beers. The pay for each line stays the same. Jackpot chances don't change. The Beer Machine shows the exact odds before every drink.</li>
        <li>Expected payback over a very long run, with no Buzz: about ${Math.round((this.cfg.baseLineRTP + this.cfg.bonusRTP + 0.016) * 100)}% of what you bet (about ${Math.round(this.cfg.baseLineRTP * 100)}% from normal spins, ${Math.round(this.cfg.bonusRTP * 100)}% from bonus rounds, 2% from jackpots). Short sessions swing a lot either way.</li>
        <li>Keys: <kbd>Space</kbd> spins, and pressing it again while the reels turn stops them at once. Auto spin keeps going until you stop it or the bet is more than your wallet.</li>
        <li>Fictional station credits only. Nothing here is real money.</li>
      </ul>
      <h3>The ${Game.CONFIG.lines} lines</h3><div class="lines">${lines.map((l, i) => `<div><span>${i + 1}</span>${mini(l)}</div>`).join('')}</div>`;
  }

  stop() {
    this.setAuto(false);
    if (this.spinning) this.slam();
    clearTimeout(this.autoTimer);
    clearTimeout(this.freeTimer);
    this.result = null; // a bonus left half-played waits for a press of Spin on return
  }
}

const machines = {};
export function getMachine(slotId, ui) {
  if (!machines[slotId]) machines[slotId] = new Machine(slotId, ui);
  return machines[slotId];
}
