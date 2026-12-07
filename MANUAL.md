# Chronicles of the Arena — v3.5 Mechanics Manual

> **v3.5** — the new version, branched from v3 (2026-12-06), on the way to v4. **v3 is untouched.** This manual describes the v3.5 system only. If something here contradicts the v3 manual, this one is right for this build.
>
> **Redesign (2026-12-06):** the six heroes were rebuilt around a **condition table** — each hero owns distinct conditions, each ability has a distinct job, and three mechanics live on the **skill bar**. Elemental damage resistance is gone, no ability costs your own HP, and ability text shows only the damage number (no damage-type words).

## 1. The fixed-damage core — no d20, ever

- **Every attack always hits.** There is no attack roll, no hit chance, no Armor Class, and no saving throw anywhere in the game.
- **All damage is fixed.** A number on an ability is the damage it deals — no dice are rolled for damage, healing, or anything else. (The only randomness left is which enemies, layouts and objectives appear, and which 3 level-up options you draw.)
- **Defense is a health pool plus mechanics:** Max HP, Temp Shield, flat Damage Reduction, and abilities that halve or counter damage. Nothing dodges. **There is no elemental resistance** — no hero or enemy resists a damage type, and damage types appear nowhere in ability text (they exist internally only for Deathless Hunger, which is stopped by fire/radiant, and for physical-vs-magical DR).
- Combat is turn-based on a **15×13 hex grid**, 3-hero party, 10 arenas, fog of war, waves and objectives (eliminate / survive / capture / boss).
- **There is no loot system** (same as v3 — runes and equipment loot were removed). Progression is the level-up choice only (see §5).

## 2. The condition table — 16 conditions, one owner each

Every condition belongs to one hero. Tooltips and condition badges show the owner (e.g. "Burning — Demolisher"). Durations tick down at the end of the affected unit's own turn unless noted.

| Condition | Owner | Effect |
|---|---|---|
| **Exposed** | Artificer | Takes +2 damage from every attack. |
| **Slowed** | Artificer | −2 movement. |
| **Prone** | Warrior | Deals −2 damage; stands up at the start of its turn, spending half its movement. |
| **Bleeding** | Warrior | 3 damage at the start of its turn. |
| **Overclocked** | Warrior | Buff: +1 Bonus Action, +4 damage on all attacks, until end of turn. Ends → Overheated. |
| **Overheated** | Warrior | 2 turns. Cannot use Overclock Core. Slowed during the first turn. |
| **Burning** | Demolisher | 3 damage at the start of its turn. |
| **Ensnared** | Demolisher | Cannot move. |
| **Demolished** | Demolisher | Stacks (max 3): +1 damage taken per stack. Clears at the start of the target's next turn. |
| **Taunted** | Guardian | Must attack the Guardian if able. |
| **Illuminated** | Guardian | Takes +2 damage from every attack. |
| **Poisoned** | Alchemist | 2 damage at the start of its turn, and −2 damage dealt. |
| **Corroded** | Alchemist | Takes +2 damage from physical attacks. |
| **Asleep** | Alchemist | Skips its next turn. Wakes up if damaged by an attack or ability (not by its own poison/burn/bleed ticks). |
| **Overloaded** | Sparkbearer | Stacks (max 3): +1 damage taken from lightning per stack. At 3 stacks it discharges for 6 damage and all stacks clear. |
| **Blinded** | Sparkbearer | Deals −2 damage and cannot use reactions. |

## 3. The heroes — ready-made, pick 3 of 6

There are no races and no classes in ALT. Each hero is a complete, fixed identity: a mechanic, two passives, one reaction (the Guardian has two — see below), a fixed starting weapon (the basic attack), a starter ability, and a pool of 7 more abilities to unlock. The party is **3 heroes chosen from the 6 Order heroes** — no duplicates. The Order is the only faction for now (Impure and Ascended heroes come later); **Mercenaries are removed entirely**.

