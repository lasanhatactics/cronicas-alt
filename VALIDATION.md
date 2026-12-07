# VALIDATION.md — Chronicles of the Arena (v3.5)

> **v3.5 (2026-12-06).** Everything in the **v3.5 sections (§A1–§A6)** below is the validation record for this build: fixed-damage, always-hit combat, ready-made heroes, no d20/tree/slots/loot. The rest of this file (from "Final review + delivery validation, run 2026-12-05" onward) is the **v3 historical record**, kept for reference — its harness counts, mechanics and balance notes describe v3, not v3.5. Do not quote v3 sections as v3.5 facts.

---

---

## A0. REDESIGN verification (2026-12-06, current)

The 2026-12-06 redesign (condition table, skill-bar mechanics, resistance/HP-cost/damage-type-text removal) was implemented per `../ALT_DESIGN.md` and verified by a new engine harness + balance driver + the existing UI harness. Everything below is the current record; §A1–§A6 describe the pre-redesign ALT v1 build and are kept as history.

### A0.1 Redesign engine harness — 64 PASS, 0 FAIL (stable across 6 runs)

Harness: `/tmp/alt_redesign_tests.js` (NOT in the repo). Loads the real engine (`src/core/bg3Combat.js` + `src/core/hex.js`) and the real data in a node vm.

