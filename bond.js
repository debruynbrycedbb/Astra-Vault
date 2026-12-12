// Station Bond view. Reads Game.state / Game.bondInfo(), acts through Game.act('deposit' | 'withdraw').
import Game from './game.js?v=7';
import { sfx } from './sound.js?v=7';

const $ = (s, el = document) => el.querySelector(s);
const fmt = (x) => Game.fmt(x);
const pct = (x) => `${(x * 100).toFixed(1).replace(/\.0$/, '')}%`;
let ui = null;
export function setBondUI(u) { ui = u; }

export function buildBond(root) {
  const c = Game.CONFIG.bond;
  root.innerHTML = `
    <div class="bond-wrap">
      <section class="vault" aria-label="Station Bond">
        <div class="vault-top"><span>STATION</span><b>BOND</b></div>
        <div class="vault-dial"><div class="ring"></div><div class="core"><span>IN BOND</span><b id="bond-total"></b><small>CR</small></div></div>
        <div class="vault-next"><span>Next payout in</span><b id="bond-countdown"></b><div class="bar"><i id="bond-bar"></i></div><small id="bond-accrued"></small></div>

        <div class="vault-form">
          <label for="bond-amt">Amount (CR)</label>
          <input id="bond-amt" type="number" inputmode="decimal" min="0" step="1" placeholder="0">
          <div class="quick">
            <button data-q="0.25">25%</button><button data-q="0.5">50%</button><button data-q="1">Max</button>
          </div>
          <div class="vault-btns">
            <button id="bond-dep" class="btn">Deposit</button>
            <button id="bond-wd" class="chip">Withdraw</button>
          </div>
          <div id="bond-wd-state" class="vault-note"></div>
        </div>
      </section>

      <section class="panel bond-info">
        <h2>Your tier</h2>
        <div id="bond-tier" class="tier-now"></div>

        <h3>Your deposits</h3>
        <div id="bond-lots"></div>

        <h3>Rate tiers</h3>
        <table class="odds tiers" id="bond-tiers"></table>

        <h3>House rules</h3>
        <ul class="beer-rules">
          <li>Your <b>tier comes from your wallet balance just before you deposit</b>, so moving credits into the bond can't raise it. Each deposit keeps the rate it was made at.</li>
          <li>Interest is <b>paid to your wallet every ${c.periodMs / 60000} minutes of play</b>. It builds up every second, so a deposit earns only for the time it's in. Interest doesn't compound.</li>
          <li>The bond <b>only earns while Astra Vault is open</b>. It pauses while the game is closed and picks up where it left off.</li>
          <li>Each tier has a <b>bond limit</b>, the most the whole bond can hold.</li>
          <li><b>One withdrawal per hour</b>, of any amount. Withdrawals take from your lowest-rate deposits first.</li>
          <li>Beer Buzz never affects the bond.</li>
        </ul>
      </section>
    </div>`;

  const amt = $('#bond-amt', root);
  root.querySelectorAll('.quick button').forEach((b) => b.addEventListener('click', () => {
    sfx.click();
    const i = Game.bondInfo();
    const q = Number(b.dataset.q);
    // quick buttons size a deposit; with an empty wallet they size a withdrawal instead
    const base = Game.state.wallet >= 1 ? Math.min(Game.state.wallet, i.room) : i.total;
    amt.value = Math.floor(base * q * 100) / 100;
  }));
  $('#bond-dep', root).addEventListener('click', () => {
    const r = Game.act('deposit', amt.value);
    if (!r.ok) { sfx.error(); ui.toast(r.reason); return; }
    sfx.win(false);
    ui.toast(`Deposited ${fmt(r.amount)} CR.`);
    amt.value = '';
    ui.refresh();
  });
  $('#bond-wd', root).addEventListener('click', () => confirmWithdraw(amt));
}