| Hero | HP / +Lv | Move | Basic attack (fixed weapon) | Mechanic |
|---|---|---|---|---|
| **Human Artificer** | 20 / +3 | 5 | Clockwork Repeater — 5, range 6 | **Tech Shield** — at the start of your turn, each ally within 2 hexes gains +2 Temp Shield. Starts each arena with +4 Temp Shield. |
| **Forged Warrior** | 24 / +4 | 4 | Forged Greatblade — 6, range 1 | **Overclock Core** — skill-bar ability (see §4). DR 1 vs physical. Immune to Bleeding and Poisoned. |
| **Dwarf Demolisher** | 20 / +4 | 5 | Long-Barrel Rifle — 5, range 7 | **Demolish** — every attack applies 1 Demolished stack to the target (max 3, +1 damage taken per stack, clears at the start of the target's next turn). |
| **Human Guardian** | 22 / +4 | 5 | Guardian Halberd — 5, range 2 | **Healing Device** — once per arena, when you drop to 0 HP you rally instead: regain (6 + Level) HP, cleanse every condition on yourself, and each adjacent ally gains +4 Temp Shield. DR 1. |
| **Dwarf Alchemist** | 20 / +3 | 5 | Flask Toss — 4, range 5 | **Master Brewer** — skill-bar ability (see §4). |
| **Forged Sparkbearer** | 19 / +3 | 5 | Arc Discharge — 5, range 6 | **Siege Mode** — skill-bar toggle (see §4). Immune to Slowed. |

Passives and reactions per hero (all verified working):

- **Artificer** — Passives: **Gadget Feedback** (whenever you use an ability, gain +2 Temp Shield); **Field Repairs** (at the start of your turn, your turret regains 3 HP). Reaction: **Interceptor Drone** (when an ally within 3 hexes takes damage, halve it; cooldown 3 turns).
- **Warrior** — Passives: **Tempered Plate** (reduces physical weapon damage taken by 1); **Momentum** (after you move 3+ hexes in a turn, your next attack deals +2 damage). Reaction: **Retaliatory Plating** (when an adjacent enemy damages you, strike back for 6 damage and apply Bleeding for 2 turns; cooldown 2 turns).
- **Demolisher** — Passives: **Blast Padding** (reduces ranged weapon damage taken by 1); **Powder Burns** (Burning enemies take +2 damage from your attacks). Reaction: **Booby Trap** (when an enemy moves adjacent to you, a trap triggers: 5 damage and Burning for 2 turns; cooldown 2 turns).
- **Guardian** — Passives: **Bulwark Aura** (allies within 3 hexes deal +1 damage); **Dread Aura** (enemies within 2 hexes deal −1 damage). Reactions (two — the only hero with two): **Riposte Guard** (when an adjacent enemy damages an ally, strike back for 6 damage and Taunt the attacker for 1 turn; cooldown 2 turns) and **Intercept** (when an enemy damages an ally, move up to 5 hexes toward the attacker and strike it for 8 damage; 1 charge per arena; always prompts — see §11).
- **Alchemist** — Passives: **Brew Shield** (whenever you use an ability, gain +3 Temp Shield); **Toxicologist** (your Poisoned and Corroded targets take +2 damage from your attacks). Reaction: **Volatile Flask** (when an enemy damages you in melee, apply Corroded for 2 turns; cooldown 2 turns).
- **Sparkbearer** — Passives: **Elemental Cycle** (at the start of each of your turns, attune to Fire or Lightning, alternating each turn, Fire first — Fire: your fire abilities deal +2 damage; Lightning: your lightning abilities apply +1 extra Overload stack); **Grounded** (immune to Slowed). Reaction: **Arc Rebuke** (when an adjacent enemy damages you, discharge for 5 damage and +1 Overload stack on the attacker; cooldown 2 turns).

### Hero abilities (starter + pool of 7 more)

Every hero starts with the basic attack + **1 starter ability** (fixed). The other 7 abilities enter the level-up pool (see §5). Each ability lists its two upgrades (tier I, tier II).

- **Artificer** (starter: **Deploy Turret** — Bonus, 1 charge/arena, adjacent hex: summons a Clockwork Turret — 18 HP at Lv1 (+4 per level), range 5, shoots for 6 damage, +1 damage per 3 levels, takes its turn right after yours, cannot move; upgrades: +2 turret damage, turret range +1) · **Incendiary Device** (8, burst 1, range 5, CD 3, Exposed 2) · **Lightning Coil** (7, range 6, CD 2, Slowed 1) · **Grapple Line** (Bonus, swing to any empty hex within 5, no movement spent, CD 2) · **Flash Bang** (4, burst 1, range 5, CD 3, Slowed 1 + target loses its reaction) · **Repair Drone** (Bonus, heal 6 to an ally or your turret within 4, CD 2) · **Smoke Screen** (Bonus, 1-hex smoke zone within 4 for 2 turns; ranged attacks through it deal −2, CD 3) · **Overcharge Shot** (11, range 6, 1 charge/arena, +4 vs Exposed).
- **Warrior** (starter: **Seismic Slam** — 8, adjacent, CD 2, Prone 1; while Overclocked also Bleeding 2) · **Overclock Strike** (9, adjacent, CD 2; while Overclocked hits all adjacent enemies + Bleeding 2) · **Core Vent** (5 to all adjacent enemies + gain 4 Temp Shield, CD 2; while Overheated clears Overheated and +4 damage) · **Crushing Blow** (7, adjacent, CD 2, Bleeding 2; while Overclocked also Prone 1) · **Iron Challenge** (Bonus, pull an enemy within 3 hexes 1 hex toward you; if it ends adjacent it Bleeds 2; while Overclocked pull 2 hexes, CD 2) · **Executioner Blow** (12, adjacent, only vs a Prone or Bleeding enemy; while Overheated usable vs ANY enemy for 10) · **Whirlwind** (6 to all adjacent enemies, CD 3; while Overheated also 2 damage to all adjacent enemies) · **Bulwark Stance** (Bonus, DR 2 until your next turn, cannot be moved; while Overheated also +4 Temp Shield, CD 3).
- **Demolisher** (starter: **Frag Grenade** — 8, burst 1, range 5, CD 3, Burning 2) · **Mortar Shell** (9, range 7, CD 3, Ensnared 1) · **Incendiary Round** (7, range 7, CD 2, Burning 2) · **Double Tap** (two shots of 5, range 7, CD 2 — applies 2 Demolished stacks at once) · **Powder Keg** (Bonus, place a keg in an adjacent hex, 2 charges/arena; explodes at the start of your next turn or when an enemy enters its hex: 8, burst 1, Burning 2) · **Sniper Shot** (11, range 8, 1 charge/arena, +4 vs Ensnared) · **Concussion Blast** (6, range 5, CD 3, push 2) · **Take Cover** (Bonus, +6 Temp Shield to an ally within 4, CD 2).
- **Guardian** (starter: **Guardian's Challenge** — Taunt an enemy within 3 hexes for 1 turn, CD 2; upgrade II also Illuminated 2) · **Aegis Wall** (Bonus, +8 Temp Shield to an ally within 4, CD 2) · **Holy Smite** (9, range 2, CD 2, Illuminated 2) · **Rally Banner** (Bonus, allies within 4 heal 4, CD 3) · **Cleave** (6 to the target and all enemies adjacent to it within 2, CD 3) · **Last Stand** (8, adjacent, only while below half HP, +4 while below half HP) · **Intercept** (move up to 5 hexes toward an enemy that attacked an ally, then strike for 8, 1 charge/arena) · **Judgment** (7, range 2, CD 2, +4 vs Illuminated).
- **Alchemist** (starter: **Healing Draught** — Bonus, heal 8 to an ally within 5, revives a downed ally, CD 2) · **Poison Bomb** (8, burst 1, range 5, CD 3, Poisoned 2) · **Acid Spray** (7, range 4, CD 2, Corroded 2) · **Stoneskin Tonic** (Bonus, +8 Temp Shield to yourself or an ally within 4, CD 3) · **Adrenal Draught** (Bonus, an ally within 4 gains +2 movement and +2 damage until your next turn, CD 3) · **Sleeping Gas** (5, range 4, 2 charges/arena, Poisoned 2 — if the target is ALREADY Poisoned it also falls Asleep 1) · **Volatile Concoction** (11, range 5, 1 charge/arena, +4 vs Corroded) · **Mending Mist** (Bonus, cleanse all conditions from allies within 3, CD 3).
- **Sparkbearer** (starter: **Chain Lightning** — 8, range 6, CD 2, chains to a second enemy within 3 for 5, 1 Overload stack to both) · **Fire Lance** (8, range 7, CD 2) · **Gravitic Crush** (9, range 5, CD 3, Blinded 1) · **Static Field** (Bonus, 1-hex field within 5 for 2 turns: enemies entering take 5 and gain 1 Overload stack, CD 3) · **Overload** (12, range 6, 1 charge/arena, discharges all Overload stacks on the target for +2 per stack) · **Storm Burst** (6, burst 1, range 6, CD 3, 1 Overload stack to each) · **Siphon** (6, range 5, CD 2, you gain Temp Shield equal to the damage dealt) · **Blinding Flash** (4, burst 1, range 5, CD 2, Blinded 1).

## 4. Skill-bar mechanics

Three mechanics live on the skill bar as abilities (they are not in the level-up pool and cannot be unlearned):

- **Warrior — Overclock Core** (Bonus Action). Gain **Overclocked** until end of turn (+1 Bonus Action, +4 damage on all attacks). When Overclocked ends, you gain **Overheated** for 2 turns (cannot use Overclock Core; Slowed during the first turn). The Warrior is a **rotation** character: every Warrior ability reacts to Overclocked or Overheated (see §3).
- **Alchemist — Master Brewer** (Bonus Action, 1 charge per arena). Press it to choose a tonic for your **whole party**: **Vitality** (+6 HP to all allies), **Swiftness** (+2 movement to all allies until end of arena), or **Iron** (+4 Temp Shield to all allies). The choice appears as a prompt when you press the skill.
- **Sparkbearer — Siege Mode** (Bonus Action toggle). While sieged you **cannot move**, but your attacks deal **+2 damage** and gain **+1 range**. Toggle it off to move again. The mechanic box shows whether Siege Mode is ON or OFF.

## 5. Turn structure

- Each hero's turn: **1 Action + 1 Bonus Action + free movement** (4–5 hexes, see the table in §3). There is no Dash — movement is just movement.
- **Basic attack is free of cost** (it uses your Action, like any Action ability, but has no cooldown, charges, or HP cost). Every other ability always has a cost (see §6).
- **Initiative is fixed, not rolled:** Warrior 1, Artificer/Guardian/Demolisher 2, Alchemist/Sparkbearer 3; enemies act at 1, the arena-5 mini-boss at 2, the arena-10 boss at 3. Ties break heroes-first.
- **Fog of war:** you can only target enemies you can see. Moving reveals the board.
- **Opportunity attacks (automatic):** see §10. Threat is always adjacent hexes only; leaving adjacency or making a ranged attack while adjacent provokes one. Automatic — no prompt. Max 1 per round per unit.
- **Reactions:** when a reaction could fire, the game asks **Use or Save** (it never auto-fires). Each hero gets 1 reaction use per round. Enemy reactions work the same way for the player — you decide.
- **Downed:** a hero at 0 HP is downed, not dead. Heal abilities that say they can target a downed ally revive them. If all 3 heroes are down, the run ends. (Guardian's Healing Device rallies him once per arena instead of going down.)

## 6. Ability costs — every non-basic ability costs something

Each non-basic ability has **exactly one** cost:

| Cost | Meaning |
|---|---|
| Cooldown (CD) | Cannot be used again for that many of your turns. |
| Charges per arena | A fixed number of uses per arena; they do not refresh until the next arena. |
| Condition gate | Only usable while a condition holds (e.g. only vs a Prone/Bleeding enemy, only while below half HP, only after an enemy attacked an ally). |
| Bonus Action | Uses your Bonus Action for the turn instead of your Action. |

There are **no own-HP costs** anywhere in the redesign. The old HP-cost abilities (Overcharge Shot, Sniper Shot, Overload, Volatile Concoction) now cost 1 charge per arena.

## 7. Level-up — 3 choices, no tree, no loadout

- After winning an arena, each hero levels up and draws **3 random options**. Each option is either a **NEW ability** (from the hero's pool of 8) or an **UPGRADE** to an already-learned ability (tier I, then tier II — max tier 2).
- You must pick **1 option per hero** before advancing. The Advance button stays disabled until every hero has picked.
- Abilities **accumulate with no limit** — there are no ability slots and no loadout to manage. Upgrades apply immediately (e.g. Seismic Slam 8 → 10 at tier I).
- A maxed-out hero (all 8 abilities at tier 2) draws zero options — never a fake option.

## 8. Enemies, bosses, and arenas

- **6 enemy factions**, each playing like a hero (basic attack + faction mechanic + abilities): Wild Impure, Order Bandits, Ascended Extremists, Natural Beasts, Unnatural Beasts, Undead.
- **24 enemies (2026-12-07)** — 4 per faction. The 12 new ones, each with its own mechanic and stat profile:
  - **Natural Beasts** — Briarback Quillbeast (27 HP, Thorns 4: attackers adjacent to it take 4 damage back); Dusk Panther (15 HP, speed 8, Momentum: +2 damage after moving 3+ hexes).
  - **Undead** — Corpse-Bloom Horror (26 HP, Death Burst: on death, adjacent units take 5 and are Poisoned); Rattlebone Herald (17 HP, Grave Standard aura: Undead allies within 3 deal +1).
  - **Order Bandits** — Ironclad Sergeant (28 HP, DR 1, Shield Wall reaction halves damage); Renegade Duelist (18 HP, speed 7, reach 2, Riposte reaction).
  - **Ascended Extremists** — Ascended Penitent (22 HP, Martyr's Zeal: +3 damage below half HP); Starlight Inquisitor (16 HP, range 6, Star-Mark: +2 damage vs Illuminated targets).
  - **Wild Impure** — Sporefiend Mutant (24 HP, Spore Leech: heals 2 on hitting a Poisoned target); Gore-Tusk Charger (20 HP, Blood Scent: +2 damage vs Bleeding targets).
  - **Unnatural Beasts** — Void Spitter (16 HP, Void Chill aura: heroes within 1 hex deal −1); Meteor Hound (15 HP, speed 8, Ember Leech: heals 2 on every hit).
- **Arena 5 mini-boss: Grand Marshal Varn.** **Arena 10 boss: Herald of the Fallen Star.**
- Undead with **Deathless Hunger** rise again unless finished by fire or radiant damage — the only place damage types still matter.
- Enemy balance tuning for the redesign (2026-12-06): enemy HP growth reduced by 1 per level and enemy base damage reduced by 1 (see VALIDATION.md). Bosses included.
- Music: 4 licensed tracks (Kevin MacLeod, CC BY 4.0) with volume sliders and a mute toggle. See MUSIC.md.

## 9. What was removed vs the old ALT build

- **Elemental damage resistance** — gone from heroes, enemies, and the Alchemical Adaptation handler (deleted).
- **Own-HP ability costs** — gone; replaced by 1 charge per arena.
- **Damage-type words in ability text** — abilities show only the damage number.
- **Stoneform** (Demolisher mechanic) — replaced by **Demolish**.
- **Magnetic Polarity** (Sparkbearer mechanic + turn-start prompt) — replaced by **Siege Mode** (skill-bar toggle).
- **Turn-start choice prompts** — gone. Mechanics that used to prompt (Overclock, Master Brewer) are now skill-bar abilities you press when you want them. The only prompt left is the Master Brewer tonic choice, which appears when you press the skill.
- **Old reactions** (Interceptor Drone halving your own damage, Blast Shielding, Smoke Veil) — replaced by the ally-protection and counter reactions in §3.

## 10. Opportunity Attacks & Charges (balance update, 2026-12-06)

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
- **Shield Bash** (Human Guardian): **Action, CD 2, target within 4 hexes.** The Guardian moves up to **3 hexes** toward the target, stopping adjacent, then bashes for **7 damage** and **Taunts** the target for 1 turn (it must attack the Guardian if able). This is a new ability in the Guardian's pool — the redesign had replaced the old Shield Bash with Guardian's Challenge as his starter, so the pool briefly had 9 abilities (the only hero with 9). After §11 (Intercept moved out of the pool into reactions) the Guardian's pool is back to 8. If the target cannot be reached within 3 hexes of movement, the bash fails with a log line and no damage.
- The AI uses charges too: an enemy (or a hero driven by the game's own logic) uses a charge when the target is out of basic range but within charge range.

## 11. Intercept as a reaction, Last Stand rework & the OA off-turn ruling (2026-12-06)

Both changes came from Renato's playtest #2 (Guardian + Alchemist + Sparkbearer).

### Intercept (Guardian) — Action → Reaction

- **Trigger:** an ally is damaged (`on_ally_damaged`, the same trigger as Riposte Guard).
- **Effect:** move up to **5 hexes** toward the attacker, then strike it for **8 damage**. Upgrades unchanged: I +2 damage, II +1 charge per arena.
- **Cost:** **1 charge per arena** (kept). Uses the reaction budget (1/round) and **ALWAYS prompts** ("Use Intercept? [Use] [Save]"), like every reaction.
- **Overlap:** when an ally is hit and the Guardian has both Riposte Guard and Intercept available, the player is prompted for **each in turn** and picks which to use (or saves both). Riposte prompts first (it is first in the Guardian's reaction list); declining it offers Intercept next. Approving one spends the round's reaction budget, so the other is not offered afterwards.
- **The Intercept movement never provokes OAs** (see the ruling below) — it uses a no-OA charge path.
- The Guardian's pool is back to **8 abilities** (Shield Bash stays). Reaction upgrades are offered through the normal 3-choice level-up draws (a reaction is always "learned", so only its upgrades appear, never as NEW).

### OA ruling — off-turn movement never provokes

**Renato's ruling:** movement outside the unit's own turn NEVER provokes an opportunity attack. Only voluntary movement on the unit's own turn provokes — including charge movement (a charge is the unit's own Action). Verified in the engine: OAs fire only from `executeMove` (own-turn movement) and `moveTowardForCharge` (charges, which pass no `noOA` flag). Pushes (`pushTargetBackward`), pulls (`pullTargetToward`) and the Intercept reaction move (which passes `{noOA: true}`) never call the OA check. The old dead Intercept-Action machinery (`intercept_strike` effect, `requiresAttackedAlly`, `_attackedAllyThisRound` tracking) was removed.

### Last Stand (Guardian) — reworked to pure defense ("hold the ground")

The old version showed "Always hits for 8 damage" but always dealt at least 12 — the wounded gate and the +4 bonus shared the same threshold, so the +4 always applied. Renato: don't just fold the +4 in, REDO it — the wounded condition was a fake mechanic that only changed the number.

- **PURE DEFENSE — no damage at all.** **Action.** Gain **+6 Temp Shield** on yourself.
- **Trade-off:** you **cannot move on your next turn** (self-Ensnared, duration 2 — the same duration the engine uses for "until your next turn" effects; it ticks down at the end of each of your turns, so it is active through your next turn and gone after).
- **Gate:** only usable while **below half HP** (Upgrade II: below 3/4 HP). The old `bonusDamageWhenWounded` (+4) is deleted.
- **Cooldown: NONE** — the wounded gate + the root + the Action cost are the limiters.
- **Upgrades:** I **+2 Temp Shield** (was +2 damage); II usable below 3/4 HP instead of half (kept, and it still moves the gate).