| Check | Result |
|---|---|
| Data rules (D1–D8, D10) | 6 heroes × 8 pool abilities; starters per doc; **no `resistTypes` on heroes or enemies**; **no `hpCost`** anywhere in hero pools; **no damage-type text** in any hero ability description (regex `\d+ (fire\|lightning\|acid\|…)` clean); skill-bar abilities only on Warrior/Alchemist/Sparkbearer and never in the level-up pool; all 16 conditions carry their owner tag; every hero has a unique mechanic id and a unique reaction |
| Distinctness (D9) | **Full-shape check: 0 duplicates** across all 48 pool abilities (shape = damage, condition(s), cost, target, aoe, range, cooldown, charges, magnitudes, zone type, push/pull, shield/heal amounts, gates, secondary effects). **Strict 5-tuple check** (damage, condition, costType, targetType, aoe) reports 15 collisions — all doc-specified same-role abilities that differ in magnitude/cooldown/secondary effect (e.g. Take Cover +6 shield vs Aegis Wall +8; Repair Drone heal 6 vs Healing Draught heal 8 + revive; Smoke Screen zone vs Powder Keg zone; Last Stand wounded-gate +4 vs Fire Lance; Concussion Blast push 2 vs Siphon shield-on-deal). Listed here, not hidden. |
| Conditions (C1–C11) | All 16 fire with their stated effect: Burning 3/turn; Taunted forces attacks on the Guardian (AI verified — see A0.2); Corroded +2 physical; Overloaded stacks, +1 lightning damage per stack, discharge 6 at 3 stacks and clears; Overclocked +4 damage and +1 Bonus Action → Overheated 2 turns (skill blocked, Slowed first turn, clears after 2 turns, skill usable again); Demolished stacks per attack (+1 damage taken per stack, clears at the start of the target's next turn); Asleep only when already Poisoned, skips the next turn, wakes on damage; Siege Mode immobile +2 damage +1 range, toggles off; Elemental Cycle alternates Fire/Lightning (Fire +2, Lightning +1 extra stack); Master Brewer opens a 3-tonic choice and all three tonics work (Vitality +6 HP, Swiftness +2 movement, Iron +4 shield, whole party); turret Lv1 18 HP / 6 damage / range 5 and Lv7 42 HP / 8 damage; Field Repairs +3 HP at turn start |
| Reactions (R1–R11) | Interceptor Drone halves damage to an ally within 3 (10 → 5, minus the warrior's own DR 1 = 4 dealt); Riposte Guard counters 6 + Taunts; Volatile Flask applies Corroded to a melee attacker; Arc Rebuke counters 5 + 1 Overload stack; Retaliatory Plating counters 6 + Bleeding; Booby Trap triggers on moving adjacent (5 + Burning); Flash Bang applies Slowed + Reaction Denied and the denial blocks reactions; Grapple Line (Bonus) teleports without spending movement; Smoke Screen −2 to ranged attacks through it; Static Field 5 + 1 Overload stack on entry; Powder Keg detonates on entry (8 + Burning) |
| Warrior interplay (W1–W7) | Executioner Blow gated on Prone/Bleeding, usable vs any enemy while Overheated for 10; Core Vent +4 and clears Overheated; Seismic Slam while Overclocked also Bleeds; Siphon grants shield equal to damage dealt; Chain Lightning chains for 5; Iron Challenge pulls adjacent + Bleeds; Intercept gated on attacked-ally, moves adjacent and strikes 8 |
| Upgrades & level-up (U1–U2) | Tier upgrades apply (chainCount 2, turret +2, Slowed duration 2); level-up draws 3 distinct options; maxed (tier 2) abilities never offered as upgrades |
| Spec & formula (E1–E3) | Skill-bar abilities are on the unit bar, not in the pool; spec formula shows the damage number only; Slowed −2 movement, Ensnared 0 movement |

### A0.2 Engine bugs the harness found and fixed (all in `src/core/bg3Combat.js`)

1. **Overheated damage variants never reached the spec** — Executioner Blow dealt 12 while Overheated instead of the doc's 10, and Core Vent dealt 5 instead of 9. Fixed in `getAbilityRollSummarySpec` (`overheatedVariant.fixedDamage` and `overheatedBonus.bonusDamage` now apply). Verified by W1b/W2.
2. **Asleep could never skip a turn** — a Sleeping Gas target is always Poisoned first (by design), and the Poisoned turn-start tick went through `applyDamageToUnit`, whose wake-on-damage hook removed Asleep before the skip branch ran. Fixed: turn-start DoT ticks (bleeding/poisoned/burning) pass `isDot: true` and do not wake a sleeper; attacks and abilities still do. Verified by C7b/C7c.
3. **Taunted enemies attacked non-taunters** — the AI's target scoring ranked the Guardian first, but the basic-attack/special/bonus-ability steps filtered by *range first*, so a melee taunted enemy with an adjacent non-Guardian attacked that hero instead of moving toward the Guardian. Fixed: when taunted, offensive target selection is restricted to the taunter only (steps 1e, 3, 4), and movement heads toward the taunter even when another hero is adjacent (step 5). Verified by C2b.

### A0.3 Balance — naive driver, 32 runs per measurement (4 parties × 8 seeds)

Driver (upgraded for the redesign): uses Action + Bonus Action each turn (turret, kegs, fields, pulls, shields, buffs), skill-bar mechanics (Overclock only when already in melee, Master Brewer once per arena, Siege only when an enemy is in attack range), heals when hurt, focus-fires lowest HP, reactions = Use, level-up prefers upgrades, seeded RNG. It still does **not** kite, save reactions, plan condition setups, or play objectives — a human using the full kit should do noticeably better.

**Enemy tuning for the redesign (log):** after the first measurements showed the redesign weaker for a naive driver (0/32 full runs, A3–A4 gate), enemy HP growth was reduced by 1 per level (`hpPerLevel` 3→2, 4→3, 5→4) and enemy base damage reduced by 1 (4→3, 6→5, boss 6→5) in `data/bg3/enemies.json`. Hero stats were NOT changed (they are doc-specified).

| Measurement | Full runs | A1 | A2 | A3 | A4 | A5 | A6 | A7 | A8 | A9 | A10 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Pre-tune, no bonus actions | 0/32 (0%) | 94% | 83% | 88% | 50% | 18% | — | — | — | — | — |
| Pre-tune, + bonus actions | 2/32 (6%) | 88% | 82% | 65% | 67% | 40% | 75% | 100% | 100% | 100% | 67% |
| Post-tune (hp −1/lv), + bonus actions | 1/32 (3%) | 84% | 89% | 71% | 59% | 20% | 50% | 100% | 100% | 100% | 100% |
| Post-tune, upgrades-first level-ups | 3/32 (9%) | 91% | 86% | 60% | 53% | 75% | 83% | 100% | 60% | 100% | 100% |
| **Post-tune (hp −1/lv, dmg −1), upgrades-first** | **2/32 (6%)** | **91%** | **97%** | **71%** | **75%** | **27%** | **75%** | **100%** | **100%** | **100%** | **67%** |

**Honest read:** the redesign is completable (full 10-arena runs happen in every configuration) but the naive-driver full-run rate is lower than the pre-redesign ALT baseline (5/32, 16%): ~4% across all redesign measurements (8/192). The gate moved from arena 5 (old) to arenas 3–5 (new). Every loss in the diagnostic runs was a party wipe (`heroesAlive=[]`), usually in rounds 4–6 with 1–3 enemies left — a damage-race problem for a naive driver that does not set up conditions or focus fire deliberately, not an objective or timeout problem. Parties are balanced across the four test parties (no single hero is load-bearing anymore — P1/P2/P3/P4 each won full runs in at least one measurement). **Balance is untested by humans; these numbers are the driver's, not a human's.**

### A0.4 UI harness — 41 PASS, 0 FAIL

`~/workspace/user/projects/cronicas-alt/final_review_alt_ui_test.js` (real app in node vm): hero picker → arena 1 won by clicks only → level-up 3-choice modal → arena 2 won, picks live. Five stale expectations from the pre-redesign build were updated to the new design (Stoneform → Demolish, Incendiary Device as starter → Deploy Turret, Magnetic Polarity → Siege Mode, turn-start Overclock/Polarity prompts → none exist anymore — Overclock is a skill-bar ability now). The required flow (picker → arena 1 won → level-up modal → arena 2) passed before and after the update.

### A0.5 Syntax, data & bundle (re-run for the redesign)

- `node --check` passes on every `.js` (engine, UI, hex, renderer, audio, icons, bundle, regen tool).
- `JSON.parse` passes on every `data/bg3/*.json`; `data_bundle.js` regenerated with `tools/regen_bundle.js` and **deep-matches** heroes + enemies (verified by node vm comparison).
- No `resistTypes` on heroes/enemies; no `hpCost` in hero pools; no damage-type text in hero ability descriptions (grep-verified, see D5).
- UI changes for the redesign: condition badges show the owner tag and stack counts; ability tooltips show a "Conditions: … — Owner" line and a "⚙️ Mechanic Skill" tag for skill-bar abilities; the mechanic box shows Siege Mode ON/OFF and the Warrior's Overclocked/Overheated state.

### A0.6 Honest limits (unchanged)

- **No live browser playthrough** and no full 10-arena run by a human. The UI harness drives the real app in a node vm; the balance driver is engine-level and naive.
- Balance numbers above are a naive driver's. A human who sets up conditions, saves reactions, and positions deliberately should do better — that has not been demonstrated.

### A0.7 Opportunity Attacks + Charges (balance update, 2026-12-06)

Source of truth: `../ALT_DESIGN.md` §10 (approved by Renato, "sim por favor"). Implemented in `src/core/bg3Combat.js`, `src/render/boardRenderer.js`, `data/bg3/heroes.json`; bundle regenerated.

**What changed (engine):**
- New automatic OA system replacing the legacy prompt-based `react_opportunity` reaction (deleted: `buildOpportunityReactionDef` and its use in hero/summon/enemy instantiation; the `on_enemy_leave_melee` branch in `decideEnemyReaction`; the OA pre-scan in `checkEnemyStepReactionPrompt`). OAs are **not** reactions — they have their own budget (`oaUsedThisRound`, reset in `beginUnitTurn`) and never consume a reaction.
- Threat = basic range ≤ 2 only (adjacent hexes); ranged weapons (range 3+) do not threaten. The Guardian (halberd range 2) threatens adjacent only, per the spec. Trigger 1: leaving a hex adjacent to an enemy (`checkLeaveAdjacencyOAs`, called per step in `executeMove` and inside charge movement). Trigger 2: a ranged attack (effective range > 2, per-attack — not per-weapon, because melee enemies have ranged abilities) while adjacent (`checkRangedAttackOAs`, called in `executeAbility` before the attack resolves; if an OA KOs the attacker the attack never happens, costs already spent).
- OA damage = the attacker's basic-attack spec (`getOpportunityAttackSpec` → `getAbilityRollSummarySpec`), always hits, no dice — exactly what a basic attack would deal in that situation, including situational bonuses (e.g. Natural Beasts Pack Hunt +2 flanked / +2 after moving 4+). Visuals: floating `⚔️ OPPORTUNITY ATTACK!` label + gold slash overlay on the target hex (renderer `slashEffects`, drawn in `render()`) + sword SFX (`TacticsSFX.playMelee()`, hooked in `spawnFloatingEvents`) + combat-log line.
- New `charge_strike` effect (`moveTowardForCharge`: BFS to the nearest free hex adjacent to the target within 3 steps, OA checks per step, no movement cost — the move is part of the Action). **Seismic Slam** (Warrior starter, `fw_seismic_slam`): range 1→4, charge, 8 + Prone 1, Overclocked also Bleeding (existing rule kept). **Shield Bash**: see the discrepancy note below.
- **Parity fix found by the harness:** the charge branch did not mark the Warrior's **Momentum** passive as spent (the standard attack loop does). Fixed — a charge that runs 3+ hexes (e.g. detouring around terrain) gets +2 Momentum damage and spends it, like any other attack.

**Discrepancy — Shield Bash did not exist (flagged, not hidden):** the task named `grd_shield_bash` as the Guardian's starter, but the redesign had replaced Shield Bash with **Guardian's Challenge** as the Guardian's starter, and no Shield Bash existed anywhere in the Guardian's pool. Per §10.2 the charge had to exist, so `grd_shield_bash` was **added as a new 9th Guardian pool ability** (Action, CD 2, range 4, charge, 7 damage + Taunted 1 turn, upgrades +2 damage / Taunted +1 turn) instead of replacing an existing ability (which would have violated "No other ability changes"). The Guardian is now the only hero with 9 pool abilities; all other heroes have 8. The level-up draw still offers 3 options and never offers fakes.

**Tests — `oa_charge_test.js`: 31 PASS, 0 FAIL** (new file, in the project root; loads the real engine in a node vm): T1 OA fires on leaving adjacency (Warrior basic 6) with label + slash + SFX marker + damage number, and does not consume the reaction; T2 Guardian does NOT threaten at range 2 (positive control: he does threaten adjacent, basic 5); T3 max 1 OA/round, budget resets at the unit's next turn; T4 no prompt/modal, no `react_opportunity` anywhere; T5 trigger 2 fires on ranged basics (hero and enemy), does NOT fire on melee or Guardian reach basics; T6 Seismic Slam charges (adjacent end, 8 + Prone; from adjacent; Overclocked + Bleeding +4; rejected beyond range 4; Momentum +2 when the path detours 3+); T7 Shield Bash charges (7 + Taunted with correct `taunterUid`; the taunted enemy's AI acts on the Guardian, not the Artificer); T8 charge movement provokes an OA from a bystander and the charge still lands; T9 only the two charges use `charge_strike`, pool sizes 8/9/8/8/8/8, no damage-type words in the charge descriptions; T10 renderer hook — OA events play the sword SFX once and add a slash overlay, normal events do neither. UI harness `final_review_alt_ui_test.js`: **41/41 PASS** (no stale expectations needed — nothing in the UI flow changed).

**Balance — full 10-arena driver (`driver_10_arena.js`, 4 parties × 8 seeds = 32 runs): 0/32 full runs.** Per-arena (post-OA, weak driver): A1 31–47% across driver revisions, A2 80–100%, A3 50–83%, A4 30–40%, A5 0%. **Control experiment (same driver, pre-OA commit d3cb47a): also 0/32, A1 38%, A2 100%, A3 92%, A4 55%, A5 17%.** The collapse is NOT caused by the OA update — the run was already collapsed under this driver before it. The driver is deliberately weak (no reactions — all prompts declined; no skill-bar mechanics; no focus fire; level-up picks the first of 3; it only learned to move and kite during this work, after two earlier revisions never moved at all because `getBg3ReachableHexes` returns a Map, not an array). The redesign baseline (2/32, A1 91%) was measured with a much stronger driver (reactions = Use, skill-bar mechanics, focus fire lowest HP, upgrades-first level-ups). **No tuning was applied** — cutting enemy HP/damage to make this weak driver win would overtune the game for a human, and Renato (human) just won all 10 arenas on the pre-OA build and called arena 5 the easiest. The OA's marginal effect is real but modest (A1 38%→31%; A3 is the biggest drop, 92%→50% on small samples). Human playtest remains the real balance signal; the driver numbers here are a floor, not a verdict.

**Honest limits:** no live browser playthrough; the OA slash/SFX were verified in a node vm with a stub canvas + fake SFX (T10), not in a real browser; balance untested by humans for the OA build.

### A0.8 Intercept as a reaction + Last Stand rework (2026-12-06, ALT_DESIGN.md §11 and §12)

Source of truth: `../ALT_DESIGN.md` §11 (Intercept as a reaction + OA off-turn ruling) and §12 (Last Stand rework), both approved by Renato in playtest #2. Implemented in `src/core/bg3Combat.js` and `data/bg3/heroes.json`; bundle regenerated and deep-verified.

**What changed (data):**
- `grd_intercept` removed from the Guardian's ability pool (pool back to 8 — Shield Bash stays). New reaction `react_grd_intercept` (trigger `on_ally_damaged`, `fixedDamage` 8, `chargesPerArena` 1, `interceptStrike: true`, upgrades +2 damage / +1 charge per arena). Guardian reactions are now `[react_grd_riposte_guard, react_grd_intercept]` — the only hero with two reactions.
- `grd_last_stand` rewritten to pure defense: no `fixedDamage`/`damageType`, `targetType: 'self'`, `effect: {type: 'grant_shield', shieldFlat: 6}`, `applyBuff: {duration: 2, id: 'ensnared', potency: 1}` (the root — duration 2 is the engine's "until your next turn" duration), gate `requiresSelfWounded: 0.5` kept, `bonusDamageWhenWounded` deleted, upgrades I `shieldFlat +2` / II `woundedThreshold 0.75`, description rewritten. No cooldown (the gate + root + Action cost are the limiters, as specified).

**What changed (engine):**
- New `findChargePath` (pure BFS) extracted from `moveTowardForCharge`, plus `canReachAdjacentWithin(state, unit, target, 5)` (used as the Intercept prompt gate — BFS reachability, not just distance). `moveTowardForCharge` takes `opts.noOA`; the Intercept move passes `{noOA: true}`. OA dispatch is unchanged otherwise — verified: OAs fire only from `executeMove` (own-turn movement) and `moveTowardForCharge` (charges, no `noOA`); pushes (`pushTargetBackward`) and pulls (`pullTargetToward`) never call the OA check, so the off-turn ruling already held for them and now holds for Intercept too.
- New `findSpecificReactionToFire(unit, reactionId, state, ctx)` — fires exactly the reaction asked for, so an approved Intercept cannot be consumed by the Riposte block or vice versa. The Riposte block in `applyDamageToUnit` is scoped to non-`interceptStrike` reactions; a new Intercept block follows it (move up to 5 via the no-OA charge path, strike for `fixedDamage` raw like Riposte, log + `↺ INTERCEPT` floating label).
- The `on_ally_damaged` pre-scan in `checkEnemyStepReactionPrompt` now iterates ALL usable reactions per protector (was: first only), with per-reaction gates (Riposte: attacker adjacent; Intercept: BFS-reachable within 5) and skips the rest once one `on_ally_damaged` reaction is approved (1-reaction-per-round budget).
- Reactions now carry upgrade tiers (`computeHeroDerived` applies `applyAbilityTier` to reactions) and the level-up draws offer reaction upgrades (`drawLevelUpChoices` + `applyLevelUpChoice` accept reaction ids) — otherwise Intercept's upgrades would be defined but unreachable (a text-only mechanic). A reaction is always "learned", so draws offer only its upgrades, never NEW.
- Dead Intercept-Action machinery removed: the `intercept_strike` effect branch, `requiresAttackedAlly` checks in preview/`canUseAbility`, the `_attackedAllyThisRound` set/reset, and the `intercept_strike` exemption in `isRangedAttackForOA`. (One pre-existing dead flag was noted, not fixed: `_temporalEchoNoOA` is set/cleared but never read — Temporal Echo's "no OA" text may not work; out of scope.)
- Cosmetic note: Last Stand's root is the `ensnared` condition, whose table owner is the Demolisher — the Guardian's own root badge therefore shows a Demolisher owner tag in the UI. Mechanically correct (Ensnared = cannot move); the owner label is a display quirk of reusing the existing condition, per the approved spec ("self-Ensnared").

**Tests — `intercept_laststand_test.js` (new file, in the project root): 34 PASS, 0 FAIL** (loads the real engine in a node vm): D1–D5 data shape (pool 8, reactions [Riposte, Intercept], Intercept data, Last Stand pure-defense data, no other hero changed, no `grd_intercept`/`requiresAttackedAlly`/`intercept_strike` left); I1 Intercept prompts within 5 (Riposte out of range); I2 fires after approval — Guardian ends adjacent, attacker takes exactly 8, the move provokes NO OA (witness adjacent to the start hex does not strike), log + INTERCEPT label, 1 charge spent, reaction budget used; I3 no second prompt after the charge is spent; I4 both prompt — Riposte first, declining it offers Intercept, picking Intercept deals 8 not 6 with no Taunt; I5 approving Riposte fires Riposte only (6 + Taunted, Guardian does not move, Intercept charge intact); I6 no prompt when the Guardian cannot reach within 5; I7 Intercept upgrades via level-up draws (Tier 1: 10 damage, Tier 2: 2 charges/arena, never offered as NEW); L1 gate (blocked above half, usable exactly at half); L2 +6 shield exactly, no damage to anyone, Ensnared duration 2, speed 0, no cooldown; L3 root lasts through the next turn (duration 1 after the turn it was used, gone after the next turn, speed back to 5); L4 Upgrade I gives +8 shield; L5 Upgrade II gate moves to 3/4 (blocked just above, usable exactly at 3/4); O1 push does NOT provoke (Concussion Blast deals exactly 6); O2 pull does NOT provoke (Iron Challenge deals 0); O3 own-turn movement DOES provoke; O4 ranged attack while adjacent DOES provoke.
**Regression:** `oa_charge_test.js` **31/31 PASS** (T9b already expected the new state — guardian pool 8, Intercept in reactions). UI harness `final_review_alt_ui_test.js`: **41/41 PASS** (no stale expectations — nothing in the UI flow changed).

**Balance — full 10-arena driver (`driver_10_arena.js`, 4 parties × 8 seeds = 32 runs): 0/32 full runs.** Per-arena: A1 10/32 (31%), A2 10/10 (100%), A3 5/10 (50%), A4 2/5 (40%), A5 0/2 (0%). **Control experiment (same driver, pre-change commit 637e8e9, via a git worktree): byte-identical — 0/32, same per-arena numbers for every party.** The change caused ZERO driver regression. The 0/32 is the naive driver's own weakness (declines all reaction prompts — so Intercept never fires for it; ignores skill-bar mechanics; no focus fire; level-up picks the first of 3), same as the OA baseline. **No tuning was applied**, per the task. Human playtest remains the real balance signal; Renato is mid-run #2 (Guardian + Alchemist + Sparkbearer) on the pre-change build.

**Honest limits:** no live browser playthrough; Intercept/Last Stand visuals verified in a node vm only; balance untested by humans for this build (Renato's run #2 is on the previous build).

### A0.9 Enemy expansion — 12 → 24 enemies (2026-12-07, ALT_DESIGN.md §13)

Source of truth: `../ALT_DESIGN.md` §13. Implemented in `data/bg3/enemies.json` (12 new enemies, 4 per faction, no new factions) + two new engine pieces in `src/core/bg3Combat.js`; bundle regenerated and deep-verified. No hero, faction-mechanic, or spawn-system changes — new enemies enter arenas through the existing `minArena`/`maxArena` + faction spawn code; boss arenas 5/10 stay scripted (Varn, Herald).

**The 12 new enemies** (all 2 abilities each; stats vary — HP 15–28, fixedDamage 3–5, speed 4–8, range 1–6, roles front/skirmisher/caster/support; minArena 2–4, maxArena 10; no resistTypes on any of them):
- Natural Beasts: **Briarback Quillbeast** (27 HP / 4 / spd 4 / rng 1, arenas 2–10) — **Thorns 4** passive, Quill Volley (5 + Slowed), Bristle (+6 Temp Shield); **Dusk Panther** (15 / 4 / spd 8 / rng 1, arenas 3–10, ignores difficult terrain) — **Momentum** (+2 after moving 3+ hexes), Shadow Pounce (7 + Slowed), Slip Away (disengage).
- Undead: **Corpse-Bloom Horror** (26 / 4 / spd 4 / rng 1, arenas 3–10) — **Death Burst** (on death: adjacent units take 5 + Poisoned 2; indiscriminate), Spore Eruption (burst 1, 5 + Poisoned), Fester (heal self 6); **Rattlebone Herald** (17 / 3 / spd 5 / rng 5, arenas 4–10, ranged support) — **Grave Standard** aura (Undead allies within 3 deal +1), Dirge of the Grave (6 + Weakened), Knit the Dead (heal ally 6).
- Order Bandits: **Ironclad Sergeant** (28 / 4 / spd 4 / rng 1, arenas 2–10, DR 1) — Bulwark Slam (6 + Prone), Hold the Line (+8 Temp Shield), reaction Shield Wall (halve damage, CD 2); **Renegade Duelist** (18 / 5 / spd 7 / rng 2, arenas 3–10) — Flèche (8 + Exposed), Adrenal Surge (+2 damage/+2 movement), reaction Riposte (counter-attack, CD 2).
- Ascended Extremists: **Ascended Penitent** (22 / 4 / spd 5 / rng 1, arenas 3–10) — **Martyr's Zeal** (+3 damage below half HP), Scourge of Penance (7 + Bleeding), Radiant Aegis (+6 Temp Shield); **Starlight Inquisitor** (16 / 4 / spd 5 / rng 6, arenas 4–10, ranged) — **Star-Mark** (+2 vs Illuminated targets, stacks with Purifying Light's +2), Star-Mark (6 + Illuminated), Gravity Well (4 + pull 2).
- Wild Impure: **Sporefiend Mutant** (24 / 4 / spd 5 / rng 1, arenas 3–10) — **Spore Leech** (heals 2 on hitting a Poisoned target), Spore Cloud (burst 1, 5 + Poisoned), Regenerate (heal self 6); **Gore-Tusk Charger** (20 / 4 / spd 6 / rng 1, arenas 2–10) — **Blood Scent** (+2 vs Bleeding targets), Gore (7 + Bleeding), Hamstring (5 + Slowed).
- Unnatural Beasts: **Void Spitter** (16 / 4 / spd 5 / rng 5, arenas 4–10, ranged) — **Void Chill** aura (heroes within 1 hex deal −1), Void Lance (6 + Weakened), Collapse (burst 1, 6 + Slowed); **Meteor Hound** (15 / 4 / spd 8 / rng 1, arenas 2–10, ignores difficult terrain) — **Ember Leech** (heals 2 on every hit), Burning Bite (6 + Burning), Ember Dash (disengage).
- All new mechanics reuse engine features already proven by existing enemies/heroes (`bonus_damage_vs_condition`, `conditional_bonus_damage`, `momentum`, `leech_on_hit_vs_condition`, `lifesteal_on_hit`, `aura_stat_bonus`, `aura_damage_penalty`, `applyCondition`, burst AoE, `pullTarget`, `applyBuff`, `grant_shield`, `heal`, `cunning_dash_disengage`, `counterWeaponStrike`, `halveDamage` reactions) — except the two new engine pieces below. New ability descriptions contain zero damage-type words (two flavor words cleaned: "radiant light" → "golden light" on Penitent's Aegis; "meteor-fire" → "meteor embers" on Hound's Burning Bite).

**What changed (engine):**
- New passive effect type `thorns` (`{type: 'thorns', value: N}`) in `applyDamageToUnit`, next to the legacy Ashen Mantle thorns block (that one is a v3 hero-spell leftover tied to the `agathys` condition — the new passive is data-driven, needs no condition). Fires only when damage actually landed on HP (`remaining > 0`), the target is still alive, the attacker is adjacent (melee only), and `isReactionDmg` is excluded (no thorns chains).
- New `on_death` dispatch in the death path of `applyDamageToUnit` (after `target.dead = true` in the enemy branch) — fires the dying unit's own mechanics (previously only `on_kill` for the killer and `on_ally_death`/`formation` for allies were dispatched).
- New `MECHANIC_HANDLERS.corpse_bloom_death_burst`: every unit adjacent to the corpse takes 5 damage (as reaction damage, so no thorns/reaction chains) and is Poisoned for 2 turns; indiscriminate (allies included); each corpse bursts once.
- Passing fix: the Blight-Caller's `Mutagenic Flesh-Knit` description said "Heal an ally for 6 HP" but the data heals 3 (`healFlat: 3`) — description corrected to 3 HP (data wins, per the completeness rule).
- Art: 23 new images (12 portraits 256×256 RGB JPG + 11 standees 512×512 RGBA PNG — the Quillbeast standee was keyed by the coordinator before the art workers started). All 12 standees PASS the transparency check (all four corner pixels alpha 0; subject centre 91–100% opaque), verified by the coordinator with `tools/key_standee.py --verify-only` and spot-checked visually (Corpse-Bloom, Meteor Hound — no keying erosion, on-style painterly/detailed/dramatic). Keying script at `tools/key_standee.py` (flood-fill from corners through near-black, luminance fallback, 1px feather).

**Tests — `enemy_expansion_test.js` (new file, in the project root): 53 PASS, 0 FAIL** (loads the real engine in a node vm): A1–A11 roster shape (24 enemies, 4 per faction, unique ids, exactly 2 abilities each on the new ones, portrait + RGBA standee on disk, no damage-type words in new descriptions, stats vary, no resistTypes, minArena 2–4 / maxArena 10, faction mechanic ids match, Blight-Caller description fix); B1–B15 mechanics fire (Thorns returns 4 melee-only / no thorns at range / no thorns on a killing blow / adjacent ranged basic takes OA 4 + Thorns 4; Death Burst on a fire kill, Deathless Hunger revives first then the second kill bursts, no burst with nobody adjacent; Momentum +2 after 3 hexes; Blood Scent +2 vs Bleeding; Star-Mark +2 passive +2 faction vs Illuminated; Martyr's Zeal +3 below half HP; Grave Standard +1; Void Chill −1; Spore Leech +2; Ember Leech +2); C1–C24 all 24 new abilities execute and apply their stated effect (including Gravity Well pulling the target 2 hexes closer); D1 every new enemy spawns in arenas 1–4/6–9 across 60 seeds, D2 boss arenas stay scripted (Varn at 5, Herald at 10); E1 the enemy AI (`performEnemySingleStep`) runs cleanly for all 12 new types.
- Test-harness notes (all test bugs, not engine bugs — each verified by direct debugging): the Forged lineage is immune to Bleeding and Poisoned, so poison/bleed checks target the Human Artificer, not the Forged Warrior; the Artificer starts each arena with 4 Temp Shield (`startShield: 4` in heroes.json), so damage checks zero his shield first; arena terrain/LoS at a hard-coded hex is not reliable across runs, so ranged tests scan for a valid preview hex; `createArenaState` returns `state.turnOrder === state.units` (same array — `units.sort()` sorts in place), so the test's `spawnEnemy` helper pushes once, not to both (the engine's own spawn code filters `turnOrder` first, so it is safe — but the shared reference is fragile; noted, not changed).
**Regression:** `oa_charge_test.js` **34/34 PASS**, `intercept_laststand_test.js` **34/34 PASS**, `final_review_alt_ui_test.js` **41/41 PASS** (all unchanged).

**Balance — full 10-arena driver (`driver_10_arena.js`, 4 parties × 8 seeds = 32 runs): 0/32 full runs.** Per-arena: A1 10/32 (31%), A2 8/10 (80%), A3 5/8 (63%), A4 3/5 (60%), A5 1/3 (33%), A6 1/1, A7 1/1, A8 0/1. **This matches the pre-expansion control exactly (0/32, A1 31% on the OA build)** — the expansion caused zero driver regression. The 0/32 is the naive driver's own weakness (declines all reaction prompts; ignores skill-bar mechanics; no focus fire; level-up picks the first of 3), same as every baseline since the redesign. **No tuning was applied**, per the task. Human playtest remains the real balance signal; Renato won all 10 arenas twice on earlier builds.

**Honest limits:** no live browser playthrough; new-enemy art verified as files + transparency + two visual spot-checks, not in-game; balance untested by humans for this build.

### A0.10 Impure heroes — 6 new heroes (2026-12-07, IMPURE_DESIGN.md)

Source of truth: `../IMPURE_DESIGN.md` (status IMPLEMENTED). Data in `data/bg3/heroes.json` (6 hero entries, full ids `orckin_warlord`, `orckin_anomaly`, `beastkin_barbarian`, `beastkin_beastmaster`, `ghoulkin_fleshweaver`, `ghoulkin_stalker`) + engine in `src/core/bg3Combat.js`; UI in `src/ui/app.js`; bundle regenerated. No v3 changes. Impure parties face the **same 10 arenas** (same enemies, layouts, bosses) as the Order — the faction choice changes the party, not the campaign.

**What was added (data):** 6 heroes, 8-ability pools each, starters (Warlord Rallying Cry, Anomaly Acid Vomit, Barbarian Javelin Throw, Beastmaster Snare Shot, Fleshweaver Mend Flesh, Stalker Off-Hand Slash), 4 skill-bar abilities (War Doctrine, Unstable Surge, Sic 'Em, Blood Tithe), 7 new conditions (Terrified, Irradiated, Staggered, Marked, Diseased, Withered, Hunted — each with an owner tag), pets (Goblin Squire 10+2/lv, Beastmaster's Beast 16+3/lv, both +1 damage per 3 levels). Art: 16 images (6 hero portraits + 6 hero standees + 2 pet portraits + 2 pet standees), all 8 standees PASS the transparency check (see `../IMPURE_ART.md`).

**What was added (engine):** `hpCost` as a data-driven ability cost with the **1-HP floor** (`canUseAbility` blocks use at/below the cost; `executeAbility` only deducts when `hp > cost`); Blood Tithe's own floor (cannot drop the drained ally below 1 HP, enforced in `executeAbility` before costs are spent — `canUseAbility` cannot check it, it has no target hex); Lone Wolf neighborhood check (`isLoneWolfActive`, exported; pets/summons do NOT count as allies); Thorns scaling (`scalePer3Levels` on the injected Unstable Mutation passive: 3 + 3 every 3 levels); Irradiate aura (adjacent enemies Irradiated at the start of their turn); Spiked Growth (+3 Thorns while the `spiked_growth` condition holds); War Doctrine state (`state._warDoctrine`: Assault +1 damage, Fortify +2 shield at turn start, Swift +1 movement); Commanding Strike pending choice (free basic attack; the Fleshweaver ally pays blood or the attack does not happen); Death Feast shared handler (Fleshweaver mechanic heals 4, Stalker passive heals 3 — the Fleshweaver's 4 becomes 6 through his own Malleable Flesh, see deviations); Mutant Resistance (`debuff_immune` passive effect, checked in the condition-application path); Beast Mark synergy (`beast_marked` condition, Beast +3, Tracking Shot free Beast attack when adjacent, Killing Blow +4); Gore Staggered (no OAs + no Bonus Action next turn); pet spawn/scaling (arena-start pets inserted right after their owner in turn order, same pattern as the Artificer's turret); two new charges (`ano_mutant_charge`, `brb_bull_rush` — `oa_charge_test.js` T9a updated to expect all 4 charges).

**What was added (UI):** the faction screen now renders **Order and Impure** cards (name/tagline/description/color + that faction's hero names); Mercenaries and Ascended stay hidden (they arrive with the Ascended). `chooseFaction` honors the passed id; `buildFactionDrafts` drafts the first 3 heroes of the chosen faction; the party screen is faction-aware (header, hint, race label, meta line) and the hero `<select>` lists **only that faction's 6 heroes** (no mixing). The mechanic box shows the Stalker's **Lone Wolf ACTIVE/inactive** state (engine `isLoneWolfActive`, with an in-app fallback count). Blood costs display: 🩸 badge on skill-bar slots (`getBg3ResourceBadge`), "Cost N HP" in ability tooltips, "Costs N HP" on party-screen cost lines — including the Fleshweaver's basic attack (Blood Lash, 2 HP), whose party-screen BASIC pill and chip no longer say "no cost". One UI fix from verification: a refused ability click (e.g. Blood Tithe on an ally at 4 HP) used to fail silently — `onBoardClickHex` now pushes `⚠️ <reason>` to the combat log and refreshes the UI.

**Tests — `impure_test.js` (new file, in the project root): 75 PASS, 0 FAIL** (loads the real engine in a node vm): S0 data shape (6 heroes, faction impure, 8-ability pools, starters, skill-bar placement, 7 new conditions with owners, all 10 art files on disk, no damage-type words); S1 War Doctrine — all 3 doctrines fire (Assault: Warlord spec 6, far ally basic 7; Fortify: +2 shield at turn start; Swift: 7 movement); S2 Anomaly — Thorns 3/6/9/12 at Lv1/4/7/10, Irradiate aura + 2-damage tick, Spiked Growth (+4 shield, thorns 3→6), Unstable Surge (+3 damage, applies Irradiated); S3 Barbarian — no OA on move-away or adjacent javelin (Beastmaster-bow control DOES provoke), Piercing Javelin 5 + Bleeding + 3 splash, Gore 8 + Staggered 2 (no OA, 0 Bonus Actions next turn); S4 Beastmaster — Hunter's Mark applies Marked, Beast 9 vs Marked, Tracking Shot 5 + 9 free Beast attack (14 total) when the Beast is adjacent — the Hunter's Mark from the shot itself counts, so it fires even on a target unmarked before the shot (S4d); 5 only when the Beast is out of range (S4d2, the range gate); Killing Blow 9 / 13 vs Marked; S5 blood — Fleshweaver basic blocked at 2 HP, works at 3 HP leaving 1 HP, Anomaly Acid Vomit 2 / Eruption 3 / basic free, Blood Tithe drains 4 + heals 6 (4 + 2 Malleable Flesh), ignores Temp Shield, blocked at ally 4 HP, works at ally 5 HP leaving 1 HP; S6 Lone Wolf on/off (1 enemy + 0 allies → +3 dealt / −2 taken; off with 2 enemies, with an ally near, with 0 enemies; pets do not break it); S7 pets spawn at arena start right after their owner + scale Lv1/4/10 (Squire 10/16/28 HP, 3/4/6 dmg; Beast 16/25/43 HP, 6/7/9 dmg) + Beast regen 2 at its turn start; S8 Death Feast (Fleshweaver +6, Stalker +3), Mutant Resistance (real spider venom bite: no Poisoned on the Anomaly, Poisoned on the Warlord control), Commanding Strike (free Barbarian basic, no action spent; Fleshweaver at 2 HP → no free attack, at 10 HP → free attack + pays 2 HP), Reconstruct (revive at ceil(half HP)+2 = 13 for the Warlord, costs 4 HP), Call the Beast (alive-case heals to full, dead-case revives at full HP); S9 all 6 heroes load at Lv1/Lv10 via `computeHeroDerived` (maxHp, basic, skill-bar presence, Fleshweaver basic hpCost 2).
- Test-harness notes (all test bugs, not engine bugs): arena layouts rotate per `createArenaState` (the engine deliberately never repeats a layout — `pickArenaLayout` tracks `lastArenaLayoutId`), so a hard-coded hex like (2,0) can be water/blocked in one arena and floor in the next — target placement now scans for a valid preview hex (`placeValidTarget`, relative to the caster); a ranged basic attack while adjacent provokes an OA, so the Fleshweaver-basic HP test places the enemy at distance 2; the Warlord's Battle Command aura (+1 to allies within 3) adds 1 to Commanding Strike's free attack and to any ally basic measured near him, so damage checks park him far away or account for the +1; enemy max HP varies by spawn (16 vs 19), so damage checks that could kill the target set its HP high first.
**Regression:** `oa_charge_test.js` **34/34 PASS** (T9a updated: 4 charges), `intercept_laststand_test.js` **34/34 PASS**, `enemy_expansion_test.js` **53/53 PASS**, `final_review_alt_ui_test.js` **43/43 PASS** (U0 now expects Order + Impure cards, no Mercenaries/Ascended; U1f asserts the picker lists only the 6 Order heroes; U3b/U3b2/U3b3 render-check all 12 hero cards per faction, navigating via the back-to-faction button; U9 asserts the Impure card renders from the offline bundle too).

**Balance — full 10-arena driver comparison (`driver_10_arena.js`, 8 parties × 8 seeds = 64 runs, same seeds 1000+i, same naive policy as the Order baseline — starters + basic + damaging abilities only, all reactions declined, choices drain options[0], first level-up choice). No tuning applied. The comparison is RELATIVE, not absolute.**

| Party | Heroes | Full 10-arena | Per-arena (won/played) |
|---|---|---|---|
| P1 (Order) | Warrior, Guardian, Artificer | 0/8 | A1 3/8, A2 2/3, A3 1/2, A4 1/1, A5 1/1, A6 1/1, A7 1/1, A8 0/1 |
| P2 (Order) | Demolisher, Sparkbearer, Alchemist | 0/8 | A1 3/8, A2 3/3, A3 2/3, A4 1/2, A5 0/1 |
| P3 (Order) | Warrior, Demolisher, Sparkbearer | 0/8 | A1 4/8, A2 3/4, A3 2/3, A4 1/2, A5 0/1 |
| P4 (Order) | Guardian, Sparkbearer, Artificer | 0/8 | A1 0/8 |
| P5 (Impure) | Warlord, Anomaly, Barbarian | 0/8 | A1 7/8, A2 6/7, A3 4/6, A4 1/4, A5 1/1, A6 1/1, A7 0/1 |
| P6 (Impure) | Beastmaster, Fleshweaver, Stalker | 0/8 | A1 5/8, A2 5/5, A3 3/5, A4 0/3 |
| P7 (Impure) | Warlord, Beastmaster, Stalker | 0/8 | A1 8/8, A2 8/8, A3 7/8, A4 6/7, A5 3/6, A6 3/3, A7 3/3, A8 2/3, A9 1/2, A10 0/1 |
| P8 (Impure) | Anomaly, Barbarian, Fleshweaver | 0/8 | A1 4/8, A2 0/4 |

| Aggregate (32 runs each) | Full runs | A1 | A2 | A3 | A4 | A5 | A6 | A7 | A8 | A9 | A10 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **Order (P1–P4)** | **0/32 (0%)** | 10/32 (31%) | 8/10 (80%) | 5/8 (63%) | 3/5 (60%) | 1/3 (33%) | 1/1 | 1/1 | 0/1 | — | — |
| **Impure (P5–P8)** | **0/32 (0%)** | 24/32 (75%) | 19/24 (79%) | 14/19 (74%) | 7/14 (50%) | 4/7 (57%) | 4/4 | 3/4 (75%) | 2/3 (67%) | 1/2 (50%) | 0/1 |

Reading: **neither faction completes a run on the naive driver (0/32 each)** — same as every baseline since the redesign. The Impure parties go further on average: A1 75% vs 31%, and P7 is the only party to reach arena 10 (losing there). P8 is the weakest Impure party (all 4 runs that passed A1 died in A2 — no Warlord, no Beastmaster, no ranged pressure beyond the Fleshweaver). The Order aggregate matches the pre-Impure control exactly (A1 10/32, 0/32 full — §A0.9), so the Impure addition caused **zero Order regression**. Caveats: the driver is naive (declines all reactions, ignores skill-bar mechanics except War Doctrine's options[0] = Assault, no focus fire, first level-up choice), samples are small (32 runs per faction, and later arenas have n ≤ 7), and a human using the full kit should do noticeably better — Renato won all 10 arenas twice on earlier builds. **No tuning was applied**, per the task; human playtest remains the real balance signal.

**Deviations from `IMPURE_DESIGN.md` (engine-agent decisions, all verified in `impure_test.js`):**
- **Lone Wolf counts non-summon heroes only as allies** — pets/summons do not break it (the Stalker has no pet, and the Beastmaster's Beast as an ally would make the mechanic nearly unusable in parties with them). Verified S6g.
- **Blood Tithe ignores Temp Shield** — the drain is direct HP loss, not an attack (no thorns/reactions, never triggers anything). Verified S5h.
- **Commanding Strike uses a pending choice** — the player picks which ally strikes (prompted, like every choice); the free attack is a normal damage path (thorns/reactions can fire). Verified S8d–S8g.
- **Flanking Orders auto-moves toward the nearest enemy** (the player picks the ally, the engine picks the destination) + a `moveTowardPartial` fix so partial moves stop at the farthest reachable hex.
- **Call the Beast alive-case heals to full HP** (not just a revive). Verified S8i.
- **Piercing Javelin splash via `addSplashTargets`** (3 damage to an enemy adjacent to the target). Verified S3e (renumbered from S3d after the Acid Vomit OA test took S3d, 2026-12-07).
- **Tracking Shot mark-from-same-hit counts** — Hunter's Mark is a passive (`apply_condition_on_hit: beast_marked`) on *all* the Beastmaster's attacks, so the shot applies the mark during its own damage loop and the tracking_shot branch (which checks the mark *after* the loop) fires the Beast's free attack even on a target unmarked before the shot; the Beast must be adjacent to the target (range gate). Verified S4c/S4d/S4d2 (14 total unmarked + adjacent; 5 only with the Beast out of range).
- **Lure is pull-only** (no extra effect branch).
- **Reconstruct + Malleable Flesh = half HP + 2** — the revive heal is healing the Fleshweaver does, so +2 applies (Warlord: ceil(21/2)=11 + 2 = 13). Verified S8h.
- **Lone Wolf defense is attack-damage only** — the −2 applies in `applyDamageToUnit` when there is an attacker (not to DoT ticks, which carry no attacker). Verified S6c.
- **Death Feast + Malleable Flesh = 4 + 2 = 6** for the Fleshweaver (the heal's healer is himself, so his +2 healing applies); the Stalker's is a flat 3. Verified S8a. (The design doc's "heals 4" is the base before his passive.)
- **Blood Tithe heal is 4 + 2 = 6** for the same reason (heal 4 base + Malleable Flesh). Verified S5g. (The design doc's "recovers 4" is the base.)
- **War Doctrine, Blood Tithe and the blood floor recorded as decided** in `IMPURE_DESIGN.md` §11 (floor: 1-HP minimum; War Doctrine: built as specified; same 10 arenas).

**Honest limits:** no live browser playthrough (the UI faction/party-screen changes are verified by the node-vm UI harness with real clicks, not a real browser); Impure balance untested by humans; the driver comparison is relative and naive by design.

### A0.11 BUG #6 — Acid Vomit provoked an OA (2026-12-07, found by Renato in playtest)

Renato: "vomito do anomaly ta dando ataque de oportunidade". Root cause (verified in code): Acid Vomit had range 3, and the OA ranged-attack trigger (`isRangedAttackForOA`) treats any non-basic ability with range > 2 as a ranged attack — so the melee brute's starter provoked an OA every time he used it adjacent to an enemy. Fix: range 3 → 2 (burst 1 kept), matching his spear reach — a short-range spew is not a ranged attack, and range ≤ 2 never provokes per the OA rules. Description updated ("within 2 hexes"), bundle regenerated. The Fleshweaver's and Beastmaster's ranged attacks still provoke when adjacent (intended — they are casters/ranged heroes, same as the Sparkbearer/Alchemist); the Barbarian's javelins stay exempt via Unstoppable. Tests: new S3d in `impure_test.js` (vomit while adjacent → NO OA, HP 24 → 22 from the blood cost only, Irradiated applied); S5c updated to place the target at range 2. **Results: impure_test.js 76/76, oa_charge 34/34, intercept_laststand 34/34, enemy_expansion 53/53, UI harness 43/43.** S3d–S3g renumbered to S3e–S3h (the Piercing Javelin test held S3d).

## A1. ALT harness results (balance + final verification agent's own runs, 2026-12-06)

| Harness | Result | What it covers |
|---|---|---|
| Engine harness (`/tmp/alt_harness.js`, NOT in the repo) | **120 PASS, 0 FAIL** | All 6 heroes instantiate (HP/speed/basic/starter/mechanic/initiative, no d20 fields on units); fixed damage is exactly the fixed number over 20 trials; shield absorbs before HP; DR reduces; reactions halve/counter with fixed damage; conditions apply on hit with no save; level-up draws (3 distinct options, new vs upgrade, maxed +2 never offered, tier +2 applies); full arena builds + plays to an outcome; arena 10 builds with the boss |
| UI harness (`~/workspace/user/projects/cronicas-alt/final_review_alt_ui_test.js`, NOT in the repo) | **41 PASS, 0 FAIL** | Real app in node vm behind a DOM stub: menu → Order faction → hero picker (3 of 6, no duplicates) → arena 1 won by clicks only → Lv2 reward modal (3-choice level-up) → arena 2 won → level-up picks live in arena 2 → offline bundle fallback renders faction screen + hero picker from `data_bundle.js` |
| Balance driver (`/tmp/alt_balance.js`, NOT in the repo) | **32 full runs** (4 parties × 8 seeds), see §A2 | Full 10-arena runs with a naive driver (basic attack + first usable ability, focus fire lowest HP in range, heals when hurt, reactions = Use, level-up picks scored sensibly, seeded RNG). Per-arena win rates + full-run rates before/after tuning |

Syntax & data integrity (re-run in final verification):
- `node --check` passes on **every** `.js` file in the project (8 files: src/core, src/ui, src/render, src/audio, data/data_bundle.js, tools/regen_bundle.js).
- `JSON.parse` passes on all 6 `data/bg3/*.json` (heroes, factions, lineages, classes, items, enemies).
- Counts: **6 heroes** (Order only), **12 enemies** in 6 factions (exactly 2 each) + mini-boss Varn + boss Herald, 4 factions, 33 items (starting-equipment catalog only, unused by ALT progression).
- Bundle: `data/data_bundle.js` regenerated with `tools/regen_bundle.js` after the last data change and **deep-matches all 6 current JSONs** (verified by node vm comparison, not by trust).
- Art: all **6 hero portraits + 6 hero standees exist** and are referenced by `heroes.json`; standees **6/6 transparent** (corner pixels alpha 0, subject opaque — re-checked independently with PIL, see `assets/TRANSPARENCY_CHECK.txt`, ALT section at the end). The warrior's art is `hero_forged_warrior`, not `hero_warrior` (the `getHeroVisualPaths` fix, commit f3dbf92).
- ALT markers present: page title "Chronicles of the Arena — ALT TEST VERSION", gold menu banner "⚠ ALT / TEST VERSION — branched from v3, not the main game", menu tag "ALT • Fixed Damage".

Engine-harness note: the harness originally reported 119/120 with one FAIL ("warrior: visual paths"). That was a **harness bug, not a game bug**: the check hardcoded `hero_${heroId}` (`hero_warrior`), a file that never existed — the real art is `hero_forged_warrior`, which `getHeroVisualPaths` returns correctly and which exists on disk. The check was corrected to compare against the `portrait`/`standee` fields in `heroes.json`; the harness is now 120/120. Nothing in the game changed for this.

## A2. ALT balance — tuning log

**Driver.** Naive by design, and it underestimates a human: basic attack + first usable ability, focus fire on the lowest-HP foe *in range*, heals when an ally is below 70% HP, deploys the turret when none is alive, answers every reaction prompt with Use, answers choice prompts (Overclock / Magnetic Polarity) with the first option, moves toward the lowest-HP foe and stops near 3/4 of weapon range. It does **not** kite, does **not** save reactions for big hits, does **not** aim fire/radiant killing blows at Undead, and does **not** plan focus fire beyond lowest-HP-in-range. **Calibration: the target was the driver reaching arena 10 sometimes, not always — a human using the full kit (kiting, focus-firing the healer first, saving reactions, fire killing blows vs Undead) should do noticeably better than these numbers.** Full-run rates below are the driver's, not a human's.

**Parties** (4, all 3-hero): P1 tank+support (Warrior, Guardian, Artificer), P2 all-ranged (Demolisher, Alchemist, Sparkbearer), P3 mixed (Warrior, Demolisher, Alchemist), P4 (Guardian, Sparkbearer, Artificer). **Seeds:** 1–4 for rounds 0–3, 1–8 for rounds 4–5 (32 runs in the final measurement).

| Round | What changed | Per-arena win rate (won/played) | Full runs |
|---|---|---|---|
| Baseline | As built (enemy damage = round(avg dice) + powerBonus; Pack Hunt +2/+3; Purifying Light +3) | A1 8/16, A2 6/8, A3 6/6, A4 3/6, A5 0/3 | 0/16 |
| R1 | Enemy basic 5→4 (Brute 7→6, Varn 6→5, boss 7→6); enemy damage abilities −2 (8→6, 9→7, 10→8, 11→9); Pack Hunt move bonus +3→+2 and Purifying Light +3→+2 (engine numbers + data descriptions) | A1 8/16, A2 7/8, A3 7/7, A4 4/7, A5 1/4 | 0/16 |
| R1b | **Driver fix, not a game change:** attack any in-range foe instead of chasing one far low-HP target; move toward the nearest foe; ranged heroes stop near 3/4 of weapon range | A1 11/16, A2 11/11, A3 11/11, A4 9/11, A5 0/9 | 0/16 |
| R1c | **Driver fix:** move toward the lowest-HP foe (the squishy backline) and advance even when nothing is visible yet (fog of war) | A1 14/16, A2 13/14, A3 13/13, A4 10/13, A5 1/10 | 1/16 |
| R2 | Varn baseHp 46→40; Brute boulder/club 9→8; Varn decree 7→6; Shaman Mend heal 6→4; squishiest heroes +2 base HP (Artificer/Alchemist 16→18, Sparkbearer 15→17); A5 add scales 0.92/0.92/0.90→0.82/0.85/0.85 | A1 13/16, A2 12/13, A3 12/12, A4 11/12, A5 1/11 | 1/16 |
| R3 | **All heroes +2 base HP** (Warrior 24, Guardian 22, Demolisher/Artificer/Alchemist 20, Sparkbearer 19); enemy damage abilities −1 more (6→5, 7→6, 8→7, boss 8→7/6→5); A5 add scales →0.78/0.80/0.80 | A1 16/16, A2 16/16, A3 16/16, A4 15/16, A5 5/15, A6 5/5, A7 4/5, A8 3/4, A9 3/3, A10 3/3 | 3/16 |
| R4 | Varn's decree-command cooldown 2→3 (8 seeds from here) | A1 30/32, A2 30/30, A3 28/30, A4 26/28, A5 8/26, A6 8/8, A7 7/8, A8 6/7, A9 6/6, A10 5/6 | 5/32 |
| **R5 (final)** | Varn baseHp 40→36; Shaman Mend heal 4→3; A5 add scales →0.72/0.75/0.75 | **A1 30/32 (94%), A2 30/30 (100%), A3 28/30 (93%), A4 26/28 (93%), A5 9/26 (35%), A6 9/9 (100%), A7 9/9 (100%), A8 7/9 (78%), A9 6/7 (86%), A10 5/6 (83%)** | **5/32 (16%)** |

**Why the numbers moved.** The fixed-damage conversion had a systematic gap: v3 enemy damage was average dice × ~65% hit chance, but ALT always hits, so enemies realised ~1.6× their v3 damage while heroes realised ~1.0× theirs. Rounds 1–3 closed that gap (enemy damage −20–30%, hero HP +2/+4). The A1 "survive" wall in the baseline was the same gap plus the naive driver walking the squishiest hero alone into the pack (fixed in R1b/R1c). Arena 5 stayed the gate throughout: Varn (60→56 HP at Lv5) + Brute + Shaman (heals) + Archer is a damage race the naive driver loses unless it kills the backline first — it does not plan that far ahead.

**Final state (R5, 32 runs).** Full runs by party: P1 3/8, P4 2/8, P2 0/8, P3 0/8. A5 wins by party: P1 5/8, P4 4/7, P2 0/8, P3 0/8. Defeat breakdown (32 runs): 17× arena 5 boss, 2× arena 3 waves (Ascended), 2× arena 1 survive (Natural Beasts), 1× arena 8 survive (Ascended), 1× arena 8 exterminate (Ascended), 1× arena 9 capture (Ascended), 1× arena 4 capture (Ascended), 1× arena 4 exterminate (Wild Impure), 1× arena 10 boss. A5 defeat margins in R5 ran from 1 to 81 foe HP left — five defeats left ≤14 foe HP, so the boss is close, not out of reach.

**Stopping point.** Tuning stopped at R5: the driver completes full runs at a reasonable rate (16%, and 3/8 + 2/8 for the two Guardian parties), arenas 1–4 are 93–100%, arenas 6–10 are 78–100% on thin samples (6–9 played each), and A5 is the hardest fight at 35% for the naive driver. Further cuts to arena 5 would gut the boss for the parties that already beat it (P1/P4 at ~60%). The remaining A5 gap is concentrated in no-Guardian parties (P2/P3 0/8) — see §A5.

## A3. ALT grep proofs (final verification, 2026-12-06)

- **d20 code tokens in `src/`:** `rollD20|rollDice\(|getEffectiveDefense|calculateHitOdds|spellSaveDC|hasTreeRule|getTalentTree` → **0 matches**. (`parseDice`/`fixedDiceAvg` remain as legacy helpers that convert old dice strings to fixed averages; they roll nothing.)
- **User-visible UI text** for `AC` / "hit chance" / "saving throw" / "spell DC" / "Talent Tree" / "loadout" / "Dash" / "Shove" / dice notation (`1dX`): **0 matches in rendered strings**. Every hit is one of two intentional survivors, both documented:
  - **Code comments** in `src/ui/app.js` and `src/core/bg3Combat.js` (e.g. "no talent tree, no ability slots, no equipment, no d20", "No Dash/Shove/Disengage") — comments describing what was removed, never rendered.
  - **`MANUAL.md` §1/§10** — the manual explicitly lists the removed systems ("no hit chance", "no saving throw", "no talent tree", "no Dash, no Shove") so a v3 player can see what changed. Negations, not features.
  - Apparent dice-notation hits are hex colour codes (`#0d9488`, `#e9d5ff`) in CSS, not dice.
- **Stale v3 data files:** `data/bg3/classes.json` and `data/bg3/lineages.json` are still in the copy (v3 content, including d20 text) and are still fetched by the app — but **nothing in `src/` reads `db.classes` or `db.lineages`**, and nothing renders them. They are dead weight from the v3 copy, not user-visible text. Deleting them (and the fetch lines + bundle keys) is a cleanup for a later pass, not a balance change — left untouched here deliberately.

## A4. ALT docs

- **`MANUAL.md` rewritten for ALT** (2026-12-06): fixed-damage core, the 6 heroes (mechanic, passives, reaction, basic, starter + all 7 pool abilities with damage/cost), turn structure (1 Action + 1 Bonus + free movement, fixed initiative, opportunity attacks), the four ability-cost types, the 3-choice level-up (new vs upgrade, max +2 tiers, no limit), reactions (1/round + cooldown), defense (Temp Shield, DR, −50% resistance, the 8 conditions), the 6 enemy factions with ALT numbers, arenas/objectives/scaling, and the "what is NOT in this version" list. Every claim was verified against `heroes.json`/`enemies.json`/engine before writing; no mechanic was invented.

## A5. ALT known limitations / honest gaps

- **No live browser playthrough** — validation is node vm harnesses (engine + real UI clicks) + HTTP-independent file checks only. Balance is tuned for the naive engine driver, not for humans (see §A2 calibration).
- **Arena 5 is the gate, and the Guardian is load-bearing there.** Parties with the Guardian (P1, P4) win arena 5 ~60% and complete runs 2–3/8; parties without him (P2 all-ranged, P3 mixed) win arena 5 0/8 with the naive driver. The Guardian's auras (+1 ally damage, −1 enemy damage) and once-per-arena rally are the difference. A human P2/P3 player who kites and focus-fires the Shaman first should do better than the driver, but this was not demonstrated — if Renato tests P2/P3, arena 5 is the place to watch. Further tuning to lift P2/P3 at arena 5 would gut the boss for P1/P4, so it was deliberately not done.
- **Ascended Extremists are the hardest regular faction** (6 of the 9 non-boss defeats in the final 32 runs): Illuminated (+2 damage taken) + Purifying Light (+2) stacks fast when the driver lets archers/zealots focus one hero. A human who breaks line of sight and kills the Thorn-Archer first should do better.
- **Thin samples past arena 5:** only 9 runs reached arena 6, 6 reached arena 10. Arenas 6–10 win rates (78–100%) are indicative, not precise.
- **Undead Deathless is untested against smart play:** the driver never aims fire/radiant killing blows at Undead, so the 93–100% win rates at arenas 2–4 already include full Deathless revives. A human using fire/radiant finishers will find Undead easier, not harder.
- **Campaign mode** is out of scope for ALT (same as v3).
- **The v3 sections below still describe v3** — including its own balance log (§12) and harness counts. They are history, not ALT claims.

## A6. ALT build record (2026-12-06)

- Engine rewritten (commit 3564b53, 4,955 lines): fixed always-hit combat, hero system, no tree/slots/d20. Art-path fix (f3dbf92). UI rewritten (bae34e0): hero picker + 3-choice level-up.
- Data: `data/bg3/heroes.json` (new, 6 heroes × 8 abilities) and `data/bg3/enemies.json` (rewritten, 12 enemies + bosses, fixed damage) — see `ALT_PLAN.md` for the data agent's decisions/assumptions.
- Balance + docs + final verification: commit "ALT: balance, MANUAL rewrite, final verification (2026-12-06)" (local alt repo only, no remote). Zip: `~/workspace/user/projects/cronicas-alt.zip` — **410 entries, 68.2 MB**, `testzip` clean, top-level `tactics/...` (includes `.gitignore`, excludes `.git`, `ALT_PLAN.md`, `ALT_SPEC.md`, test harnesses).

---

# VALIDATION.md — Chronicles of the Arena (v3)

Final review + delivery validation, run 2026-12-05 in this workspace. Built from the fixed v2 (`extracted/tactics`, NaN HP bug fixed) into `cronicas-v3/tactics`. v2, Star Wars, Marvel and Warhammer copies untouched.

Renato ordered a long, extensive review before delivery ("como vou testar algo que nao existe?" — after finding mechanics that were hidden or text-only in the first v3 build). This document is the review record: every claim below was re-checked by the final review agent with its own harness runs, not copied from the fixing agents' claims.

## 1. Harness results (final review agent's own runs)

| Harness | Result | What it covers |
|---|---|---|
| Engine harness (`/tmp/audit_engine_test.js`, durable copy `~/workspace/audit_engine_test.js`) | **145 PASS, 0 FAIL** (redesign 2026-12-05; was 194 — the rune section and the dropped-rule tests were removed, upgrade-param tests re-pointed to the new node ids, see §11) | Every race/class/enemy mechanic, every passive effect, all 52 kept tree rules, Deathless radiant/fire, one-faction arenas (128/128), reactions prompt+recharge, slots/loadout engine half, NaN guards |
| Final review harness (`~/workspace/final_review_test.js`) | **38 PASS, 2 FAIL** (redesign 2026-12-05; was 43 — A5/B4 rune tests and the C3/C7 rune steps removed; B7 re-pointed to Warrior Iron Hide, see §11) | Section A data/static (duplicate names, cooldowns, Deathless data, bundle deep-match, Orckin Blight) + Section B engine spot-checks (Blackpowder +1d6, Deathless ×3, hexed save, Hex Lord 2-hex, Iron Hide, Eagle-Eye cover, arenas 1–4/6–9 single-faction, Varn arena 5, Herald arena 10, Parry prompt) + Section C playthrough. The 2 failures are C7/C7b only: the full 10-arena engine-driver run, at the SAME baseline as before the redesign (see §5) |
| UI harness (`~/workspace/final_review_ui_test.js`) | **28 PASS, 0 FAIL** (redesign 2026-12-05; was 30 — U11c/U11d rune-equip tests removed; the arena-2 driver now USES prompted reactions instead of always saving them, see §11) | Real app in node vm behind a DOM stub: menu → faction → party screen → class changes → arena 1 won by clicks only → Lv2 reward modal → arena 2 won → Lv3 reward modal. Asserts issues 1, 2, 3, 4, 5, 11 in the running UI plus reaction prompts and choice prompts (U6c: a choice prompt appeared and was answered through a real click) |
| Redesign harness (`~/workspace/redesign_test.js`) | **331 PASS, 0 FAIL** | The redesign itself: all 9 layouts 15×13/195 hexes with valid spawns + BFS reachability; runes fully gone (file, icons, engine/app strings, exports, unit fields, bundle key); trees 2×6 per class, every node's effect has a handler, full branch purchasable in order, 9 points buy at most 9 of 12 nodes, no dropped rule or old branch id remains (see §11) |

Syntax & data integrity (re-run in final review):
- `node --check` passes on **every** `.js` file in the project (src/core, src/ui, src/render, src/audio, data/data_bundle.js, tools/regen_bundle.js).
- `JSON.parse` passes on all 5 `data/bg3/*.json` (lineages, classes, enemies, factions, items — `runes.json` deleted in the redesign, §11).
- Counts: 9 races, 9 classes, 12 enemies in 6 factions (exactly 2 each), 4 factions, 33 fixed-gear items, **no runes**.
- Every race has exactly 4 abilities with exactly 1 starter; every class has 6 slottable abilities with exactly 2 starters + 2 tree-only abilities (minLevel 99, only enter the pool via tree unlock); every class has a mechanic + 2 Lv1 passives + 1 reaction + a 12-node tree (2 branches × 6 archetypes, §11); no `racialClassId` / `exclusiveLineageId` / `deepdelver` remains anywhere in `src/`, `index.html`, `MANUAL.md` or the JSONs; no duplicate ability ids.
- Asset audit (from the v3 delivery pass, unchanged): 112 referenced asset paths, 0 missing (4 apparent misses are dynamic `assets/icons/class_` / `race_` / `assets/portraits/rc_` / `assets/standees/rc_` prefixes resolved through the icon maps, which cover all 9 races and 9 classes).
- HTTP serve: local `python3 -m http.server` — `/`, `index.html`, `bg3Combat.js`, `app.js`, `hex.js`, `boardRenderer.js`, `icons.js`, `sfx.js`, `data_bundle.js`, all 5 `data/bg3/*.json`, `MANUAL.md`, `VALIDATION.md` all HTTP 200.
- Art & transparency (from the v3 delivery pass, minus the removed rune icons): 9 new class-signature ability icons, zero safety blocks, zero fallbacks. **Transparency: 133/133 standees PASS** — corner pixels alpha 0, subject opaque (see `assets/TRANSPARENCY_CHECK.txt`). The 24 rune icons were deleted with the rune system (§11). The 12 previously-missing race x class portraits + standees were added 2026-12-06 (§14), plus an image fallback (same race as Warrior) so a missing file can never show a broken image again.

## 2. The 11 known issues — verification table

Each issue was re-checked in the running game (node vm playthrough), not by grep alone.

| # | Issue (as Renato reported it) | Verdict | Evidence |
|---|---|---|---|
| 1 | Race/class mechanics hidden in UI | **VERIFIED** | UI harness U1a/U1c/U1c2/U1e: party screen shows Race Mechanic + Class Mechanic cards for all 6 mechanics of the test party (Healing Device, Stoneform, Overclock Core, Shield Wall, Modular Loadout, Magnetic Polarity); combat panel shows them too. Engine harness covers the mechanics firing |
| 2 | Human mechanic name duplicated as starter ability name | **VERIFIED** | Human starter ability is now "Field Dressing Protocol" in `lineages.json` and in the UI (U5c/U5d). The Human mechanic was later renamed "Healing Device" per Renato's decision (2026-12-05), so no name is shared anywhere. Residual note: the Warrior class ability "Second Wind (▲ Self-Heal & Brace)" keeps its name — it no longer collides with the mechanic name; see §6 |
| 3 | Fixed modifiers have no breakdown | **VERIFIED** | UI harness U3a/U3b: derived pills carry breakdown tooltips naming sources (race/class/base). Engine: Human Warrior FOR +5 = Warrior baseAttack 4 + Human attackMod 1, now visible |
| 4 | FOR/DES/CON/ESP display must be removed | **VERIFIED** | UI harness U4/U4b: no FOR/DES/CON/ESP codes anywhere on the party screen or in the combat UI. Inspector now shows "AC" (was the Portuguese "CA") |
| 5 | Race tooltip incomplete/outdated (Dwarf) | **VERIFIED** | UI harness U5a/U5b: Dwarf tooltip/passive shows +1 Damage and Prone immunity and the correct starter name "Blasting Powder Charge"; no "Shrapnel Charge" anywhere. Taglines rewritten as full summaries; MANUAL §3 table now lists complete passives |
| 6 | Starter ability strictly dominates basic attack | **VERIFIED** | All 9 class starters have cooldowns (16× CD2, `rit_wither_hex` CD1, `eng_shrapnel_grenade` CD3); race starters CD 2–3, Human Field Dressing 1 charge/arena (`chargesPerArena: 1`, honored by the engine). No "Unlimited" starter text remains. Final-review harness A-section asserts every starter has cooldown ≥ 1 or charges ≥ 1; B-section asserts the cooldown is enforced in combat |
| 7 | Deathless Hunger: radiant/fire exception not implemented | **VERIFIED** | Engine harness + final-review B-section: Undead rises at half HP after a normal kill, and stays dead after a radiant kill and after a fire kill (3 separate tests). Data carries `preventedByDamageTypes: ["radiant","fire"]` |
| 8 | Arena encounters ignore enemy factions (mixed) | **VERIFIED** | Final-review B-section + engine harness (128/128 arenas single-faction): arenas 1–4 and 6–9 are single-faction, including wave specs. Boss arenas 5 (Grand Marshal Varn) and 10 (Herald of the Fallen Star) are scripted mixed encounters by design |
| 9 | Battle Engineer passive Blackpowder Calibration never procs | **VERIFIED** | Final-review B-section: Engineer shooting a Sundered target deals +1d6 (passive now has a real effect object and engine handler). The Sundered condition itself works (−2 AC) |
| 10 | Duplicate runes: Aegis Retaliation vs Thornmail | **SUPERSEDED — runes removed 2026-12-05 (§11)** | The Aegis/Thornmail distinction was verified at the time (Aegis `retaliate_on_miss`, Thornmail `thorns`, 4 trigger tests), but the whole rune system was then removed, so neither rune exists anymore and the issue is moot. |
| 11 | Level-up ability unlocks never appear to equip | **VERIFIED** | Engine: `pendingSlotChoices`, empty slot not auto-filled. UI harness U11a–U11h + U11f2: level-up reward modal has section 2 Ability Loadout with ★ NEW badges; Lv3 modal shows the 2 Lv3 unlocks per class as ★ NEW lines with descriptions (the Lv2 modal has no new pool abilities — its single "★ NEW" occurrence is the intro paragraph text "newly unlocked abilities are marked ★ NEW"); tree node pick and loadout swap work through real clicks/change events in the modal (the old rune-equip tests U11c/U11d were removed with the rune system, §11). Lv6 class slot stays empty with a pending choice and can be filled via `equipAbility` (engine harness) |

## 3. Full audit table

Classification before the fix: **hidden** (exists in engine, never shown) · **text-only** (described, no code) · **broken** (code contradicts the description) · **stale** (left over from v2/an older design) · **missing** (no description where one is needed).

### 3a. Data (`data/bg3/*.json`)

| Item | Before | What was done | Test proving it |
|---|---|---|---|
| Human starter ability name | Stale/duplicate: same name as the Human mechanic | Renamed to "Field Dressing Protocol" (the mechanic was later renamed "Healing Device" per Renato, 2026-12-05) | Final-review A-section; UI U5c/U5d |
| All 18 class passives + 9 race passives | Text-only: name/description only, no effect object | Effect objects added to all 27 passives | Engine harness 194/194 (passive handlers); coverage audit: all effect types present in engine |
| All race/class taglines | Incomplete/outdated (issue #5 pattern) | Rewritten as full summaries incl. mechanic + starter | UI U5a/U5c; MANUAL §3 cross-check |
| All 9 class starters | No cooldown (issue #6) | Cooldown 2 added (rit_wither_hex CD1, eng_shrapnel_grenade CD3) | Final-review A-section (all starters CD ≥ 1 or charges ≥ 1) |
| Deathless Hunger | Text-only exception (radiant/fire) | `preventedByDamageTypes: ["radiant","fire"]` in data + engine exception | Final-review B-section ×3 (rise / radiant stays dead / fire stays dead) |
| Rune of Aegis Retaliation | Duplicate of Thornmail (issue #10) | **SUPERSEDED — whole rune system removed 2026-12-05 (§11).** At the time the effect was changed to `retaliate_on_miss` (1d4 on melee miss) and verified by 4 trigger tests; the rune no longer exists. |
| Enemies | No `encounterRole` | `encounterRole` added (front/back/healer/archer) | Engine harness arena composition tests |
| Orckin passive/tagline | Broken: claimed "−50% Acid/Blight" — Blight is a tile surface, not a damage type; Acid later had zero damage sources | Resistance changed Acid → Poison per Renato 2026-12-05 (see §6(d)) | Final-review A-section (no "Blight" in Orckin resistance text) |
| Fleshweaver tree node "Living Fortress" (`tree_fleshweaver_carapace_4`) | Text-only/vacuous: `temp_shield_cap_doubled` — no shield cap exists anywhere in the engine | Effect REPLACED (not deleted) with implemented rule `first_hit_each_round_reduced_by_1`; description rewritten: "Your living carapace hardens: the first hit against you each round is reduced by 1." — then **moved in the 2026-12-05 redesign (§11)**: the Fleshweaver node is gone; the rule now lives on Warrior Bulwark "Iron Hide" (`tree_warrior_bulwark_2`), and the name "Living Fortress" is now Warrior Bulwark node 6 with a different rule (`on_enemy_melee_miss_free_move_1`). | Final-review B-section B7, re-pointed to the Warrior node (first hit each round −1, measured against the Warrior's innate DR 1: 5 → 3 first hit, 5 → 4 after, vs 4/4 without the node) |
| Sylvan Thorn-Archer passive | Text-only in practice: no enemy had `brushCoverAC`, so Eagle-Eye's `ignore_cover` could never fire | Passive given compound effect `{stat_modifiers, brushCoverAC: 2}` + description "+2 AC in bush/rubble" | Final-review B-section (Eagle-Eye: brush-cover AC 16 vs Scout, 14 vs Stalker) |
| 20 of 27 enemy abilities | Missing: empty descriptions | Short descriptions added, each derived strictly from the ability's own fields (dice, condition, range, cooldown, save) | Final-review A-section dice check (0 mismatches after fix); description sweep §4 |
| `en_shaman_curse` name | Broken: "Meteor-Blight Bolt (● Sunder & Slow)" — fields apply only Slowed, no Sundered | Renamed "Meteor-Blight Bolt (● Slow)" | Verified against fields (applyCondition slowed only) |
| `en_zealot_smite` name | Broken: "Purging Halberd Smite (● Radiant & Expose)" — no radiant damageType in fields; applies `illuminated`, not `exposed` | Renamed "Purging Halberd Smite (● Illuminate)" | Verified against fields (bonusDamageDice 1d6, onHitCondition illuminated 2) |
| 36 unreferenced tree rules + 10 unconsumed upgrade params (listed by data agent) | Text-only (suspected) | All implemented in the engine (see §3b) | Engine harness 194/194 at the time; coverage audit: 74 effect types, 74 tree rules, all 17 `ability_upgrade` params consumed. **Superseded by the 2026-12-05 redesign (§11):** trees rebuilt to 108 nodes (52 kept rules); 26 nodes and 20 rules dropped. |

### 3b. Engine (`src/core/bg3Combat.js`)

| Item | Before | What was done | Test proving it |
|---|---|---|---|
| All 9 race + 9 class + 6 enemy-faction mechanics | Hidden/text-only (various) | Implemented via effect handlers / dispatch | Engine harness 194/194 |
| All 27 passives | Text-only | Implemented via effect handlers | Engine harness 194/194 |
| All 24 runes | Mixed text-only | **SUPERSEDED — whole rune system removed 2026-12-05 (§11).** At the time all 24 were implemented (incl. `damage_redirect`, `reflect_first_spell`, `swap_and_counter_on_ally_down`, teleport rune — all previously "flags only") and verified by the engine harness 194/194 + description-vs-field check (24/24 match). |
| All 74 tree rules (incl. the 36 previously unreferenced) | Text-only | Implemented; 5 sampled by final review and read in code: `allies_adjacent_gain_plus1_ac`, `once_per_arena_refuse_death_at_1_hp`, `allies_within_2_gain_your_dr`, `on_enemy_melee_miss_free_move_1`, `second_turret_allowed` | Engine harness 194/194 at the time. **Superseded by the 2026-12-05 redesign (§11):** 108 nodes now carry 52 kept rules (36 ability unlocks, 20 ability upgrades, 52 new-rule effects); every node's effect has an engine handler (redesign harness 331/331). |
| All 17 `ability_upgrade` params | Unconsumed | Consumed in the engine | Coverage audit (`/tmp/coverage.js`) at the time. Redesign harness (§11) re-verifies every current upgrade param has a handler. |
| Deathless radiant/fire exception | Broken (rose regardless) | Implemented: rise blocked when the killing blow is radiant or fire | Final-review B-section ×3 |
| One-faction-per-arena | Broken (mixed by role) | Encounters built per faction; 128/128 arenas single-faction (levels 1–4, 6–9); boss arenas 5/10 stay scripted | Engine harness; final-review B-section |
| Reactions | Partial (auto-fired / no prompt) | Prompt Use/Save with charges; 1 use/round/hero + per-reaction cooldown | Engine harness; UI U6b (prompts seen in real play) |
| Issue #11 engine half | Missing | `pendingSlotChoices`; newly unlocked slot stays empty instead of auto-fill | Engine harness slots tests |
| `hexed` save penalty | Broken: Wither Hex promised "−1 to Saves" and the `hexed` tooltip said "−2", but only `hex_curse` (−2) was applied | `rollUnitSavingThrow` + hit-odds estimator now give −1 for `hexed`, −2 for `hex_curse`; `hexed` tooltip corrected to −1 | Final-review B-section (hexed −1 save test) |
| Ritualist Hex Lord node `maintain_2_hexes` | Text-only (rule existed, unhandled) | Implemented via concentration: a second `hexed` concentration merges (cap 2 targets; a third hex drops the oldest); non-hex concentrations still break the old one; breaking concentration clears all held hexes | Final-review B-section (1-hex vs 2-hex test) |
| Stalker Eagle-Eye `ignore_cover` | Text-only (rule existed, unhandled) | Implemented: `getEffectiveDefense(unit, state, attacker)` skips brush-cover AC (+2) when the attacker has `ignore_cover`; all 10 attack-resolution call sites pass the attacker | Final-review B-section (brush-cover AC 16 vs Scout / 14 vs Stalker) |
| `getCondition` crash | Broken: a unit without a `conditions` array crashed the game (found by the review driver calling `canUseAbility` with wrong arg order) | Hardened to `(unit?.conditions \|\| []).find(...)` | Final-review harness runs (no exceptions in any playthrough) |
| 6 bugs found by the engine agent's testing | Broken | Fixed: hexed vs hex_curse, formation dispatch, polarity pull path, save attacker param, Soul Siphon, Field Patch extraTargets | Engine harness 194/194 |
| `rit_wither_hex` | Broken: described as a hex but not concentration, so Hex Lord could not apply to it | `isConcentration: true`; renamed "Malediction Hex (▲ 🧠 +1d6 Damage & -1 Save)", description fixed ("+1d6 extra damage from any ally's hit", mentions Concentration and Hex Lord) | Final-review B-section (Hex Lord test uses it) |

### 3c. UI (`src/ui/app.js`)

| Item | Before | What was done | Test proving it |
|---|---|---|---|
| Mechanic visibility (issue #1) | Hidden | Mechanic cards on party screen ("Race Mechanic"/"Class Mechanic") + combat panel | UI U1a/U1c/U1c2/U1e |
| FOR/DES/CON/ESP display (issue #4) | Stale (attributes removed from the game) | Removed from all display; inspector showed Portuguese "CA" — fixed to "AC" | UI U4/U4b |
| Modifier breakdowns (issue #3) | Hidden | Breakdown tooltips on derived pills (Max HP / Attack Bonus, sources named) | UI U3a/U3b |
| Tooltips (issue #5) | Incomplete/outdated | Complete race/class tooltips (full passive text, correct starter names) | UI U5a–U5c |
| Reaction charges | Hidden | Charges shown in the reaction prompt modal | UI U6b; engine harness |
| Level-up reward modal (issue #11) | Missing | Section 2 Ability Loadout (was section 3 before the rune section was removed, §11) reusing `renderLoadoutHtml`, ★ NEW badges, empty-slot choice (`unfillUnchosenNewSlots`) | UI U11a–U11h, U11f2 |
| Stale v2 references | Stale | Default draft `deepdelver` → `warrior`; `buildFactionDrafts` no longer references `lin.racialClassId`; faction chip no longer references `racialClassId` | Grep: no `deepdelver` / `racialClassId` / "14 Classes" in `src/`, `index.html`, `MANUAL.md` |
| Portuguese UI strings | Stale (game must be all-English) | "Nenhuma dádiva ou condição ativa" → "No boons or conditions active"; "Ação Comum/Bônus/Livre" → "Common/Bonus/Free Action"; "Movimento Livre GW2 (Celeridade…)" → "Free Movement (Celerity grants +2 hexes!)" | Grep sweep (§4) |
| `src/core/bg3Combat.js` header + `VALID_CLASS_IDS` + `BG3_FEATS` | Stale v2 (14 classes, `deepdelver` feats) | Header "14 Classes (9 racial + 5 common)" → 9 classes; `VALID_CLASS_IDS` = exactly the 9 v3 classes; 2 `deepdelver` feats removed | Grep; engine harness 194/194 |
| `src/ui/icons.js` | Stale (`deepdelver`/`druid`/`paladin` icon keys, "(9 races x 14 classes)" comment) | Stale keys removed, comment fixed | Grep |

### 3d. Bundle (`data/data_bundle.js` — the offline/file:// fallback)

| Item | Before | What was done | Test proving it |
|---|---|---|---|
| Bundle stale after this turn's JSON changes | Stale: still had old Human starter name/tagline; deep-match failed on lineages/classes/enemies/runes | Regenerated from the CURRENT JSONs. No regeneration script survived, so the review wrote `tools/regen_bundle.js` (reads the current JSONs, writes the bundle with header counts) and regenerated. **Re-run `tools/regen_bundle.js` after any further data change.** | Node vm: bundle deep-matches all 5 current JSONs (final-review A7); bundle header counts 4 factions, 9 lineages, 9 classes, 33 items, 12 enemies (no runes key since the redesign, §11) |

## 4. Description sweep — implementations vs deletions

Every description/tooltip/manual line in data, `app.js` and `MANUAL.md` was swept against code. Ability cooldown/charge numbers in descriptions match their fields (checked programmatically); 5 sampled tree rules were read in the engine (see §3b). (The rune-description check is gone with the rune system, §11.)

**Implemented (were text-only, now work):** `hexed` −1 save penalty · `maintain_2_hexes` (Hex Lord) · `ignore_cover` (Eagle-Eye Sniper, with Sylvan Thorn-Archer `brushCoverAC` added so it can fire) · Living Fortress node effect (replaced, see below) · 20 enemy ability descriptions (were missing) · all 74 tree rules (now 52 kept rules / 108 nodes after the redesign, §11) · all 27 passives. (The "all 24 runes" item is gone with the rune system, §11.)

**Deleted / corrected (could not be made true):**
- Orckin "−50% Acid/Blight" → "−50% Poison" (Blight is a surface, not a damage type; Acid had zero damage sources in the game — Renato 2026-12-05, see §6(d)).
- `tree_fleshweaver_carapace_4` "Living Fortress" old text "maximum Temp Shield doubled" (`temp_shield_cap_doubled`, no shield cap exists) → replaced with the implemented rule "the first hit against you each round is reduced by 1" (replacement, not a bare deletion — flagged for Renato in the delivery report).
- `en_shaman_curse` name "Sunder & Slow" → "Slow" (no Sundered in its fields).
- `en_zealot_smite` name "Radiant & Expose" → "Illuminate" (no radiant damageType; applies `illuminated`, not `exposed`).
- Portuguese user-visible strings → English (11 strings: shove-collision log + obstacle labels, "Reação especial da criatura", "conjurou a zona de Concentração", "Invocação", "Reação Alquímica" ×2, fire-surface "FOGO" → "FIRE", prone stand-up log, "Nenhuma dádiva…", action names, movement tooltip). Remaining Portuguese exists only in code comments (`sfx.js`, `bg3Combat.js` header comments) — not displayed to the player.
- "CA" (Portuguese armor-class label) → "AC" in the combat inspector.
- MANUAL.md: Human starter (old mechanic-shared name) → "Field Dressing Protocol"; Aegis "(1d4 back on melee hit)" → "(1d4 back when an enemy misses you with a melee attack)" (moot since the redesign removed runes, §11); §3 race-passive table expanded to complete summaries (was omitting e.g. Dwarf +1 Damage / Prone immunity, Forged +1 DC / Cold resist, Ghoulkin leech numbers); §5 notes the loadout section in the level-up modal (now section 2); §10 notes arenas 1–4/6–9 are single-faction and boss arenas 5/10 are scripted mixed encounters; §7/§8/§12 rewritten for the redesign (15×13 maps, no runes, 2×6 archetype trees).

**All four former open questions are now decided (Renato 2026-12-05 — see §6):** choice mechanics now prompt the player instead of auto-picking (e); Twin Turrets grants a second Deploy charge (g); Healing Device fires before Abyssal Pact (f); the offhand defaults from `startingOffhand` (i). Earlier decisions: (a) Malediction Harvest own kill only; (b) Master Artificer bonus to the engineer; (c) Pack Hunt kept, Warg old passive deleted; (d) Orckin resistance Acid → Poison; (h) vacuous Warlord node deleted; Human mechanic renamed "Healing Device".

## 5. Playthrough results

> **Superseded by the 2026-12-05 loot-removal + balance pass (§12):** the full 10-arena run is now completed by the driver at both dice levels (final-review harness 40/40). The notes below are the pre-balance record, kept for the diagnosis history.

**Engine-level driver** (deterministic dice, party Human Warrior Aldric / Dwarf Battle Engineer Bruna / Elf Oracle Lyra; focus fire, range-aware movement with LoS scoring, heals at <75% HP, accepts reaction prompts):
- Arena 1: victory. Level-up: tree point + node purchase (no loot — runes removed, §11). Arena 2: victory. Lv6 class slot stays empty with a pending choice and can be filled via `equipAbility`. Scripted arenas 5 (Grand Marshal Varn) and 10 (Herald of the Fallen Star) build and play without exception/NaN.
- **Full 10-arena run NOT completed:** at 0.75 dice the driver is defeated at arena 3 (2/10); at 0.5 average dice it wins arenas 1–6 and is defeated at arena 7 (6/10) — up from arena 4 before the offhand-default fix (heroes now fight with their starting shields, +AC). Diagnosis from arena-3 debug: enemies' big damage dice under 0.75 rolls (e.g. Orckin Vanguard Shield Slam 15 dmg/hit vs heroes 27–35 HP), Blight-Caller heals +10, and the driver is naive (no loadout swaps, no positioning beyond range/LoS). No NaN HP and no exceptions anywhere in play. This is a driver/balance observation, not a crash — a human player with loadout swaps and positioning may go further; balance is untested by humans. (Verified 2026-12-05: the redesign did NOT change this baseline — the same harness run against the pre-redesign zip gives the identical arena 3 / arena 7 defeats, §11.)

**Real-UI playthrough** (node vm, real clicks only — skills-row clicks + canvas clicks, reaction Use/Save clicks):
- Arena 1 won, Lv2 reward modal (tree pick + loadout section), arena 2 won, Lv3 reward modal (★ NEW unlocks listed and equippable). Reaction prompts appeared and were answered in real play. About 70 seconds elapsed for both arenas. (Arena 2 was briefly lost by the old all-Save UI driver after the redesign shifted the random encounter stream — the driver now USES prompted reactions, like the engine driver, and wins; the encounter itself is winnable — the engine driver wins the same Elite Iron-Vanguard encounter at the same dice, 19/21 arena-2 wins overall. See §11.)
- Arenas 3–10 were NOT played through the UI; arenas 5/10 were only verified at engine level (bosses present and playable).

**Not run (pre-balance record):** no live browser playthrough (no browser in this review environment); no full 10-arena run in either driver. — Both limits still apply post-balance except the second: the engine driver now completes 10/10 (see §12); there is still no live browser playthrough.

## 6. Open questions for Renato (do NOT decide — engine recommendations verbatim where given)

(a) **Malediction Harvest kill attribution** — ✅ DECIDED by Renato 2026-12-05: **own kill only** ("Só quando o Ritualista mata"). Implemented: the legacy any-kill "Hex Harvest" heal (every Ritualist healed 4 + ESP on ANY Hexed death) was removed from `bg3Combat.js`, along with its unreachable Contagious Omen hex-jump (gated on v2 feat `cls4_ritualist_doomcaller`, granted by no v3 tree node); the reachable hex-jump is the Curse Spread tree rule, unchanged. Passive description/tagline/combat tooltip/MANUAL now say "when YOU slay a Hexed enemy". Test `~/workspace/malediction_harvest_test.js`: **8/8 PASS** (own Hexed kill +5 HP, full-HP +5 Shield, ally's Hexed kill heals 0, non-Hexed kill heals 0, no NaN, description/tagline wording, no legacy heal string left). The Soul Harvest tree node (+5 on slaying a Hexed enemy) is unchanged — it is a separate, own-kill-only source, so a Ritualist with that node who slays a Hexed enemy heals +5 (passive) + 5 (tree) = +10, and both descriptions say +5.
(b) **Master Artificer aura** — ✅ DECIDED by Renato 2026-12-05: **the ENGINEER** ("ele melhora o equipamento dele"). The engine already granted +1 AC / +1 Attack to the engineer near his own turret (`summonAuraBonusFor`, verified by the audit harness); the passive description and the class tagline were ambiguous ("while within 4 hexes of its creator" read as if the turret got the bonus) and now say explicitly "The Engineer gains +1 AC and +1 Attack while within 4 hexes of his own turret". Test `~/workspace/decisions_batch2_test.js`: **engineer near turret +1 AC / +1 Attack, far away 0, turret itself unchanged**.
(c) **Warg Pack Hunt wording** — ✅ DECIDED by Renato 2026-12-05: **keep Pack Hunt as the Natural Beasts faction mechanic; DELETE the Warg's old v2 passive** ("pode ser, essa é a ideia"). The v2 passive (advantage when another enemy is adjacent to the target) duplicated Pack Hunt's advantage exactly; the only genuinely new part of Pack Hunt is +1d4 after moving 4+ hexes. Removed: the flag and the passive from `briar_warg` in `enemies.json`, the flag-based advantage block and the dead +1d6 hit-path block (it checked for a mechanic id that exists nowhere in the data, so it never fired) from `bg3Combat.js`. The Pack Hunt advantage check is now by mechanic id (`hasMechanic(attacker, 'natural_beasts_pack_hunt')`) instead of the generic `on_attack` hook, so no other mechanic can gain it by accident. Test `~/workspace/decisions_batch2_test.js` §5: **Warg advantage only with a pack ally adjacent to the target, +1d4 after 4+ hexes for Warg and Spider, no trace of the old v2 passive anywhere in the project**.
(d) **Orckin resistance** — ✅ DECIDED by Renato 2026-12-05: **changed Acid → Poison** ("mude a resistencia/passiva pra algo que exista"). Acid had zero damage sources in the game; Poison exists (e.g. spider venom) and fits the Impure/blight theme. Changed in `lineages.json` (top-level `resistTypes`, passive effect `resistTypes`, tagline, passive description) and MANUAL.md. The Orckin MECHANIC Crater Adaptation is unchanged. Test `~/workspace/decisions_batch2_test.js`: **Orckin takes −50% poison damage**.
(e) **Choice-mechanic defaults auto-picked with no UI** — ✅ DECIDED by Renato 2026-12-05: **build the choice UI** ("mande criar a escolha"). All 8 choice mechanics now prompt the player instead of auto-picking: Engineer Modular Loadout and Warlord War Doctrine at arena start; Sparkbearer Magnetic Polarity, Beastkin Primal Metamorphosis and Forged Overclock at turn start; Ghoulkin Adaptive Feast on kill; Woodfolk Sylvan Swap on move; Oracle Foreseen Paths on a miss/failed save. Engine queues pending choices (`pushPendingChoice`/`getPendingChoices`/`resolveChoicePrompt`); the app drains them through a `#choice-modal` reusing the reaction-prompt flow; declining never consumes charges/uses. Test `~/workspace/choice_ui_test.js`: **52/52 PASS** (prompt appears with the right options, each option applies with the described numbers, declining leaves the mechanic unused, old auto-pick paths gone).
(f) **Human Healing Device vs Abyssal Pact drain order** — ✅ DECIDED by Renato 2026-12-05: **Healing Device first, Abyssal Pact after** ("primeiro o healing device, ai ele acaba e fica disponivel o abyssal pact neh?"). CONFIRMED as-is, no behavior change: on drop to 0 HP the `on_drop_to_zero` dispatch (Healing Device, once/arena) fires first and returns early if it rallies; the tree refuse-death rules (incl. Abyssal Pact, `once_per_arena_drain_revive`) are only reached if Healing Device did not fire. Descriptions clarified in `lineages.json` (Healing Device: "It fires before other refuse-death effects (such as Abyssal Pact)") and `classes.json` (Abyssal Pact: "It fires only if no other refuse-death effect (such as Healing Device) saved you from this drop"); the stale `'SECOND WIND!'` combat vfx text was fixed to `'HEALING DEVICE!'`. Test `~/workspace/final3_test.js` F1–F3: **PASS** (first drop → Healing Device rally at 6+Level, Abyssal Pact NOT consumed; second drop same arena → Abyssal Pact drains 2d8 and revives; without the node the second drop stays down).
(g) **Second turret charge gap** — ✅ DECIDED by Renato 2026-12-05, parent chose option (a): **the "Twin Turrets" tree node grants a second charge of Deploy Clockwork Turret**. Option (b) (turret shoots twice, renamed "Dual Barrel Turret") was rejected because it would collide with the existing "Autonomous Arsenal" node (turret acts twice per round) and would change the node's meaning; (a) implements the node exactly as written ("You may deploy and command a second Clockwork Turret"). Implemented in `instantiateHeroForArena`: when `second_turret_allowed` is held, `eng_deploy_turret` gets `chargesPerArena` 2 (the summon cap was already 2 with the node). Ability description updated ("1×/Battle • Max 1 Summon" + "(Twin Turrets node: 2×/Battle, Max 2 Summons.)"). Test `~/workspace/final3_test.js` T1–T4: **PASS** (with the node: 2 charges, two turrets coexist and act in one arena; without: 1 charge, second deploy refused).
(h) **Vacuous Warlord node** — ✅ DECIDED by Renato 2026-12-05: **DELETED** ("apaga o que nao faz nada"). The Warlord Warband node "Rally Mastery" was removed from `classes.json` — the Warlord tree then had 14 nodes (5/4/5) instead of 15 — and the now-dead frightened-cleanse handler was removed from `bg3Combat.js`. Nothing replaces it. Test `~/workspace/decisions_batch2_test.js`: **node id appears nowhere in data, code, MANUAL.md or VALIDATION.md**. Superseded in count only by the 2026-12-05 redesign (§11): all trees are now 2 branches × 6 = 12 nodes.
(i) **Offhand not defaulting from startingOffhand** — ✅ DECIDED by Renato 2026-12-05: **the offhand attack is ONLY for a second WEAPON** (dagger/sword); shields, totems, orbs give their AC/bonus only, no extra attack. Verified in code: the bonus-action offhand attack is added only when `offhand?.offhandWeaponDice` exists (`bg3Combat.js`, hero action build); `items.json` audit: only 3 items carry `offhandWeaponDice` (offhand dagger, engineer's hammer, hand-crossbow) — no shield/totem/orb does. FIXED the engine default gap: `computeHeroDerived` fell back to `startingWeapon`/`startingArmor` when equipment was missing but NOT to `startingOffhand`, so a hero without equipment fought with no offhand (and a versatile longsword two-handed, 1d10). Now the offhand defaults to `cls.startingOffhand` when it is `undefined`; an explicit `null` stays null (the player's deliberate "Free Hand (Versatile)" choice in the party screen is not overridden). All 5 UI creation paths already set `equipment.offhand = cls.startingOffhand`. Test `~/workspace/final3_test.js` O1–O8: **PASS** (warrior shield +2 AC, no offhand attack; free hand loses the +2 AC; scout dagger grants the bonus-action offhand attack; ritualist totem +1 Skill Save DC, no attack; oracle orb +1 AC, no attack; stalker has no offhand). Side effect, harness only: the audit engine harness heroes used to fight with no offhand (longsword 1d10 two-handed); with the fix they fight one-handed with their shield (1d8), so 6 expectations were corrected by −1 per longsword hit (Rend Mark 17→16, Commands 35→33 / 18→17, Death Sentence crit 2d10→2d8, Quarry 24→23 / 17→16) — the game behavior is the correct one, the old expectations were written against the bug.

Plus one review flag (not an engine question): the Warrior class ability "Second Wind (▲ Self-Heal & Brace)" vs the Human race mechanic — ✅ RESOLVED 2026-12-05: Renato renamed the Human mechanic to **"Healing Device"**, so the names no longer collide. The Warrior ability keeps its name.

**Harness maintenance (2026-12-05, not game changes):** the final-review UI harness (`~/workspace/final_review_ui_test.js`) had no handler for the new `#choice-modal`, so its driver stalled at the arena-start Engineer loadout prompt and arena 1 was never won (U6/U7/U11 failing) — the stub DOM's `querySelectorAll` also returned nothing, so the modal's buttons could never be clicked. Fixed the harness only: the stub now materialises `<button data-choice-option>` elements from `innerHTML` and `querySelectorAll('[data-choice-option]')` returns them; the driver answers an active choice modal with its first option in both the arena-1 and arena-2 loops (new test U6c: a choice prompt appeared and was answered through a real click). Three stale assertions in the same harness still used the Human mechanic's old name — updated to "Healing Device" (U1a, U5c, U1e). UI harness is now **28/28 PASS** (was 30/30 before the redesign removed the two rune-equip tests U11c/U11d; the arena-2 driver now USES prompted reactions instead of always saving them — the old all-Save driver lost a winnable arena-2 encounter after the redesign shifted the random encounter stream, see §11).

## 7. Known limitations / honest gaps (updated)

- **No live browser playthrough** — validation is node vm harnesses (engine + real UI clicks) + HTTP serving only. The engine driver now completes the full 10-arena run at both dice levels (see §12), but balance is still untested by humans.
- **Balance is tuned for the naive engine driver, not for humans** (see §12) — the driver uses only basic attacks + starter abilities, never tree-unlocked abilities, never focuses the healer first, and walks into cleaves. A human who uses the full kit will find the tuned game easier than the driver does, especially at average dice.
- **Undead waves at arenas 8–9 is the hardest non-boss fight at high dice** (see §12) — at 0.75 dice the naive driver loses it about half the time (Deathless revives + no recovery between waves); at average dice (0.5) it wins. A human with radiant/fire damage (which blocks Deathless revives) should do better than the driver there.
- **Choice-based mechanics now prompt the player** (choice UI built 2026-12-05, see §6(e)) — the 8 choice mechanics no longer auto-pick.
- **The vacuous Warlord Rally Mastery tree node is deleted** — Renato decided 2026-12-05 ("apaga o que nao faz nada"); all trees now have 12 nodes (2 branches × 6, redesign 2026-12-05, §11). See §6(h).
- **Campaign mode** is explicitly out of scope for v3 (comes later, after the game is polished).
- The Rogue Ore Automaton enemy from v2 was dropped (its niche is covered by the Sparkbearer class); the Pale Revenant (Undead) is new and reuses existing spectre art.
- Portuguese remains only in code comments (`sfx.js`, `bg3Combat.js` headers) — invisible to players.
- **Runes are removed** (2026-12-05, §11) — progression is tree-only until the loot redesign brainstorm.
- **The v2 equipment-loot system is removed** (2026-12-05, §12) — no loot rolls, no mid-run equipment swaps; `items.json` is the starting-equipment catalog only. Progression is talent-tree + ability loadout only until the loot redesign brainstorm.

## 8. History (v3 delivery pass, kept for reference)

> Historical record as written at the time — rune references below describe the game as it was then and are **superseded by the 2026-12-05 removal (§11)**, not silently deleted.

- **Engine smoke test — 40/40 passed** (`/tmp/smoke_v3.js`, node vm, real v3 data): Lv1 slots 2 class + 1 race auto-equipped; Lv4 unlocks race slot 2; Lv6 unlocks class slot 3; equip full → `needsReplace`; swap works. Tree: 1 point per level-up, purchase validates level gate + branch order, re-purchase rejected. Runes: roll 3 → equip 2 → 3rd forces replace. Reactions: 8 prompts offered and resolved (Save) during arena play; 1 reaction charge per round. Arena 1 → round 2 in 28 steps; all HP finite; Shove costs an Action; new conditions (`marked`, `overloaded`, `adapted`) present.
- **Integration test — 9/9 passed** (`/tmp/v3_integration.js`): tree purchase unlocks Iron Challenge, enters the pool, can be equipped. `healUnit(NaN)` does not poison HP (v2 NaN guards still present). 3rd rune rejected with `needsReplace`; 6 enemy factions present; all enemies have a faction mechanic + ≥2 abilities; mini-boss arena 5 / boss arena 10 present.
- **Integration fixes applied by the coordinator (delivery pass):** restored the 18 tree-only abilities from v2 definitions into classes.json as tree-only unlocks; wired runes.json icons to the new `rune_*.png` files.
- **Addendum — launch fix, 2026-12-05:** file:// fallback was the stale v2 bundle — regenerated from v3 JSONs; class picker ignored factions — fixed to offer 3 standard + 2 faction classes; stale v2 text ("14 Classes", "Racial + 5 Common") fixed. Zip rebuilt (390 files).
- **Addendum — audit+fix + final review, 2026-12-05:** this document's §§1–7. The "flags only (no gameplay effect)" and "stale bundle" limitations from the delivery pass are resolved (all rules/runes/passives implemented; bundle regenerated — see §§3b/3d). What remains open is §6 + §7.

## 9. Music — licensed MP3 tracks (2026-12-05)

Renato asked for real music in the dark-fantasy / arena / brutality style,
preferably 80s aesthetic, to replace the two synthesized WebAudio loops
(menu A-minor 76 BPM, combat D-minor 132 BPM — whose choice of key/tempo
was undocumented). All music is by **Kevin MacLeod (incompetech.com)**,
**CC BY 4.0** (https://creativecommons.org/licenses/by/4.0/), attribution in
`MUSIC.md` and `MANUAL.md` §11.

| File | Track | Plays | Size / length |
|---|---|---|---|
| `assets/audio/menu_darkness_is_coming.mp3` | Darkness is Coming | Menu (loop) | 4.4 MB / 2:51 |
| `assets/audio/combat_volatile_reaction.mp3` | Volatile Reaction (7/4, blasting brass, pounding percussion — "suitable for fights, evil") | Combat (loop) | 4.0 MB / 2:45 |
| `assets/audio/stinger_victory.mp3` | Strength of the Titans, opening 20 s excerpt, faded out | Victory (one-shot) | 0.9 MB / 20 s |
| `assets/audio/stinger_defeat.mp3` | Hero Down, opening 20 s excerpt, faded out | Defeat (one-shot) | 0.5 MB / 20 s |

All MP3s 192 kbps, 44.1 kHz stereo, verified with ffprobe (valid headers,
durations as listed). Downloaded from incompetech.com direct MP3 URLs;
no copyrighted commercial music was used.

Integration (`src/audio/sfx.js`): `startMenuMusic`/`startCombatMusic` now
play the licensed MP3s through HTMLAudio (looped, relative paths — works
on http:// and file://); the 🎵 Music mute toggle still works; if a file
fails to load the game falls back to the old synthesized loop, and if a
browser blocks autoplay before the first click/keypress the track resumes
on the next user gesture. Victory fanfare uses the stinger file with the
synthesized fanfare as fallback; defeat now stops combat music and plays
the defeat stinger (`src/ui/app.js`, run-defeat path). SFX are unchanged
(synthesized Foley).

Verification: `node --check` passes on every `.js`; music smoke test
`/tmp/music_smoke_test.js` **20/20 PASS** (file playback, loop, track
switch, stop, mute, missing-file fallback, no-Audio fallback, stingers);
HTTP serve 200 on all 4 MP3s + index + sfx.js + app.js; final-review UI
harness **28/28 PASS** (game boots and plays arena 1–2 through the real
UI with the new music code). No live browser playthrough — the MP3s were
verified by ffprobe + vm, not by listening in a browser.

## 10. Magnetized Slam rework (2026-12-05, test issue #12)

**Problem (found by Renato while testing):** the Forged Lv4 race skill "Magnetized Slam (● Pull 1)" — Action, range 1, CD 2, 2d6 arcane, pull 1 — could never pull. At range 1 the target is already adjacent, and the hex it would be pulled into is the caster's own occupied hex, so `pullTargetToward` moved 0 hexes every time; only the damage worked. Every other pull ability in the game is range 4–5, pull 2.

**Renato's decision:** rework as **melee, push and knock down** — keep range 1, Action, CD 2, 2d6 arcane; replace the pull with push 1 hex away + Prone on a failed Fortitude save.

**Change (data only, engine pattern already existed — same as Orckin Crater Charge):**
- Old: `"Magnetized Slam (● Pull 1)"` — `pullTarget: 1`, `vfxStyle: "arcane_bolt"`, "…strike for 2d6 arcane damage and drag the enemy 1 hex toward you!"
- New: `"Magnetized Slam (● Knockback & Prone)"` — `pushTarget: 1`, `saveStat: "fortitude"`, `onFailCondition: { id: "prone", duration: 1 }`, `vfxStyle: "smash"` (same style as the other knockback abilities), "…strike for 2d6 arcane damage, hurling the enemy 1 hex back and knocking it Prone on a failed Fortitude save!"
- `data_bundle.js` regenerated (contains the reworked ability; no "Pull 1" text remains for it anywhere in data/code/MANUAL.md/VALIDATION.md). Two stale code comments updated (`pushTarget`/`pullTarget` lists in `bg3Combat.js`). MANUAL.md needed no change (it lists the ability by name only, "Magnetized Slam").

**Tests — `~/workspace/magnetized_slam_test.js`: 15/15 PASS**
- D0–D2 (data/bundle): no `pullTarget`, `pushTarget` 1, fort save, prone 1 turn, range 1, 2d6 arcane, Action, CD 2, Lv 4; name/description match; bundle contains the reworked ability, no old pull version.
- T1: open ground, save passes → 2d6 damage lands, target pushed exactly 1 hex away, NOT prone.
- T2: save fails → damage lands, pushed 1 hex, target Prone for 1 turn.
- T3: push blocked by an occupied hex behind the target → no crash, damage lands, target does not move (collision damage applies, as with all pushes).
- T4: Dwarf Stoneform target → damage lands, push ignored (first forced movement of the round), Stoneform round flag consumed.
- Regression: audit engine harness **194/194 PASS** (no harness expectation assumed the old pull behavior); `node --check` passes on every `.js`; `JSON.parse` passes on all 6 JSONs. No live browser playthrough.

## 11. Redesign 2026-12-05 — smaller maps, no runes, archetype trees

Renato's decisions (2026-12-05): cut the maps ~30% and make them more arena-shaped; remove the rune system entirely (loot redesign is a separate, later brainstorm); rebuild the talent trees as 2 branches × 6 nodes, each branch a different archetype. Work done only on the v3 project; v2 and the set-aside private-IP copies untouched. Backup of the pre-redesign project: `~/workspace/redesign-backup-2026-12-05/`.

### 11a. Maps — 15×13 (195 hexes)

Chosen dimensions: **15 columns × 13 rows** (`halfCols` 7, `halfRows` 6 — was 23×13, `halfCols` 11). Regular layouts: 299 → 195 hexes (**−34.8%**); boss layouts: 325 → 195 (**−40.0%**). Aspect ratio 1.77 → **1.15** (noticeably more square/arena-like). All 9 layouts rescaled (column coords × 7/oldHalfCols, rounded, clamped to ±7; rows unchanged; spawn collisions nudged along the row; feature positions deduped, cross-type dupes dropped, spawn hexes skipped). Each layout keeps its theme and tactical idea (forest ambush, hills climb, cave, etc.). `tacticalTag` text updated ("23×13"/"25×13" → "15×13") in every layout. Board renderer and `spawnEdgeReinforcements` are generic (read `board.halfCols`/`halfRows`) and needed no changes.

Verification: `/tmp/map_test.js` — **28/28 PASS** (all 9 layouts build at 15×13/195 tiles, all spawns on real unblocked tiles, every enemy reachable from heroes by BFS). Full arena simulations on the new layouts: engine driver wins arenas 1 and 2 (final-review C2/C4); UI driver wins arenas 1 and 2 through real clicks (§11d).

### 11b. Runes — removed entirely

The whole system is gone, with nothing replacing it yet (loot redesign is a later brainstorm — do not invent one):
- Data: `data/bg3/runes.json` deleted; all 24 `assets/icons/rune_*.png` deleted; `tools/regen_bundle.js` no longer reads runes; bundle has no `runes` key.
- Engine (`src/core/bg3Combat.js`): `RUNE_CATALOG`, `getRunePool`/`getRuneById`/`normalizeRuneIds`/`getHeroRunes`/`runeHasEffect`/`getRuneEffect`/`RUNE_ALIASES`, `rollRuneChoices`/`rollRuneChoicesForHero`/`equipRune`/`removeRune`/`applyRuneKillHooks`, `useBlinkStep`, all rune hooks (thorns, retaliate_on_miss, reflect_first_spell, damage_redirect, revive_once_per_arena, condition_immunity_first, reroll_save_once_per_arena, ignore_armor, reduce_first_hit_per_round, heal_on_kill/move_after_kill/death_zone, lifesteal, push_on_hit, mark_detonate, apply_poison_on_hit, crit_bleed, basic_attack_cleave, burst_attack_once_per_arena, crit_bonus, heal_grants_shield, ac_on_move, no_opportunity_after_damage, teleport_once_per_arena, extra_reaction_charge), rune-derived stats in `computeHeroDerived`, `runes`/`runeEffects`/`burstAttackReady` unit fields. `getMaxReactionCharges` now returns 1 always. Zero "rune" strings remain in `bg3Combat.js`. (The v2 equipment-loot functions `rollLootChoices`/`rollLootChoicesForHero` were left in place at the time — exported but unused by the UI — and were removed later, 2026-12-05, see §12.)
- UI (`src/ui/app.js`): runes.json fetch, the whole "2. Rune Reward" section of the level-up reward modal, rune click handlers, `lootChoicesByHero`/`runeReplacePending` state, "Runes carried" loadout line, tooltip rune texts, level-up intro rune line. The modal is now **talent-tree point + Ability Loadout (section 2) only**. Progression is tree-only. (The remaining v2 equipment-loot UI was removed later, 2026-12-05 — see §12.)
- Docs: Mercenaries faction description reworded (no loot-is-runes line); `assets/ART_README.md` rune-icon section replaced with a removal note; `styles.css` comment updated; MANUAL §7 rewritten (§11e); this document's current-state references updated, historical ones marked superseded.

Verification: no "rune" string in any user-visible UI text; no dead references (no code path reads a rune file/field); game boots, level-up flow works end-to-end (UI harness 28/28). Redesign harness `~/workspace/redesign_test.js` runes section: file/icons/engine/app strings/exports/unit fields/bundle key all gone, `grantLevelUp` grants exactly 1 tree point.

### 11c. Talent trees — 2 branches × 6 nodes, archetype-based

Every class now has **2 branches × 6 nodes = 12 nodes** (108 total: 36 `ability_unlock`, 20 `ability_upgrade`, 52 `new_rule`), levels 2–7 in branch order, 1 point per level-up (9 points, Lv2–10 — go deep in one archetype (6) and dip into the other (3), or split). Every node reuses an existing implemented effect — no text-only nodes (Renato's audit rule). Each branch is a distinct **archetype**, not defense vs offense.

| Class | Branch 1 (archetype) | Nodes | Branch 2 (archetype) | Nodes |
|---|---|---|---|---|
| Warrior | **Juggernaut** — unstoppable force | War Cry, Heavy Blows, Cleave Mastery, Shatterplate, Extra Attack, Champion's Might | **Bulwark** — hold the line | Shield Wall Training, Iron Hide, Fortress Stance, Unbreakable, Bastion Aura, Living Fortress |
| Scout | **Shadowblade** — unseen, untouchable | Smoke Vanish, Ghost Step, Phantom Strike, Unseen, Perfect Ambush, Executioner | **Blade-Dancer** — twin steel | Blinding Cut, Blade-Dancer's Poise, Gap Finder, Twin Fang, Cross-Fang Mastery, Flurry Mastery |
| Ritualist | **Hexmaster** — curses that spread | Hex Mastery, Nightmare Spike, Curse Spread, Doom Mastery, Hex Lord, Undying Hex | **Soul Reaper** — every death feeds you | Blood Pact, Siphon Thread, Soul Harvest, Shadow Hound, Life Leech, Abyssal Pact |
| Battle Engineer | **Demolitions** — bigger booms | Molotov Kit, Concussion Mortar, Shrapnel Mastery, Culverin Barrage, Overclock Gears, Big Guns | **Siegecraft** — the turret is the third arm | Deploy Turret, Field Patch, Turret Mastery, Mass Triage, Twin Turrets, Autonomous Arsenal |
| Sparkbearer | **Magnetist** — iron obeys | Lodestone Mastery, Magnetic Reposition, Alloy Mastery, Magnetic Storm, Iron Grip, Magnetar | **Gravitic** — weight is a weapon | Gravitic Press, Crush Mastery, Singularity, Conduit Aura, Event Horizon, Collapse Mastery |
| Warlord | **Warmaster** — orders are weapons | Press the Advance, Command Mastery, Iron Chieftain, Conquest Banner, Total War, Warmaster | **Executioner** — fear is a tactic | Dread Glare, Merciless Cleave, Morale Surge, Executioner, Decree Mastery, Death Sentence |
| Fleshweaver | **Mutant** — grow what the fight demands | Tendril Hook, Adrenal Surge, Spiked Carapace, Hyper-Adaptation, Apex Form, Perfect Organism | **Devourer** — eat the fallen | Vitae Graft, Gorge, Blood Frenzy, Soul Devourer, Undying Flesh, Apex Mastery |
| Oracle | **Fatemaster** — destiny is a tool | Threads of Clarity, Fate Mastery, Doom Mastery, Grand Prophecy, Time Lord, Weaver of Destiny | **Starlight** — the stars answer | Astral Raven, Starfall Spear, Astral Lance Mastery, Convergence Mastery, Mark Mastery, Supernova |
| Stalker | **Venom** — botanical death | Caltrop Pods, Toxic Mastery, Deadeye, Hemlock Mastery, Master Toxicologist, Plague Arrow | **Hunter** — one quarry, no escape | Canopy Step, Ghost, Quarry Mark, Twin Fangs, Quarry Mastery, Perfect Hunt |

**Dropped nodes (26):** Warrior Rallying Presence, Commanding Aura, Action Surge Mastery; Scout Dirty Tricks, Slippery, Master of the Field; Ritualist Ward Mastery, Bone Armor, Grave Chill Mastery; Engineer Combat Medic, Rivet Armor, Miracle Patch; Sparkbearer Harmonic Mend, Resonant Shield, Voice of the Deep; Warlord Unbreakable Morale, Legion; Fleshweaver Ossified Armor, Thornmail, Living Fortress; Oracle Chrono Mastery, Temporal Mend, Renewal Mastery; Stalker Shadow Strike, Vanish Mastery, Ghost of the Grove. (The Stalker feat `cls_stalker_ghost` "Ghost of the Grove" — stealth at start — is a different thing and stays.)

**Dropped rules (20, now zero references in `src/`):** `second_wind_heals_nearby_allies_2`, `enemies_within_2_disadvantage_vs_allies`, `bleeding_enemies_disadvantage_vs_your_saves`, `on_enemy_miss_free_move_2`, `bonus_action_dash_once_per_turn`, `reaction_grants_plus2_ac_to_adjacent_ally`, `plus1_ac_per_hexed_enemy_max_3`, `heals_cleanse_one_condition`, `healed_allies_gain_plus4_shield`, `once_per_arena_revive_ally_full_hp`, `shield_or_heal_self_plus4_shield`, `heals_and_shields_splash_within_3`, `aura_allies_immune_frightened`, `tactician_aura_6_hexes`, `plus1_ac_while_shielded`, `melee_attackers_take_1d6`, `heals_grant_plus2_movement`, `hidden_attacks_ignore_2_ac`, `kill_grants_hidden_and_free_move_2`, `once_per_arena_untargetable_until_next_turn`. Engine cleanup removed their handlers/flags (`_splashActive`, `_miraclePatchUsed`, `_frightenedImmune`, `_reactionAllyACPending`, `_bonusDashUsedThisTurn`, `_untargetable` all gone).

**Upgrades with no replacement node (tests removed, not fudged):** Time Shackle extraTargets (Oracle), Bone Chill weaken `extraEffect` (Ritualist — no `extraEffect` node remains in any tree), Oracle Decree of Renewal haste (Oracle has no haste node now; the Warlord's Decree Mastery haste via `warlord_total_assault` remains). **Moved:** `first_hit_each_round_reduced_by_1` moved from the old Fleshweaver "Living Fortress" node to Warrior Bulwark "Iron Hide" (`tree_warrior_bulwark_2`); final-review B7 re-pointed to it. **Renamed in text only:** engineer turret nodes "Clockwork Turret" → "Repeating Turret" (old branch name had leaked into descriptions).

### 11d. Harness updates and results (this redesign)

All harnesses in `~/workspace/` were updated for the redesign (rune loads/tests removed; dropped-rule tests removed; upgrade tests re-pointed to the new node ids — see below) and re-run against the rebuilt project:

| Harness | Result | Notes |
|---|---|---|
| Redesign harness (`redesign_test.js`) | **331 PASS, 0 FAIL** | Maps, runes-gone, trees (all 108 nodes) |
| Engine harness (`audit_engine_test.js`) | **145 PASS, 0 FAIL** | Was 194: rune section (~30 tests) + dropped-rule tests removed; 12 upgrade-param tests re-pointed to new node ids (e.g. extraStrikes `tree_scout_blades_3` → `tree_scout_blade_dancer_5`, chainTarget now on `oracle_astral_lance`, Field Patch extraTargets → `tree_battle_engineer_siegecraft_4`, Warlord haste → `tree_warlord_executioner_5`, war_taunt_challenge unlock → `tree_warrior_juggernaut_1`); Time Shackle/Bone Chill/Oracle-haste tests removed (no replacement node); the frightened-cleanse test now documents the deleted node and asserts the base heal strips Frightened |
| Final review (`final_review_test.js`) | **38 PASS, 2 FAIL** | A5/B4 rune tests + C3/C7 rune steps removed; B7 re-pointed to Warrior Iron Hide (measured against the Warrior's innate Veteran Conditioning DR 1: 5 → 3 first hit, 5 → 4 after, vs 4/4 without the node). The 2 failures are C7/C7b only — **unchanged baseline**: verified by running the same harness against the pre-redesign zip (`~/workspace/redesign-backup-2026-12-05/cronicas-v3-pre-redesign.zip`) — identical results there (arena 3 defeat at 0.75 dice, arena 7 at 0.5 dice). The redesign did not make the driver run worse |
| Final review UI (`final_review_ui_test.js`) | **28 PASS, 0 FAIL** | U11c/U11d rune-equip tests removed; U11a/U11b/U11h updated to section 2 loadout, no rune section. The arena-2 driver now USES prompted reactions instead of always saving them: the old all-Save driver lost a winnable arena-2 encounter (Elite Orckin Iron-Vanguard 41 HP + Vanguard + Blight-Caller) after the redesign shifted the random encounter stream — the encounter itself is winnable (competent engine driver wins it at the same 0.75 dice in 4 rounds; 19/21 arena-2 wins across random encounters with the UI party). U11g/U11h/U11f2 failed only as downstream of that defeat (stale Lv2 modal HTML) and pass with the fixed driver |
| Choice UI (`choice_ui_test.js`) | **52 PASS, 0 FAIL** | No changes needed |
| Final-3 decisions (`final3_test.js`) | **18 PASS, 0 FAIL** | Node ids updated: Abyssal Pact `tree_ritualist_soul_drain_5` → `tree_ritualist_soul_reaper_6`; Twin Turrets `tree_battle_engineer_clockwork_4` → `tree_battle_engineer_siegecraft_5` |
| Decisions batch 2 (`decisions_batch2_test.js`) | **24 PASS, 0 FAIL** | (3a) updated to the new tree count (12 nodes, 6/6); (4a) passes once this document no longer contains the old Human mechanic name |
| Malediction Harvest (`malediction_harvest_test.js`) | **8 PASS, 0 FAIL** | No changes needed |
| Magnetized Slam (`magnetized_slam_test.js`) | **15 PASS, 0 FAIL** | No changes needed |

`node --check` passes on every `.js`; `JSON.parse` passes on every `.json`; `data_bundle.js` regenerated via `tools/regen_bundle.js` and vm-verified to deep-match all 5 JSONs. **No live browser playthrough** (same honest limit as before); balance untested by humans.

### 11e. What was cut or changed from the old design (summary)

- Maps: 23×13 (299 hexes) → 15×13 (195 hexes); boss layouts 25×13 (325) → 15×13. Less room to kite; spawns are closer.
- Runes: entire system removed (24 runes, handlers, UI, icons, docs). Progression is tree-only. No replacement loot yet — that is a later brainstorm.
- Trees: 3 branches × 5 nodes (15/class, Warlord 14) → 2 branches × 6 nodes (12/class), archetype-based. 26 nodes and 20 rules dropped (listed above); 3 upgrade effects have no node anymore (Time Shackle extraTargets, Bone Chill weaken, Oracle haste). Node ids all changed to branch-based ids — any external reference to old ids (`tree_*_warband_*`, `tree_*_clockwork_*`, `tree_*_blades_*`, etc.) is stale.
- Power note: heroes lose the rune effects they used to pick up between arenas, so the party is somewhat weaker than before the redesign at the same level — the engine-driver full-run baseline did not move (arena 3 @0.75 / arena 7 @0.5, same as pre-redesign), but a human player will feel the missing loot until the loot redesign lands. **Superseded by the 2026-12-05 loot-removal + balance pass (§12): the remaining v2 equipment-loot system was removed, and combat was rebalanced so the driver now completes 10/10 at both dice levels.**

## 12. Loot removal + combat rebalance (2026-12-05)

Renato: take the loot system out for now (until he thinks of something different), and balance combat now that there is no item. Work done only on the v3 project; v2 and the set-aside private-IP copies untouched.

### 12a. Loot system — removed entirely

Verified before deleting: no code rendered a `[data-equip-item]` button anywhere (party screen uses `data-action="hero-weapon"` / `"hero-offhand"` selects for starting gear; the reward modal shows only Talent Tree + Ability Loadout). The three `[data-equip-item]` handlers were dead code behind a tooltip/comparison pair that only the loot UI used.

Removed:
- Engine (`src/core/bg3Combat.js`): `rollLootChoices` / `rollLootChoicesForHero` (were ~lines 7159–7193) and `compareEquipmentForHero` (~lines 7195–7333), plus their three exports. `rollLootChoices` rolled 3 tiered equipment choices per hero from `items.json`; `compareEquipmentForHero` built the loot-pick tooltip diff.
- UI (`src/ui/app.js`): `rewardState.equippedLootByHero` + `backupEquips` fields (~line 2191), `showEquipTooltip` (~lines 2442–2486), the `[data-equip-item]` branches of the `mouseover` / `mousemove` tooltip handlers (~lines 2573, 2586), and the `[data-equip-item]` block of the reward-modal click handler (~lines 2873–2890, which reset a hero's equipment to `backupEquips` and applied the picked loot item).
- Styles/HTML: `.loot-grid` / `.loot-item-card` / `.loot-item-card.picked` rules removed from `styles.css` (the shared rules survive as `.levelup-grid` / `.lvl-hero-card`); the "MODAL DE LEVEL UP & LOOT" comments in `styles.css` and `index.html` reworded. The `#equip-compare-tooltip` element stays — it is the shared floating tooltip, still used by `[data-tip-title]` tooltips (`showGenericTooltip`).
- Docs: MANUAL §7 now records that the equipment-loot leftovers were removed 2026-12-05 and that `items.json` is the starting-equipment catalog.

Kept deliberately (starting-equipment resolution, not loot): `data/bg3/items.json` (33 items, all `starter: true` — classes/lineages reference `startingWeapon`/`startingArmor`/`startingOffhand` from it, `computeHeroDerived` falls back to those), and the engine equipment primitives `getItemById` / `canHeroUseItem` / `resolveEquipmentWithHandRules` (hand rules for 2H vs offhand; still exported, currently unused by the UI after the loot removal — they are the canonical equipment helpers for the party-screen weapon/offhand selects and any future equipment work, and contain no loot logic: no rolling, no tiers, no choices).

Verification: `grep -ri "loot" src/ data/ index.html styles.css` returns nothing; the only "loot" strings left in the project are historical notes in `MANUAL.md`, this document, and `assets/ART_README.md`. `node --check` passes on every `.js`; all harnesses still pass (see §12d).

### 12b. Balance target

A reasonable party must be able to complete the 10-arena run. The engine-driver harness (final-review C7/C7b — a deliberately naive driver: basic attacks + starter abilities only, no tree-unlocked abilities, no healer focus, no positioning beyond range/LoS, reactions accepted when prompted) must reach arena 10 at standard dice, and arenas 1–9 must be won reliably, not by luck. Early arenas stay easy-ish; boss arenas 5 (mini-boss) and 10 (final boss) stay the hardest but fair. Numbers only: enemy HP/damage/AC, encounter sizes, hero HP/damage. No mechanics, abilities, tree nodes, reactions, or identity changed. No new systems invented.

Dice levels used: 0.5 = average dice (d20 11, damage dice at mean), 0.75 = high dice (d20 16, damage dice near max — the final-review harness's default), 1.0 = max dice (every die maxed/crit — extreme stress, not a tuning target). The probe (`~/workspace/balance_probe.js`, fresh party at arena level, encounter seed varied, combat dice fixed) measures per-arena win rates over 8 seeds plus full-run distributions; the diagnostic (`/tmp/fullrun_diag.js`) logs per-arena objective/faction outcomes of full runs.

### 12c. Tuning log

Baseline (pre-balance, measured 2026-12-05): final review 38/40 (C7 dies arena 3 @0.75, C7b dies arena 7 @0.5). Probe per-arena (8 seeds): @0.5 — A1–A2 8/8, A3–A4 7/8, A5 8/8 (33 rounds, 1 hero left), A6–A9 6/8, A10 0/8; @0.75 — A1–A2 6/8, A3 2/8, A4–A5 0/8, A6–A9 2–3/8, A10 0/8. Full runs: @0.5 0/8 reach 10 (best reach 9), @0.75 0/8 (best reach 4). Diagnosis: hero damage is flat all game (1d8+3) while enemy HP scales +4–7/level; at high dice enemies hit almost always and deal ~10–15/hit vs ~27–35 HP heroes, so the party loses the damage race in 2–3 rounds; arena 5/10 spawn HP (215/410) is unkillable at hero damage output.

- **Round 1** — Enemy `hpPerLevel` down (5→3, 6→4, 7→4, 4→3, Varn 8→5, Herald 9→6), `powerBonus` −1 all, `attackBonus` −1 all, base HP trims (Brute 34→30, Orckin 26→24, Zealot 27→24, Varn 56→50, Herald 115→100), damage dice down (Brute 2d6→1d10, Orckin/Zealot 1d10→1d8, Herald 2d8→2d6, Herald star lance/starfall 3d8→2d8), Shaman heal 2d6→1d6 (descriptions updated to match). Hero `baseHp` +2, `hpPerLevel` +1 (all classes). Encounters: healer joins Lv≥4 (was ≥3); waves 3→2 enemies per wave; survive reinforcements 3→2. Result: C7 dies arena 5 (was 3), C7b dies arena 7 (deeper, 113 steps). Probe @0.5: A1–A5 8/8, A6–A8 7/8, A9 8/8, A10 0/8; full runs 7/8 reach 9. Probe @0.75: A1–A2 8/8, A3 7/8, A4 5/8, A5 0/8, A6–A9 2–3/8, A10 0/8; full runs best reach 4. Harness fallout: Parry tests (audit + final-review B11b) failed — the warg's attack (16+3=19) no longer beats the warrior's effective AC 20 at 0.75 dice, so the "without Parry it hits" premise broke. Fixed in the harnesses only: the Parry block now rolls 0.9 (d20 19: 19+3=22 hits AC 20, Parry +4 → 24 still blocks it), restoring the test's intent.
- **Round 2** — Enemy basic damage dice down one step (1d8→1d6 for warg/spider/fusilier/sylvan/shaman/revenant/orckin/zealot, Brute 1d10→1d8, Herald 2d6→1d10), Herald `powerBonus` 4→3, hero `hpPerLevel` +1 again. Result: C7 dies arena 5, C7b dies arena 10 (was 7). Probe @0.5: A1–A6 8/8, A7–A9 7/8, A10 0/8; full runs 7/8 reach 9. Probe @0.75: A1–A4 8/8, A5 0/8, A6–A7 4/8, A8 5/8, A9 7/8, A10 0/8; full runs best reach 4.
- **Round 3** — Boss arenas: arena-5 Brute no longer Elite (loses the Lv≥5 elite extra attack), arena-10 adds (warg/shaman/zealot) no longer Elite, Herald `powerBonus` 3→2. Result: C7 dies arena 5 (36 steps, barely moved — Varn himself was the wall, not the adds).
- **Round 4** — Varn: basic 2d6→1d8, `powerBonus` 3→2, base HP 50→46, Judgment Cleave bonus +1d8→+1d4, pistol 2d6→1d8 (descriptions updated); Herald sweep cleave +1d8→+1d4. Diagnosis from the arena-5 trace: Varn dealt ~13 (basic) + ~20 (cleave) + extra attack + pistol + Decree free attacks ≈ 55–60/round and one-shot the engineer (61 HP → 11 in round 1). Result: C7 dies arena 7 (was 5), C7b dies arena 10. Probe @0.5: A1–A6 8/8, A7–A9 7/8, A10 0/8 (39 rounds — a grind the party loses); full runs 7/8 reach 9. Probe @0.75: A1–A5 8/8, A6–A7 4/8, A8 5/8, A9 7/8, A10 0/8; full runs reach 5–7.
- **Round 5** — Orckin + Brute `damageReduction` 1→0 (heroes' hits went 9→10 vs them); extra front joins Lv≥8 (was ≥6). Result: C7 dies arena 9 (was 7), C7b dies arena 10. Probe @0.5: A1–A7 8/8, A8 6/8, A9 7/8, A10 0/8; full runs 7/8 reach 9. Probe @0.75: A1–A7 8/8, A8 5/8, A9 7/8, A10 0/8; full runs reach 5–9.
- **Round 6** — Hero `basePower` 3→4 (all classes, +1 damage per weapon hit); enemy `powerBonus` −1 again (floor 1); Herald base HP 100→88, `hpPerLevel` 6→5. Result: **C7 (0.75) 10/10, C7b (0.5) dies arena 10** (110 steps). Audit harness fallout (intentional +1 per weapon hit): 5 expectations updated and documented in `~/workspace/audit_engine_test.js` — Commands 33→35 (dwarf 18 + human 17), Commands-without-node 17→18, Quarry 23→24 / 16→17 (mod 4→5), Canopy Ambush spec.mod assertion re-pointed from `des + 2` to `weaponFlat + 2` (the old form only held while weaponFlat happened to equal des = 3). Diagnosis from the arena-10 trace @0.5: the solo warrior could not hit the Herald at all — attack +9 vs AC 21 needs 12+, average dice roll 11, so 25 rounds of zero damage while Star Lance ground him down.
- **Round 7** — Herald AC 18→15 (effective AC 18 at Lv10: 15 + floor(9/3)). Result: **final review 40/40 — C7 10/10 @0.75 and C7b 10/10 @0.5.** No harness asserts Herald AC numerically, so no fallout.
- **Round 8** — Diagnostic (`/tmp/fullrun_diag.js`, 8 full runs @0.75 with per-arena objective/faction logging): every full-run loss was a `waves` objective vs **Undead** (1W/6L across arenas 4/7/8/9; every other combo won). Cause: Deathless revives multiply Undead effective HP by ~1.5× and waves stacked a second warband on top with no recovery between waves. Fix: `totalWaves` always 2 (was 3 at Lv≥4; the now-dead wave-3 block removed) and wave HP scale 0.92→0.85. Also fixed a real latent bug found while reproducing the case: `isMiniBoss`/`isBoss` existed only as runtime mutations set when arenas 5/10 are built, so an arena 6–9 built before arena 5 in the same session (e.g. a standalone probe run, or the B9 harness which builds 6–9 before 5) drafted Varn as a regular front-line enemy — twice in one wave (the front pool for Order Bandits is Varn alone, so the duplicate fallback returned him again). Fix: `"isMiniBoss": true` / `"isBoss": true` now in `data/bg3/enemies.json`; the engine mutations are redundant no-ops. Result: @0.75 full runs 4/8 reach 10 (was 2/8); A4/A7 waves/undead now won; A8 waves/undead 1W/2L, A9 0W/2L remain. @0.5 full runs 8/8, waves/undead won at every arena.
- **Round 9** — Revenant Soul Drain 2d6→1d6 (description updated; it heals the revenant for 50% of damage dealt, so this also halves its sustain). Result: @0.75 full runs still 4/8; A8 waves/undead 1W/2L, A9 0W/1L, plus one new 5-round loss (A7 survive/undead, seed variance in a chaotic deterministic system — the same encounter was won in the previous run). The cut did not move the combo, so no further Undead cuts were made: gutting Deathless or the ghoul/revenant kit would change faction identity for a driver artifact (a human with radiant/fire damage blocks Deathless revives outright, and the driver never uses tree-unlocked abilities).

Final enemy/hero numbers (before → after):

| Enemy | baseHp/hpPerLevel | AC | Atk | Pow | Basic dice | DR | Other |
|---|---|---|---|---|---|---|---|
| Warg / Spider / Ghoul / Fusilier / Sylvan / Shaman / Revenant | 20/5, 19/5, 16/4, 18/4, 17/4, 18/4, 20/5 → **20/3, 19/3, 16/3, 18/3, 17/3, 18/3, 20/3** | unchanged | +4/+4/+3/+4/+4/+4/+4 → **+3** | +3/+2/+2/+2/+2/+2/+2 → **+1** | 1d8 (ghoul 1d6) → **1d6** | 0 | Shaman heal 2d6→**1d6**; Revenant Soul Drain 2d6→**1d6** |
| Crater Brute | 34/7 → **30/4** | 15 | +5 → **+4** | +4 → **+2** | 2d6 → **1d8** | 1 → **0** | |
| Orckin Iron-Vanguard | 26/6 → **24/4** | 16 | +4 → **+3** | +3 → **+1** | 1d10 → **1d6** | 1 → **0** | |
| Ascended Sun-Zealot | 27/6 → **24/4** | 16 | +5 → **+4** | +3 → **+1** | 1d10 → **1d6** | 0 | |
| Grand Marshal Varn | 56/8 → **46/5** | 17 | +6 → **+5** | +4 → **+1** | 2d6 → **1d8** | 1 | Cleave +1d8→**+1d4**, pistol 2d6→**1d8**, `isMiniBoss` in data |
| Herald of the Fallen Star | 115/9 → **88/5** | 18 → **15** | +7 → **+6** | +5 → **+1** | 2d8 → **1d10** | 2 | Star lance/starfall 3d8→**2d8**, sweep +1d8→**+1d4**, `isBoss` in data |

| Hero class (all 9) | baseHp | hpPerLevel | basePower |
|---|---|---|---|
| Warrior / Warlord | 14 → **16** | 6 → **8** | 3 → **4** |
| Battle Engineer / Sparkbearer / Fleshweaver | 12–13 → **14–15** | 6 → **8** | 3 → **4** |
| Scout / Ritualist / Oracle / Stalker | 10–11 → **12–13** | 5 → **7** | 3 → **4** |

Encounter-size changes (`src/core/bg3Combat.js`): healer joins Lv≥4 (was ≥3); extra front joins Lv≥8 (was ≥6); survive reinforcements 3→2; waves 2 enemies per wave (was 3) and 2 waves total (was 3 at Lv≥4), wave HP scale 0.92→0.85; arena-5 Brute not Elite; arena-10 adds not Elite.

### 12d. Final harness results (2026-12-05, after all rounds)

| Harness | Result |
|---|---|
| Final review (`~/workspace/final_review_test.js`) | **40 PASS, 0 FAIL** — C7 full 10-arena run 10/10 @0.75, C7b 10/10 @0.5 |
| Engine harness (`~/workspace/audit_engine_test.js`) | **145 PASS, 0 FAIL** (5 expectations updated for the intentional basePower 3→4 change, see §12c round 6) |
| UI harness (`~/workspace/final_review_ui_test.js`) | **28 PASS, 0 FAIL** |
| Redesign harness (`~/workspace/redesign_test.js`) | **331 PASS, 0 FAIL** |
| Choice UI / Final-3 / Decisions batch 2 / Malediction / Magnetized Slam | **52 / 18 / 24 / 8 / 15 PASS, 0 FAIL** |

`node --check` passes on every `.js`; `JSON.parse` passes on every `.json`; `data_bundle.js` regenerated via `tools/regen_bundle.js` and vm-verified to deep-match all 5 JSONs (final-review A7). Zip rebuilt (`~/workspace/user/projects/cronicas-v3.zip`, testzip clean). **No live browser playthrough** (same honest limit as before); balance untested by humans.

### 12e. Final probe numbers

Probe (`~/workspace/balance_probe.js`): fresh party at arena level, 8 encounter seeds per arena, combat dice fixed. "Heroes alive" is the average number of heroes standing at the end (win or loss).

| Arena | @0.5 average dice | @0.75 high dice | @1.0 max dice (stress) |
|---|---|---|---|
| 1 | 8/8, 4.1 rounds, 3.00 alive | 8/8, 4.3 rounds, 2.25 alive | 7/8, 2.8 rounds |
| 2 | 8/8, 5.8 rounds, 3.00 alive | 8/8, 5.5 rounds, 2.13 alive | 5/8, 3.1 rounds |
| 3 | 8/8, 6.8 rounds, 3.00 alive | 8/8, 5.9 rounds, 2.25 alive | 5/8, 4.1 rounds |
| 4 | 8/8, 10.4 rounds, 2.63 alive | 8/8, 7.3 rounds, 2.38 alive | 3/8, 4.9 rounds |
| 5 (mini-boss Varn) | 8/8, 12.0 rounds, 2.00 alive | 8/8, 9.0 rounds, 2.00 alive | 0/8, 4.0 rounds |
| 6 | 8/8, 9.4 rounds, 2.75 alive | 8/8, 7.5 rounds, 2.13 alive | 5/8, 5.1 rounds |
| 7 | 8/8, 12.9 rounds, 2.88 alive | 8/8, 7.3 rounds, 2.25 alive | 8/8, 5.9 rounds |
| 8 | 8/8, 18.1 rounds, 2.00 alive | 8/8, 13.6 rounds, 1.38 alive | 5/8, 6.0 rounds |
| 9 | 8/8, 19.8 rounds, 1.75 alive | 7/8, 11.8 rounds, 1.38 alive | 5/8, 6.1 rounds |
| 10 (boss Herald) | 8/8, 34.0 rounds, 1.00 alive | 8/8, 17.0 rounds, 1.00 alive | 0/8, 10.0 rounds |
| **Full 10-arena runs (8 seeds)** | **8/8 reach arena 10** | **4/8 reach arena 10** (reached 6:1, 7:2, 8:1, 10:4) | **0/8** (die at arenas 1–2 mostly) |

Reading: at average dice (0.5) the driver wins everything, everywhere — early arenas with the whole party standing, the final boss by a thread (34 rounds, 1 hero left). At high dice (0.75) every arena standalone is 7–8/8, and the final-review harness run (C7, one fixed encounter stream) completes 10/10; with varied encounters, full runs complete 4/8 — all four losses are Undead waves/survive at arenas 7–9 (Deathless-revive attrition, see §12c rounds 8–9 and §7). At max dice (1.0, every die maxed — every enemy hit a crit-strength max roll) the game is not winnable by the naive driver; that level is an extreme stress case, not a tuning target — a human there would still have reactions, positioning, and tree abilities the driver never uses.

## 13. Music volume fix + volume sliders (2026-12-06)

Renato: the battle music was WAY too loud; then corrected — the menu music is PERFECT (do not touch), EVERY other music track is absurdly loud. Cause: all MP3s played at fixed volumes (tracks 0.4, stingers 0.5) despite very different mastering levels.

Measured loudness (ffmpeg `volumedetect`, mean dB): menu "Darkness is Coming" -18.4 dB, combat "Volatile Reaction" -9.4 dB, victory stinger -13.0 dB, defeat stinger -17.2 dB. New base volumes (element volume at slider 100%), all matched to the menu's perceived loudness: menu 0.4 (UNCHANGED), combat 0.14 (0.4 * 10^(-9/20)), victory stinger 0.21 (0.4 * 10^(-5.4/20)), defeat stinger 0.35 (0.4 * 10^(-1.2/20)).

Volume sliders: Music + SFX, 0–100, next to the 🎵 Music toggle on the party screen (`vol-music-party` / `vol-sfx-party`) and the arena screen (`vol-music-arena` / `vol-sfx-arena`). They apply LIVE (playing track, synth fallback gain, stingers, Foley bus), persist in localStorage via `App.meta` (`musicVolume` / `sfxVolume`), and stay in sync across both screens. Mute is separate from volume: the 🎵 toggle stops/starts the music and remembers the slider level; slider at 0 is silent but keeps the track "on". SFX route through a dedicated `sfxGain` bus so the SFX slider never touches the music.

Tests: volume smoke test `/tmp/volume_test.js` 22/22 (file volumes per track, live slider, clamping, stinger scaling, mute preserves level, SFX bus routing + live gain, synth fallback gain). Regression: audit engine 145/145, UI harness 28/28, redesign 331/331, final review 40/40, choice UI 52/52, malediction 8/8, magnetized slam 15/15. Honest limit unchanged: no live browser playthrough — Renato judges the new levels by ear.

## 14. Missing hero art + image fallback (2026-12-06, test issue #13)

Renato found the Elf Stalker with a broken image on the party screen. Root cause: `getHeroVisualPaths` built `assets/portraits/rc_<race>_<class>.jpg` / `assets/standees/rc_<race>_<class>.png` with NO fallback, and 12 of the 45 valid race x class combos had neither file: human+sparkbearer, dwarf+battle_engineer, dwarf+sparkbearer, forged+battle_engineer, orckin+fleshweaver, beastkin+warlord, beastkin+fleshweaver, ghoulkin+warlord, elf+stalker, woodfolk+oracle, aetherborn+oracle, aetherborn+stalker.

Fix, two halves:
1. **Art generated (24 files):** 12 portraits (256x256 JPG, bust, dark background) + 12 standees (512x512 RGBA PNG), painterly dark fantasy matching the existing rc_ art, each depicting that race as that class. Standees were generated on solid black and keyed out (flood-fill from borders + 1px feather); transparency check 12/12 PASS (corner alpha 0, center opaque 0.59–0.93), recorded in `assets/TRANSPARENCY_CHECK.txt` — now 133/133 standees PASS. Zero safety blocks, zero fallbacks used.
2. **Fallback so it can never happen again:** `getHeroVisualPaths` now also returns `portraitFallback` / `standeeFallback` (same race as Warrior — every race has Warrior art in both formats); carried through `computeHeroDerived` and arena unit objects. UI: a capture-phase `document` error listener swaps any `<img data-fallback="...">` to its fallback once (no loop); all 6 hero `<img>` tags (party builder portrait/standee, turn card, 3 unit cards) carry `data-fallback`. Board renderer: `_getImage` records broken sources, `_getUnitImage(unit, kind)` returns the fallback when the primary is broken or complete-but-empty. No mechanics changed.

Tests: focused harness `~/workspace/issue13_test.js` **14/14 PASS** — all 45 combos have both files on disk; fallbacks correct for all 45 + fallback files exist; real app in node vm (existing UI-harness stub): party screen renders Elf Stalker with the new portrait + standee and both `data-fallback` attributes; error listener swaps a broken img once and never loops; `_getUnitImage` returns primary when healthy, fallback when broken. Regression: UI harness 28/28, audit engine 145/145, `node --check` on every .js, JSON unchanged. Honest limit unchanged: no live browser playthrough — Renato sees the new art in the live game.

---

## ALT — data build (data agent, 2026-12-06)

Scope: DATA FILES ONLY — `data/bg3/heroes.json` (new) and
`data/bg3/enemies.json` (rewritten). No `.js` touched, nothing pushed,
v3/v2/private-IP copies untouched. `data_bundle.js` NOT regenerated
(test agent owns it).

### What was built

- **heroes.json — 6 Order heroes, 48 abilities total** (starter + 7
  pool each). Party assumption: pick 3 of 6. Every hero: basicAttack
  (fixed damage, cost-free — the only cost-free ability), starterAbility
  (in pool), mechanic with a verified engine handler, 2 passives with
  implemented effect types only, 1 reaction.
  - Artificer (Human): HP 16+3/lv, basic 5 piercing r6, Tech Shield
    (`on_turn_start`), starter Incendiary Device 8 fire burst 1.
  - Forged Warrior: HP 22+4/lv, basic 6 slashing r1, DR 1, Overclock
    Core (`on_turn_start_choice`), starter Seismic Slam 8 + Prone.
  - Dwarf Demolisher: HP 18+4/lv, basic 5 piercing r7, Stoneform
    (`on_forced_move`), starter Frag Grenade 8 burst 1 + Bleed.
  - Human Guardian: HP 20+4/lv, basic 5 slashing r2, DR 1, Healing
    Device (`on_drop_to_zero`), starter Shield Bash 7 + Prone.
  - Dwarf Alchemist: HP 16+3/lv, basic 4 acid r5, Alchemical Adaptation
    (`on_damaged`), starter Healing Draught (heal 8).
  - Forged Sparkbearer: HP 15+3/lv, basic 5 lightning r6, Magnetic
    Polarity (`on_turn_start_choice`), starter Chain Lightning 8 + Slow.
- **enemies.json — all 12 enemies converted** to the fixed system:
  fixedDamage = round(avg of dice) + powerBonus (1d4→3, 1d6→4, 1d8→5,
  1d10→6, 2d6→7, 2d8→9); weapon abilities: total = basic fixed +
  round(avg of bonus dice); `usesWeapon` removed everywhere (fixedDamage
  is the total). Deleted: `ac`, `attackBonus`, `saveDC`,
  `saveAdvantages`, `damageDice`, `bonusDamageDice`, `saveStat`,
  `defenseSave`, `halfOnSave`, `sneakAttack`; `onFailCondition` →
  `onHitCondition` (conditions apply always on hit). Kept: factions,
  mini-boss/boss flags, HP/speed/range/powerBonus, resists, DR,
  immunities, elite handling fields.
- **Bug fixed in v3 data:** Crater Brute and Orckin Reaver claimed
  "DR 1" in text but had `damageReduction: 0` — now really 1.
- **Dead v3 data fixed:** Brute's `counterAttack: true` reaction was
  never read by the engine (it reads `counterWeaponStrike`) — now
  `counterWeaponStrike: true`.
- **Reactions re-authored (no d20):** `imposeDisadvantage` / `acBonus`
  → `halveDamage` (`on_damaged`) or `counterWeaponStrike`
  (`on_damaged_melee`). `on_ally_damaged` and `on_attacked` triggers
  NOT used (first never fires in the engine, second dies with the d20).
- **Conditions:** Sundered/Illuminated redefined as "+2 damage taken
  from every attack" (engine TODO — see below); Frightened → Weakened;
  Blinded unused. Only conditions in `CONDITION_META` are used.
- **Art:** the 6 `hero_<id>` portraits/standees already existed in the
  repo (Warrior file is `hero_forged_warrior`, JSON uses the real name);
  standees 6/6 transparent (corner alpha 0, checked with PIL).

### Verification (own runs, not copied claims)

- `node` JSON.parse OK on both files.
- `/tmp/verify_alt_data.py`: **708 checks PASS, 0 FAIL** — structure,
  exactly one cost field per non-basic ability, upgrades tiers 1+2 on
  all 48 hero abilities (each +2 damage / −1 cooldown / +1 range),
  zero forbidden tokens in either file (`damageDice`,
  `bonusDamageDice`, `healDice`, `ac`, `attackBonus`, `saveDC`,
  `saveStat`, `rollDice`, `d20`, "hit chance", "saving throw", "DC ",
  any `NdX` dice notation, `\bAC\b`, `\bDC\b`, `\bsave\b`), every
  mechanic hook id exists in `MECHANIC_HANDLERS`, every `vfxStyle`
  exists in v3 data/engine, every condition exists in
  `CONDITION_META`, every passive effect type is referenced in the
  engine, summon `clockwork_turret` exists in `SUMMON_TEMPLATES`.

### Engine TODOs the data assumes (for engine agents)

1. `heal` abilities use `healFlat` — the engine `heal` branch still
   rolls `spec.dice` (`healDice`).
2. `forged_overclock` handler grants "+1d6 damage" — must become +4 fixed.
3. `counterWeaponStrike` rolls d20 + weaponDice — must become a
   fixed-damage counter.
4. `sundered` / `illuminated` must mean "+2 damage taken" in
   `applyDamageToUnit` (today they only feed the deleted AC stack).
5. Faction mechanics with NO engine handler: Pack Hunt (Natural
   Beasts), Purifying Light (Ascended Extremists), Meteor Corruption
   (Unnatural Beasts) — implement the fixed effects described in the
   data or the mechanic is text-only.
6. `SUMMON_TEMPLATES` still use `damageDice`/`ac` (engine code).
7. `cunning_dash_disengage` (Ghoul/Fusilier escape) — Dash as a
   generic action is deleted; decide if the ability effect stays.
8. `tech_shield` (Artificer mechanic) has a verified handler but no v3
   data ever used it — orphan handler, reused deliberately.

### Assumptions (decided by the data agent; Renato can revert)

- Party = 3 of 6 Order heroes; upgrades max +2 tiers; basicAttack IS
  the fixed starting weapon (no equipment selection); enemies convert
  to fixed (not kept on d20); condition-cost abilities carry no
  cooldown and are always damaging (so +damage upgrades apply);
  support abilities use cooldown/charges costs.
- Honest limits unchanged: no live browser playthrough, no full
  10-arena run, balance untested by humans — the fixed numbers are a
  starting point from the §4.3 conversion rule, not a balance pass.

---

## ALT — engine rewrite (engine agent, 2026-12-06)

Scope: ONE FILE ONLY — `src/core/bg3Combat.js` (8,449 lines v3 copy → **4,943 lines**).
No other file touched (`hex.js` read only, not edited; no `app.js` / `boardRenderer.js` /
data / `sfx.js` changes). v3/v2/private-IP copies untouched. Nothing pushed (alt repo
has no remote). Backup of the pre-rewrite file: `/tmp/bg3Combat.v3.bak.js`
(ephemeral; the v3 copy in git is the durable fallback).

### Harness results (own runs, 2026-12-06)

| Harness | Result | What it covers |
|---|---|---|
| ALT engine harness (`/tmp/alt_harness.js`) | **120 PASS, 0 FAIL** | (a) all 6 heroes instantiate (HP/speed/basic/starter/mechanic/initiative/visuals, no d20 fields); (b) warrior basic deals exactly spec.total over 20 trials, no variance; DR 1 reduces 7→6; (c) shield absorbs before HP (10 absorbs 7, spill 2 to HP), Interceptor Drone halves 10→5 + cooldown, Retaliatory Plating counter-hits fixed; (d) Frag Grenade applies Bleeding on hit, Frightened meta documents Weakened mapping; (e) `drawLevelUpChoices` 3 distinct valid options ×10 draws, apply new + apply upgrade, maxed (+2) never offered, tier +2 applies (Slam 8→12); (f) arena 1 builds + engine-driven combat completes (victory, 29 turns), arena 10 builds with boss (initiative 3) |
| ALT 10-arena sweep (`/tmp/alt_sweep.js`) | **10/10 arenas complete, 3/10 victories** | Naive driver (basic attack + first usable ability, no reactions, 1 level-up choice per arena): arenas 1, 3, 8 won; the rest lost — driver weakness, not engine errors. No stalls, no exceptions, no unknown-mechanic warnings in any arena. Balance untested by humans. |
| `node --check` | PASS | `bg3Combat.js` after every transform part. |
| v3 `audit_engine_test.js` / `final_review_test.js` | NOT RUN | They test the d20 system (hit odds, saves, crits, tree nodes, slots, runes) — none of it exists in ALT. Not fudged; see §"Grep-proof" for the ALT replacement proof. |
| Live browser playthrough | NOT DONE | Honest limit unchanged: no live browser playthrough; Renato judges in the live game. |

### Grep-proof (zero d20 remnants in code)

`grep -nE "rollD20|rollDice|getEffectiveDefense|calculateHitOdds|spellSaveDC|attackBonus|critThreshold|hasTreeRule|getTalentTree|purchaseTreeNode|getSlotUnlockLevels|ensureHeroAbilitySlots|equipAbility|grantLevelUp|collectTreeNodeEffects|getDefaultLearnedSkills|generateHeroSkillChoices|applyHeroSkillChoice|canHeroUseItem|resolveEquipmentWithHandRules|BG3_FEATS|STAT_KEYS|STAT_LABELS|getAvailableTreeNodes|findTreeNode|saveDC|acBonus|imposeDisadvantage|punishMissDice|defenseSave|isShove|useOverclock|getBerserkerBloodBonus|getAreaHitOdds|getMultipleAttackPenalty|rollUnitSavingThrow|computeAdvantageState|runSaveTargetLoop|finishSaveAbility|resumeForeseenChoice|getLineageById|getClassById|getAbilityPool|featsList|classId|lineageId"` → **zero matches**.
`grep -nE "rollD20|rollDice|...|attackBonus|..."` in `instantiateEnemyForArena` / whole file for `ac`/`attackBonus`/`saveDC` reads → zero (enemy units carry no such fields; verified in harness (a) by JSON-string scan of every hero unit).

Intentional survivors (documented, not d20):
- `fixedDiceAvg(diceStr)` + `parseDice` — deterministic legacy converter (round of dice average: 1d4→3, 1d6→4, 1d8→5, 1d10→6, 2d6→7, 2d8→9, 2d10→11, 3d8→14, 3d10→17, 4d10→22). Used ONLY as a fallback when old data still carries a `damageDice`/`healDice` string; ALT data uses `fixedDamage`/`healFlat`. Never rolls.
- `formatDiceFormula` — kept as a thin compat wrapper over `formatFixedDamage` (converts a legacy dice string via its fixed average, never rolls). UI agent: prefer `formatFixedDamage(fixed, mod, damageType)`.
- String literal `reduceDamageFormula === '1d8_con'` (legacy reaction data) → fixed 5 damage reduction. Comments mentioning old dice values for provenance (e.g. "ALT fixed: 1d4 avg").

### 1. Subsystems DELETED (whole)

- **d20 core**: `rollD20`, `rollDice` (76 call sites), `runSaveTargetLoop`, `finishSaveAbility`, `rollUnitSavingThrow`, `calculateHitOddsVsTarget`, `getAreaHitOdds`, `getEffectiveDefense`, `computeAdvantageState`, `canTriggerSneakAttack`, `getCasterSaveDC`, `getMultipleAttackPenalty`, `getPassiveCritMin`, `getForeseenCharges`, `findForeseenOracle`, `resumeForeseenChoice`, Foreseen/Oracle pause-resume machinery entirely.
- **Talent tree / slots / feats / equipment**: `BG3_FEATS` catalog (~550 lines), `STAT_KEYS`/`STAT_LABELS`/`SAVE_STAT_MAP`/`SAVE_STAT_NAME`, `getDefaultLearnedSkills`, `generateHeroSkillChoices`, `applyHeroSkillChoice`, `getSlotUnlockLevels`, `getAbilityPool` (v3), `ensureHeroAbilitySlots`, `equipAbility`, `getTalentTree`, `findTreeNode`, `getAvailableTreeNodes`, `purchaseTreeNode`, `collectTreeNodeEffects`, `grantLevelUp`, `resolveEquipmentWithHandRules`, `canHeroUseItem`, `getClassById`, `getLineageById`, `getProfBonus`, `hasTreeRule` ENTIRELY (52 call sites — full delete; every site resolved, see §2), `useOverclock` (generic overclock; the Forged hero mechanic `forged_overclock` is separate and kept).
- **Generic actions**: Dash, Shove (`isShove` section + both AI shove branches + step-6 Dash branch), Disengage, generic basic attack — from `executeAbility` and action definitions. Movement stays, without Dash.
- **Reaction types that cannot work fixed**: `imposeDisadvantage`, `acBonus`, `punishMissDice`, triggers `on_attacked` / `on_hit_by_attack` / `on_missed_melee` (a miss cannot happen), `on_ally_damaged` is unused by ALT data (no ALT reaction uses it). Reaction prompts stay (Use/Save, 1/round + cooldown).
- **Mechanics handlers deleted** (no ALT hero/enemy uses them): `zone_control`, `rage_on_damage` (+ its `applyDamageToUnit` dispatch + `rageBonus` field), `rise_again` (superseded by Deathless Hunger), `ambush`, `overclock` (generic), `orckin_crater_adaptation`, `fleshweaver_adaptive_organs`, `ghoulkin_adaptive_feast`, `beastkin_primal_metamorphosis`, `engineer_modular_loadout`, `warlord_war_doctrine`, `elf_aether_field`, `warrior_shield_wall`, `woodfolk_sylvan_swap`, `stalker_ghost_trail`, `aetherborn_winged_momentum`, `oracle_foreseen_paths`, `scout_slipstream`, `ritualist_malediction_web`.
- **Choice cases deleted** in `applyChoiceSelection`: `engineer_modular_loadout`, `warlord_war_doctrine`, `beastkin_primal_metamorphosis`, `ghoulkin_adaptive_feast`, `woodfolk_sylvan_swap`, `oracle_foreseen_paths`.
- **Other deletions**: `getBerserkerBloodBonus`, `hasLoremasterBearBond`, `getBaluarteGuardPenalty`, `elfAuraIgnoreTerrain`, `warlordAuraRadius`, `hasCaptainAuraBonus`, `getCaptainAuraDamageBonus`, `auraAttackBonus`, `auraSaveBonus`, `summonAuraBonusFor`, `banditSalvageAtk`, `SUMMON_TEMPLATES` v3 versions (replaced, see §2), `CONDITION_META` v3 descriptions (re-authored, see §2). `DEBUFF_CONDITIONS` no longer lists `frightened` (it maps to Weakened on application and can never be present).

### 2. Re-authored effects (old → new)

**Combat resolution**
- Attack: d20 + attack bonus vs AC, crit 20 / fumble 1, advantage 2d20 → **always hits for exactly `spec.total`** (ability `fixedDamage` + fixed passive/aura/condition modifiers). `runAttackTargetLoop` rewritten; `beams = spec.beams || multiShot + extraStrikes`.
- `getAbilityRollSummarySpec` → `{ isOffensive, isHeal, isAutoHit: true, fixedDamage, mod, total, formula, damageType, beams }`. `mod` = passive flat + aura + blessed +2, hawkeye +5 (ranged only), arcane overload +5, hex curse +4, hunters mark +4, weakened −2. Heal branch uses `healFlat` else `fixedDiceAvg(healDice)`.
- `applyDamageToUnit` kept (plain number in, DR / resist-halving / shield-as-temp-HP out) +: **Sundered / Illuminated / Exposed = +2 damage taken**, applied AFTER resistance halving, BEFORE DR/shield. No dice inside. Concentration: ANY damage breaks it (no save, no DC) — dormant, no ALT ability uses concentration.
- Counter-weapon strike: d20 + weapon dice → **always hits for the defender's basic-attack spec.total** (fallback `target.fixedDamage || 5`).
- Parry `reduceDamageFormula '1d8_con'` → **fixed 5** (1d8 avg; CON removed). No ALT reaction uses it; branch kept for safety.
- Agathys thorns 2d6 → **7 shadow**. Marked detonation 1d6 → **+4 fixed**, mark consumed. Push collision 1d4 → **3**. Fire surface 1d4+1 → **3**. Blighted hex (Meteor Corruption) → **3 shadow**. Ice surface: save deleted, **always Prone**. Spirit Guardians pulse 2d8 → **9 slashing**, no save, + Hamstrung. Second Wind 1d10+level → **6 + level**. Leap strike: STR save + dice → **always hits, `fixedDamage + bonusDamageFlat`**. Tiger leap 1d8+STR → **ability `fixedDamage` (else 5)**.
- Healing: every `heal`/`mass_heal`/`heal_and_ward`/`mass_heal_and_haste`/`party_mass_heal`/`single_heal_and_haste` branch → **`healFlat` else `fixedDiceAvg(healDice)`**. `healUnit` rewritten (plain fixed heal, downed-revive only; tree/ritualist/healer-ward blocks removed).
- Zones: `createZone` `damageDice` → `fixedDamage` field on the zone (else `fixedDiceAvg` fallback). Zone entry damage uses the fixed value.
- `formatDiceFormula` → `formatFixedDamage(fixed, mod, damageType)` (+ compat wrapper, see above).

**Conditions (§2.8)**
- Apply ALWAYS on hit (no saves). **Frightened → Weakened** in `addOrRefreshCondition` (same duration). Blinded kept in meta ("loses Reactions, cannot make Opportunity Attacks") — unused by ALT data.
- Meta re-authored: Sundered/Illuminated/Exposed "+2 Damage Taken"; Prone = standing costs half movement only; Paralyzed = cannot act, loses Reactions (no auto-crit); Hawkeye = +5 fixed damage on next ranged attack; Hunters Mark = +4 extra damage from weapon attacks; Hexed/Hex Curse = +4 shadow per hit (save penalty removed); Slowed = −1 movement only; Poisoned = 2/turn only; Ensnared = movement halved only; Shield of Faith = gains 6 Temp Shield (no AC); Blessed = +2 fixed damage on attacks (was +1d4 to attacks/saves); Hasted = +1 Action +2 Movement (no +2 AC); Arcane Overload = +5 damage on next hit (was +1d8); Spirit Guardians = 9 slashing; Raging = half physical damage +2 damage (no Shove advantage); Reckless Exposed = takes +2 damage from every attack; Bleeding 3/turn, poison 2/turn unchanged (already fixed).

**Reactions**
- Kept triggers: `on_damaged` (halveDamage) + `on_damaged_melee` (counterWeaponStrike) + `on_enemy_leave_melee` (Opportunity Attack). `decideEnemyReaction`: halve/reduce fires when expected damage ≥ 60% of hp+shield (would kill/nearly kill); counter only when it would finish a low attacker (hp ≤ 12); opportunity only if it kills. `getPendingReactionForAttack` / `checkEnemyStepReactionPrompt` now scan only `on_damaged` (+ opportunity).
- Opportunity Attack: d20 vs AC, Sentinel double-roll, WarCaster 1d6, bonus dice → **always hits for the enemy's basic-attack spec.total** (+ `opportunity_attack_bonus.fixedDamage` if present); halt-movement kept only via `oppBonus.haltMovement`.

**Mechanics (kept / implemented / stubbed)**
- Kept real: `revive_once`, `ignore_push`, `adapt_resist`, `tech_shield`, `human_second_wind_protocol`, `undead_deathless_hunger`, `wild_impure_feral_adaptation` (+1 damage via `_feralDamage`, heal 4), `forged_overclock`, `sparkbearer_magnetic_polarity`, `order_bandits_salvage_discipline` (+3 mov on ally death; the old "+1 Attack with adjacent ally" was already removed from data).
- **Implemented (were handler-less)**: `natural_beasts_pack_hunt` — +2 vs flanked target, +3 after moving 4+ hexes in a turn (in `computePassiveBonus`; handler is a stub because the effect is computed, not dispatched). `ascended_extremists_purifying_light` — REAL `on_hit` handler: victim becomes Illuminated 2 turns; the +3 damage vs Illuminated lives in `computePassiveBonus`. `unnatural_beasts_meteor_corruption` — stub handler; effect is inline: `executeMove` blights every hex left behind (2 turns) and entering a blighted hex deals 3 shadow (in `applySurfaceOrHazardOnEnter`).
- `forged_overclock`: **+1d6 → +4 fixed** (`_overclockDamageFlat`, set in `applyChoiceSelection`, consumed in `runAttackTargetLoop`, cleared in `endUnitTurn`).
- `cunning_dash_disengage`: **KEPT as a movement effect** (disengage = no Opportunity Attacks + 2 hexes of movement, `disengaged` condition). Dash as a generic action is deleted, but the effect is a named ability on Ghoul/Fusilier, so it survives as an ability effect, not a generic action.
- `dwarf_stoneform`: stub handler (checked inline in push/pull/condition code).
- `collectUnitMechanics` rewritten: pushes `hero.mechanic` from `db.heroes` via `heroData.heroId`, plus `template.enemyFaction.mechanic` + `template.mechanic`.

**Summons** — `SUMMON_TEMPLATES` all fixed (no AC/dice): wolf basic 5 / bite 8 + Prone; bear basic 6 / swipe 9 + Prone, roar = `phalanx_fortify`; mastiff basic 5 / bite 8 + Prone + Hamstrung; raven basic 4 / peck 7 + Blinded; **clockwork_turret basic 5 / shot 8** (Artificer's summon); primal bear basic 6 / swipe 9 + Prone; spirit raven basic 4 / peck 7 + Blinded; briar hound basic 5 / bite 8 + Prone. (Bite totals = base dice avg + bonus dice avg, e.g. 1d8→5 + 1d4→3 = 8.) `instantiateSummonUnit`: fixed HP `baseHp + hpPerLevel*(lvl-1)`, fixed basic attack, no AC/attack bonus/stats; initiative = caster − 0.1. Max 1 summon per character (tree second-turret deleted).

**Hero creation** — `computeHeroDerived` rewritten: reads `db.heroes` by `heroData.heroId`; `maxHp = baseHp + hpPerLevel*(level-1)`; basic attack action built from `hero.basicAttack` (`fixedDamage`/`damageType`/`range`/`vfxStyle`); learned abilities = starter + `heroData.learnedAbilities`, tiers applied via `applyAbilityTier`; reactions = Opportunity + hero reactions; passives / condImmunities / resistTypes copied. No stats/AC/DC/crit/slots/tree/feats/equipment fields. `instantiateHeroForArena` rewritten: clean unit (`heroId`, fixed `initiative` from hero def, `fixedDamage`, `damageType`, `learnedAbilities`, `abilityTiers`, `abilityPool`, charges from `chargesPerArena`, `startShield`/`startConditions` from hero def). `instantiateEnemyForArena`: `fixedDamage = template.fixedDamage + floor((level-1)/3)`; initiative boss 3 / mini-boss 2 / others 1. `getHeroVisualPaths(heroId)` now takes ONE argument (was `(lineageId, classId)`) and returns `assets/portraits/hero_<id>.jpg` / `assets/standees/hero_<id>.png` (Warrior file is `hero_forged_warrior` — JSON filename used). New: `getHeroById(db, id)`.

**executeAbility** — removed spell-slot/quiver/combo/morale deductions and extra-attack granting (a banked free extra attack from commander orders is spent instead of the action). `phalanx_fortify`: adjacent enemies Weakened always (no save), ward = `maxPhalanxWard || 5+level`. `unbreakable_bastion`: +12 shield, "+2 AC" text removed. `hawkeye_focus`: text "+5 damage". `command_ally_strike` / `commander_strike` (Varn): always-hit fixed (ally basic spec.total, + `bonusDice` avg if present), tree second-ally deleted. `werebeast_form`: Shield of Faith application removed (kept Raging + shield + movement). `applyCondition` on damaging abilities now applies on hit in `runAttackTargetLoop` (bug found by harness: Frag Grenade's Bleed was never applied — fixed 2026-12-06). `createZone` damage uses `fixedDamage`. `autoHit`/`autoHitZone` branch: fixed `spec.total`, no save. `defenseSave` branch deleted. Shove section deleted.

**Movement / turns** — `executeMove`: Opportunity Attack always hits (see above); `elfAuraIgnoreTerrain`, `scout_slipstream`, `stalker_ghost_trail`, `woodfolk_sylvan_swap`, `aetherborn_winged_momentum` move blocks removed. `beginUnitTurn`: scout/barbarian/feat/tree blocks, `once_per_arena_mark_auto_crit`, turret-acts-twice, poison-tree +1d4/turn removed; fire tile 1d4 → 3. `endUnitTurn`: `_overclockDamageFlat = null`.

**Arena** — `createArenaState`: initiative = fixed `u.initiative` (heroes from hero def 1–3, enemies boss 3 / mini-boss 2 / others 1), sort desc, heroes-first tie-break. Warlord/Oracle arena-start tree blocks deleted. Arena-10 add: `rogue_automaton` does not exist in ALT enemies → **crater_brute** used as the arena-10 guardian (assumption). `spawnEdgeReinforcements` initiative: fixed (enemy default 1).

### 3. AI scoring rule (`scoreHeroTargetForAI`)

No AC/advantage. Score = **+18** if hero HP ≤ `8 + 2*enemy.level` (killable by a typical hit) **+ 12 × (1 − hp/maxHp)** (prefer wounded) **+ 8** if the hero is concentrating **− 0.5 per shield point** (cap −6) **− 2 per DR point** **+ hero's basic-attack `fixedDamage`** (threat: dangerous heroes draw fire) **+ 6** if another enemy is already adjacent to the hero (Pack Hunt synergy). Highest score is attacked first. `performEnemySingleStep` otherwise unchanged (bonus-heal / command / self-buff / offensive-bonus / specials / basic / movement; Shove and Dash steps deleted).

### 4. Level-up API (NEW — for the UI agent)

```js
drawLevelUpChoices(dbOrState, heroData) -> Option[]
// dbOrState: a db ({heroes}) or a state ({db}). heroData: { heroId, level,
//   learnedAbilities: [ids], abilityTiers: { [abilityId]: 0..2 } }.
// Returns up to 3 shuffled (Fisher-Yates) DISTINCT options. Each option:
//   { kind: 'new'|'upgrade', abilityId, tier?, name, description,
//     choiceId: 'new:<id>' | 'upgrade:<id>', ability, upgrade? }
// 'new' = unlearned ability from the hero's pool (8). 'upgrade' = learned
// ability at tier < 2 with an upgrades entry for tier+1. Never offers
// duplicates, already-learned 'new' options, or already-maxed upgrades.
// If fewer than 3 valid options exist, returns fewer (never a fake option).

applyLevelUpChoice(dbOrState, heroData, choiceIdOrOption) -> { ok, reason? }
// choiceIdOrOption: a choiceId string ('new:<id>' / 'upgrade:<id>') or the
// option object itself. 'new' appends to heroData.learnedAbilities;
// 'upgrade' increments heroData.abilityTiers[abilityId] (max 2, rejects
// already-maxed / not-learned). Returns { ok: false, reason } on invalid input.

applyAbilityTier(abilityDef, tier) -> abilityDef (copy)
// Applies upgrade deltas cumulatively: fixedDamage +delta, cooldown −delta
// (min 0), range +delta. Used by computeHeroDerived when building learned
// abilities; each tier is +2 fixed damage OR −1 cooldown OR +1 range.

getHeroAbilityPool(db, heroId) -> [abilityDefs]  // the hero's pool of 8
getHeroById(db, id) -> heroDef | null
```

### 5. Exports (changed)

Removed from `global.TacticsBG3Combat`: `STAT_KEYS`, `STAT_LABELS`, `canHeroUseItem`, `resolveEquipmentWithHandRules`, `getDefaultLearnedSkills`, `generateHeroSkillChoices`, `applyHeroSkillChoice`, `getBerserkerBloodBonus`, `calculateHitOddsVsTarget`, `getAreaHitOdds`, `getEffectiveDefense`, `rollUnitSavingThrow`, `getMultipleAttackPenalty`, `getSlotUnlockLevels`, `getAbilityPool`, `ensureHeroAbilitySlots`, `equipAbility`, `getTalentTree`, `getAvailableTreeNodes`, `purchaseTreeNode`, `collectTreeNodeEffects`, `grantLevelUp`, `findTreeNode`, `hasTreeRule`, `useOverclock`. Added: `getHeroById`, `getHeroAbilityPool`, `applyAbilityTier`, `drawLevelUpChoices`, `applyLevelUpChoice`, `formatFixedDamage`, `fixedDiceAvg`. **UI agent must update `app.js`/`boardRenderer.js` call sites** (they still reference the deleted exports: hit-odds display, tree/slot UI, skill-choice modal, equipment). `getHeroVisualPaths` signature changed to `(heroId)` — update callers.

### 6. Assumptions (where plan/spec were silent — engine agent decisions)

- Fixed-dice conversion = round of dice average (see Grep-proof table). Applied uniformly to legacy `damageDice`/`healDice` fallbacks.
- Sundered / Illuminated / Exposed = +2 damage taken, AFTER resistance halving, BEFORE DR/shield.
- Concentration breaks on ANY damage (no save/DC). Dormant — no ALT ability uses it.
- Frightened → Weakened (same duration). Blinded kept in meta, unused.
- Spec modifiers: blessed +2, hawkeye +5 (ranged only), overload +5, hex_curse +4, hunters_mark +4, weakened −2.
- Pack Hunt: +2 vs flanked, +3 after moving 4+ hexes (additive). Purifying Light: +3 vs Illuminated (attacker must have the mechanic). Feral Adaptation stacks +1 damage per fallen ally, uncapped (v3 text said so; kept).
- Enemy initiative: boss 3, mini-boss 2, others 1. Hero initiative from `heroes.json` (1–3).
- Arena-10 guardian: crater_brute (no `rogue_automaton` in ALT data).
- `cunning_dash_disengage` kept as a movement ability effect (see §2).
- Summon bite totals computed as base dice avg + bonus dice avg.
- Parry legacy formula `'1d8_con'` → fixed 5, branch kept for safety (no ALT reaction uses it).
- `formatDiceFormula` kept as a compat wrapper (never rolls); `parseDice`/`fixedDiceAvg` kept as the deterministic legacy converter.
- `getHeroVisualPaths` falls back to the Artificer pair when an id is unknown.
- Level-up draws use `Math.random` Fisher-Yates shuffle; options are validated real (no fakes) even if fewer than 3 exist.
- Data-agent TODOs 1–7 from the section above are all DONE by this rewrite (healFlat, overclock +4, fixed counter, Sundered/Illuminated +2, Pack Hunt / Purifying Light / Meteor Corruption implemented, SUMMON_TEMPLATES fixed, `cunning_dash_disengage` decided). TODO 8 (tech_shield orphan handler) — reused deliberately: it is the Artificer's mechanic and fires on turn start.

---

## ALT — UI rewrite (UI agent, 2026-12-06)

The UI for the ALT experiment was rewritten in place (`src/ui/app.js`,
`src/render/boardRenderer.js`, `index.html`, `styles.css`,
`tools/regen_bundle.js` + regenerated `data/data_bundle.js`). The engine
rewrite above is a prerequisite; this section covers only the UI layer.

### 1. What was REMOVED (v3 UI, deleted — not replaced)

- Race select, class select, weapon/offhand selects, and the derived strip
  (AC / attack bonus / spell DC) from the party screen; race and class
  tooltips (`buildRaceTooltipBody`, `buildClassTooltipBody`).
- The entire level-up reward modal's tree panel (`renderTreePanelHtml`,
  `renderRewardLoadoutHtml`) and the loadout section
  (`renderLoadoutHtml`, `renderEquipSlotsHtml`) — no talent tree, no
  ability slots, no equipment anywhere in the UI.
- The hit-odds panel in the right inspector (`app.js` ~1400–1470 in v3)
  and the hit-% plates overlay in `boardRenderer.js`
  (`_drawHitChanceBadge` deleted, `getAreaHitOdds` call removed).
- The Common Actions group (Dash / Shove / generic basic attack) from the
  action bar; the "THREATENED IN MELEE: DISADVANTAGE" box; the Save Adv. /
  Evasion line; the equipment section of the left unit panel.
- The Mercenaries option and the random-party generator
  (`generateMercenaryParty`): **Mercenaries are removed entirely for ALT**
  — a random party contradicts the hero-picker experiment (pick 3 specific
  heroes). Documented here as the decision the task asked for.
- Dead CSS: `.equip-slots-strip`, `.equip-slot-box`, `.tree-branches`,
  `.tree-branch`, `.tree-node` (+ states), `.loadout-box`,
  `.slot-locked` — verified zero references before deletion.
- Dead left-panel branches for GW2 / Dark Fantasy (they called
  `getEffectiveDefense` / read `unit.stats`). GW2 branches remain in the
  action bar, tooltips, keydown handler and choice-prompt fallback —
  all dead (`isGW2()` always false), no forbidden strings, no deleted-export
  calls; left in place to limit scope.

### 2. What was REPLACED (new ALT UI)

**Party screen — hero picker.** Faction step is trivial: only The Order
(6 hero name chips). Party = 3 slots; each slot is a full hero card with a
`<select>` listing all 6 heroes (heroes already picked in another slot are
`disabled` in the other selects — duplicates are impossible). Each card
shows: portrait art (`assets/portraits/hero_<id>.jpg`, with
`data-fallback` to the Artificer portrait), name, race label + "The Order",
tagline, mechanic card (name + description), basic attack (name, fixed
damage via `formatFixedDamage`, range), starter ability, HP (with tooltip),
movement, DR pill only if DR > 0, resistances, hero reaction. Footer note
explains the level-up choice rule. Meta label: "Best Run: Battle N/10 •
The Order: 6 heroes • Fixed damage, always hits". Drafts are
`{name, heroId, level:1, learnedAbilities:[starter], abilityTiers:{}}`.

**Level-up reward modal — 3 random options per hero.** On arena victory
each hero levels up and `drawLevelUpChoices(db, hero)` is drawn
immediately and stored in `App.ui.rewardState.choicesByHero`. The modal
shows per-hero sections with 3 option cards: NEW ability (name, fixed
damage/effects, range, cost, description) or UPGRADE (name, "Tier X →
Tier X+1", what improves — "(8 → 10)", "(CD 3 → 2)", "(Range 5 → 6)"
computed via `applyAbilityTier`). Clicking an option applies it via
`applyLevelUpChoice` and marks it "✅ Chosen"; other options for that hero
become disabled; the other options for other heroes stay open. The
"Advance to Arena N" button is `disabled` until **every** hero has picked
— no silent auto-pick, no advance without a real choice (Renato's standing
rule). If a hero ever has zero valid options (fully maxed), it is recorded
as `'none'` so it never blocks advancing — the modal says so. Header kept:
"Arena N Won! Party leveled up to Level M!" plus the 1-of-3 rule intro.

**Combat UI — fixed damage, always hits.** Hit-odds panel replaced by a
fixed-damage target preview: hovering an ability collects units from
`getAbilityAreaPreview` hexes via `getUnitAt` and shows per-unit fixed
damage (`spec.formula`) + "Always hits" + HP/DR/Shield; hovering a unit
shows "Basic: always hits for <formula>". Turn-track tooltip:
"Initiative • HP • Basic: N <type> (always hits)". Left unit panel:
HP/shield bar, mechanic box, derived strip (DR / MOV / Reaction ↺ /
BASIC fixed damage), resistances + condition immunities + regen,
conditions, passives. Action bar groups: Move (👟) / Action (●) / Bonus
Action (▲) / Reactions (↺) — basic attack + learned abilities only
(accumulating, no slots). Movement is free; no Dash/Shove buttons.
Reactions keep the prompted Use/Save modal (1/round + cooldown).
Kept: music + volume sliders, mute toggle, animations/SFX, ALT
title/banner, turn/round display, HP/shield bars, condition badges.
Ability tooltips show "Always hits • Damage: <formula>" /
"Restoration: <formula> HP" and cost tags (HP cost / charges per arena).

**Board renderer.** Standee/token rendering uses `unit.standee` /
`unit.portrait` (engine units carry hero paths). Odds overlay removed;
no AC/DC drawing anywhere. Enemy rendering unchanged.

**index.html.** No screen-id changes. Static text updated: menu Normal
Game desc ("6 ready-made Order heroes — pick 3 • ● Action + ▲ Bonus +
↺ Reaction • Attacks always hit for fixed damage"), Manual desc,
faction subtitle, party subtitle, "Targets & Odds" → "Targets &
Damage", "Dice Chronicles" → "Combat Log". ALT title/banner kept.

**styles.css.** Added `.levelup-options` (3-column grid),
`.levelup-option` (+ `.upgrade`, `.picked`, `:disabled`, `:hover`) and
its `-tag/-name/-tier/-effect/-meta/-desc/-chosen` parts.

**Bundle.** `tools/regen_bundle.js` now reads 6 JSONs including
`data/bg3/heroes.json`; `data/data_bundle.js` regenerated and vm-verified
to deep-match all 6 JSONs (canonical JSON.stringify comparison — plain
`assert.deepStrictEqual` fails across vm realms on prototypes; that is a
test artifact, not a data mismatch).

### 3. Proof (harness + greps)

Harness: `~/workspace/user/projects/cronicas-alt/final_review_alt_ui_test.js`
(adapted from the v3 `~/workspace/final_review_ui_test.js` by repointing
BASE to the alt copy and rewriting the flow; scaffold approach kept).
It boots the REAL app in a node vm behind a minimal DOM stub and drives
the real UI by clicks. **41/41 PASS in ~36 s** (run 2026-12-06):

- U0 faction: only The Order, no Mercenaries/Impure/Ascended; U0b subtitle.
- U1 hero picker: 3 default cards, mechanics, fixed-damage basics, starters,
  race labels, no race/class/weapon/offhand selects, all 6 in the selects.
- U2 no forbidden text on the party screen.
- U3a all 12 hero art files exist on disk; U3b all 6 hero cards render
  (portrait path + mechanic + selected); U3c duplicates blocked; U3d
  hero-pick change works.
- U4 engine level-up API: 3 distinct valid options over 10 draws; NEW
  learns; UPGRADE bumps tier (Seismic Slam 8 → 10); maxed hero draws 0.
- U5a no forbidden text in the full combat UI snapshot; U5b action-bar
  groups; U5c mechanics visible in combat.
- U6 arena 1 **won through the real UI by clicks** (fixed-damage driver);
  U6b choice prompts (Overclock/Polarity) appeared and were answered;
  2 reaction prompts seen (Use once, then Save).
- U7 level-up modal: header + Lv2 + rule; exactly 9 option buttons (3×3);
  NEW/UPGRADE only; no tree/loadout; no forbidden text; Advance DISABLED
  until all 3 picked; each pick marked "✅ Chosen"; all 3 "Choice made";
  Advance ENABLED.
- U8 arena 2 starts after the picks; U8b picks live in arena 2 (3rd
  ability or upgraded tier); U8c warrior shows the real Forged art.
- U9 offline bundle fallback: faction + hero picker render from the
  embedded bundle (fetch fails).

**Forbidden-text grep proof** (comments stripped, app.js +
boardRenderer.js + index.html): AC / "hit chance" / "saving throw" /
"spell DC" / "Talent Tree" / "loadout" / "Dash" / "Shove" / "roll" /
"d20" / dice notation — **0 hits in all three files**. Raw-grep survivors
are 5 code comments only (`app.js:5, 209, 781, 1012, 1670` — each saying
what was removed) plus code identifiers (`getAbilityRollSummarySpec`,
`scrollTop`/`scrollHeight`, `rollLine`, hex colour codes); none are
user-visible. `node --check` passes on `src/ui/app.js`,
`src/render/boardRenderer.js`, `tools/regen_bundle.js`, and the harness;
`JSON.parse` passes on all 6 data JSONs.

**Honest limits:** no live browser playthrough; balance untested by
humans. The harness driver is naive (basic attack + damaging abilities
only, no healing, no turret micro) and still won arena 1.

### 4. Assumptions / gaps (UI agent decisions)

- **Engine bug found, worked around in the UI (not fixed in the engine):**
  `getHeroVisualPaths('warrior')` builds `assets/portraits/hero_warrior.jpg`
  and `assets/standees/hero_warrior.png`, which **do not exist** — the real
  files are `hero_forged_warrior.jpg/png` (as `heroes.json` says). The
  engine agent's VALIDATION §6 says "JSON filename used", but the shipped
  function builds the path from the id. Because `bg3Combat.js` is outside
  the UI agent's scope, the UI uses the authoritative `heroes.json`
  `portrait`/`standee` fields instead: the party screen reads them from
  the hero def, and `enterArena` patches each hero unit's
  `portrait`/`standee` (+ fallbacks) right after `createArenaState`, so
  the board, turn track and side panel show the right art. Harness U8c
  proves the warrior renders the real Forged art in arena 2. The engine
  should fix `getHeroVisualPaths` to read the JSON paths (or rename the
  files); the UI workaround then becomes redundant but harmless.
- **Init-order fix (real bug, fixed in app.js):** `getHeroDef` read
  `App.db`, which is only set inside `createDefaultPartyDrafts` — after
  the map that calls it. It now falls back to `App.dbBg3`.
- Party defaults to the first 3 Order heroes (Artificer, Warrior,
  Demolisher); the harness run swaps slot 3 to the Sparkbearer.
- `formatSigned` is now unused in app.js (kept; harmless). The sandbox
  toggle button (`btn-toggle-sandbox` / `unlockAllSandbox`) is kept; it
  only re-renders the party screen.
- **MANUAL.md still describes v3 d20/AC/DC rules** — NOT updated (out of
  scope for the UI task as assigned). The index.html manual link
  description was softened, but the file itself is stale; flag for a
  docs pass.
- `App.meta.unlockAllSandbox` / sandbox button kept (harmless).
