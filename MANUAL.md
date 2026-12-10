# Chronicles of the Arena — v4.0 Mechanics Manual

> **v4.0 — Base Game Complete** (2026-12-10). This manual describes the v4.0 system only. It supersedes the v3.5 manual. If something here contradicts an earlier manual, this one is right for this build.
>
> **What v4.0 adds to v3.5:** a full Story Campaign (The Fallen Star Trilogy, 27 handcrafted missions), the Ascended as a playable faction, Mercenaries as a 4th playable faction, a consolidated condition table, reformed arena objectives with secondary map objectives and consumables, and tactical UX polish (enemy inspection, pet identification, charge pre-validation).
>
> **What did not change:** the fixed-damage core. Every attack always hits, all damage is fixed, there is no d20, no AC, no hit chance, and no saving throw anywhere in the game.

## 1. The fixed-damage core — no d20, ever

- **Every attack always hits.** There is no attack roll, no hit chance, no Armor Class, and no saving throw anywhere in the game.
- **All damage is fixed.** A number on an ability is the damage it deals — no dice are rolled for damage, healing, or anything else. (The only randomness left is which enemies, layouts and objectives appear, which 3 level-up options you draw, and — in Mercenaries — which trio is rolled.)
- **Defense is a health pool plus mechanics:** Max HP, Temp Shield, flat Damage Reduction, and abilities that halve or counter damage. Nothing dodges. **There is no elemental resistance** — no hero or enemy resists a damage type, and damage types appear nowhere in ability text (they exist internally only for Deathless Hunger, which is stopped by fire/radiant, and for physical-vs-magical DR).
- Combat is turn-based on a **15×13 hex grid**, 3-hero party, fog of war, waves and objectives (see §9).
- **There is no loot system** (same as v3 and v3.5 — runes and equipment loot were removed). Progression is the level-up choice only (see §7).

## 2. Game modes

v4.0 has two full game modes. Both use the same combat core, the same 3-hero party, and the same level-up system.

### 2.1 Story Campaign — The Fallen Star Trilogy

Three interconnected faction campaigns, each with **3 Acts × 3 Missions = 9 missions per campaign, 27 handcrafted missions total**.

| Campaign | Faction | Arc |
|---|---|---|
| **I — The Stabilized Stone** | The Order | Escort the Stabilized Mana Stone to the Crater frontier, descend beneath the Crater, and hold it until detonation. |
| **II — Ashes of the Deadland** | The Impure | Invade the Deadland in retaliation, descend into the caverns beneath it, and hunt Archmage Veylor in the Mountain Temple. |
| **III — The Bitter Truce** | The Ascended | Ambush Order and Impure forces, defend the homeland against the Void, and expose the terraforming plot to the Human Emperor and the Dwarf King. |

- **Act intro dialogues:** each Act opens with an intro dialogue that sets the mission and the stakes.
- **Interlude Events:** between Acts, a tactical/moral Interlude Event offers 2 choices. Outcomes grant party buffs, shields, healing, relics, or consumables — the choice matters, and there is no universally right answer.
- **Progress saving:** campaign progress saves automatically (`localStorage`). You can close the game and resume where you left off.
- **Retry on defeat:** losing a mission does not end the campaign. Retry the mission; your campaign progress up to that mission is kept.
- **Epilogues:** each campaign ends with a canonical Epilogue (3 in total). The three campaigns together tell one story — the hidden truth is the same in all three (see §11).

### 2.2 Roguelike Expedition

The v3.5 mode, unchanged in structure and now one of two modes:

- **10 randomized arenas** with escalating enemies, layouts, and objectives.
- **Arena 5 Mini-Boss: Grand Marshal Varn.**
- **Arena 10 Boss: Herald of the Fallen Star.**
- **Campaign-exclusive enemies never appear in Roguelike mode:** Void Demons and Archmage Veylor are Story Campaign only (see §11).

## 3. The condition table — consolidated in v4.0

Every condition belongs to one hero, unless noted as shared. Tooltips and condition badges show the owner (e.g. "Burning — Demolisher"). Durations tick down at the end of the affected unit's own turn unless noted.

### 3.1 v4.0 condition cleanup

- **`Sundered` was merged into Exposed.** There is no Sundered anymore — anything that used to apply Sundered now applies **Exposed** (+2 damage taken).
- **`Withered` was merged into Weakened.** There is no Withered anymore — anything that used to apply Withered now applies **Weakened** (−2 damage dealt).
- Several conditions gained a second effect in v4.0 (see the table). The merged and reworked conditions are marked below.

| Condition | Owner | Effect |
|---|---|---|
| **Exposed** | Artificer | Takes +2 damage from every attack. (Absorbs the old Sundered.) |
| **Slowed** | Artificer | −2 movement. |
| **Prone** | Warrior | Deals −2 damage; stands up at the start of its turn, spending half its movement. |
| **Bleeding** | Warrior | 3 damage at the start of its turn. |
| **Overclocked** | Warrior | Buff: +1 Bonus Action, +4 damage on all attacks, until end of turn. Ends → Overheated. |
| **Overheated** | Warrior | 2 turns. Cannot use Overclock Core. Slowed during the first turn. |
| **Burning** | Demolisher | 3 damage at the start of its turn. |
| **Ensnared** | Demolisher | Cannot move. |
| **Demolished** | Demolisher | Stacks (max 3): +1 damage taken per stack. Clears at the start of the target's next turn. |
| **Taunted** | Guardian | Must attack the Guardian if able. |
| **Illuminated** | Guardian | **v4.0:** +2 damage taken, reveals the unit through Fog of War, and breaks Stealth. |
| **Poisoned** | Alchemist | 2 damage at the start of its turn, and −2 damage dealt. |
| **Corroded** | Alchemist | Takes +2 damage from physical attacks. |
| **Asleep** | Alchemist | Skips its next turn. Wakes up if damaged by an attack or ability (not by its own poison/burn/bleed ticks). |
| **Overloaded** | Sparkbearer | Stacks (max 3): +1 damage taken from lightning per stack. At 3 stacks it discharges for 6 damage and all stacks clear. |
| **Blinded** | Sparkbearer | Deals −2 damage and cannot use reactions. |
| **Terrified** | Orckin Warlord | **v4.0:** −2 damage dealt **and −1 Movement**, 2 turns. |
| **Irradiated** | Orckin Anomaly | **v4.0:** 2 damage at the start of its turn **and +1 damage taken**, 2 turns. |
| **Staggered** | Beastkin Barbarian | Cannot make opportunity attacks; loses its Bonus Action on its next turn. |
| **Marked** | Beastkin Beastmaster | The Beastmaster's Beast deals +3 damage to this target. |
| **Diseased** | Ghoulkin Fleshweaver | **v4.0:** 2 damage at the start of its turn **and −50% healing received**, 2 turns. |
| **Weakened** | Ghoulkin Fleshweaver | **v4.0 (replaces Withered):** −2 damage dealt, 2 turns. |
| **Hunted** | Ghoulkin Stalker | Takes +2 damage from the Stalker's attacks, 2 turns. |

