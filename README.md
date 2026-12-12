# Astra Vault

A luxury casino station in low Earth orbit, played in the browser with **fictional station credits only**. Credits can't be bought, sold or exchanged for anything real.

Stage 1 (this version): the station lobby, a saved wallet and two slot machines, **Galactic Reels** and **Deep Sea Reels: Big Catch**.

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
- `ui.js`: lobby, header, routing (`#galactic`, `#deepsea`), modals and the turning Earth background.
- `sound.js`: small synthesized sound effects (no audio files).
- `assets/img/`: the two reference pictures, resized to 1920 × 1080.

## How the slots work
- Galactic Reels: 5 reels × 4 rows. Deep Sea Reels: 5 reels × 3 rows. Both have 50 fixed lines, read left to right from reel 1 with 3, 4 or 5 in a row. Only the best win on each line pays, and wins on different lines add up.
- **Wild** replaces any symbol and lands on reels 2, 3 and 4 only. There are no scatters or bonus rounds, by design.
- **Jackpots:** 1% of every bet grows that machine's Mini, Major and Grand. Each spin can win one, with a chance of `bet × chancePerCredit`, so every credit bet has the same jackpot value whatever the bet size. A won jackpot drops back to its seed.
- **Payback**, measured over 2 × 1,000,000 simulated spins per machine: lines pay about 94% and jackpots about 1.6%, for about 96% in total. The win rate is about 31% of spins (Galactic) and 29% (Deep Sea), and about 1.8% of spins win 10× the bet or more.
- **Safety net:** with less than 5 CR left, the lobby offers a 1,000 CR crew stipend, once an hour.
- **The art:** each machine's reference picture is the cabinet. The reel symbols are cut from the same picture as sprites, and the number boxes and buttons sit exactly over the painted ones. Positions are in pixels of the 1920 × 1080 picture (`ART` in `slots.js`).

## Controls
- Click **SPIN** or press <kbd>Space</kbd>. Press it again while the reels turn to stop them at once.
- **BET − / +** change the total bet (5 to 5,000 CR). **MAX BET** picks the biggest bet your wallet covers.
- **AUTO SPIN** keeps spinning until you press it again or the bet is more than your wallet.
- **PAYTABLE** shows each win in credits at your bet. **INFO** has the rules and all 50 lines.
- On phones, a control bar under the machine has the same buttons.

## Balancing tips
All numbers are in `CONFIG` at the top of `game.js`.
- `payScale` multiplies every pay of one machine, which makes it the quickest way to change payback.
- Symbol `w` (weight) sets how often a symbol lands. A higher wild weight gives more wins.
- To check a change, open the browser console and run `Game.simulate('galactic', 1000000)`. It returns `baseRTP` (lines), `hitRate` and an approximate `totalRTPapprox`.

## Testing and debug hooks
- `?speed=20` speeds up all animations.
- `__astra.give(5000)` adds credits, and `__astra.force(grid)` sets the next spin's grid (`grid[col][row]` of symbol ids).
- `__ui.current` is the machine on screen (`press('spin')`, `press('auto')`).
- Save key: `astra-vault-v1` in `localStorage`. **Reset save** is at the bottom of the lobby.
- The game only changes while it's open: no offline earnings.

## Coming next
2. Beer Machine (timed Buzz: +25% wins, +10 points loss chance per beer, max 3 per 30 min).
3. Station Bond (tiered interest every 15 minutes, one withdrawal an hour).
4. Amplified Market (fictional leveraged positions on a live BTC price).
5. Reputation, unlocks and station events.

## Credits
- Slot art: Bryce de Bruyn's reference images "Galactic Reels" and "Deep Sea Reels: Big Catch" (source [TBC]).
- Fonts: [Orbitron](https://fonts.google.com/specimen/Orbitron) and [Rajdhani](https://fonts.google.com/specimen/Rajdhani), SIL Open Font License, from Google Fonts.
- Code, Earth background and sound effects: made for this game.
