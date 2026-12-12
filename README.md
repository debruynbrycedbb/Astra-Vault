# Astra Vault

A luxury casino station in low Earth orbit, played in the browser with **fictional station credits only**. Credits can't be bought, sold or exchanged for anything real.

Stage 1: the station lobby, a saved wallet and two slot machines, **Galactic Reels** and **Deep Sea Reels: Big Catch**.
Stage 2: the **Beer Machine** on the Bar Deck. Its timed Buzz makes spins win less often, but big wins more likely.
Stage 3: the **Station Bond** on the Finance Deck. It pays tiered interest every 15 minutes of play.
3D station: on desktop, **Enter the station (3D)** lets you walk the casino deck in first person and press E at a machine to play it.
Stage 4: the **Amplified Market** on the Finance Deck: fictional long or short positions at 10×, 25×, 50× or 100× on the real BTC-USD price.
Slot bonus (this version): **bonus cards** on both slots start free spins about once every 50 spins.

## Play locally
```bash
python3 -m http.server 8000
```
Then open http://localhost:8000 in the game folder. No build step, no npm.

## Put it on GitHub Pages
Push to `main`, then on GitHub go to Settings → Pages → Source "Deploy from a branch", choose `main` and `/ (root)`, then Save. After each change, bump `?v=NN` on every changed file link (in `index.html` and the `import` lines of the `.js` files).

## Files
- `index.html`: page shell (header, lobby, machine screen, modal).
- `style.css`: all styling.
- `game.js`: **the rules and state**. Config block at the top (credits, bets, paytables, symbol weights, jackpots, stipend), slot maths, saving and `Game.act()`.
- `slots.js`: the slot machine view. Draws each machine over its reference picture.
- `ui.js`: lobby, header, routing (`#galactic`, `#deepsea`, `#beer`), modals and the turning Earth background.
- `market.js`: the Amplified Market screen (trade ticket, price chart, open positions, recent trades).
- `station3d.js`: the first-person 3D station (Three.js 0.160.0 from jsDelivr). It loads only when you press Enter the station. It places the models at the station's markers and handles walking, collisions and the E prompts. It never changes game state.
- `assets/models/`: station, slot cabinet, bond terminal, market desk and beer machine (GLB, made in Blender; about 3.5 MB in total).
- `feed.js`: fetches the live BTC-USD price from Coinbase every 5 s and hands it to the rules.
- `bond.js`: the Station Bond screen (vault, tier, deposits, rate table, withdraw confirmation).
- `beer.js`: the Beer Machine screen, the drink confirmation and the Buzz chip in the header.
- `sound.js`: small synthesized sound effects (no audio files).
- `assets/img/`: the two reference pictures, resized to 1920 × 1080.

## How the slots work
- Galactic Reels: 5 reels × 4 rows. Deep Sea Reels: 5 reels × 3 rows. Both have 50 fixed lines, read left to right from reel 1 with 3, 4 or 5 in a row. Only the best win on each line pays, and wins on different lines add up.
- **Wild** replaces any symbol except the bonus card and lands on reels 2, 3 and 4 only.
- **Bonus card:** 3 or more anywhere on the reels start a bonus round, about 1 spin in 50 on both machines. The cards only start the bonus; they don't pay on their own. Free spins cost nothing, play at the bet that won them, play themselves after one press of Spin, and end with a **Bonus complete** pop-up: the total won, how many times the bet that is, and each free spin's win (the best one lit). It stays until you press Collect (or Spin).
- **Bonus tension:** on a paid spin, once 2 bonus cards have landed, every reel still turning glows, hums and slows down one after another, so you can watch for the 3rd card. Space or Spin still stops all reels at once.
  - **Galactic Reels:** the picture's scatter cell with its text changed to "BONUS". **5 free spins**; in each one, one of reels 2, 3 or 4 turns completely wild (it glows while the reels turn). A bonus pays about 17× the bet on average.
  - **Deep Sea Reels:** the boat **BONUS** card from the picture. **7 free spins**; bonus cards land more often and each one flips into a wild. A bonus pays about 19× the bet on average.
  - A waiting or half-played bonus is saved (`state.free`), so leaving or reloading doesn't lose it. Beer Buzz never changes the bonus chance.
