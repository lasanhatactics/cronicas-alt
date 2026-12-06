# Chronicles of the Arena — ALT Mechanics Manual

> **ALT TEST VERSION** — an alternative test build branched from v3 (2026-12-06). **Not v4; v3 is untouched.** This manual describes the ALT system only. If something here contradicts the v3 manual, this one is right for this build.

## 1. The fixed-damage core — no d20, ever

- **Every attack always hits.** There is no attack roll, no hit chance, no Armor Class, and no saving throw anywhere in the game.
- **All damage is fixed.** A number on an ability is the damage it deals — no dice are rolled for damage, healing, or anything else. (The only randomness left is which enemies, layouts and objectives appear, and which 3 level-up options you draw.)
- **Defense is a health pool plus mechanics:** Max HP, Temp Shield, Damage Reduction, resistances (−50%), and abilities that halve or negate damage. Nothing dodges.
- Combat is turn-based on a **15×13 hex grid**, 3-hero party, 10 arenas, fog of war, waves and objectives (eliminate / survive / capture / boss).
- **There is no loot system** (same as v3 — runes and equipment loot were removed). Progression is the level-up choice only (see §5).

## 2. The heroes — ready-made, pick 3 of 6

There are no races and no classes in ALT. Each hero is a complete, fixed identity: a mechanic, passives, one reaction, a fixed starting weapon (the basic attack), a starter ability, and a pool of 7 more abilities to unlock. The party is **3 heroes chosen from the 6 Order heroes** — no duplicates. The Order is the only faction for now (Impure and Ascended heroes come later); **Mercenaries are removed entirely** — a random party contradicts the point of the experiment, which is choosing 3 of 6 deliberately.

| Hero | HP / +Lv | Move | Basic attack (fixed weapon) | Mechanic |
|---|---|---|---|---|
| **Human Artificer** | 20 / +3 | 5 | Clockwork Repeater — 5 piercing, range 6 | **Tech Shield** — at the start of your turn, each ally within 2 hexes gains +2 Temp Shield |
| **Forged Warrior** | 24 / +4 | 4 | Forged Greatblade — 6 slashing, range 1 | **Overclock Core** — once per arena, at the start of your turn you may Overclock: +1 Bonus Action and +4 damage on all attacks until end of turn, then Slowed for 1 turn |
| **Dwarf Demolisher** | 20 / +4 | 5 | Long-Barrel Rifle — 5 piercing, range 7 | **Stoneform** — ignore the first forced movement (push or pull) against you each round, and ignore the first Prone you would suffer each arena |
| **Human Guardian** | 22 / +4 | 5 | Guardian Halberd — 5 slashing, range 2 | **Healing Device** — once per arena, when you drop to 0 HP you rally instead: regain (6 + Level) HP, cleanse every condition on yourself, and each adjacent ally gains +4 Temp Shield |
| **Dwarf Alchemist** | 20 / +3 | 5 | Flask Toss — 4 acid, range 5 | **Alchemical Adaptation** — when you take damage of a new type, your body adapts: you resist that damage type (−50%) for 2 turns |
| **Forged Sparkbearer** | 19 / +3 | 5 | Arc Discharge — 5 lightning, range 6 | **Magnetic Polarity** — at the start of each of your turns choose a polarity: **Attract** (enemies within 3 hexes are pulled 1 hex toward you) or **Repel** (enemies that end their movement adjacent to you are pushed 1 hex away) |

Passives, reactions and defenses per hero:

- **Artificer** — Passives: **Tuned Mechanisms** (weapons deal +1 damage — basic attack hits for 6); **Gadget Feedback** (whenever you use an ability, gain +2 Temp Shield). Reaction: **Interceptor Drone** (when you take damage, halve that damage; cooldown 3 turns). Starts each arena with **+4 Temp Shield**.
- **Warrior** — Passives: **Tempered Plate** (reduces physical weapon damage taken by 1); **Magnetic Grip** (weapons deal +1 damage — basic attack hits for 7). Reaction: **Retaliatory Plating** (when an adjacent enemy damages you, strike back with a fixed-damage counter-attack; cooldown 2 turns). **DR 1** against all damage, **immune to Bleeding and Poisoned**, **resists Cold and Poison (−50%)**.
- **Demolisher** — Passives: **Blast Padding** (reduces ranged weapon damage taken by 1); **Demolition Expert** (weapons deal +1 damage — basic attack hits for 6). Reaction: **Blast Shielding** (when you take damage, halve that damage; cooldown 3 turns). **Resists Fire (−50%)**.
- **Guardian** — Passives: **Bulwark Aura** (allies within 3 hexes deal +1 damage); **Dread Aura** (enemies within 2 hexes deal −1 damage). Reaction: **Riposte Guard** (when an adjacent enemy damages you, strike back with a fixed-damage counter-attack; cooldown 2 turns). **DR 1** against all damage.
- **Alchemist** — Passives: **Brew Shield** (whenever you use an ability, gain +3 Temp Shield); **Potent Brews** (your damaging abilities deal +1 damage — basic attack hits for 5, and every damaging ability +1). Reaction: **Smoke Veil** (when you take damage, halve that damage; cooldown 3 turns). **Resists Poison and Acid (−50%)**.
- **Sparkbearer** — Passives: **Core Resonance** (your damaging abilities deal +1 damage — basic attack hits for 6, and every damaging ability +1); **Faraday Plating** (reduces ranged weapon damage taken by 1). Reaction: **Arc Rebuke** (when an adjacent enemy damages you, strike back with a fixed-damage counter-attack; cooldown 2 turns). **Immune to Poisoned**, **resists Lightning and Fire (−50%)**.

### Hero abilities (starter + pool of 7 more)

Every hero starts with the basic attack + **1 starter ability** (fixed). The other 7 abilities enter the level-up pool (see §5). Upgrades are listed in §5.

- **Artificer** (starter: **Incendiary Device** — 8 fire to a 1-hex burst, range 5, cooldown 3) · Lightning Coil (7 lightning, range 6, CD 2, Slowed 1) · Deploy Clockwork Turret (Bonus, 1×/arena, range 3 — summons a turret: 18 HP at Lv1 (+4 per level), range 6, shoots for 8 piercing, cannot move) · Repair Drone (Bonus, heal 7 + 4 Temp Shield, range 4, CD 2) · Flash-Bang Device (4 radiant, range 5, CD 3, Weakened 2) · Grapple Line (5 piercing, range 5, CD 2, pull 2) · Smoke Screen (Bonus, self, +6 Temp Shield, CD 3) · Overcharge Shot (11 lightning, range 6, costs 3 of your own HP).
- **Warrior** (starter: **Seismic Slam** — 8 bludgeoning, range 1, CD 2, Prone 1) · Overclock Strike (9 slashing, only while you are wounded) · Core Vent (5 fire + gain 6 Temp Shield, only while you are wounded) · Shield Bash (7 bludgeoning, CD 2, Slowed 1, push 1) · Iron Challenge (Bonus, range 3, CD 2, Weakened 2 on the target, gain 6 Temp Shield) · Executioner Blow (12 slashing, only against a Bloodied target — below half HP) · Whirlwind Cleave (6 slashing to up to 2 adjacent enemies, CD 3) · Bulwark Stance (Bonus, self, +10 Temp Shield, CD 3).
- **Demolisher** (starter: **Frag Grenade** — 8 piercing to a 1-hex burst, range 5, CD 3, Bleeding 2) · Mortar Shell (9 bludgeoning, range 7, CD 3, push 2) · Incendiary Round (7 fire, range 7, CD 2, Bleeding 2) · Double Tap (6 piercing, range 7, only against a debuffed target) · Powder Keg (Bonus, 8 fire to a 1-hex burst, range 3, 2×/arena) · Sniper Shot (11 piercing, range 8, costs 2 of your own HP) · Concussion Blast (6 bludgeoning, range 5, CD 3, Prone 1, push 1) · Take Cover (Bonus, +5 Temp Shield to an ally or yourself, range 4, CD 2).
- **Guardian** (starter: **Shield Bash** — 7 bludgeoning, range 1, CD 2, Prone 1) · Rally Banner (Bonus, heal 8, range 4, CD 3) · Aegis Wall (Bonus, +8 Temp Shield to an ally or yourself, range 4, CD 2) · Guardian Challenge (Bonus, range 3, CD 2, Weakened 2 on the target, gain 5 Temp Shield) · Holy Smite (9 radiant, range 2, CD 2, Illuminated 2 — radiant killing blows stop Undead from rising, see §8) · Guardian Cleave (6 slashing to up to 2 adjacent enemies, CD 3) · Last Stand (8 slashing, only while you are wounded, gain 6 Temp Shield) · Intercept Charge (10 slashing, range 5, 1×/arena).
- **Alchemist** (starter: **Healing Draught** — Bonus, heal 8, range 5, CD 2) · Firebomb (8 fire to a 1-hex burst, range 5, CD 3, Bleeding 2) · Acid Spray (7 acid, range 4, CD 2, Weakened 2) · Stoneskin Tonic (Bonus, +8 Temp Shield to an ally or yourself, range 4, CD 3) · Adrenal Draught (Bonus, self, heal 6, CD 3) · Sleeping Gas (5 poison, range 4, 2×/arena, Slowed 2) · Volatile Concoction (11 fire to a 1-hex burst, range 5, costs 3 of your own HP) · Mending Mist (Bonus, self, heal 6 + 4 Temp Shield, CD 3).
- **Sparkbearer** (starter: **Chain Lightning** — 8 lightning, range 6, CD 2, Slowed 1) · Fire Lance (8 fire, range 7, CD 2) · Gravitic Crush (9 arcane, range 5, CD 3, Prone 1) · Magnet Pull (6 arcane, range 5, CD 2, pull 2) · Core Overload (12 lightning, range 6, costs 3 of your own HP) · Static Field (Bonus, self, +7 Temp Shield, CD 3) · Storm Burst (10 lightning to a 1-hex burst, range 6, 1×/arena) · Energy Siphon (6 lightning, range 5, only against a debuffed target).