function confirmWithdraw(amt) {
  const i = Game.bondInfo();
  if (i.withdrawWait > 0) { sfx.error(); ui.toast(`One withdrawal per hour. The next one is possible in ${Game.clock(i.withdrawWait)}.`); return; }
  if (!(i.total > 0)) { sfx.error(); ui.toast('The bond is empty.'); return; }
  let v = Number(amt.value);
  if (!(v > 0)) v = i.total; // empty field = withdraw everything
  v = Math.min(v, i.total);
  sfx.click();
  ui.modal(`<h2>Withdraw ${fmt(v)} CR?</h2>
    <p>This uses your <b>one withdrawal for the next hour</b>. ${v < i.total ? `${fmt(i.total - v)} CR stays in the bond and keeps earning.` : 'The bond will be empty.'}</p>
    <p>Interest already built up (${fmt(i.accrued)} CR) is still paid at the next payout.</p>
    <div class="modal-actions"><button class="btn" id="wd-yes">Withdraw ${fmt(v)} CR</button><button class="chip" id="wd-no">Not now</button></div>`);
  $('#wd-yes').onclick = () => {
    const r = Game.act('withdraw', v);
    ui.closeModal();
    if (!r.ok) { sfx.error(); ui.toast(r.reason); return; }
    sfx.win(false);
    ui.toast(`Withdrew ${fmt(r.amount)} CR to your wallet.`);
    amt.value = '';
    ui.refresh();
  };
  $('#wd-no').onclick = () => ui.closeModal();
}

export function renderBond(root) {
  if (!root || root.hidden || !root.firstChild) return;
  const i = Game.bondInfo();
  const c = Game.CONFIG.bond;
  $('#bond-total', root).textContent = fmt(i.total);
  $('#bond-countdown', root).textContent = i.earning ? Game.clock(i.nextPayoutMs) : '—';
  $('#bond-bar', root).style.width = i.earning ? `${(1 - (i.nextPayoutMs * Game.SPEED) / c.periodMs) * 100}%` : '0%';
  $('#bond-accrued', root).textContent = i.earning ? `${fmt(i.accrued)} CR built up · ${fmt(i.perPeriod)} CR per payout` : 'Deposit credits to start earning.';
  $('#bond-wd-state', root).innerHTML = i.withdrawWait > 0
    ? `Next withdrawal at <b>${new Date(Date.now() + i.withdrawWait).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</b> (in ${Game.clock(i.withdrawWait)})`
    : i.total > 0 ? 'Withdrawal available. Leave the amount empty to take everything.' : '';
  $('#bond-wd', root).disabled = i.withdrawWait > 0 || !(i.total > 0);

  $('#bond-tier', root).innerHTML = `
    <div class="tier-badge t-${i.tier.id}">${i.tier.name}</div>
    <div class="tier-facts">
      <div><span>New deposits earn</span><b>${pct(i.tier.rate)} every 15 min</b></div>
      <div><span>Bond limit</span><b>${fmt(i.cap)} CR</b> <small>(room for ${fmt(i.room)} more)</small></div>
      <div><span>Next tier</span>${i.next ? `<b>${i.next.name} · ${pct(i.next.rate)}</b> <small>at ${fmt(i.next.min)} CR in your wallet (${fmt(i.toNext)} to go)</small>` : '<b>Top tier reached</b>'}</div>
      <div><span>Payout schedule</span><b>Every ${c.periodMs / 60000} min of play</b> <small>${i.payouts} paid so far, ${fmt(i.paidTotal)} CR in total</small></div>
    </div>`;

  const lots = i.lots.length
    ? `<table class="odds"><thead><tr><th>Locked rate</th><th>Amount</th><th>Per payout</th></tr></thead><tbody>${i.lots.map((l) => `<tr><td>${l.name} · ${pct(l.rate)}</td><td>${fmt(l.amount)} CR</td><td>${fmt(l.perPeriod)} CR</td></tr>`).join('')}</tbody></table>`
    : '<p class="muted">No deposits yet. Example: 1,000 CR at Starter (2.5%) earns 25 CR every 15 minutes of play.</p>';
  const lotsEl = $('#bond-lots', root);
  if (lotsEl.dataset.sig !== lots) { lotsEl.innerHTML = lots; lotsEl.dataset.sig = lots; }

  const tiers = `<thead><tr><th>Tier</th><th>Wallet needed</th><th>Rate / 15 min</th><th>Bond limit</th></tr></thead><tbody>${c.tiers.map((t) => `<tr class="${t.id === i.tier.id ? 'cur' : ''}"><td>${t.name}</td><td>${fmt(t.min)}</td><td>${pct(t.rate)}</td><td>${fmt(t.cap)}</td></tr>`).join('')}</tbody>`;
  const tEl = $('#bond-tiers', root);
  if (tEl.dataset.sig !== tiers) { tEl.innerHTML = tiers; tEl.dataset.sig = tiers; }
}