- **Jackpots:** 1% of every bet grows that machine's Mini, Major and Grand. Each spin can win one, with a chance of `bet × chancePerCredit`, so every credit bet has the same jackpot value whatever the bet size. A won jackpot drops back to its seed.
- **Payback**, measured over 600,000+ simulated spins per machine: normal spins pay about 60% (Galactic) and 57% (Deep Sea), bonus rounds about 35% and 37%, and jackpots about 1.6%, for about 96% in total. The win rate is about 29% of spins (Galactic) and 26% (Deep Sea), and about 0.75% of spins win 10× the bet or more.
- **Safety net:** with less than 5 CR left, the lobby offers a 1,000 CR crew stipend, once an hour.
- **The art:** each machine's reference picture is the cabinet. The reel symbols are cut from the same picture as sprites, and the number boxes and buttons sit exactly over the painted ones. Positions are in pixels of the 1920 × 1080 picture (`ART` in `slots.js`).

## How the Beer Machine works
- A **Zero-G Lager** costs 2% of your wallet (at least 50 CR) and gives a **5-minute Buzz** on its own timer.
- **Fewer wins, bigger ones.** Per active beer, a spin is **7 percentage points less likely to win**, but **big wins (10× the bet or more) become more likely**: ×2.05, ×3.1 and ×4.1 for 1, 2 and 3 beers. The small wins are what you give up. Line pays themselves don't change.
- **At most 3 beers in any rolling 30 minutes.** At the limit, the machine shows the time the next beer becomes available.
- How it works inside a spin: with Buzz, the outcome type (loss, small win or big win) is picked first with the Buzz odds. Then reel results are drawn until one of that type lands, so every pay still comes from a real reel result. Jackpot and bonus chances don't change: whether a spin starts a bonus is rolled first with the normal chance.
- `bigBoost` (in `CONFIG.beer`) is set so payback dips only a little per beer, which leaves the beer's price as its real cost. The odds for both machines show on the machine screen and again before each drink. Measured over 150,000 spins per level (predicted values in brackets):

| Buzz | Galactic: any win | Galactic: big win | Galactic payback | Deep Sea: any win | Deep Sea: big win | Deep Sea payback |
|---|---|---|---|---|---|---|
| none | 28.8% (28.8) | 0.75% (0.75) | 95–96% (96) | 26.0% (25.9) | 0.75% (0.75) | 96–97% (96) |
| ×1 | 21.8% (21.8) | 1.5% (1.5) | 93% (95) | 18.9% (18.9) | 1.5% (1.5) | 94% (94) |
| ×2 | 14.8% (14.8) | 2.3% (2.3) | 93% (94) | 11.9% (11.9) | 2.3% (2.3) | 94% (93) |
| ×3 | 8.0% (7.8) | 3.1% (3.1) | 92% (92) | 5.2% (4.9) | 3.1% (3.1) | 91% (91) |

Payback in a sample this size swings by 1–2 points because big wins and bonuses are rare.
- To tune: `hitDrop` sets how much win chance each beer costs, and `bigBoost` sets how much more likely big wins become. If you change pays or symbol weights, re-measure `baseHitRate`, `baseLineRTP`, `bigRate`, `bigMean`, `smallMean`, `triggerRate` and `bonusRTP` for each slot with `Game.simulate`.
- Buzz timers use real time, so a Buzz keeps running down while the game is closed. Buzz never affects the Station Bond or the Amplified Market.