## 3. Turn structure

- Each hero's turn: **1 Action + 1 Bonus Action + free movement** (4–6 hexes, see the table in §2). There is no Dash — movement is just movement.
- **Basic attack is free of cost** (it uses your Action, like any Action ability, but has no cooldown, charges, or HP cost). Every other ability always has a cost (see §4).
- **Initiative is fixed, not rolled:** heroes act in initiative order 1–3 (Warrior 1, Artificer/Guardian/Demolisher 2, Alchemist/Sparkbearer 3); enemies act at 1, the arena-5 mini-boss at 2, the arena-10 boss at 3. Ties break heroes-first.
- **Fog of war:** you can only target enemies you can see. Moving reveals the board.
- **Opportunity attacks:** a melee hero (or enemy) that walks out of an adjacent enemy's reach is struck for free for basic-attack damage. Ranged weapons cannot make opportunity attacks.
- **Downed:** a hero at 0 HP is downed, not dead. Heal abilities that say they can target a downed ally revive them. If all 3 heroes are down, the run ends. (Guardian's Healing Device, §2, rallies him once per arena instead of going down.)

## 4. Ability costs — every non-basic ability costs something

Each non-basic ability has **exactly one** cost:

| Cost | Meaning |
|---|---|
| **Cooldown (N turns)** | After use, unavailable for N turns. |
| **Charges per arena** | Usable N times per arena, then gone until the next arena. |
| **Own-HP cost** | Pay N of your own HP to use it. |
| **Condition** | Only usable while you are wounded (below full HP), only against a Bloodied target (below half HP), or only against a debuffed target. |

Action abilities use your Action; Bonus abilities use your Bonus Action. A hero with nothing left to do ends their turn; unused movement does not carry over.

## 5. Level-up — 3 random options, no tree, no slots

- **After every won arena, each hero levels up** (level = arenas won + 1, up to 10) and draws **3 random options** from its own ability pool. You must pick exactly 1 option per hero before advancing — nothing is ever auto-picked.
- Each option is either a **NEW ability** (one of the 7 pool abilities you have not learned yet) or an **UPGRADE** of an ability you already know.
- **Upgrades stack to +2 tiers max.** Each tier is one of: **+2 fixed damage**, **−1 cooldown**, or **+1 range** (chosen per ability — see the ability's own upgrade lines in the game). A maxed (+2) ability is never offered as an upgrade again.
- **Abilities accumulate without limit** — there are no slots and no loadout. Everything you learn stays learned for the rest of the run.
- Heroes start each new arena at **full HP** with cooldowns and charges reset.

## 6. Reactions — use it or save it

Reactions **never fire automatically**. When a trigger happens (you take damage, or an adjacent enemy damages you), the game pauses and asks: **Use <reaction>? [Use] [Save]** — with the reaction's description and its cooldown.

- **Recharge:** 1 reaction use per round per hero, plus each reaction's own cooldown in turns (2 or 3).
- Saving costs nothing and you can be asked again next round.
- **Hero reactions:** halve the damage of one attack (Artificer, Demolisher, Alchemist — cooldown 3) or counter-attack for fixed damage (Warrior, Guardian, Sparkbearer — cooldown 2). See §2.
- **Enemy reactions** work the same way (the enemy AI answers them): most halve one attack (cooldown 2–3); the Brute, Varn and the boss counter-attack in melee instead. See §8.

## 7. Defense — HP, shields, reduction, resistance, conditions

- **Temp Shield** absorbs damage before HP. It does not stack-refresh between turns unless an effect grants it.
- **Damage Reduction (DR)** subtracts a flat amount from every hit taken. The Warrior and the Guardian have DR 1; the Warrior's Tempered Plate subtracts 1 more from physical weapon damage, and the Demolisher's Blast Padding / Sparkbearer's Faraday Plating subtract 1 more from ranged weapon damage.
- **Resistance (−50%):** damage of a resisted type is halved (rounded down, minimum 1). Resistances are listed per hero in §2; the Alchemist's Alchemical Adaptation also grants −50% to a newly-taken damage type for 2 turns.
- **Conditions** (no saving throw — they apply whenever the hitting ability says so):

| Condition | Effect |
|---|---|
| **Bleeding** | Loses 3 HP at the start of its turn. |
| **Poisoned** | Loses 2 HP at the start of its turn. |
| **Prone** | Knocked down: standing up costs half your Movement. |
| **Slowed** | −1 hex of Movement. |
| **Ensnared** | Movement halved. |
| **Weakened** | All damage it deals is reduced by 2. |
| **Sundered** | Takes +2 damage from every attack. |
| **Illuminated** | Takes +2 damage from every attack. |

## 8. Enemy factions — they play like heroes

Enemies have a basic attack, a **faction mechanic**, and 1–3 abilities — the same structure as heroes. Arenas 1–4 and 6–9 are single-faction (one enemy faction per arena); the boss arenas are scripted mixed encounters: arena 5 is Grand Marshal Varn with a mixed retinue, arena 10 is the Herald of the Fallen Star with a mixed retinue.

| Enemy faction | Mechanic | Enemies |
|---|---|---|
| **Wild Impure** | Feral Adaptation — when an ally falls, the survivors gain +1 damage and heal 4 HP | Orckin Iron-Vanguard, Impure Blight-Caller |
| **Order Bandits** | Salvage Discipline — when one is slain, each surviving Order Bandit immediately moves up to 3 hexes for free | Order Flintlock Fusilier, **Grand Marshal Varn (mini-boss, arena 5)** |
| **Ascended Extremists** | Purifying Light — their hits leave the victim Illuminated for 2 turns (takes +2 damage from every attack); Ascended deal +2 damage to Illuminated targets | Ascended Sun-Zealot, Ascended Thorn-Archer |
| **Natural Beasts** | Pack Hunt — +2 damage against a hero adjacent to another Natural Beast, and +2 damage after moving 4+ hexes in a turn | Mutated Crater-Warg, Deep-Vein Giant Spider |
| **Unnatural Beasts** | Meteor Corruption — every hex they leave behind turns blighted for 2 turns; heroes entering a blighted hex take 3 shadow damage | Meteor Crater Brute, **Herald of the Fallen Star (boss, arena 10)** |
| **Undead** | Deathless Hunger — the first time each arena an Undead enemy is reduced to 0 HP, it rises again at half HP. Only a **radiant or fire killing blow** keeps it down | Feral Ghoul Scavenger, Pale Revenant |

Enemy numbers (base, before arena scaling — see §9): basic attacks deal 4 fixed damage (Brute 6, Varn 5, Herald 6); damage abilities deal 4–7 (Brute 7, Zealot's Smite 6, Herald's abilities 5–7). Enemy damage abilities are mostly on a 2-turn cooldown; a few are on 3 (the Brute's boulder, the Zealot's burst, the Herald's starfall).

Enemy reactions: Warg, Ghoul, Fusilier, Orckin, Revenant, Zealot and the Herald halve one attack (cooldown 2–3); the Brute and Varn counter-attack in melee (cooldown 2). The Thorn-Archer and the Blight-Caller have no reaction. The Blight-Caller heals an ally for 3 (Mend, cooldown 2); Varn can also bark a decree (bonus, cooldown 3) ordering an ally to make a free weapon attack.

## 9. Arenas, objectives & scaling

- **10 arenas.** Maps are 15×13 hexes. Arena 5 is the mini-boss (Grand Marshal Varn, 36 base HP); arena 10 is the final boss (Herald of the Fallen Star, 88 base HP).
- **Objectives:** most arenas are **Exterminate** (kill the warband). Some roll a special objective instead: **Survive** (hold 5 rounds — reinforcements arrive), **Waves** (2 waves, no HP or resource recovery between them), or **Capture** (hold the central landmark for 3 rounds). Boss arenas are always "defeat the boss and its retinue".
- **Encounter composition:** 2 front-line enemies + 1 back-line/archer, + a healer from arena 4, + an extra front-line enemy from arena 8. The first front-line enemy is Elite from arena 2 (Elite: +10 HP).
- **Enemy scaling:** HP = base HP + HP-per-level × (arena − 1); damage +1 per 3 arenas. Heroes scale the same way on HP (base HP + HP-per-level × (level − 1)) and grow through level-up abilities and upgrades instead of gear.
- **Balance:** tuned so a reasonable party can complete all 10 arenas (see the tuning log in `VALIDATION.md`, ALT section). Early arenas are reliable wins; the boss arenas — 5 (Varn) and 10 (Herald) — are the hardest fights but fair. Balance was verified with automated playthroughs only, not by human playtesting yet.

## 10. What is NOT in this version

- **No d20 system** — no attack rolls, no hit chance, no Armor Class, no saving throws, no critical hits on a natural 20.
- **No races, no classes, no talent tree, no ability slots/loadout.** Heroes are ready-made; abilities accumulate without limit (§5).
- **No Dash, no Shove, no generic basic attack.** Movement is free movement; the only basic attack is each hero's fixed starting weapon.
- **No loot.** No weapon/armor upgrades, no runes, no equipment choices of any kind.
- **No Mercenaries.** Only the Order's 6 heroes exist for now; Impure and Ascended heroes come later.
- **No campaign mode** — comes later, only after the whole game is polished.

## 11. Animations & sound

- **Ranged:** a projectile visibly flies from attacker to target before the hit lands.
- **Melee:** a quick diagonal slash/cut overlay on the target, plus hit shake and floating damage numbers.
- **Magic:** a radial burst on the target.
- **Sound:** sound effects are synthesized WebAudio (Foley engine — bow twang/whoosh, sword swoosh + thud, zap, hit, death). Music is licensed MP3 files in `assets/audio/` (see `MUSIC.md` for full credits): menu "Darkness is Coming" and combat "Volatile Reaction" by Kevin MacLeod (CC BY 4.0), plus victory/defeat stingers (excerpts of "Strength of the Titans" / "Hero Down"). Volume: Music and SFX sliders (0–100) sit next to the 🎵 Music toggle on the party and arena screens; they apply live, persist between sessions, and mute is separate from volume. If an MP3 fails to load, the game falls back to the old synthesized WebAudio loop. The game works silently if audio is unavailable.
- **Art:** all board standees are transparent PNGs (alpha channel, no black rectangles). Portraits are framed and opaque. The 6 hero portraits + standees are new for ALT (see `assets/TRANSPARENCY_CHECK.txt`).