**Shared conditions:** **Prone** (−2 damage, 1 turn) is used by the Warrior, the Warlord, the Anomaly and the Barbarian; **Bleeding** (3 damage at the start of its turn, 2 turns) is shared by the Warrior and the Barbarian. What matters is that each hero's *collection* feels distinct, not that every condition is exclusive.

### 3.2 Body-type condition flavor & immunities

Conditions are not applied blindly to every body type. Constructs, Undead, and Void entities display thematic condition adaptations or immunities instead of the organic default — for example, turrets and other constructs cannot suffer organic **Bleeding**, and Void entities use thematic states such as **Unraveling**, **Destabilized**, and **Banished** in place of ordinary organic conditions. Check the Enemy Inspection Sheet (§10) for what a given enemy can and cannot suffer before building a plan around a condition.

## 4. The heroes — ready-made, pick 3

There are no races and no classes in v4.0. Each hero is a complete, fixed identity: a mechanic, two passives, one reaction (the Guardian has two — see below), a fixed starting weapon (the basic attack), a starter ability, and a pool of 7 more abilities to unlock. The party is **3 heroes** — from one faction, or mixed in Mercenaries (see §4.4). No duplicates.

### 4.1 The Order heroes

| Hero | HP / +Lv | Move | Basic attack (fixed weapon) | Mechanic |
|---|---|---|---|---|
| **Human Artificer** | 20 / +3 | 5 | Clockwork Repeater — 5, range 6 | **Tech Shield** — at the start of your turn, each ally within 2 hexes gains +2 Temp Shield. Starts each arena with +4 Temp Shield. |
| **Forged Warrior** | 24 / +4 | 4 | Forged Greatblade — 6, range 1 | **Overclock Core** — skill-bar ability (see §5). DR 1 vs physical. Immune to Bleeding and Poisoned. |
| **Dwarf Demolisher** | 20 / +4 | 5 | Long-Barrel Rifle — 5, range 7 | **Demolish** — every attack applies 1 Demolished stack to the target (max 3, +1 damage taken per stack, clears at the start of the target's next turn). |
| **Human Guardian** | 22 / +4 | 5 | Guardian Halberd — 5, range 2 | **Healing Device** — once per arena, when you drop to 0 HP you rally instead: regain (6 + Level) HP, cleanse every condition on yourself, and each adjacent ally gains +4 Temp Shield. DR 1. |
| **Dwarf Alchemist** | 20 / +3 | 5 | Flask Toss — 4, range 5 | **Master Brewer** — skill-bar ability (see §5). |
| **Forged Sparkbearer** | 19 / +3 | 5 | Arc Discharge — 5, range 6 | **Siege Mode** — skill-bar toggle (see §5). Immune to Slowed. |

Passives and reactions per Order hero (all verified working):

- **Artificer** — Passives: **Gadget Feedback** (whenever you use an ability, gain +2 Temp Shield); **Field Repairs** (at the start of your turn, your turret regains 3 HP). Reaction: **Interceptor Drone** (when an ally within 3 hexes takes damage, halve it; cooldown 3 turns).
- **Warrior** — Passives: **Tempered Plate** (reduces physical weapon damage taken by 1); **Momentum** (after you move 3+ hexes in a turn, your next attack deals +2 damage). Reaction: **Retaliatory Plating** (when an adjacent enemy damages you, strike back for 6 damage and apply Bleeding for 2 turns; cooldown 2 turns).
- **Demolisher** — Passives: **Blast Padding** (reduces ranged weapon damage taken by 1); **Powder Burns** (Burning enemies take +2 damage from your attacks). Reaction: **Booby Trap** (when an enemy moves adjacent to you, a trap triggers: 5 damage and Burning for 2 turns; cooldown 2 turns).
- **Guardian** — Passives: **Bulwark Aura** (allies within 3 hexes deal +1 damage); **Dread Aura** (enemies within 2 hexes deal −1 damage). Reactions (two — the only hero with two): **Riposte Guard** (when an adjacent enemy damages an ally, strike back for 6 damage and Taunt the attacker for 1 turn; cooldown 2 turns) and **Intercept** (when an enemy damages an ally, move up to 5 hexes toward the attacker and strike it for 8 damage; 1 charge per arena; always prompts — see §12).
- **Alchemist** — Passives: **Brew Shield** (whenever you use an ability, gain +3 Temp Shield); **Toxicologist** (your Poisoned and Corroded targets take +2 damage from your attacks). Reaction: **Volatile Flask** (when an enemy damages you in melee, apply Corroded for 2 turns; cooldown 2 turns).
- **Sparkbearer** — Passives: **Elemental Cycle** (at the start of each of your turns, attune to Fire or Lightning, alternating each turn, Fire first — Fire: your fire abilities deal +2 damage; Lightning: your lightning abilities apply +1 extra Overload stack); **Grounded** (immune to Slowed). Reaction: **Arc Rebuke** (when an adjacent enemy damages you, discharge for 5 damage and +1 Overload stack on the attacker; cooldown 2 turns).

#### Order hero abilities (starter + pool of 7 more)

Every hero starts with the basic attack + **1 starter ability** (fixed). The other 7 abilities enter the level-up pool (see §7). Each ability lists its two upgrades (tier I, tier II).

- **Artificer** (starter: **Deploy Turret** — Bonus, 1 charge/arena, adjacent hex: summons a Clockwork Turret — 18 HP at Lv1 (+4 per level), range 5, shoots for 6 damage, +1 damage per 3 levels, takes its turn right after yours, cannot move; upgrades: +2 turret damage, turret range +1) · **Incendiary Device** (8, burst 1, range 5, CD 3, Exposed 2) · **Lightning Coil** (7, range 6, CD 2, Slowed 1) · **Grapple Line** (Bonus, swing to any empty hex within 5, no movement spent, CD 2) · **Flash Bang** (4, burst 1, range 5, CD 3, Slowed 1 + target loses its reaction) · **Repair Drone** (Bonus, heal 6 to an ally or your turret within 4, CD 2) · **Smoke Screen** (Bonus, 1-hex smoke zone within 4 for 2 turns; ranged attacks through it deal −2, CD 3) · **Overcharge Shot** (11, range 6, 1 charge/arena, +4 vs Exposed).
- **Warrior** (starter: **Seismic Slam** — 8, adjacent, CD 2, Prone 1; while Overclocked also Bleeding 2) · **Overclock Strike** (9, adjacent, CD 2; while Overclocked hits all adjacent enemies + Bleeding 2) · **Core Vent** (5 to all adjacent enemies + gain 4 Temp Shield, CD 2; while Overheated clears Overheated and +4 damage) · **Crushing Blow** (7, adjacent, CD 2, Bleeding 2; while Overclocked also Prone 1) · **Iron Challenge** (Bonus, pull an enemy within 3 hexes 1 hex toward you; if it ends adjacent it Bleeds 2; while Overclocked pull 2 hexes, CD 2) · **Executioner Blow** (12, adjacent, only vs a Prone or Bleeding enemy; while Overheated usable vs ANY enemy for 10) · **Whirlwind** (6 to all adjacent enemies, CD 3; while Overheated also 2 damage to all adjacent enemies) · **Bulwark Stance** (Bonus, DR 2 until your next turn, cannot be moved; while Overheated also +4 Temp Shield, CD 3).
- **Demolisher** (starter: **Frag Grenade** — 8, burst 1, range 5, CD 3, Burning 2) · **Mortar Shell** (9, range 7, CD 3, Ensnared 1) · **Incendiary Round** (7, range 7, CD 2, Burning 2) · **Double Tap** (two shots of 5, range 7, CD 2 — applies 2 Demolished stacks at once) · **Powder Keg** (Bonus, place a keg in an adjacent hex, 2 charges/arena; explodes at the start of your next turn or when an enemy enters its hex: 8, burst 1, Burning 2) · **Sniper Shot** (11, range 8, 1 charge/arena, +4 vs Ensnared) · **Concussion Blast** (6, range 5, CD 3, push 2) · **Take Cover** (Bonus, +6 Temp Shield to an ally within 4, CD 2).
- **Guardian** (starter: **Guardian's Challenge** — Taunt an enemy within 3 hexes for 1 turn, CD 2; upgrade II also Illuminated 2) · **Aegis Wall** (Bonus, +8 Temp Shield to an ally within 4, CD 2) · **Holy Smite** (9, range 2, CD 2, Illuminated 2) · **Rally Banner** (Bonus, allies within 4 heal 4, CD 3) · **Cleave** (6 to the target and all enemies adjacent to it within 2, CD 3) · **Last Stand** (8, adjacent, only while below half HP, +4 while below half HP) · **Intercept** (move up to 5 hexes toward an enemy that attacked an ally, then strike for 8, 1 charge/arena) · **Judgment** (7, range 2, CD 2, +4 vs Illuminated).
- **Alchemist** (starter: **Healing Draught** — Bonus, heal 8 to an ally within 5, revives a downed ally, CD 2) · **Poison Bomb** (8, burst 1, range 5, CD 3, Poisoned 2) · **Acid Spray** (7, range 4, CD 2, Corroded 2) · **Stoneskin Tonic** (Bonus, +8 Temp Shield to yourself or an ally within 4, CD 3) · **Adrenal Draught** (Bonus, an ally within 4 gains +2 movement and +2 damage until your next turn, CD 3) · **Sleeping Gas** (5, range 4, 2 charges/arena, Poisoned 2 — if the target is ALREADY Poisoned it also falls Asleep 1) · **Volatile Concoction** (11, range 5, 1 charge/arena, +4 vs Corroded) · **Mending Mist** (Bonus, cleanse all conditions from allies within 3, CD 3).
- **Sparkbearer** (starter: **Chain Lightning** — 8, range 6, CD 2, chains to a second enemy within 3 for 5, 1 Overload stack to both) · **Fire Lance** (8, range 7, CD 2) · **Gravitic Crush** (9, range 5, CD 3, Blinded 1) · **Static Field** (Bonus, 1-hex field within 5 for 2 turns: enemies entering take 5 and gain 1 Overload stack, CD 3) · **Overload** (12, range 6, 1 charge/arena, discharges all Overload stacks on the target for +2 per stack) · **Storm Burst** (6, burst 1, range 6, CD 3, 1 Overload stack to each) · **Siphon** (6, range 5, CD 2, you gain Temp Shield equal to the damage dealt) · **Blinding Flash** (4, burst 1, range 5, CD 2, Blinded 1).

### 4.2 The Impure heroes

Survivors of an ancient meteor strike that twisted land and flesh alike. Grey-skinned Orckin, feral Beastkin, and flesh-consuming Ghoulkin win through **ADAPTATION**: their bodies learn from every wound, every kill, every battlefield — mutation is their technology. They face the same 10 arenas and the same enemies as the Order.

| Hero | HP / +Lv | Move | Basic attack (fixed weapon) | Mechanic |
|---|---|---|---|---|
| **Orckin Warlord** | 21 / +4 | 5 | Commander's Blade — 5, range 1 | **Goblin Squire** — starts each arena with his Goblin Squire pet (10 HP +2/level, Rusty Dagger 3, range 1, speed 5, +1 damage per 3 levels; acts right after the Warlord). |
| **Orckin Anomaly** | 24 / +4 | 4 | Mutant Slam — 6, range 2 (spear reach; OA threat is still adjacent-only) | **Unstable Mutation** — **Thorns 3** (+3 every 3 levels: Lv1 3, Lv4 6, Lv7 9, Lv10 12; melee attackers take it back) and enemies adjacent to him become **Irradiated** at the start of their turn. |
| **Beastkin Barbarian** | 22 / +4 | 6 | Greataxe — 6, range 1 | **Unstoppable** — never provokes opportunity attacks, including with ranged attacks while adjacent; ignores difficult terrain. |
| **Beastkin Beastmaster** | 19 / +4 | 5 | Hunting Bow — 4, range 6 | **Beast Bond** — starts each arena with his Beast pet (16 HP +3/level, Savage Bite 6, range 1, speed 6, +1 damage per 3 levels, regenerates 2 HP at the start of its own turn; acts right after the Beastmaster). |
| **Ghoulkin Fleshweaver** | 18 / +4 | 5 | Blood Lash — 4, range 4, **costs 2 HP** | **Blood Magic** — ALL his abilities cost blood (own HP), including his basic attack; when anyone dies (ally or enemy) he heals 4 HP (6 with Malleable Flesh). |
| **Ghoulkin Stalker** | 17 / +4 | 6 | Twin Daggers — 5, range 1 | **Ravenous Feast** — whenever a unit dies within 4 hexes of him, he heals 3 HP and gains +1 damage until the end of his next turn. |

Passives and reactions per Impure hero (all verified working):

- **Warlord** — Passives: **Battle Command** (allies within 3 hexes deal +1 damage); **Intimidating Presence** (enemies within 2 hexes deal −1 damage). Reaction: **Covering Blow** (when an ally within 3 hexes is attacked, strike the attacker for 5; CD 2).
- **Anomaly** — Passives: **Massive Frame** (immune to push/pull); **Mutant Resistance** (immune to debuffs/conditions). Reaction: **Acidic Spew** (when an ally within 3 hexes is attacked, spray acid at the attacker for 5; CD 2).
- **Barbarian** — Passives: **Greater Beastkin Regeneration** (heal 2 HP at the start of your turn); **Primal Fury** (+2 damage while below half HP). Reaction: **Brutal Counter** (when hit in melee, counter-attack for 5; CD 2).
- **Beastmaster** — Passives: **Hunter's Mark** (your attacks apply **Marked** for 2 turns — the Beast deals +3 damage to Marked targets); **Beast Care** (the Beast regenerates 2 HP at the start of your turn, and you regenerate 1 HP). Reaction: **Protective Snarl** (when the Beast is attacked, shoot the attacker for 4; CD 2).
- **Fleshweaver** — Passives: **Malleable Flesh** (healing you do is increased by 2 — applies to Mend Flesh, Leech, Blood Tithe, Death Feast and Reconstruct); **Thick Blood** (DR 1 — takes 1 less damage from attacks). Reaction: **Blood Shield** (when an ally within 3 hexes is attacked, spend 2 HP to grant that ally +4 Temp Shield; CD 2).
- **Stalker** — Passives: **Bloodscent** (+2 damage against enemies below half HP); **Undying Hunger** (when he kills an enemy, he gains +4 Temp Shield). Reaction: **Grave Mist** (when he is attacked, negate the attack entirely and gain +1 damage on his attacks until the end of his next turn; CD 3, upgrades never reduce the cooldown; Upgrade I +2, Upgrade II +3). (Redesigned 2026-12-07: Lone Wolf, Death Feast, Assassin's Focus and Shadow Step are gone.)

#### Impure hero abilities (starter + pool of 7 more)

- **Warlord** (starter: **Rallying Cry** — Bonus, CD 2: allies within 4 gain +4 Temp Shield) · **Terrifying Roar** (3 to all enemies within 3 + Terrified 2, CD 3) · **Commanding Strike** (6, range 1, CD 2; one ally within 3 makes a **free basic attack** against the same target — the ally must be in range with its own basic attack; if the ally is the Fleshweaver, the free attack costs 2 HP, and if paying would drop him below 1 HP the free attack does not happen) · **Flanking Orders** (Bonus, CD 2: one ally within 4 moves up to 3 hexes — off-turn movement never provokes OAs) · **Execution Order** (9, range 1, CD 2; +3 vs Terrified) · **War Banner** (1 charge/arena, CD 3: plant a banner on a hex within 2; allies within 3 of it deal +2 damage for 3 turns) · **Crushing Command** (7, range 1, CD 2, Prone 1) · **Goblin Gambit** (Bonus, CD 2: the Goblin Squire moves up to 4 hexes and attacks a target within 6 for 4).
- **Anomaly** (starter: **Acid Vomit** — 6, burst 1, range 3, CD 2, **costs 2 HP**, Irradiated 2) · **Sweeping Slam** (7 to ALL enemies within 2 hexes — his full spear reach, CD 2) · **Radioactive Roar** (enemies within 2 become Irradiated 2, CD 3) · **Mutant Charge** (charge, CD 2: move up to 3 hexes toward an enemy within 4, then 8 + Prone 1) · **Flesh Knit** (Bonus, CD 3: heal self 6) · **Unstable Eruption** (8 to enemies within 1 + Irradiated, CD 3, **costs 3 HP**) · **Spiked Growth** (Bonus, CD 2: +4 Temp Shield and +3 Thorns until your next turn) · **Devour** (8, range 2, CD 3; if the target dies, heal 6).
- **Barbarian** (starter: **Javelin Throw** — Bonus, CD 2: 3 at range 5 + Bleeding 2; his ranged attacks never provoke OAs) · **Piercing Javelin** (5, range 5, CD 2, Bleeding 2; the javelin pierces through, dealing 3 to an enemy adjacent to the target) · **Bull Rush** (charge, CD 2: move up to 3 hexes toward an enemy within 4, then 7 + push 2 + Prone 1) · **Whirlwind** (6 to ALL adjacent enemies, CD 3) · **Gore** (8, range 1, CD 2, **Staggered 2** — the target cannot make OAs and loses its Bonus Action on its next turn) · **Second Wind** (Bonus, CD 3: heal self 6) · **Skirmish Throw** (Bonus, CD 2: 3 at range 5 + Bleeding 2, then move up to 2 hexes) · **Executioner's Javelin** (7, range 5, CD 3, Bleeding 2; +3 vs below-half HP). His kit splits cleanly: melee is high upfront damage (greataxe 6, Gore 8, Whirlwind 6, Bull Rush 7), ranged is lower upfront damage + Bleeding.
- **Beastmaster** (starter: **Snare Shot** — 4, range 6, CD 2, Marked 2) · **Piercing Arrow** (6, range 6, CD 2) · **Beast Mend** (Bonus, CD 2: heal the Beast for 8) · **Beast Hide** (Bonus, CD 3: the Beast gains +6 Temp Shield and DR 1 until your next turn) · **Volley** (4, burst 1, range 5, CD 3, Marked) · **Call the Beast** (1 charge/arena, CD 3: summon or revive the Beast at full HP adjacent to you; if it is alive, heal it to full) · **Tracking Shot** (5, range 6, CD 2; if the target is Marked, the Beast immediately attacks it for free — the Beast must be adjacent to the target) · **Killing Blow** (9, range 6, CD 3; +4 vs Marked). His attacks are weak but mark the prey; the Beast does the heavy killing — and the Beast is fragile on purpose, kept alive only by Beast Mend / Beast Hide.
- **Fleshweaver** (starter: **Mend Flesh** — Bonus, CD 2, **costs 2 HP**: heal an ally within 4 for 8 — 10 with Malleable Flesh) · **Blood Boil** (6, range 4, CD 2, **costs 2 HP**, Diseased 2) · **Withering Touch** (5, range 1, CD 2, **costs 2 HP**, **Weakened** 2 — v4.0 name for the old Withered) · **Flesh Wall** (Bonus, CD 3, **costs 3 HP**: an ally within 4 gains +8 Temp Shield) · **Bone Splinters** (7, burst 1, range 4, CD 3, **costs 3 HP**, Diseased) · **Leech** (6, range 4, CD 2, **costs 2 HP**; you heal 4 — 6 with Malleable Flesh) · **Reconstruct** (1 charge/arena, CD 3, **costs 4 HP**: revive a fallen ally within 4 at half HP + 2 from Malleable Flesh) · **Blood Plague** (all enemies within 2 become Diseased 2, CD 3, **costs 3 HP**).
- **Stalker** (starter: **Off-Hand Slash** — Bonus, CD 1: 4, range 1 — the second dagger, so the two-dagger identity is there from level 1) · **Twin Strike** (7, range 1, CD 2) · **Lure** (Bonus, CD 2: pull an enemy within 4 hexes 2 hexes toward you — sets up the duel) · **Throat Cut** (8, range 1, CD 2, Hunted 2) · **Blood Bite** (7, range 1, CD 3; you heal 4) · **Shadowstep** (Bonus, CD 2: move up to 4 hexes) · **Death Mark** (Bonus, CD 3: an enemy within 4 becomes Hunted 2) · **Assassin's Blow** (11, range 1, CD 3; +4 if the target is Hunted or below half HP).

#### Pets — Goblin Squire & Beastmaster's Beast

Both pets scale with their owner's level (like the Artificer's turret) and act right after their owner. Neither counts against the hero's 8-ability pool. In v4.0, pets use a distinct **turquoise HP bar + emblem** so they never blend in with heroes (see §10).

| Pet | Owner | HP | Basic | Speed | Notes |
|---|---|---|---|---|---|
| Goblin Squire | Orckin Warlord | 10 + 2/level | Rusty Dagger — 3, range 1 | 5 | Damage +1 per 3 levels. |
| Beastmaster's Beast | Beastkin Beastmaster | 16 + 3/level | Savage Bite — 6, range 1 | 6 | Damage +1 per 3 levels. Regenerates 2 HP at the start of its own turn. Fragile on purpose — it needs Beast Mend / Beast Hide. |

### 4.3 The Ascended heroes

Followers of nature and celestial karma, opposing both Order technology and Impure mutation. The Ascended reject crude machinery and pursue soul and nature transcendence — weathered ivory-and-gold robes, ancient starlight mysticism, living bark-and-leaf hybrids (Woodfolk), and angelic winged humans (Aetherborn). Their faction identity is **field control and movement**: they win by owning space, repositioning the fight, and letting karma catch up with the enemy — not by out-armoring the Order or out-mutating the Impure.

| Hero | Role |
|---|---|
| **Elf Karmic Archer** | Ranged archer — patient, precise judgment from range; punishes enemies for what they have already done. |
| **Elf Dawn Prophet** | Prophetic support — foresight and guidance for the party; the Ascended answer to the Oracle's seer role. |
| **Woodfolk Wildshaper** | Shapeshifter — fights in humanoid form and transforms into a **Bear Form / Beast** form, trading reach and finesse for raw primal bulk. |
| **Woodfolk Thornwarden** | Sylvan warden — living thorn-and-bark control of the battlefield; holds ground the forest claims. |
| **Aetherborn Mystic** | Celestial caster — starlight mysticism and field control from the back line. |
| **Aetherborn Starcaller** | Celestial caller — conjures starlight and commands the field; the Ascended's radiant heavy caster. |

> **No numbers are listed for the Ascended here on purpose.** HP, movement, basic-attack numbers, ability lists, passives, and reactions for these six heroes are shown in-game (Hero Inspection Sheet, §10) and are not duplicated in this manual, so nothing here can drift out of date or be guessed wrong. The roles above are the accurate, confirmed summary: two Elves, two Woodfolk, two Aetherborn — six heroes, pick 3, same party rules as the other factions.

### 4.4 Mercenaries — the 4th playable faction (v4.0)

- **Cross-faction trio:** Mercenaries automatically rolls **1 random hero from each of the 3 factions** (Order + Impure + Ascended) — one of each, no duplicates, no same-faction trio.
- **Reroll Random Trio button:** don't like the roll? Press **Reroll Random Trio** to roll a new 1+1+1 trio before starting.
- **Free customization:** after the roll, you can freely customize **any slot** from **all 18 heroes** — swap any rolled hero for any other hero, from any faction. The random roll is a starting point, not a lock-in.
- Mercenaries use the same level-up, cost, OA, and objective rules as every other faction. Pets, skill-bar mechanics, and blood costs travel with their heroes (a Mercenary Fleshweaver still pays blood; a Mercenary Artificer still brings a turret).

## 5. Skill-bar mechanics

Mechanics that live on the skill bar as abilities (they are not in the level-up pool and cannot be unlearned):

- **Warrior — Overclock Core** (Bonus Action). Gain **Overclocked** until end of turn (+1 Bonus Action, +4 damage on all attacks). When Overclocked ends, you gain **Overheated** for 2 turns (cannot use Overclock Core; Slowed during the first turn). The Warrior is a **rotation** character: every Warrior ability reacts to Overclocked or Overheated (see §4.1).
- **Alchemist — Master Brewer** (Bonus Action, 1 charge per arena). Press it to choose a tonic for your **whole party**: **Vitality** (+6 HP to all allies), **Swiftness** (+2 movement to all allies until end of arena), or **Iron** (+4 Temp Shield to all allies). The choice appears as a prompt when you press the skill.
- **Sparkbearer — Siege Mode** (Bonus Action toggle). While sieged you **cannot move**, but your attacks deal **+2 damage** and gain **+1 range**. Toggle it off to move again. The mechanic box shows whether Siege Mode is ON or OFF.
- **Warlord — War Doctrine** (Bonus Action, 1 charge per arena). Choose one doctrine for the **whole party until end of arena**: **Assault** (+1 damage to all allies), **Fortify** (all allies gain +2 Temp Shield at the start of their turn), or **Swift** (+1 movement to all allies). The choice appears as a prompt when you press the skill.
- **Anomaly — Unstable Surge** (Bonus Action, 1 charge per arena). Until end of turn, your attacks deal **+3 damage** and apply **Irradiated**.
- **Beastmaster — Sic 'Em** (Bonus Action, CD 2). The Beast moves up to 4 hexes and attacks a target within 5 hexes for its basic damage.
- **Fleshweaver — Blood Tithe** (Bonus Action, CD 2). Drain **4 HP from an ally within 4 hexes**; you recover 4 HP (6 with Malleable Flesh). **No blood cost.** The drain cannot drop the ally below 1 HP, and it ignores Temp Shield (direct HP loss, not an attack).

## 6. Turn structure

- Each hero's turn: **1 Action + 1 Bonus Action + free movement** (4–6 hexes, see the tables in §4). There is no Dash — movement is just movement.
- **Basic attack is free of cost** (it uses your Action, like any Action ability, but has no cooldown, charges, or HP cost) — **except the Fleshweaver's Blood Lash, which costs 2 HP** (see §8). Every other ability always has a cost (see §8).
- **Initiative is fixed, not rolled:** Warrior 1, Artificer/Guardian/Demolisher 2, Alchemist/Sparkbearer 3; enemies act at 1, the arena-5 mini-boss at 2, the arena-10 boss at 3. Ties break heroes-first.
- **Fog of war:** you can only target enemies you can see. Moving reveals the board. (Exception: objective warnings and secondary-objective markers are visible even under Fog — see §9.)
- **Opportunity attacks (automatic):** see §11. Threat is always adjacent hexes only; leaving adjacency or making a ranged attack while adjacent provokes one. Automatic — no prompt. Max 1 per round per unit.
- **Reactions:** when a reaction could fire, the game asks **Use or Save** (it never auto-fires). Each hero gets 1 reaction use per round. Enemy reactions work the same way for the player — you decide.
- **Downed:** a hero at 0 HP is downed, not dead. Heal abilities that say they can target a downed ally revive them. If all 3 heroes are down, the run ends (Roguelike) or the mission fails and can be retried (Story Campaign). (Guardian's Healing Device rallies him once per arena instead of going down.)

## 7. Level-up — 3 choices, no tree, no loadout

- After winning an arena (Roguelike) or a mission (Story Campaign), each hero levels up and draws **3 random options**. Each option is either a **NEW ability** (from the hero's pool of 8) or an **UPGRADE** to an already-learned ability (tier I, then tier II — max tier 2).
- You must pick **1 option per hero** before advancing. The Advance button stays disabled until every hero has picked.
- Abilities **accumulate with no limit** — there are no ability slots and no loadout to manage. Upgrades apply immediately (e.g. Seismic Slam 8 → 10 at tier I).
- A maxed-out hero (all 8 abilities at tier 2) draws zero options — never a fake option.

## 8. Ability costs — every non-basic ability costs something

Each non-basic ability has **exactly one** cost — except blood costs, which stack on top of a cooldown or charge (a blood ability has both):

| Cost | Meaning |
|---|---|
| Cooldown (CD) | Cannot be used again for that many of your turns. |
| Charges per arena | A fixed number of uses per arena; they do not refresh until the next arena. |
| Condition gate | Only usable while a condition holds (e.g. only vs a Prone/Bleeding enemy, only while below half HP, only after an enemy attacked an ally). |
| Bonus Action | Uses your Bonus Action for the turn instead of your Action. |
| **Blood cost (own HP)** | Pay the listed HP when you use the ability. **Only the Anomaly and the Fleshweaver have blood costs** — it is their identity, not a general rule (the Alchemist's old HP cost was removed because it made no sense for him). |

**Blood-cost rules (Impure only):**
- **The 1-HP floor:** a blood cost can never kill you — an ability cannot be used if paying would drop you below 1 HP. The same floor applies to a **free** basic attack (e.g. via the Warlord's Commanding Strike): if the Fleshweaver cannot pay the 2 HP without dropping below 1 HP, the free attack simply does not happen.
- **The Fleshweaver pays blood on EVERYTHING**, including his basic attack (Blood Lash, 2 HP). His pool costs: Mend Flesh 2, Blood Boil 2, Withering Touch 2, Flesh Wall 3, Bone Splinters 3, Leech 2, Reconstruct 4, Blood Plague 3.
- **The Anomaly pays blood only on his two most violent abilities:** Acid Vomit 2 HP, Unstable Eruption 3 HP. His basic attack is free.
- Blood costs show on ability cards and on the skill bar as a 🩸 badge (e.g. 🩸2), and in tooltips as "Cost N HP".
- Blood Tithe (Fleshweaver's skill-bar ability) has **no** blood cost — it is a pure HP transfer (see §5).

## 9. Arena objectives, secondary objectives & consumables (v4.0)

### 9.1 Primary arena objectives

- **Eliminate:** defeat all enemies on the board.
- **Waves:** defeat the initial enemies, then survive the reinforcement waves. **Pre-warning:** incoming reinforcement edge hexes are marked `⚠️ W2` **1 round before Wave 2 arrives, even under Fog of War** — you always get a chance to reposition.
- **Capture Zone:** hold the golden capture zone for **2 rounds of control**. While the zone is contested or empty, the counter does not advance. **Zone bonuses:** allies inside the golden zone gain **+3 Temp Shield at turn start** and **+1 Damage while attacking from inside** the zone.
- **Hold the Line (Survive):** defend for **4 rounds**. Reinforcements arrive on **Rounds 2 and 4**, marked `⚠️ R2` / `⚠️ R4` on the edge hexes before they arrive.
- **Boss:** defeat the boss (Arena 5 Mini-Boss or Arena 10 Boss in Roguelike; campaign bosses in Story Campaign).

### 9.2 Special Campaign Objective — Bomb Hold (Order Mission 9, *Hold Until Dawn*)

Defend the **Stabilized Mana Stone** at the center of the board for **4 rounds** against Void Demon waves **until detonation**. The Stone is the objective, not a hero — if it falls, the mission fails. This is the only Bomb Hold objective in the game, and it is Story Campaign only.

### 9.3 Secondary map objectives (non-boss arenas)

In non-boss arenas, **1 optional turquoise marker** appears **off the main path**, visible **even under Fog of War**. It is always one of the following — optional, never required to win:

- **Supply Chest:** stepping on it grants **1 single-use tactical consumable** (`chargesPerArena: 1`), shown in a **turquoise slot on the hotbar**. The consumable is random — one of:
  - **Healing Potion** — +10 HP, Bonus Action.
  - **Shield Flask** — +8 Temp Shield, Bonus Action.
  - **Shrapnel Bomb** — Range 4, 1-hex AoE, 6 damage, Bonus Action.
  - **Action Tonic** — +1 Action, Free Action.
  - The consumable lasts for that arena only (1 charge per arena) and is gone whether you use it or not when the arena ends.
- **Ancient Shrine:** stepping on it grants an **arena-wide party buff** for the rest of the arena — one of:
  - **Shrine of Valor:** +2 Damage to all allies.
  - **Shrine of Aegis:** +5 Temp Shield immediately, plus +2 Temp Shield per turn to all allies.

## 10. Tactical UX & combat polish (v4.0)

- **Enemy Inspection Sheet:** select any enemy on the battlefield to inspect its stats, mechanics, abilities, and reactions directly — encounters are tactical rather than guesswork. Check it before committing to a condition plan (see §3.2 for body-type immunities).
- **Pet Visual Identification:** player pets and summons — the Artificer's **Turret**, the Warlord's **Goblin Squire**, and the Beastmaster's **Beast** — use a distinct **turquoise HP bar + emblem**, so they never blend in with heroes on a crowded board.
- **Charge Pre-Validation:** charge abilities — **Seismic Slam, Shield Bash, Mutant Charge, Bull Rush** — validate reachable adjacent landing hexes **before** spending the Action. If no landing hex is reachable, the charge is refused up front instead of wasting your turn.

## 11. Enemies, bosses, and arenas

### 11.1 Roguelike enemies — 24 enemies, 6 factions

Each enemy faction plays like a hero (basic attack + faction mechanic + abilities):

- **6 enemy factions:** Wild Impure, Order Bandits, Ascended Extremists, Natural Beasts, Unnatural Beasts, Undead.
- **24 enemies** — 4 per faction:
  - **Natural Beasts** — Briarback Quillbeast (27 HP, Thorns 4: attackers adjacent to it take 4 damage back); Dusk Panther (15 HP, speed 8, Momentum: +2 damage after moving 3+ hexes).
  - **Undead** — Corpse-Bloom Horror (26 HP, Death Burst: on death, adjacent units take 5 and are Poisoned); Rattlebone Herald (17 HP, Grave Standard aura: Undead allies within 3 deal +1).
  - **Order Bandits** — Ironclad Sergeant (28 HP, DR 1, Shield Wall reaction halves damage); Renegade Duelist (18 HP, speed 7, reach 2, Riposte reaction).
  - **Ascended Extremists** — Ascended Penitent (22 HP, Martyr's Zeal: +3 damage below half HP); Starlight Inquisitor (16 HP, range 6, Star-Mark: +2 damage vs Illuminated targets).
  - **Wild Impure** — Sporefiend Mutant (24 HP, Spore Leech: heals 2 on hitting a Poisoned target); Gore-Tusk Charger (20 HP, Blood Scent: +2 damage vs Bleeding targets).
  - **Unnatural Beasts** — Void Spitter (16 HP, Void Chill aura: heroes within 1 hex deal −1); Meteor Hound (15 HP, speed 8, Ember Leech: heals 2 on every hit).
- **Arena 5 mini-boss: Grand Marshal Varn.** **Arena 10 boss: Herald of the Fallen Star.**
- Undead with **Deathless Hunger** rise again unless finished by fire or radiant damage — the only place damage types still matter.
- Enemy balance tuning for the redesign: enemy HP growth reduced by 1 per level and enemy base damage reduced by 1 (see VALIDATION.md). Bosses included.

### 11.2 Campaign-exclusive enemies (spoiler-light overview)

These enemies appear **only in the Story Campaign**, never in Roguelike Expedition:

- **The Void Demons** (4 units: **Void Stalker**, **Void Ravager**, **Void Weaver**, **Void Harbinger**): mysterious extraterrestrial shadow entities revealed in the Story Campaign. Their faction mechanic **blights target hexes** and deals **+1 damage to targets on Blight or Irradiated**.
- **Archmage Veylor:** campaign boss of the **Impure Act III finale** (*Mountain Temple*). The hidden truth behind the trilogy — the meteor was a Void terraforming weapon, the Void Demons hide underground because the surface is still toxic to them, and the Impure are a temporary byproduct they intend to wipe out — is revealed through the campaigns, not here.

## 12. Opportunity Attacks & Charges (balance update, 2026-12-06)

Added after the first human playtest, where ranged heroes were "absurdamente mais úteis" than the Forged Warrior — ranged heroes killed everything before he arrived. The fix is threat + closing distance, not a map change.

### Opportunity Attacks (OA)

- **Threat is ALWAYS adjacent hexes only** — range 1, regardless of weapon reach. The Guardian's halberd (range 2) threatens adjacent hexes only; a ranged weapon does not threaten at all.
- **Two triggers:** (a) a unit **moves out of a hex adjacent to an enemy**; (b) a unit **makes a ranged attack (range > 1) while adjacent to an enemy**. Melee and reach attacks (range ≤ 2) never provoke.
- **Each adjacent threatening enemy** that has not used its OA this round makes one OA. **Max 1 OA per round per unit** — the budget resets at the start of that unit's own turn.
- **Damage = the attacker's basic attack fixed damage, always hits, no dice** — exactly what a basic attack would deal in that situation (including situational bonuses such as Pack Hunt). OAs do **not** consume the unit's reaction (reactions are a separate budget, still prompted).
- **Automatic — no prompt.** When an OA fires you see a floating **"⚔️ OPPORTUNITY ATTACK!"** label over the target, a gold slash across the target hex, a combat-log line, and a sword sound.
- **Applies to heroes AND enemies.** A charge's movement follows normal OA rules — a charging hero can be OAed by bystanders on the way in.
- If an OA knocks the attacker out before a ranged attack lands, the attack never happens (the Action was already spent — the attacker committed).

### Charges

- **Seismic Slam** (Forged Warrior starter): **Action, CD 2, target within 4 hexes.** The Warrior moves up to **3 hexes** toward the target, stopping adjacent, then slams for **8 damage** and knocks the target **Prone** for 1 turn. If already adjacent, it just slams. **While Overclocked:** also applies **Bleeding** for 2 turns. (The charge can detour around terrain, so a 3+ hex path also triggers the Warrior's **Momentum** passive, +2 damage — and marks Momentum as spent, like any other attack.)
- **Shield Bash** (Human Guardian): **Action, CD 2, target within 4 hexes.** The Guardian moves up to **3 hexes** toward the target, stopping adjacent, then bashes for **7 damage** and **Taunts** the target for 1 turn (it must attack the Guardian if able). If the target cannot be reached within 3 hexes of movement, the bash fails with a log line and no damage.
- **Mutant Charge** (Orckin Anomaly): **Action, CD 2, target within 4 hexes.** The Anomaly moves up to **3 hexes** toward the target, stopping adjacent, then slams for **8 damage** and knocks the target **Prone** for 1 turn. Same shape as Seismic Slam, different hero: the difference is the effect and the role (the Anomaly is a radioactive brute, not a wall).
- **Bull Rush** (Beastkin Barbarian): **Action, CD 2, target within 4 hexes.** The Barbarian moves up to **3 hexes** toward the target, stopping adjacent, then gores for **7 damage**, pushes the target **2 hexes**, and knocks it **Prone** for 1 turn. The push is the difference — Bull Rush repositions, the other two charges do not.
- **Charge Pre-Validation (v4.0):** all four charges validate reachable adjacent landing hexes **before** spending the Action (see §10).
- The AI uses charges too: an enemy (or a hero driven by the game's own logic) uses a charge when the target is out of basic range but within charge range.

## 13. Intercept as a reaction, Last Stand rework & the OA off-turn ruling (2026-12-06)

Both changes came from Renato's playtest #2 (Guardian + Alchemist + Sparkbearer).

### Intercept (Guardian) — Action → Reaction

- **Trigger:** an ally is damaged (`on_ally_damaged`, the same trigger as Riposte Guard).
- **Effect:** move up to **5 hexes** toward the attacker, then strike it for **8 damage**. Upgrades unchanged: I +2 damage, II +1 charge per arena.
- **Cost:** **1 charge per arena** (kept). Uses the reaction budget (1/round) and **ALWAYS prompts** ("Use Intercept? [Use] [Save]"), like every reaction.
- **Overlap:** when an ally is hit and the Guardian has both Riposte Guard and Intercept available, the player is prompted for **each in turn** and picks which to use (or saves both). Riposte prompts first (it is first in the Guardian's reaction list); declining it offers Intercept next. Approving one spends the round's reaction budget, so the other is not offered afterwards.
- **The Intercept movement never provokes OAs** (see the ruling below) — it uses a no-OA charge path.

### OA ruling — off-turn movement never provokes

**Renato's ruling:** movement outside the unit's own turn NEVER provokes an opportunity attack. Only voluntary movement on the unit's own turn provokes — including charge movement (a charge is the unit's own Action). Verified in the engine: OAs fire only from `executeMove` (own-turn movement) and `moveTowardForCharge` (charges, which pass no `noOA` flag). Pushes (`pushTargetBackward`), pulls (`pullTargetToward`) and the Intercept reaction move (which passes `{noOA: true}`) never call the OA check. The old dead Intercept-Action machinery (`intercept_strike` effect, `requiresAttackedAlly`, `_attackedAllyThisRound` tracking) was removed.

### Last Stand (Guardian) — reworked to pure defense ("hold the ground")

The old version showed "Always hits for 8 damage" but always dealt at least 12 — the wounded gate and the +4 bonus shared the same threshold, so the +4 always applied. Renato: don't just fold the +4 in, REDO it — the wounded condition was a fake mechanic that only changed the number.

- **PURE DEFENSE — no damage at all.** **Action.** Gain **+6 Temp Shield** on yourself.
- **Trade-off:** you **cannot move on your next turn** (self-Ensnared, duration 2 — the same duration the engine uses for "until your next turn" effects; it ticks down at the end of each of your turns, so it is active through your next turn and gone after).
- **Gate:** only usable while **below half HP** (Upgrade II: below 3/4 HP). The old `bonusDamageWhenWounded` (+4) is deleted.
- **Cooldown: NONE** — the wounded gate + the root + the Action cost are the limiters.
- **Upgrades:** I **+2 Temp Shield** (was +2 damage); II usable below 3/4 HP instead of half (kept, and it still moves the gate).

## 14. What was removed vs the old builds

- **Elemental damage resistance** — gone from heroes, enemies, and the Alchemical Adaptation handler (deleted).
- **Own-HP ability costs** — gone from the Order redesign (the old HP-cost abilities — Overcharge Shot, Sniper Shot, Overload, Volatile Concoction — now cost 1 charge per arena). They **returned in 2026-12-07 for the Impure only** (Anomaly + Fleshweaver), where they are the identity — see §8.
- **Damage-type words in ability text** — abilities show only the damage number.
- **Stoneform** (Demolisher mechanic) — replaced by **Demolish**.
- **Magnetic Polarity** (Sparkbearer mechanic + turn-start prompt) — replaced by **Siege Mode** (skill-bar toggle).
- **Turn-start choice prompts** — gone. Mechanics that used to prompt (Overclock, Master Brewer) are now skill-bar abilities you press when you want them. The only prompt left is the Master Brewer tonic choice, which appears when you press the skill.
- **Old reactions** (Interceptor Drone halving your own damage, Blast Shielding, Smoke Veil) — replaced by the ally-protection and counter reactions in §4.
- **Sundered and Withered** (v4.0) — merged into Exposed and Weakened respectively (see §3.1).

## 15. Audio & credits

- **Music:** 6 licensed orchestral/ambient tracks by **Kevin MacLeod (incompetech.com)**, used under **Creative Commons Attribution 4.0 International (CC BY 4.0)** — including `music_void_combat.mp3` and `music_campaign_briefing.mp3`. See `MUSIC.md` for the full track list, attribution, and license text.
- **Sound effects:** custom combat SFX and detonation audio, with volume sliders and a mute toggle in-game.
- **Attribution (also shown in the in-game credits):** "Darkness is Coming", "Volatile Reaction", "Strength of the Titans" and "Hero Down" by Kevin MacLeod (incompetech.com), licensed under CC BY 4.0 — http://creativecommons.org/licenses/by/4.0/