## How the Station Bond works
- **Tiers** come from your wallet balance just before a deposit (so moving credits into the bond can't raise your tier):

| Tier | Wallet needed | Rate per 15 min | Bond limit |
|---|---|---|---|
| Starter | 0 | 2.5% | 25,000 |
| Bronze | 25,000 | 4% | 125,000 |
| Silver | 100,000 | 6% | 500,000 |
| Gold | 500,000 | 8% | 2,500,000 |
| Elite | 2,000,000 | 10% | 10,000,000 |

- **Each deposit keeps its rate.** Deposits made at the same tier are grouped together. The bond limit is the most the whole bond can hold, checked at your tier when you deposit.
- **Interest builds up every second and is paid to the wallet every 15 minutes of play.** It doesn't compound. A deposit made halfway through a period earns half that period.
- **Pauses when closed.** Only time with the game open counts. A background tab still counts. Gaps longer than 70 s, such as a sleeping computer, and any time with the game closed don't count. Progress through a period is saved.
- **One withdrawal per hour** (real time), of any amount. It takes from the lowest-rate deposits first. Interest already built up is still paid at the next payout.
- The crew stipend isn't paid while there are credits in the bond.
- Balance: the rates are high on purpose (the bond is the station's money engine). The limits stop it from snowballing: Starter can earn at most 625 CR per 15 minutes. Tune it in `CONFIG.bond`.

## How the Amplified Market works
- **Price:** the real BTC-USD price from Coinbase's public exchange API (`api.exchange.coinbase.com/products/BTC-USD/ticker`, no key), fetched every 5 seconds. The screen shows the last trade's time and how long ago it arrived. The chart starts with the last few hours of 1-minute prices.
- **Long or short**, at **10×, 25×, 50× or 100×**, with a stake of at least 100 CR and up to 5 open positions. A long wins when BTC rises, a short when it falls. Positions saved before shorts existed count as longs.
- **Long: value = stake × (1 + multiplier × price move since entry). Short: stake × (1 − multiplier × price move).** It can't go below 0. A long is **wiped out** when the price falls to entry × (1 − 1/multiplier), a short when it rises to entry × (1 + 1/multiplier): a 10% move against you at 10×, 4% at 25×, 2% at 50×, 1% at 100×. Closing pays the current value to the wallet. There are no fees.
- **Frozen:** if the newest price is more than 30 s old, nothing can be opened or closed and wipe-outs aren't checked until a fresh price arrives. **Closed:** if there's no price at all (the feed is down or the browser is offline), the market is closed.
- **While the game is closed** positions stay open. This was agreed as an exception to "pause when closed", because the price is real. On return, the first price marks them at the real price at that moment, and a welcome-back message shows their worth. A position below its wipe-out line at that moment is wiped out. What the price did in between doesn't count.
- No crew stipend while positions are open. Beer Buzz never affects the market.
- If Coinbase can't be reached, only the market stops. The rest of the casino keeps running.

## How the 3D station works
- **Desktop only.** The lobby shows **Enter the station (3D) ▶** on screens wider than 760 px with a mouse. Phones keep the 2D lobby. Both share one wallet and save.
- **Walking:** click to capture the mouse. WASD or the arrow keys move, the mouse looks, Shift runs, Esc frees the mouse. You start at the north door.
- **Machines:** walk up to one and look at it, and a prompt appears. Press **E** to open that machine's 2D screen over the dimmed station. **◀ Station** or Esc goes back to where you stood.
- **Layout:** 8 cabinets in a ring. The 4 nearest the entrance are playable (2 Galactic Reels, 2 Deep Sea); the other 4 are roped off as "coming soon" for future slot games. The Station Bond is east, the Amplified Market west and the Beer Machine south. All positions come from markers in `station.glb` (`CAB_01`–`08`, `TERM_*`, `SPAWN_Entrance`).
- **Collisions:** the station mesh is split into 3 m tiles for fast raycasts. Walls, railings and windows stop you, and you can only step onto floor within 30 cm of the floor you're on. Machines block you with their bounding boxes.
- **If 3D fails** (no WebGL, or the CDN unreachable), a toast says so and you stay in the 2D lobby.
- Coming in 3D stage B: live screens (reels, bond balance, BTC chart, Buzz pints) and moving parts.

## Controls
- Click **SPIN** or press <kbd>Space</kbd>. Press it again while the reels turn to stop them at once.
- **BET − / +** change the total bet (5 to 5,000 CR). **MAX BET** picks the biggest bet your wallet covers.
- **AUTO SPIN** keeps spinning until you press it again or the bet is more than your wallet.
- **PAYTABLE** shows each win in credits at your bet. **INFO** has the rules and all 50 lines.
- On phones, a control bar under the machine has the same buttons.
- **Beer Machine:** lobby → Bar Deck → Visit, then **DRINK** and confirm. While a Buzz is active, the amber chip in the header shows the level and the time left; tap it to open the machine.

## Balancing tips
All numbers are in `CONFIG` at the top of `game.js`.
- `payScale` multiplies every pay of one machine (bonus wins included), which makes it the quickest way to change payback.
- The bonus card's `w` sets the bonus chance (about 1 in 50 now). In `bonus`: `spins`, `need`, `reels` (Galactic's wild reels), `freeWeight` (how often Deep Sea cards land in free spins) and `betFactor` (free-spin bet as a share of the bet).
- Symbol `w` (weight) sets how often a symbol lands. A higher wild weight gives more wins.
- To check a change, open the browser console and run `Game.simulate('galactic', 1000000)`. It returns `baseRTP` (normal spins), `bonusRTP`, `triggerRate` (`oneIn`), `avgBonusX`, `hitRate` and an approximate `totalRTPapprox`.

## Testing and debug hooks
- `?speed=20` speeds up all animations.
- `__astra.drinksAgo([1, 4, 26])` sets beers as drunk 1, 4 and 26 minutes ago (Buzz ×2, limit reached). `Game.simulate('galactic', 100000, 50, 2)` simulates at Buzz ×2 (keep each run to ~150,000 spins or the browser stalls), and `Game.odds('deepsea', 1)` gives the predicted odds.
- `__astra.give(5000)` adds credits, and `__astra.force(grid)` sets the next spin's grid (`grid[col][row]` of symbol ids). Put 3 `'bonus'` symbols in it to start a bonus.
- `__astra.bondSkip(15)` skips 15 minutes of bond play time, and `__astra.bondReady()` clears the withdrawal cooldown. `?speed=60` also makes the bond clock run 60× faster.
- `?feed=off` turns off the live price, so `__astra.price(50000)` can set prices by hand. `__astra.staleFeed()` makes the price 31 s old (frozen).
- `#station` opens the 3D station. `__ui.station.debug.teleport(x, z)`, `.look(x, z)` and `.free = true` (walk without mouse capture, for scripted tests; then add key codes to `.keys`).
- `__ui.current` is the machine on screen (`press('spin')`, `press('auto')`).
- Save key: `astra-vault-v1` in `localStorage`. **Reset save** is at the bottom of the lobby.
- The game only changes while it's open: no offline earnings.

## Coming next
5. Reputation, unlocks and station events.

## Credits
- Slot art: Bryce de Bruyn's reference images "Galactic Reels" and "Deep Sea Reels: Big Catch" (source [TBC]).
- Fonts: [Orbitron](https://fonts.google.com/specimen/Orbitron) and [Rajdhani](https://fonts.google.com/specimen/Rajdhani), SIL Open Font License, from Google Fonts.
- 3D station: based on "Space station scene HD (Final Version)" by **3DHaupt** on Sketchfab, licensed [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) (Attribution-NonCommercial). Modified: cut down to the casino hall, rescaled, re-textured and given placement markers in Blender. Because of this licence, Astra Vault must stay non-commercial while it uses the model.
- Other 3D models: slot cabinet, bond terminal, market desk and beer machine made in Blender for this game.
- [Three.js](https://threejs.org) 0.160.0, MIT License.
- BTC-USD price data: Coinbase public exchange API. It's used only as a reference price for fictional positions.
- Code, Earth background and sound effects: made for this game.
