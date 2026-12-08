// ============================================================================
// src/core/bg3Combat.js — v3.5 (Chronicles of the Arena, formerly ALT)
// Fixed-damage, always-hit combat. NO d20 anywhere in this file:
// no AC, no attack rolls, no saving throws, no damage dice, no crits,
// no advantage/disadvantage. Attacks always hit for exactly the ability's
// fixedDamage (+ fixed passive/aura/condition modifiers). Defense is the
// HP pool + temp HP (shield) + flat DR + damage-negating reactions.
// - Applies to EVERYONE (Heroes, Summons and Monsters):
//     🟢 1 Action (●) — class abilities and the hero's fixed basic attack.
//     🟠 1 Bonus Action (▲) — buffs, quick heals, class abilities.
//     🟣 1 Reaction (↺) — Opportunity Attack, halve-damage and counter
//        reactions (prompted Use/Save, 1/round + own cooldown).
//     👟 Free Movement (hero movement value; no Dash).
// - 6 ready-made Order heroes (data/bg3/heroes.json) + 12 fixed-damage
//   enemies (data/bg3/enemies.json). No races/classes, no talent tree,
//   no ability slots, no feats, no equipment. Heroes start with their
//   basic attack + 1 starter ability; level-up draws 3 random options
//   (new ability or +1/+2 upgrade tier) — see drawLevelUpChoices.
// ============================================================================
(function (global) {
  'use strict';

  const Hex = global.TacticsHex;

  // ALT: no stats, no saves, no feats. Damage and costs are fixed numbers
  // read straight from data/bg3/heroes.json and data/bg3/enemies.json.

  // ALT: the old feat/talent catalog was deleted with the
  // talent tree. Progression is the 3-choice level-up (drawLevelUpChoices).
  // ALT: summon templates converted to the fixed system (no AC, no dice).
  // fixedDamage = round(avg of the old dice) + bonus dice avg, e.g. wolf
  // 1d8+1d4 -> 5+3 = 8? No: base 1d8 (5) + bite bonus 1d4 (3) = 8 total on
  // the bite; the basic attack itself is the old dice avg (5). Turret
  // 1d8+1d4 -> basic 5, shot 5+3 = 8.
  const SUMMON_TEMPLATES = {
    lobo_sombrio: {
      name: 'Shadow Wolf', icon: '🐺', portrait: 'assets/portraits/bg_warg.jpg',
      standee: 'assets/standees/bg_warg.png', color: '#22c55e',
      baseHp: 15, hpPerLevel: 4, speed: 6, sightRange: 11, range: 1,
      fixedDamage: 5, vfxStyle: 'slash_bleed', reactions: [],
      abilities: [
        { id: 'bg_summon_mordida_lobo', name: 'Hamstring Bite (● Knocks Prone)', costType: 'action', cooldown: 2,
          fixedDamage: 8, onHitCondition: { id: 'prone', duration: 1 }, vfxStyle: 'slash_bleed',
          description: 'Wolf Lunge (● • Cooldown 2t): Bites for 8 piercing damage — always hits — and knocks the target Prone!' }
      ]
    },
    urso_espiritual: {
      name: 'Guardian Brown Bear', icon: '🐻', portrait: 'assets/portraits/bg_urso.jpg',
      standee: 'assets/standees/bg_urso.png', color: '#d97706',
      baseHp: 24, hpPerLevel: 6, speed: 5, sightRange: 10, range: 1,
      fixedDamage: 6, vfxStyle: 'smash',
      reactions: [
        { id: 'react_pelo_ferro', name: 'Thick Bear Hide (↺ -50% Damage)', cooldown: 2, trigger: 'on_damaged', halveDamage: true,
          description: 'Bear Reaction (↺ • Cooldown 2t): Endures, reducing the damage taken by half!' }
      ],
      abilities: [
        { id: 'bg_summon_patada_urso', name: 'Crushing Paw Swipe (● Knocks Prone)', costType: 'action', cooldown: 2,
          fixedDamage: 9, onHitCondition: { id: 'prone', duration: 1 }, vfxStyle: 'smash',
          description: 'Bear Swipe (● • Cooldown 2t): Crushes for 9 bludgeoning damage — always hits — and knocks the enemy Prone!' },
        { id: 'bg_summon_rugido_urso', name: 'Protective Roar (▲ Shield)', costType: 'bonus', cooldown: 3, targetType: 'self',
          effect: { type: 'phalanx_fortify' }, vfxStyle: 'buff_gold',
          description: 'Bear Bonus Action (▲ • Cooldown 3t): Gains a protective Shield and Weakens adjacent enemies!' }
      ]
    },
    mastim_guerra: {
      name: 'War Mastiff', icon: '🐕', portrait: 'assets/portraits/bg_mastim_guerra.jpg',
      standee: 'assets/standees/bg_mastim_guerra.png', color: '#d97706',
      baseHp: 20, hpPerLevel: 5, speed: 7, sightRange: 11, range: 1,
      fixedDamage: 5, vfxStyle: 'slash_bleed', reactions: [],
      abilities: [
        { id: 'bg_summon_mordida_lobo', name: 'Hunter Bite (● Knocks Prone & -1 Move)', costType: 'action', cooldown: 2,
          fixedDamage: 8, onHitCondition: { id: 'prone', duration: 1 }, secondaryOnHitCondition: { id: 'hamstrung', duration: 2 }, vfxStyle: 'slash_bleed',
          description: 'Mastiff Lunge (● • Cooldown 2t): Bites for 8 piercing damage — always hits — tears the tendon (-1 Move) and knocks the enemy Prone!' }
      ]
    },
    corvo_agouro: {
      name: 'Omen Raven', icon: '🐦‍⬛', portrait: 'assets/portraits/bg_corvo_agouro.jpg',
      standee: 'assets/standees/bg_corvo_agouro.png', color: '#c084fc',
      baseHp: 14, hpPerLevel: 4, speed: 7, sightRange: 12, ignoreDifficultTerrain: true, range: 1,
      fixedDamage: 4, vfxStyle: 'slash', reactions: [],
      abilities: [
        { id: 'bg_summon_bicada_cega', name: 'Eye Peck (● Blinds 1t)', costType: 'action', cooldown: 2,
          fixedDamage: 7, onHitCondition: { id: 'blinded', duration: 1 }, vfxStyle: 'slash_bleed',
          description: 'Familiar Attack (● • Cooldown 2t): Pecks the eyes for 7 piercing damage — always hits — leaving the enemy Blinded for 1 turn!' }
      ]
    },
    clockwork_turret: {
      name: 'Clockwork Repeating Turret', icon: '⚙️', portrait: 'assets/portraits/summon_turret.jpg',
      standee: 'assets/standees/summon_turret.png', color: '#38bdf8',
      baseHp: 18, hpPerLevel: 4, speed: 0, sightRange: 10, range: 5,
      fixedDamage: 6, vfxStyle: 'projectile', reactions: [],
      // ALT redesign: the turret has ONE attack — its basic (6, scaling
      // +1 per 3 levels, per the Deploy Turret description). The old
      // Repeating Shot ability (8 damage, no cooldown) strictly dominated
      // the basic and was deleted — a turret with two identical Actions,
      // one of them always better, is a fake choice.
    },
    primal_bear: {
      name: 'Primal War-Bear', icon: '🐻', portrait: 'assets/portraits/bg_urso.jpg',
      standee: 'assets/standees/bg_urso.png', color: '#d97706',
      baseHp: 26, hpPerLevel: 6, speed: 5, sightRange: 10, range: 1,
      fixedDamage: 6, vfxStyle: 'smash',
      reactions: [
        { id: 'react_bear_hide', name: 'Thick Bear Hide (↺ -50% Damage)', cooldown: 2, trigger: 'on_damaged', halveDamage: true,
          description: 'Bear Reaction (↺ • Cooldown 2t): Endures, reducing the damage taken by half!' }
      ],
      abilities: [
        { id: 'bg_summon_bear_swipe', name: 'Crushing Paw Swipe (● Knocks Prone)', costType: 'action', cooldown: 2,
          fixedDamage: 9, onHitCondition: { id: 'prone', duration: 1 }, vfxStyle: 'smash',
          description: 'Bear Swipe (● • Cooldown 2t): Crushes for 9 bludgeoning damage — always hits — and knocks the enemy Prone!' }
      ]
    },
    spirit_raven: {
      name: 'Astral Raven Familiar', icon: '🐦‍⬛', portrait: 'assets/portraits/bg_corvo_agouro.jpg',
      standee: 'assets/standees/bg_corvo_agouro.png', color: '#c084fc',
      baseHp: 14, hpPerLevel: 4, speed: 7, sightRange: 12, ignoreDifficultTerrain: true, range: 1,
      fixedDamage: 4, vfxStyle: 'slash', reactions: [],
      abilities: [
        { id: 'bg_summon_raven_peck', name: 'Eye Peck (● Blinds 1t)', costType: 'action', cooldown: 2,
          fixedDamage: 7, onHitCondition: { id: 'blinded', duration: 1 }, vfxStyle: 'slash_bleed',
          description: 'Familiar Attack (● • Cooldown 2t): Pecks the eyes for 7 piercing damage — always hits — leaving the enemy Blinded for 1 turn!' }
      ]
    },
    briar_hound: {
      name: 'Briar-Hound', icon: '🐺', portrait: 'assets/portraits/bg_warg.jpg',
      standee: 'assets/standees/bg_warg.png', color: '#22c55e',
      baseHp: 18, hpPerLevel: 5, speed: 7, sightRange: 11, range: 1,
      fixedDamage: 5, vfxStyle: 'slash_bleed', reactions: [],
      abilities: [
        { id: 'bg_summon_hound_bite', name: 'Thorn Bite (● Knocks Prone)', costType: 'action', cooldown: 2,
          fixedDamage: 8, onHitCondition: { id: 'prone', duration: 1 }, vfxStyle: 'slash_bleed',
          description: 'Hound Lunge (● • Cooldown 2t): Bites for 8 piercing damage — always hits — and knocks the target Prone!' }
      ]
    },
    // v3.5 Impure (2026-12-07): the Warlord's Goblin Squire and the
    // Beastmaster's Beast. Both scale with the owner's level like the
    // turret (damage +1 per 3 levels via damagePer3Levels); the Beast
    // also regenerates 2 HP at the start of its own turn (tpl.regenPerTurn).
    goblin_squire: {
      name: 'Goblin Squire', icon: '👺', portrait: 'assets/portraits/hero_goblin_squire.jpg',
      standee: 'assets/standees/hero_goblin_squire.png', color: '#65a30d',
      baseHp: 10, hpPerLevel: 2, speed: 5, sightRange: 10, range: 1,
      fixedDamage: 3, damagePer3Levels: 1, vfxStyle: 'slash', reactions: []
    },
    beastmaster_beast: {
      name: "Beastmaster's Beast", icon: '🐺', portrait: 'assets/portraits/hero_beastmaster_beast.jpg',
      standee: 'assets/standees/hero_beastmaster_beast.png', color: '#22c55e',
      baseHp: 16, hpPerLevel: 3, speed: 6, sightRange: 10, range: 1,
      fixedDamage: 6, damagePer3Levels: 1, regenPerTurn: 2, vfxStyle: 'slash', reactions: []
    },
    // v3.5 Ascended (2026-12-07): the Woodfolk Trickster's Illusion — a
    // decoy that looks like him, deals NO damage (fixedDamage 0), reflects
    // 3 damage at melee attackers (tpl.thorns, wired in
    // instantiateSummonUnit), HP 6 +1/owner level. It takes NO turn in the
    // order (summon_illusion never splices it into state.turnOrder).
    trickster_illusion: {
      name: "Trickster's Illusion", icon: '🪞', portrait: 'assets/portraits/hero_woodfolk_trickster.jpg',
      standee: 'assets/standees/hero_woodfolk_trickster.png', color: '#a78bfa',
      baseHp: 6, hpPerLevel: 1, speed: 0, sightRange: 10, range: 1,
      fixedDamage: 0, thorns: 3, vfxStyle: 'buff_shadow', reactions: []
    }
  };

  const CONDITION_META = {
    sundered: {
      name: 'Sundered (+2 Damage Taken)',
      icon: '🔨',
      isDebuff: true,
      color: '#f97316',
      describe: c => `Shattered guard (${c.duration} turn${c.duration === 1 ? '' : 's'}): takes +2 damage from every attack!`
    },
    hawkeye: {
      name: 'Deadeye Aim',
      icon: '🎯',
      isDebuff: false,
      color: '#4ade80',
      describe: () => `Next ranged attack deals +5 fixed damage!`
    },
    prone: {
      name: 'Prone',
      icon: '🔻',
      isDebuff: true,
      color: '#eab308',
      owner: 'Warrior',
      describe: () => `Knocked to the ground: standing up costs half your Movement, and deals -2 damage while prone.`
    },
    paralyzed: {
      name: 'Paralyzed',
      icon: '⛓️',
      isDebuff: true,
      color: '#a855f7',
      describe: c => `Immobilized (${c.duration} turn${c.duration === 1 ? '' : 's'}): cannot act and loses Reactions!`
    },
    illuminated: {
      name: 'Illuminated (+2 Damage Taken)',
      icon: '✨',
      isDebuff: true,
      color: '#fde047',
      owner: 'Guardian',
      describe: c => `Revealed in the Fog — takes +2 damage from every attack (${c.duration} turn${c.duration === 1 ? '' : 's'})!`
    },
    blinded: {
      name: 'Blinded (-2 Damage, No Reactions)',
      icon: '🌑',
      isDebuff: true,
      color: '#64748b',
      owner: 'Sparkbearer',
      describe: c => `Blinded (${c.duration} turn${c.duration === 1 ? '' : 's'}): deals -2 damage and cannot use Reactions!`
    },
    stealth: {
      name: 'Hidden in Shadows',
      icon: '🌑',
      isDebuff: false,
      color: '#38bdf8',
      describe: () => `Hidden in shadows: cannot be targeted by ranged attacks from beyond 4 hexes!`
    },
    hunters_mark: {
      name: "Hunter's Mark",
      icon: '🎯',
      isDebuff: true,
      color: '#22c55e',
      describe: c => `Takes +4 extra damage from weapon attacks (${c.duration} turn${c.duration === 1 ? '' : 's'}).`
    },
    hexed: {
      name: 'Hexed',
      icon: '🔮',
      isDebuff: true,
      color: '#c084fc',
      describe: c => `Hexed (${c.duration} turn${c.duration === 1 ? '' : 's'}): takes +4 shadow damage on each hit!`
    },
    weakened: {
      name: 'Weakened (-2 Damage)',
      icon: '\u2193',
      isDebuff: true,
      color: '#a78bfa',
      describe: c => `Weakened (${c.duration} turn${c.duration === 1 ? '' : 's'}): all damage it deals is reduced by 2!`
    },
    exposed: {
      name: 'Exposed (+2 Damage Taken)',
      icon: '\u2728',
      isDebuff: true,
      color: '#fde047',
      owner: 'Artificer',
      describe: c => `Exposed (${c.duration} turn${c.duration === 1 ? '' : 's'}): takes +2 damage from every attack!`
    },
    hex_curse: {
      name: 'Hex Curse',
      icon: '🔮',
      isDebuff: true,
      color: '#c084fc',
      describe: c => `Cursed (${c.duration} turn${c.duration === 1 ? '' : 's'}): takes +4 shadow damage on each hit!`
    },
    vow_enmity: {
      name: 'Vow of Enmity',
      icon: '⚔️',
      isDebuff: true,
      color: '#ef4444',
      describe: c => `Marked for death (${c.duration} turn${c.duration === 1 ? '' : 's'})!`
    },
    bleeding: {
      name: 'Bleeding',
      icon: '🩸',
      isDebuff: true,
      color: '#ef4444',
      owner: 'Warrior',
      describe: c => `Loses 3 HP to bleeding at the start of their turn (${c.duration} turn${c.duration === 1 ? '' : 's'}).`
    },
    poisoned: {
      name: 'Poisoned (-2 Damage)',
      icon: '🐍',
      isDebuff: true,
      color: '#22c55e',
      owner: 'Alchemist',
      describe: c => `Intoxicated (${c.duration} turn${c.duration === 1 ? '' : 's'}): loses 2 HP to poison at the start of the turn and deals -2 damage!`
    },
    ensnared: {
      name: 'Ensnared',
      icon: '⚙️',
      isDebuff: true,
      color: '#f97316',
      owner: 'Demolisher',
      describe: c => `Held by jaw/snare (${c.duration} turn${c.duration === 1 ? '' : 's'}): cannot move (can still attack)!`
    },
    hamstrung: {
      name: 'Hamstrung',
      icon: '🦵',
      isDebuff: true,
      color: '#38bdf8',
      describe: c => `Movement reduced by -1 hex (${c.duration} turn${c.duration === 1 ? '' : 's'}).`
    },
    frightened: {
      name: 'Frightened',
      icon: '😱',
      isDebuff: true,
      color: '#c084fc',
      describe: c => `Frightened (${c.duration} turn${c.duration === 1 ? '' : 's'}): deals -2 damage (treated as Weakened).`
    },
    shield_of_faith: {
      name: 'Shield of Faith',
      icon: '🛡️',
      isDebuff: false,
      color: '#fde047',
      describe: c => `Protected by Concentration: gains 6 Temp Shield (${c.duration} turn${c.duration === 1 ? '' : 's'})!`
    },
    blessed: {
      name: 'Blessed (+2 Damage)',
      icon: '🌟',
      isDebuff: false,
      color: '#fde047',
      describe: c => `Active blessing (${c.duration} turn${c.duration === 1 ? '' : 's'}): deals +2 fixed damage on attacks!`
    },
    hasted: {
      name: 'Haste',
      icon: '⚡',
      isDebuff: false,
      color: '#38bdf8',
      describe: c => `Hasted (${c.duration} turn${c.duration === 1 ? '' : 's'}): +1 Action (🟢 ●) every turn and +2 Movement!`
    },
    arcane_overload: {
      name: 'Arcane Overload (+5 Damage)',
      icon: '🐺',
      isDebuff: false,
      color: '#eab308',
      describe: () => `Your next hit deals +5 extra fixed damage!`
    },
    spirit_guardians: {
      name: 'Circle of Spears',
      icon: '⚔️',
      isDebuff: false,
      color: '#facc15',
      describe: c => `Cutting Perimeter (${c.duration} turn${c.duration === 1 ? '' : 's'}): automatically wounds adjacent enemies for 9 slashing and hamstrings them!`
    },
    raging: {
      name: 'Raging',
      icon: '💢',
      isDebuff: false,
      color: '#ef4444',
      describe: c => `Wild Fury (${c.duration} turn${c.duration === 1 ? '' : 's'}): takes HALF physical damage and +2 damage on hits!`
    },
    reckless_exposed: {
      name: 'Reckless Attack',
      icon: '⚔️',
      isDebuff: true,
      color: '#fb923c',
      describe: () => `Dropped their guard: takes +2 damage from every attack until their next turn.`
    },
    agathys: {
      name: 'Ashen Mantle & Thorns',
      icon: '🌑',
      isDebuff: false,
      color: '#c084fc',
      describe: () => `While you hold a Shadow Shield, melee attackers take 7 shadow damage automatically!`
    },
    concentrating: {
      name: 'Concentrating',
      icon: '🧠',
      isDebuff: false,
      color: '#38bdf8',
      describe: c => `Holding "${c.spellName || 'Spell'}"! Taking any damage breaks Concentration.`
    },
    quickened: {
      name: 'Quickened Spell',
      icon: '⚡',
      isDebuff: false,
      color: '#fde047',
      describe: () => `Your next Action (●) spell this turn will cost only a Bonus Action (▲)!`
    },
    disengaged: {
      name: 'Disengaged',
      icon: '🛡️',
      isDebuff: false,
      color: '#38bdf8',
      describe: () => `Moves safely this turn without provoking Opportunity Attacks (↺)!`
    },
    downed: {
      name: 'Downed (0 HP)',
      icon: '💀',
      isDebuff: true,
      color: '#ef4444',
      describe: () => `Down at 0 HP! Use an ally Heal / Revive skill to bring them back before the party falls!`
    },
    // --- v3 decision-changing conditions ---
    marked: {
      name: 'Marked (detonates on next hit)',
      icon: '🎯',
      isDebuff: true,
      color: '#f97316',
      describe: c => `Marked (${c.duration} turn${c.duration === 1 ? '' : 's'}): the next hit against this unit detonates the mark for +4 bonus damage, then the mark is gone!`
    },
    overloaded: {
      name: 'Overloaded',
      icon: '⚡',
      isDebuff: true,
      color: '#eab308',
      owner: 'Sparkbearer',
      describe: c => `Overloaded (${c.stacks || 1} stack${(c.stacks || 1) === 1 ? '' : 's'}, max 3): takes +1 damage from lightning per stack. At 3 stacks it discharges for 6 damage and the stacks clear!`
    },
    burning: {
      name: 'Burning',
      icon: '🔥',
      isDebuff: true,
      color: '#f97316',
      owner: 'Demolisher',
      describe: c => `Burning (${c.duration} turn${c.duration === 1 ? '' : 's'}): loses 3 HP at the start of their turn!`
    },
    // v3.5 Ascended: Karmic Debt (Karmic Archer) — stacks 1-3; her attacks
    // deal +2 damage per stack. Karmic Shield — the next enemy that
    // damages the marked ally gains 2 Karmic Debt (consumed on trigger).
    // Starred (Starcaller) — a Constellation mark: when the 3rd Star is
    // placed, all Stars detonate for 4 each.
    karmic_debt: {
      name: 'Karmic Debt',
      icon: '⚖️',
      isDebuff: true,
      color: '#fde047',
      owner: 'Karmic Archer',
      describe: c => `Karmic Debt (${c.stacks || 1} stack${(c.stacks || 1) === 1 ? '' : 's'}, max 3): the Karmic Archer's attacks deal +2 damage per stack!`
    },
    karmic_shield: {
      name: 'Karmic Shield',
      icon: '🛡️',
      isDebuff: false,
      color: '#fde047',
      owner: 'Karmic Archer',
      describe: () => `Karmic Shield: the next enemy that damages this ally gains 2 Karmic Debt!`
    },
    starred: {
      name: 'Starred',
      icon: '⭐',
      isDebuff: true,
      color: '#fbbf24',
      owner: 'Starcaller',
      describe: c => `Starred (${c.stacks || 1} stack${(c.stacks || 1) === 1 ? '' : 's'}, max 3): part of the Starcaller's Constellation — Stars stack on one enemy; when 3 total Stars are on the board, all detonate for 4 damage each!`
    },
    taunted: {
      name: 'Taunted',
      icon: '😤',
      isDebuff: true,
      color: '#facc15',
      owner: 'Guardian',
      describe: c => `Taunted (${c.duration} turn${c.duration === 1 ? '' : 's'}): must attack its taunter if able!`
    },
    corroded: {
      name: 'Corroded (+2 Physical Damage Taken)',
      icon: '🧪',
      isDebuff: true,
      color: '#22c55e',
      owner: 'Alchemist',
      describe: c => `Corroded (${c.duration} turn${c.duration === 1 ? '' : 's'}): takes +2 damage from physical attacks!`
    },
    demolished: {
      name: 'Demolished',
      icon: '🔨',
      isDebuff: true,
      color: '#f97316',
      owner: 'Demolisher',
      describe: c => `Demolished (${c.stacks || 1} stack${(c.stacks || 1) === 1 ? '' : 's'}, max 3): takes +1 damage from attacks per stack. All stacks clear at the start of its next turn!`
    },
    asleep: {
      name: 'Asleep',
      icon: '😴',
      isDebuff: true,
      color: '#818cf8',
      owner: 'Alchemist',
      describe: () => `Asleep: skips its next turn. Wakes up if it takes damage!`
    },
    overclocked: {
      name: 'Overclocked (+1 Bonus Action, +4 Damage)',
      icon: '🔥',
      isDebuff: false,
      color: '#fb923c',
      owner: 'Warrior',
      describe: () => `Overclocked: +1 Bonus Action and +4 damage on all attacks until end of turn. Then you gain Overheated!`
    },
    overheated: {
      name: 'Overheated',
      icon: '🌡️',
      isDebuff: true,
      color: '#ef4444',
      owner: 'Warrior',
      describe: c => `Overheated (${c.duration} turn${c.duration === 1 ? '' : 's'}): cannot use Overclock. Weakened during the first turn of Overheated!`
    },
    reaction_denied: {
      name: 'Reaction Denied',
      icon: '🚫',
      isDebuff: true,
      color: '#94a3b8',
      owner: 'Artificer',
      describe: c => `Cannot use reactions (${c.duration} turn${c.duration === 1 ? '' : 's'})!`
    },
    adrenal: {
      name: 'Adrenal Surge (+2 Damage, +2 Movement)',
      icon: '💉',
      isDebuff: false,
      color: '#4ade80',
      owner: 'Alchemist',
      describe: () => `Adrenal Surge: +2 damage and +2 movement until your next turn!`
    },
    // v3.5 Impure: Grave Might (Ghoulkin Stalker) — +N damage from
    // Ravenous Feast (+1), Grave Mist (+1/+2/+3) and Rend (+2).
    grave_might: {
      name: 'Grave Might (+N Damage)',
      icon: '🍖',
      isDebuff: false,
      color: '#a78bfa',
      owner: 'Ghoulkin Stalker',
      describe: c => `Grave Might (+${c.damageBonus || 1} damage): +${c.damageBonus || 1} damage on all attacks until the end of your next turn!`
    },
    swiftness: {
      name: 'Swiftness (+2 Movement)',
      icon: '💨',
      isDebuff: false,
      color: '#38bdf8',
      owner: 'Alchemist',
      describe: () => `Swiftness: +2 movement until the end of the arena!`
    },
    bulwark_stance: {
      name: 'Bulwark Stance (DR 2)',
      icon: '🛡️',
      isDebuff: false,
      color: '#94a3b8',
      owner: 'Warrior',
      describe: () => `Bulwark Stance: DR 2 until your next turn!`
    },
    // --- v3.5 Impure conditions (2026-12-07, IMPURE_DESIGN.md §1) ---
    terrified: {
      name: 'Terrified (-2 Damage)',
      icon: '😱',
      isDebuff: true,
      color: '#c084fc',
      owner: 'Orckin Warlord',
      describe: c => `Terrified (${c.duration} turn${c.duration === 1 ? '' : 's'}): deals -2 damage!`
    },
    irradiated: {
      name: 'Irradiated',
      icon: '☢️',
      isDebuff: true,
      color: '#84cc16',
      owner: 'Orckin Anomaly',
      describe: c => `Irradiated (${c.duration} turn${c.duration === 1 ? '' : 's'}): loses 2 HP at the start of their turn!`
    },
    staggered: {
      name: 'Staggered',
      icon: '💫',
      isDebuff: true,
      color: '#f97316',
      owner: 'Beastkin Barbarian',
      describe: c => `Staggered (${c.duration} turn${c.duration === 1 ? '' : 's'}): cannot make Opportunity Attacks and loses its Bonus Action on its next turn!`
    },
    beast_marked: {
      name: 'Marked',
      icon: '🎯',
      isDebuff: true,
      color: '#22c55e',
      owner: 'Beastmaster',
      describe: c => `Marked (${c.duration} turn${c.duration === 1 ? '' : 's'}): the Beastmaster's Beast deals +3 damage to this target!`
    },
    diseased: {
      name: 'Diseased',
      icon: '🤢',
      isDebuff: true,
      color: '#65a30d',
      owner: 'Ghoulkin Fleshweaver',
      describe: c => `Diseased (${c.duration} turn${c.duration === 1 ? '' : 's'}): loses 2 HP at the start of their turn!`
    },
    withered: {
      name: 'Withered (-2 Damage)',
      icon: '🥀',
      isDebuff: true,
      color: '#a78bfa',
      owner: 'Ghoulkin Fleshweaver',
      describe: c => `Withered (${c.duration} turn${c.duration === 1 ? '' : 's'}): deals -2 damage!`
    },
    hunted: {
      name: 'Hunted',
      icon: '🎯',
      isDebuff: true,
      color: '#ef4444',
      owner: 'Ghoulkin Stalker',
      describe: c => `Hunted (${c.duration} turn${c.duration === 1 ? '' : 's'}): takes +2 damage from the Stalker's attacks!`
    },
    spiked_growth: {
      name: 'Spiked Growth (+3 Thorns)',
      icon: '🌵',
      isDebuff: false,
      color: '#84cc16',
      owner: 'Orckin Anomaly',
      describe: c => `Spiked Growth (${c.duration} turn${c.duration === 1 ? '' : 's'}): +3 Thorns until your next turn!`
    },
    beast_hide: {
      name: 'Beast Hide (DR 1)',
      icon: '🛡️',
      isDebuff: false,
      color: '#94a3b8',
      owner: 'Beastmaster',
      describe: c => `Beast Hide (${c.duration} turn${c.duration === 1 ? '' : 's'}): reduces damage taken by 1!`
    },
    adapted: {
      name: 'Adapted (resistance swapped)',
      icon: '🧬',
      isDebuff: false,
      color: '#22c55e',
      describe: c => `Adapted: after taking damage, this unit swapped its resistance to ${c.resistType || 'the last damage type'} (-50% to that type until the resistance swaps again)!`
    },
    // --- v3.5 Ascended conditions (2026-12-07, ASCENDED_DESIGN.md) ---
    impending_doom: {
      name: 'Impending Doom',
      icon: '🔮',
      isDebuff: true,
      color: '#e879f9',
      owner: 'Elf Oracle',
      describe: c => `Impending Doom (count ${c.doomCount || 1}): at the start of its turn the count rises by 1 and it takes that much damage (2, then 3, then 4...)! The Oracle's hits raise the count too. Cannot be cancelled except by a new mark or the Oracle falling!`
    },
    phantasmal_killer: {
      name: 'Phantasmal Killer',
      icon: '👻',
      isDebuff: true,
      color: '#f472b6',
      owner: 'Woodfolk Trickster',
      describe: c => `Phantasmal Killer (${c.duration} turn${c.duration === 1 ? '' : 's'}): whenever it deals damage to someone, it takes 4 damage!`
    },
    thorn_armor: {
      name: 'Thorn Armor (+3 Thorns)',
      icon: '🌵',
      isDebuff: false,
      color: '#16a34a',
      owner: 'Woodfolk Briar Warden',
      describe: c => `Thorn Armor (${c.duration} turn${c.duration === 1 ? '' : 's'}): melee attackers take 3 damage back!`
    },
    awakened: {
      name: 'Awakened (+2 Damage, +6 Shield)',
      icon: '🌟',
      isDebuff: false,
      color: '#e879f9',
      owner: 'Elf Oracle',
      describe: () => `Awakened: +2 damage on all attacks and +6 Temp Shield for the rest of the combat!`
    },
    dawn_blessing: {
      name: 'Dawn Blessing (+1 Damage)',
      icon: '☀️',
      isDebuff: false,
      color: '#fde047',
      owner: 'Elf Oracle',
      describe: c => `Dawn Blessing (${c.duration} turn${c.duration === 1 ? '' : 's'}): deals +1 damage!`
    },
    temporal_echo: {
      name: 'Temporal Echo (+3 Movement)',
      icon: '⏳',
      isDebuff: false,
      color: '#38bdf8',
      owner: 'Elf Oracle',
      describe: c => `Temporal Echo (${c.duration} turn${c.duration === 1 ? '' : 's'}): +${c.moveBonus || 3} movement!`
    },
    dawn_wings: {
      name: 'Wings of Dawn (+3 Movement)',
      icon: '🪽',
      isDebuff: false,
      color: '#fde047',
      owner: 'Aetherborn Dawnwing',
      describe: c => `Wings of Dawn (${c.duration} turn${c.duration === 1 ? '' : 's'}): +${c.moveBonus || 3} movement!`
    },
    aegis_stand: {
      name: 'Bulwark Stance (nearby enemies -2 Damage)',
      icon: '🛡️',
      isDebuff: false,
      color: '#60a5fa',
      owner: 'Aetherborn Challenger',
      describe: c => `Bulwark Stance (${c.duration} turn${c.duration === 1 ? '' : 's'}): enemies within 3 hexes deal -2 damage!`
    },
    sacred_bond: {
      name: 'Sacred Bond',
      icon: '⚔️',
      isDebuff: false,
      color: '#fde047',
      owner: 'Elf Paladin',
      describe: () => `Sacred Bond: whenever the Paladin deals damage to an enemy, this ally heals 2 HP — no matter the distance!`
    }
  };

  const RESIST_LABELS = {
    fire: '🔥 Fire',
    cold: '❄️ Cold',
    poison: '🐍 Poison',
    shadow: '🌑 Shadow',
    arcane: '✨ Arcane',
    radiant: '☀️ Radiant',
    acid: '🧪 Acid'
  };

  // Traps were removed from the game (v2): no trap types, no trap spawns,
  // no passive perception, no Disarm Trap action.

  const ZONE_META = {
    cloud_daggers: { name: 'Cloud of Daggers', icon: '🐦‍⬛', color: 'rgba(148, 163, 184, 0.34)', stroke: '#e2e8f0' },
    hunger_hadar: { name: 'Smoke Bomb', icon: '💨', color: 'rgba(71, 85, 105, 0.56)', stroke: '#cbd5e1', blinds: true },
    darkness: { name: 'Black Lotus Smoke', icon: '🌑', color: 'rgba(15, 23, 42, 0.68)', stroke: '#94a3b8', blinds: true },
    spikes: { name: 'Iron Caltrops', icon: '⚙️', color: 'rgba(120, 113, 108, 0.42)', stroke: '#d6d3d1', difficult: true },
    starfall: { name: 'Starfall Zone', icon: '✨', color: 'rgba(253, 224, 71, 0.30)', stroke: '#fde047' },
    smoke_screen: { name: 'Smoke Screen', icon: '💨', color: 'rgba(148, 163, 184, 0.42)', stroke: '#cbd5e1' },
    static_field: { name: 'Static Field', icon: '⚡', color: 'rgba(192, 132, 252, 0.34)', stroke: '#c084fc' },
    powder_keg: { name: 'Powder Keg', icon: '🧨', color: 'rgba(249, 115, 22, 0.42)', stroke: '#f97316' },
    // v3.5 Ascended (2026-12-07): Thorn Wall (Briar Warden) — enemies
    // inside it or entering it take its fixedDamage; Radiant Well
    // (Dawnwing Skyfall) — allies inside deal +2 damage, and its second
    // effect toggles Radiance (allies heal 2) / Wrath (enemies take 3)
    // at the start of their turn (see applyZonesOnEnterOrStart).
    thorn_wall: { name: 'Thorn Wall', icon: '🌵', color: 'rgba(22, 163, 74, 0.34)', stroke: '#16a34a' },
    root_wall: { name: 'Root Wall', icon: '🌿', color: 'rgba(22, 163, 74, 0.34)', stroke: '#16a34a' },
    radiant_well: { name: 'Radiant Well', icon: '☀️', color: 'rgba(253, 224, 71, 0.30)', stroke: '#fde047' }
  };

  const ARMOR_RANK = { light: 1, medium: 2, heavy: 3 };

  const ARENA_THEMES = [
    { min: 1, max: 3, name: 'Windtop Ruins', bg: '#12100e', floor: '#28231e', alt: '#302923', accent: '#d97706', tint: 'rgba(217, 119, 6, 0.08)', hazardName: 'Burning Pitch' },
    { min: 4, max: 5, name: 'Border Fortress of the Fallen Star', bg: '#180e0e', floor: '#2c1b1b', alt: '#362121', accent: '#ef4444', tint: 'rgba(239, 68, 68, 0.12)', hazardName: 'Forge Embers' },
    { min: 6, max: 8, name: 'Ancient Serpent Temple', bg: '#0c1613', floor: '#182925', alt: '#1e332e', accent: '#eab308', tint: 'rgba(234, 179, 8, 0.10)', hazardName: 'Burning Oil' },
    { min: 9, max: 10, name: 'Throne of Forgotten Kings', bg: '#110d1c', floor: '#221a36', alt: '#2a2042', accent: '#94a3b8', tint: 'rgba(148, 163, 184, 0.14)', hazardName: 'Ancient Fire' }
  ];

  // ALT: no d20. fixedDiceAvg converts a legacy dice string to its fixed
  // value (round of the average: 1d4->3, 1d6->4, 1d8->5, 1d10->6, 2d6->7,
  // 2d8->9, 2d10->11, 3d8->14, 3d10->17, 4d10->22). Used only for legacy
  // zone/surface data that still carries a dice string; all ALT data
  // already carries fixedDamage / healFlat.
  function fixedDiceAvg(diceStr) {
    return Math.max(1, Math.round(parseDice(diceStr).avg));
  }

  function parseDice(diceStr) {
    if (!diceStr || typeof diceStr !== 'string') return { count: 1, sides: 6, avg: 3.5, label: '1d6' };
    const m = diceStr.trim().toLowerCase().match(/^(\d+)d(\d+)$/);
    if (!m) return { count: 1, sides: 6, avg: 3.5, label: '1d6' };
    const count = Math.max(1, Number(m[1]));
    const sides = Math.max(2, Number(m[2]));
    return { count, sides, avg: count * ((sides + 1) / 2), label: `${count}d${sides}` };
  }


  // ALT fixed-damage formatter. formatFixedDamage(fixed, mod) -> "5 piercing"
  // style label; formatDiceFormula is kept as a compat wrapper that converts
  // a legacy dice string to its fixed average (never rolls).
  // ALT redesign: damage types are never shown to the player (they add
  // nothing now that resistances are gone), so this display formatter
  // ignores its damageType argument and returns just the number.
  // Types still exist internally (Deathless Hunger, DR physical vs
  // magical) — only the DISPLAY drops them.
  function formatFixedDamage(fixedDamage, mod, damageType) {
    const base = Math.round((fixedDamage || 0) + (mod || 0));
    return `${base}`;
  }
  function formatDiceFormula(diceStr, mod, extraDiceStr) {
    if (typeof diceStr === 'number') return formatFixedDamage(diceStr, mod);
    const base = fixedDiceAvg(diceStr) + Math.round(mod || 0);
    return extraDiceStr ? `${base}+${extraDiceStr}` : `${base}`;
  }

  function getItemById(db, itemId) {
    if (!itemId) return null;
    return db.items.find(i => i.id === itemId) || null;
  }

  function getHeroById(db, id) {
    const list = db.heroes || [];
    return list.find(h => h.id === id) || list[0] || null;
  }





  const VALID_LINEAGE_IDS = new Set(['human', 'dwarf', 'forged', 'orckin', 'beastkin', 'ghoulkin', 'elf', 'woodfolk', 'aetherborn']);
  const VALID_CLASS_IDS = new Set(['warrior', 'scout', 'ritualist', 'battle_engineer', 'sparkbearer', 'warlord', 'fleshweaver', 'oracle', 'stalker']);

  // v3 issue #13 (2026-12-06): a missing rc_<race>_<class> file used to show
  // a broken image with no fallback. The fallback is the same race as a
  // Warrior — every race has Warrior portrait + standee art in both formats,
  // so a missing combo can never render broken again.
  // ALT: hero art comes straight from heroes.json (assets/portraits/hero_<id>.jpg
  // and assets/standees/hero_<id>.png). Fallback is the Artificer pair.
  // (Fix 2026-12-06: hero ids like 'warrior' do NOT match file names like
  // 'hero_forged_warrior' — read the paths from the hero def, never build them.)
  function getHeroVisualPaths(db, heroId) {
    const hero = db && getHeroById(db, heroId);
    if (hero && hero.portrait && hero.standee) {
      return {
        portrait: hero.portrait,
        standee: hero.standee,
        portraitFallback: 'assets/portraits/hero_artificer.jpg',
        standeeFallback: 'assets/standees/hero_artificer.png',
        // v3.5 Ascended: Wildshaper — Beast-form art (used when _form
        // === 'beast'); undefined for every other hero.
        beastPortrait: hero.beastPortrait || undefined,
        beastStandee: hero.beastStandee || undefined
      };
    }
    return {
      portrait: 'assets/portraits/hero_artificer.jpg',
      standee: 'assets/standees/hero_artificer.png',
      portraitFallback: 'assets/portraits/hero_artificer.jpg',
      standeeFallback: 'assets/standees/hero_artificer.png',
      beastPortrait: undefined,
      beastStandee: undefined
    };
  }


  function buildWeaponAction() {
    // Bar focused 100% on each Class's (2 Actives ● + 1 Bonus ▲ + 1 Reaction ↺) and Race's unique mechanics!
    return null;
  }

  // ALT hero creation: reads data/bg3/heroes.json by heroData.heroId.
  // No stats, AC, attack bonus, spell DC, crit, spell slots, tree, feats,
  // equipment or ability slots. HP = baseHp + hpPerLevel*(level-1).
  // Learned abilities = [starterAbility] + heroData.learnedAbilities
  // (level-up picks), each with its upgrade tier from heroData.abilityTiers.
  function applyAbilityTier(abilityDef, tier) {
    const copy = { ...abilityDef };
    const ups = abilityDef.upgrades || [];
    for (let t = 1; t <= (tier || 0); t++) {
      const up = ups.find(u => u.tier === t);
      if (!up) continue;
      const bumpCond = (cond, delta) => {
        if (!cond) return;
        if (!up.conditionId || cond.id === up.conditionId) cond.duration = (cond.duration || 1) + delta;
      };
      switch (up.field) {
        case 'fixedDamage': copy.fixedDamage = (copy.fixedDamage || 0) + (up.delta || 0); break;
        case 'cooldown': copy.cooldown = Math.max(0, (copy.cooldown || 0) + (up.delta || 0)); break;
        case 'range': copy.range = (copy.range || 0) + (up.delta || 0); break;
        case 'aoeRadius': copy.aoeRadius = (copy.aoeRadius || 0) + (up.delta || 0); break;
        case 'chainCount': copy.chainCount = (copy.chainCount || 1) + (up.delta || 0); break;
        case 'chargesPerArena': copy.chargesPerArena = (copy.chargesPerArena || 0) + (up.delta || 0); break;
        case 'moveHexes':
          // v3.5 Impure: Stalker Shadow Step T2 (+1 move hexes). Applies to
          // the ability's own moveHexes and to an effect's moveHexes.
          copy.moveHexes = (copy.moveHexes || 0) + (up.delta || 0);
          if (copy.effect?.moveHexes !== undefined) copy.effect = { ...copy.effect, moveHexes: copy.effect.moveHexes + (up.delta || 0) };
          break;
        case 'dischargePerStack': copy.dischargePerStack = (copy.dischargePerStack || 2) + (up.delta || 0); break;
        case 'grantSelfTempHp': copy.grantSelfTempHp = (copy.grantSelfTempHp || 0) + (up.delta || 0); break;
        case 'conditionDuration':
          for (const k of ['onHitCondition', 'applyCondition', 'secondaryOnHitCondition', 'secondaryApplyCondition', 'overclockedApplyCondition']) {
            if (copy[k]) copy[k] = { ...copy[k] };
          }
          bumpCond(copy.onHitCondition, up.delta || 0);
          bumpCond(copy.applyCondition, up.delta || 0);
          bumpCond(copy.secondaryOnHitCondition, up.delta || 0);
          bumpCond(copy.secondaryApplyCondition, up.delta || 0);
          bumpCond(copy.overclockedApplyCondition, up.delta || 0);
          break;
        case 'shieldFlat':
          if (copy.effect?.shieldFlat !== undefined) copy.effect = { ...copy.effect, shieldFlat: copy.effect.shieldFlat + (up.delta || 0) };
          else copy.grantSelfTempHp = (copy.grantSelfTempHp || 0) + (up.delta || 0);
          break;
        case 'healFlat':
          if (copy.effect?.healFlat !== undefined) copy.effect = { ...copy.effect, healFlat: copy.effect.healFlat + (up.delta || 0) };
          break;
        case 'effectRadius':
          if (copy.effect) copy.effect = { ...copy.effect, radius: (copy.effect.radius || 0) + (up.delta || 0) };
          break;
        case 'setEffectHealFlat':
          if (copy.effect) copy.effect = { ...copy.effect, healFlat: up.value };
          break;
        case 'zoneDuration':
          if (copy.createZone) copy.createZone = { ...copy.createZone, duration: (copy.createZone.duration || 0) + (up.delta || 0) };
          break;
        case 'zoneDamage':
          if (copy.createZone) copy.createZone = { ...copy.createZone, fixedDamage: (copy.createZone.fixedDamage || 0) + (up.delta || 0) };
          break;
        case 'bonusDamageVsConditionValue':
          if (copy.bonusDamageVsCondition) copy.bonusDamageVsCondition = { ...copy.bonusDamageVsCondition, value: (copy.bonusDamageVsCondition.value || 0) + (up.delta || 0) };
          break;
        case 'buffDamageBonus':
          if (copy.applyBuff) copy.applyBuff = { ...copy.applyBuff, damageBonus: (copy.applyBuff.damageBonus || 0) + (up.delta || 0) };
          break;
        case 'buffPotency':
          if (copy.applyBuff) copy.applyBuff = { ...copy.applyBuff, potency: (copy.applyBuff.potency || 0) + (up.delta || 0) };
          break;
        case 'buffDuration':
          if (copy.applyBuff) copy.applyBuff = { ...copy.applyBuff, duration: (copy.applyBuff.duration || 0) + (up.delta || 0) };
          break;
        case 'negateBonus':
          // v3.5 Impure: Grave Mist upgrades — +1 damage after negating
          // (tier 1: +2 total, tier 2: +3 total). Never touches cooldown.
          if (copy.effect) copy.effect = { ...copy.effect, damageBonus: (copy.effect.damageBonus || 0) + (up.delta || 0) };
          break;
        case 'effectDuration':
          // v3.5 Ascended: Root Grasp upgrades — the reaction's own
          // effect duration (Ensnared turns) grows by delta.
          if (copy.effect?.duration !== undefined) copy.effect = { ...copy.effect, duration: copy.effect.duration + (up.delta || 0) };
          break;
        case 'reduceDamage':
          // v3.5 Ascended: Mental Aegis upgrades — the flat damage
          // reduction grows by delta.
          copy.reduceDamage = (copy.reduceDamage || 0) + (up.delta || 0);
          break;
        case 'effectBaseDamage':
          // v3.5 Ascended: Karmic Rebound upgrades — the reaction's base
          // damage (2 + Debt stacks) grows by delta.
          if (copy.effect?.baseDamage !== undefined) copy.effect = { ...copy.effect, baseDamage: copy.effect.baseDamage + (up.delta || 0) };
          break;
        case 'woundedThreshold':
          copy.requiresSelfWounded = up.value;
          if (copy.bonusDamageWhenWounded) copy.bonusDamageWhenWounded = { ...copy.bonusDamageWhenWounded, threshold: up.value };
          break;
        case 'setOnHitCondition': copy.onHitCondition = up.value ? { ...up.value } : copy.onHitCondition; break;
        case 'setSecondaryApplyCondition': copy.secondaryApplyCondition = up.value ? { ...up.value } : copy.secondaryApplyCondition; break;
        // ALT: turret upgrades are applied at summon time (instantiateSummonUnit).
        case 'turretDamage':
        case 'turretRange':
          break;
        default: break; // unknown upgrade field — ignore, never crash
      }
    }
    copy.tier = tier || 0;
    return copy;
  }

  function getHeroAbilityPool(db, heroId) {
    const hero = getHeroById(db, heroId);
    return hero ? (hero.abilityPool || []).map(a => ({ ...a })) : [];
  }

  function computeHeroDerived(db, heroData) {
    const hero = getHeroById(db, heroData.heroId);
    if (!hero) throw new Error('ALT: unknown heroId ' + heroData.heroId);
    const visuals = getHeroVisualPaths(db, hero.id);
    const level = heroData.level || 1;
    const tiers = heroData.abilityTiers || {};
    const learnedIds = heroData.learnedAbilities && heroData.learnedAbilities.length
      ? [...heroData.learnedAbilities]
      : [hero.starterAbility].filter(Boolean);
    if (!learnedIds.includes(hero.starterAbility) && hero.starterAbility) learnedIds.unshift(hero.starterAbility);
    // v3.5 Ascended: extra starters (Wildshaper Pounce, the Beast-form
    // starter) are always learned, like the main starter.
    for (const extra of hero.extraStarterAbilities || []) {
      if (!learnedIds.includes(extra)) learnedIds.push(extra);
    }
    const poolById = {};
    for (const a of hero.abilityPool || []) poolById[a.id] = a;
    const learnedAbilities = learnedIds
      .map(id => poolById[id] ? applyAbilityTier(poolById[id], tiers[id] || 0) : null)
      .filter(Boolean)
      .map(a => ({ ...a, sourceLabel: hero.name }));

    const ba = hero.basicAttack;
    const isRanged = (ba.range || 1) > 1;
    const weapon = { name: ba.name, ranged: isRanged, range: ba.range || 1, damageType: ba.damageType, vfxStyle: ba.vfxStyle };
    const basicAttackAction = {
      id: 'basic_attack',
      name: `Attack: ${ba.name}`,
      isBasicAttack: true,
      costType: 'action',
      range: ba.range || 1,
      targetType: 'enemy',
      aoeType: 'single',
      fixedDamage: ba.fixedDamage,
      hpCost: ba.hpCost || 0,
      damageType: ba.damageType,
      // v3.5 Ascended: the Karmic Archer's basic carries her per-Debt
      // bonus (computePassiveBonus reads it per target).
      bonusDamagePerConditionStacks: ba.bonusDamagePerConditionStacks || undefined,
      icon: ba.icon || undefined,
      vfxStyle: ba.vfxStyle || (isRanged ? 'projectile' : 'slash'),
      description: ba.description || `Action: ${ba.name} — always hits for ${ba.fixedDamage} damage. No cost.`
    };
    const actions = [basicAttackAction];
    // v3.5 Ascended: Wildshaper — two form basics (Vine Lash / Savage
    // Bite). The alternate basic rides on the derived data so Shapeshift
    // can swap it (see doShapeshift); the unit starts in Woodfolk form.
    const formBasics = hero.basicAttackBeast ? {
      woodfolk: { name: ba.name, range: ba.range || 1, fixedDamage: ba.fixedDamage, damageType: ba.damageType, description: ba.description || '', vfxStyle: ba.vfxStyle || 'slash', icon: ba.icon || undefined, speed: hero.movement || 5 },
      beast: { name: hero.basicAttackBeast.name, range: hero.basicAttackBeast.range || 1, fixedDamage: hero.basicAttackBeast.fixedDamage, damageType: hero.basicAttackBeast.damageType, description: hero.basicAttackBeast.description || '', vfxStyle: hero.basicAttackBeast.vfxStyle || 'slash', icon: hero.basicAttackBeast.icon || undefined, speed: (hero.movement || 5) + 1 }
    } : null;
    // ALT redesign: skill-bar mechanic abilities (Overclock Core, Master
    // Brewer, Siege Mode) — always on the bar, never in the level-up pool.
    const skillBarAbilities = (hero.skillBarAbilities || []).map(a => ({ ...a, isSkillBar: true, sourceLabel: hero.name }));
    const allAbilities = [...actions, ...learnedAbilities, ...skillBarAbilities];

    const maxHp = Math.max(8, (hero.baseHp || 14) + (hero.hpPerLevel || 3) * (level - 1));
    // ALT balance (2026-12-06): Opportunity Attacks are AUTOMATIC, not a
    // reaction — no OA reaction is attached to heroes anymore.
    // ALT (2026-12-06): reactions carry upgrade tiers like pool abilities
    // (Guardian Intercept: +2 damage, +1 charge/arena) — tiers come from
    // heroData.abilityTiers, fed by the level-up draws.
    const reactions = [
      ...(hero.reactions || []).map(r => applyAbilityTier({ ...r, isReaction: true }, tiers[r.id] || 0))
    ];
    const passives = (hero.passives || []).map(p => ({ ...p }));
    // v3.5 Impure: the Anomaly's mechanic carries Thorns (it is not a
    // passive in the data). Inject it as a passive so the thorns dispatch
    // in applyDamageToUnit can read it via passiveEffectsOfType(unit,
    // 'thorns'). Scales 3 + 3 every 3 levels (Lv1: 3, Lv4: 6, Lv7: 9, Lv10: 12).
    if (hero.mechanic?.id === 'unstable_mutation') {
      passives.push({ name: 'Unstable Mutation (Thorns)', description: 'Melee attackers take thorns damage when they hit you.', effect: { type: 'thorns', value: 3, scalePer3Levels: 3 } });
    }
    // v3.5 Impure: regenPerTurn — from a {type:'stat_modifiers',
    // regenPerTurn:N} passive if present, else the hero's own field.
    let regenPerTurn = hero.regenPerTurn || 0;
    for (const p of passives) {
      const effs = p?.effect?.type === 'compound' && Array.isArray(p.effect.effects) ? p.effect.effects : [p?.effect];
      for (const e of effs) {
        if (e?.type === 'stat_modifiers' && e.regenPerTurn !== undefined) regenPerTurn = e.regenPerTurn;
      }
    }
    return {
      isBG3: true,
      heroId: hero.id,
      name: hero.name,
      raceLabel: hero.raceLabel || '',
      factionId: hero.factionId || 'order',
      tagline: hero.tagline || '',
      mechanicId: hero.mechanic?.id || null,
      mechanic: hero.mechanic || null,
      portrait: visuals.portrait,
      standee: visuals.standee,
      portraitFallback: visuals.portraitFallback,
      standeeFallback: visuals.standeeFallback,
      // v3.5 Ascended: Wildshaper — Beast-form art (used when _form
      // === 'beast'); undefined for every other hero.
      beastPortrait: visuals.beastPortrait || undefined,
      beastStandee: visuals.beastStandee || undefined,
      color: hero.color,
      ringColor: hero.color,
      maxHp,
      damageReduction: hero.damageReduction || 0,
      baseSpeed: hero.movement || 5,
      sightRange: 10,
      initiative: hero.initiative || 2,
      weapon,
      weaponRange: ba.range || 1,
      fixedDamage: ba.fixedDamage,
      damageType: ba.damageType,
      basicAttack: basicAttackAction,
      formBasics,
      abilities: allAbilities,
      abilityPool: (hero.abilityPool || []).map(a => ({ ...a })),
      learnedAbilities: learnedIds.slice(),
      abilityTiers: { ...tiers },
      reactions,
      passives,
      condImmunities: [...(hero.condImmunities || [])],
      resistTypes: [...(hero.resistTypes || [])],
      regenPerTurn,
      startShield: hero.startShield || 0,
      startConditions: hero.startConditions || []
    };
  }

  // ALT level-up (replaces the v3 talent tree): after each won
  // arena, per hero, draw 3 random options from the hero's ability pool.
  // Each option is either {kind:'new', abilityId} (an unlearned pool ability)
  // or {kind:'upgrade', abilityId, tier} (tier+1 of a learned ability, max
  // tier 2). Options are distinct and never offer an already-maxed upgrade.
  // choiceId format: "new:<abilityId>" or "upgrade:<abilityId>".
  // Signatures accept (db, heroData) or (state, heroData) — a state with a
  // .db property is unwrapped; applyLevelUpChoice also accepts the option
  // object itself instead of a choiceId string.
  function drawLevelUpChoices(dbOrState, heroData) {
    const db = dbOrState && dbOrState.heroes ? dbOrState : (dbOrState && dbOrState.db ? dbOrState.db : null);
    const hero = db ? getHeroById(db, heroData.heroId) : null;
    if (!hero) return [];
    const learned = new Set(heroData.learnedAbilities && heroData.learnedAbilities.length ? heroData.learnedAbilities : [hero.starterAbility].filter(Boolean));
    // v3.5 Ascended: extra starters (Wildshaper Pounce) are always learned.
    for (const extra of hero.extraStarterAbilities || []) learned.add(extra);
    const tiers = heroData.abilityTiers || {};
    const options = [];
    for (const a of hero.abilityPool || []) {
      if (!learned.has(a.id)) {
        options.push({ kind: 'new', abilityId: a.id, name: a.name, description: a.description || '', choiceId: `new:${a.id}`, ability: { ...a } });
      } else {
        const curTier = tiers[a.id] || 0;
        if (curTier < 2) {
          const up = (a.upgrades || []).find(u => u.tier === curTier + 1);
          options.push({ kind: 'upgrade', abilityId: a.id, tier: curTier + 1, name: `${a.name} (Tier ${curTier + 1})`, description: up ? `${a.description || ''} Upgrade: ${up.effect || ''}.` : (a.description || ''), choiceId: `upgrade:${a.id}`, ability: { ...a }, upgrade: up || null });
        }
      }
    }
    // ALT (2026-12-06): reactions with upgrades (Guardian Intercept) are
    // upgraded through the same draws — a reaction is always "learned", so
    // only upgrade options apply (never NEW). Without this, the reaction's
    // upgrades would be defined but unreachable.
    for (const r of hero.reactions || []) {
      const curTier = tiers[r.id] || 0;
      if (curTier >= 2) continue;
      const up = (r.upgrades || []).find(u => u.tier === curTier + 1);
      if (!up) continue;
      options.push({ kind: 'upgrade', abilityId: r.id, tier: curTier + 1, name: `${r.name} (Tier ${curTier + 1})`, description: `${r.description || ''} Upgrade: ${up.effect || ''}.`, choiceId: `upgrade:${r.id}`, ability: { ...r }, upgrade: up });
    }
    // Fisher-Yates shuffle (Math.random — the harness stubs it), take 3.
    for (let i = options.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [options[i], options[j]] = [options[j], options[i]];
    }
    return options.slice(0, 3);
  }

  function applyLevelUpChoice(dbOrState, heroData, choiceIdOrOption) {
    const db = dbOrState && dbOrState.heroes ? dbOrState : (dbOrState && dbOrState.db ? dbOrState.db : null);
    const hero = db ? getHeroById(db, heroData.heroId) : null;
    if (!hero) return { ok: false, reason: 'Unknown hero.' };
    const choiceId = typeof choiceIdOrOption === 'string' ? choiceIdOrOption : choiceIdOrOption?.choiceId;
    if (!choiceId) return { ok: false, reason: 'No choice given.' };
    const [kind, abilityId] = choiceId.split(':');
    // ALT (2026-12-06): a choice may target a reaction (Guardian Intercept
    // upgrades) as well as a pool ability.
    const def = (hero.abilityPool || []).find(a => a.id === abilityId) || (hero.reactions || []).find(r => r.id === abilityId);
    if (!def) return { ok: false, reason: 'Unknown ability.' };
    heroData.learnedAbilities = heroData.learnedAbilities && heroData.learnedAbilities.length
      ? [...heroData.learnedAbilities]
      : [hero.starterAbility].filter(Boolean);
    heroData.abilityTiers = { ...(heroData.abilityTiers || {}) };
    if (kind === 'new') {
      if (heroData.learnedAbilities.includes(abilityId)) return { ok: false, reason: 'Already learned.' };
      heroData.learnedAbilities.push(abilityId);
      return { ok: true, kind: 'new', abilityId, ability: { ...def } };
    }
    if (kind === 'upgrade') {
      // ALT (2026-12-06): reactions are always "learned" — only pool
      // abilities need the learned check. v3.5 Ascended: extra starters
      // (Wildshaper Pounce) count as learned too.
      const isReaction = !(hero.abilityPool || []).some(a => a.id === abilityId);
      const isExtraStarter = (hero.extraStarterAbilities || []).includes(abilityId);
      if (!isReaction && !isExtraStarter && !heroData.learnedAbilities.includes(abilityId)) return { ok: false, reason: 'Ability not learned yet.' };
      const cur = heroData.abilityTiers[abilityId] || 0;
      if (cur >= 2) return { ok: false, reason: 'Already at max tier (+2).' };
      heroData.abilityTiers[abilityId] = cur + 1;
      return { ok: true, kind: 'upgrade', abilityId, tier: cur + 1, ability: applyAbilityTier(def, cur + 1) };
    }
    return { ok: false, reason: `Unknown choice kind "${kind}".` };
  }

  // ALTERNATING PROGRESSION RULE (NO GENERIC "+1 ATTRIBUTE"!):
  // - EVEN Levels (Lv 2, 4, 6, 8, 10) => Draw 3 TALENTS from the Cumulative Pool up to that level
  //   (includes General, own-Race Talent and own-Class Talent)!
  // - ODD Levels (Lv 3, 5, 7, 9)      => Choose 1 CLASS SKILL / LORE (from 3 Skills)!
  // v3: the RANDOM TALENT DRAW is REMOVED. Level-ups now grant 1 talent-tree
  // point; this function is kept only
  // so old callers do not crash — it always returns no choices.


  function instantiateHeroForArena(db, heroData, idx, pos) {
    const hero = getHeroById(db, heroData.heroId);
    const derived = computeHeroDerived(db, heroData);
    const visuals = getHeroVisualPaths(db, hero.id);
    const charges = {};
    for (const ab of derived.abilities) {
      if (ab.chargesPerArena) charges[ab.id] = ab.chargesPerArena;
    }
    for (const rc of derived.reactions) {
      if (rc.chargesPerArena) charges[rc.id] = rc.chargesPerArena;
    }
    const startConditions = (derived.startConditions || []).map(c => ({ ...c }));
    return {
      uid: `hero_${idx}`,
      isBG3: true,
      isSummon: false,
      heroIndex: idx,
      heroId: hero.id,
      team: 'heroes',
      name: heroData.name || hero.name,
      subtitle: `${hero.raceLabel ? hero.raceLabel + ' • ' : ''}${hero.name} Lv ${heroData.level || 1}`,
      portrait: visuals.portrait,
      standee: visuals.standee,
      portraitFallback: visuals.portraitFallback,
      standeeFallback: visuals.standeeFallback,
      // v3.5 Ascended: Wildshaper — Beast-form art (used when _form
      // === 'beast'); undefined for every other hero.
      beastPortrait: visuals.beastPortrait || undefined,
      beastStandee: visuals.beastStandee || undefined,
      color: hero.color,
      ringColor: hero.color,
      level: heroData.level || 1,
      factionId: hero.factionId || 'order',
      isElite: false,
      isMiniBoss: false,
      isBoss: false,
      q: pos.q,
      r: pos.r,
      hp: derived.maxHp,
      maxHp: derived.maxHp,
      shield: derived.startShield || 0,
      knockedOut: false,
      dead: false,
      damageReduction: derived.damageReduction,
      baseSpeed: derived.baseSpeed,
      sightRange: derived.sightRange,
      initiative: derived.initiative,
      movLeft: derived.baseSpeed,
      maxMovThisTurn: derived.baseSpeed,
      actionsLeft: 1,
      bonusActionsLeft: 1,
      freeExtraAttacks: 0,
      reactionAvailable: true,
      reactionChargesThisRound: getMaxReactionCharges(),
      reactionMaxPerRound: getMaxReactionCharges(),
      reactionUsedThisRound: false,
      reactionArmedIds: [],
      disabledReactions: [],
      mechanics: collectUnitMechanics(db, heroData, null),
      mechanicId: derived.mechanicId,
      damagedUids: [],
      attacksMade: 0,
      mechanicUsedOnce: {},
      weapon: derived.weapon,
      weaponRange: derived.weaponRange,
      fixedDamage: derived.fixedDamage,
      damageType: derived.damageType,
      condImmunities: derived.condImmunities || [],
      resistTypes: derived.resistTypes || [],
      regenPerTurn: derived.regenPerTurn || 0,
      // v3.5 Impure: a {type:'stat_modifiers', knockbackImmune:true}
      // passive (e.g. Massive Frame) — wire it onto the unit so
      // addOrRefreshCondition (Prone) can consult unit.knockbackImmune.
      knockbackImmune: (derived.passives || []).some(p => {
        const effs = p?.effect?.type === 'compound' && Array.isArray(p.effect.effects) ? p.effect.effects : [p?.effect];
        return effs.some(e => e?.type === 'stat_modifiers' && e.knockbackImmune);
      }),
      ignoreDifficultTerrain: !!hero.ignoreDifficultTerrain,
      // v3.5 Ascended: Levitation (Paragon) — ignores obstacles when
      // moving (see getBg3ReachableHexes; never ENDS on a blocked tile).
      ignoreBlockedTiles: !!hero.ignoreBlockedTiles,
      walkedThisTurn: 0,
      concentration: null,
      charges,
      abilities: derived.abilities,
      // v3.5 Ascended: Wildshaper — starts in Woodfolk form; Shapeshift
      // swaps _form (and the basic attack) between the two form basics.
      _form: derived.formBasics ? 'woodfolk' : undefined,
      _formBasics: derived.formBasics || undefined,
      abilityPool: derived.abilityPool,
      learnedAbilities: derived.learnedAbilities,
      abilityTiers: derived.abilityTiers,
      reactions: derived.reactions,
      passives: derived.passives,
      cooldowns: {},
      prepLocks: {},
      conditions: startConditions
    };
  }

  function instantiateSummonUnit(state, caster, summonId, pos) {
    const tpl = SUMMON_TEMPLATES[summonId] || SUMMON_TEMPLATES.lobo_sombrio;
    const lvl = caster.level || 1;
    const maxHp = tpl.baseHp + tpl.hpPerLevel * (lvl - 1);
    // ALT redesign: the Clockwork Turret scales with the Artificer's level
    // (damage +1 per 3 levels, the same step enemies use) and with the
    // Deploy Turret upgrades (+2 damage at tier 1, +1 range at tier 2).
    // v3.5 Impure: generalized — any template with damagePer3Levels
    // (Goblin Squire, Beastmaster's Beast) gains +damagePer3Levels per 3
    // levels. The turret's behavior is unchanged (it has no
    // damagePer3Levels field, so its bonus still comes from the block below).
    let turretDamageBonus = 0;
    let turretRangeBonus = 0;
    if (tpl.damagePer3Levels) turretDamageBonus += Math.floor((lvl - 1) / 3) * tpl.damagePer3Levels;
    if (summonId === 'clockwork_turret') {
      turretDamageBonus += Math.floor((lvl - 1) / 3);
      const deployTier = (caster.abilityTiers || {})['art_deploy_turret'] || 0;
      if (deployTier >= 1) turretDamageBonus += 2;
      if (deployTier >= 2) turretRangeBonus += 1;
    }
    const isRanged = ((tpl.range || 1) + turretRangeBonus) > 1;
    const basic = {
      id: 'basic_attack',
      name: `Attack: ${tpl.name}`,
      isBasicAttack: true,
      costType: 'action',
      range: (tpl.range || 1) + turretRangeBonus,
      targetType: 'enemy',
      aoeType: 'single',
      fixedDamage: tpl.fixedDamage + turretDamageBonus,
      damageType: 'piercing',
      vfxStyle: tpl.vfxStyle || 'slash',
      description: `Action (●): ${tpl.name} attacks — always hits for ${tpl.fixedDamage + turretDamageBonus} damage.`
    };
    const abilities = [basic, ...(tpl.abilities || []).map(x => ({ ...x, fixedDamage: x.fixedDamage !== undefined ? x.fixedDamage + turretDamageBonus : x.fixedDamage }))];
    // ALT balance (2026-12-06): Opportunity Attacks are AUTOMATIC, not a
    // reaction — no OA reaction is attached to summons anymore.
    const reactions = [
      ...(tpl.reactions || []).map(r => ({ ...r, isReaction: true }))
    ];
    const charges = {};
    for (const a of abilities) {
      if (a.chargesPerArena) charges[a.id] = a.chargesPerArena;
    }
    for (const r of reactions) {
      if (r.chargesPerArena) charges[r.id] = r.chargesPerArena;
    }
    // v3.5 Ascended: a template with thorns (Trickster's Illusion, 3) —
    // melee attackers take the thorns damage back (see the thorns
    // dispatch in applyDamageToUnit).
    const summonPassives = [{ name: 'Animal Companion', description: 'Follows the same Action, Bonus Action, Reaction rules as a hero.' }];
    if (tpl.thorns) summonPassives.push({ name: 'Thorns', description: 'Melee attackers take damage back.', effect: { type: 'thorns', value: tpl.thorns } });
    state.summonCounter = (state.summonCounter || 0) + 1;
    return {
      uid: `summon_${caster.uid}_${summonId}_${state.summonCounter}`,
      isBG3: true,
      isSummon: true,
      summonType: summonId,
      ownerUid: caster.uid,
      team: 'heroes',
      name: `${tpl.icon || '🐻'} ${tpl.name}`,
      subtitle: `Companion of ${caster.name} • Lv ${lvl}`,
      portrait: tpl.portrait,
      standee: tpl.standee,
      color: tpl.color,
      ringColor: '#22c55e',
      level: lvl,
      isElite: false,
      isMiniBoss: false,
      isBoss: false,
      q: pos.q,
      r: pos.r,
      hp: maxHp,
      maxHp,
      shield: 0,
      knockedOut: false,
      dead: false,
      damageReduction: 0,
      regenPerTurn: tpl.regenPerTurn || 0,
      ignoreDifficultTerrain: !!tpl.ignoreDifficultTerrain,
      baseSpeed: tpl.speed,
      sightRange: tpl.sightRange || 7,
      initiative: (caster.initiative || 2) - 0.1,
      movLeft: tpl.speed,
      maxMovThisTurn: tpl.speed,
      actionsLeft: 1,
      bonusActionsLeft: 1,
      freeExtraAttacks: 0,
      reactionAvailable: true,
      reactionChargesThisRound: 1,
      reactionMaxPerRound: 1,
      reactionUsedThisRound: false,
      disabledReactions: [],
      weapon: { name: tpl.name, ranged: isRanged, range: (tpl.range || 1) + turretRangeBonus },
      weaponRange: (tpl.range || 1) + turretRangeBonus,
      fixedDamage: tpl.fixedDamage + turretDamageBonus,
      condImmunities: [],
      resistTypes: [],
      walkedThisTurn: 0,
      concentration: null,
      charges,
      abilities,
      reactions,
      passives: summonPassives,
      cooldowns: {},
      prepLocks: {},
      conditions: []
    };
  }

  // v3.5 Ascended: the Trickster's Illusion — the living decoy (if any).
  function findTricksterIllusion(state, caster) {
    if (!state || !caster) return null;
    return state.units.find(u => u.isSummon && u.summonType === 'trickster_illusion' && u.ownerUid === caster.uid && !u.dead && !u.knockedOut) || null;
  }
  // v3.5 Ascended: place (or move) the Trickster's Illusion on a hex —
  // used by Mirror Swap. Summons a fresh Illusion when none is on the
  // field. Never inserts into the turn order (the Illusion takes no turn).
  function placeIllusionAt(state, caster, hex, vfxEvents) {
    if (!state || !caster || !hex) return null;
    if (getUnitAt(state, hex.q, hex.r, true)) return null;
    let ill = findTricksterIllusion(state, caster);
    if (ill) {
      ill.q = hex.q; ill.r = hex.r;
      recomputeFogOfWar(state);
      return ill;
    }
    ill = instantiateSummonUnit(state, caster, 'trickster_illusion', hex);
    state.units.push(ill);
    recomputeFogOfWar(state);
    return ill;
  }

  // v3.5 — ELITE TITLES (2026-12-08): an elite is no longer just +10 HP.
  // Each elite rolls ONE title that changes how you fight it. Titles reuse
  // only passive/ability systems already wired in the engine (thorns, DR,
  // auras, lifesteal, regen, apply-condition-on-hit, standard abilities) —
  // no new hooks, and NO Slow/push/pull anywhere. The title is picked at
  // instantiation (seeded Math.random in tests, so it varies run to run),
  // shown in the unit's badge and passives, and stored on eliteTitle so
  // the UI/tests can read it.
  const ELITE_TITLES = [
    {
      id: 'thorned', name: 'Thorned',
      description: 'Thorns: melee attackers that damage it take 3 damage back.',
      passive: { name: 'Thorned Hide', description: 'Melee attackers that damage this elite take 3 damage back.', effect: { type: 'thorns', value: 3 } }
    },
    {
      id: 'bulwark', name: 'Bulwark',
      description: 'Ironclad: reduces physical damage taken by 1.',
      passive: { name: 'Ironclad', description: 'Reduces physical damage taken by 1.', effect: { type: 'damage_reduction', value: 1, damageKinds: ['melee', 'ranged'] } }
    },
    {
      id: 'warlord', name: 'Warlord',
      description: 'Warlord aura: allies within 3 hexes deal +1 damage.',
      passive: { name: 'Warlord Aura', description: 'Allies within 3 hexes deal +1 damage.', effect: { type: 'aura_stat_bonus', damageBonus: 1, radius: 3, target: 'allies' } }
    },
    {
      id: 'withering', name: 'Withering',
      description: 'Withering aura: heroes within 2 hexes deal −1 damage.',
      passive: { name: 'Withering Aura', description: 'Heroes within 2 hexes deal −1 damage.', effect: { type: 'aura_damage_penalty', damagePenalty: 1, radius: 2, target: 'enemies' } }
    },
    {
      id: 'bloodthirsty', name: 'Bloodthirsty',
      description: 'Bloodthirsty: heals 2 HP whenever it deals damage.',
      passive: { name: 'Bloodthirsty', description: 'Heals 2 HP whenever it deals damage.', effect: { type: 'lifesteal_on_hit', healFlat: 2 } }
    },
    {
      id: 'venomous', name: 'Venomous',
      description: 'Venomous: every hit Poisons the target for 2 turns (−2 damage dealt).',
      passive: { name: 'Venomous', description: 'Every hit Poisons the target for 2 turns (−2 damage dealt).', effect: { type: 'apply_condition_on_hit', conditionId: 'poisoned', duration: 2 } }
    },
    {
      id: 'regenerating', name: 'Regenerating',
      description: 'Regenerating: restores 2 HP at the start of its turn.',
      passive: { name: 'Regenerating', description: 'Restores 2 HP at the start of its turn.', effect: { type: 'stat_modifiers', regenPerTurn: 2 } },
      regenPerTurn: 2
    },
    {
      id: 'hexing', name: 'Hexing',
      description: 'Hexing: casts Hex Bolt (range 5, 5 shadow damage, Weakens 2 turns).',
      ability: {
        id: 'elite_hex_bolt', name: 'Hex Bolt',
        costType: 'action', cooldown: 2, range: 5, targetType: 'enemy',
        fixedDamage: 5, damageType: 'shadow',
        applyCondition: { id: 'weakened', duration: 2 },
        description: 'Hurls a hexing bolt at range 5 for 5 shadow damage — always hits — and Weakens the target for 2 turns (−2 damage dealt). Cooldown 2.',
        vfxStyle: 'aoe_void'
      }
    }
  ];

  function instantiateEnemyForArena(template, level, idx, pos, isElite, hpScale = 1.0) {
    const rawHp = template.baseHp + template.hpPerLevel * (level - 1) + (isElite && !template.isMiniBoss && !template.isBoss ? 10 : 0);
    const maxHp = Math.max(10, Math.round(rawHp * hpScale));
    // ALT: fixed damage = the template's fixedDamage + level scaling
    // (+1 per 3 levels, same step the v3 powerBonus scaling used).
    const levelBonus = Math.floor((level - 1) / 3);
    const fixedDamage = (template.fixedDamage || 5) + levelBonus;
    const isRanged = !!template.ranged;
    const spd = template.speed || 3;
    const startSh = template.startShield || 0;
    const basic = {
      id: 'basic_attack',
      name: 'Basic Attack',
      isBasicAttack: true,
      costType: 'action',
      range: template.range || 1,
      targetType: 'enemy',
      aoeType: 'single',
      fixedDamage,
      damageType: template.damageType || 'piercing',
      vfxStyle: template.vfxStyle || (isRanged ? 'projectile' : 'slash'),
      description: `Creature attack — always hits for ${fixedDamage} damage.`
    };
    const abilities = [basic, ...(template.abilities || []).map(x => ({ ...x }))];
    // v3.5 elite titles: one random title per elite (bosses/mini-bosses
    // keep their scripted kits). The title's ability joins the kit (the
    // enemy AI already uses action specials and bonus abilities).
    const eliteTitle = (isElite && !template.isMiniBoss && !template.isBoss)
      ? ELITE_TITLES[Math.floor(Math.random() * ELITE_TITLES.length)]
      : null;
    if (eliteTitle?.ability) abilities.push({ ...eliteTitle.ability });
    // ALT balance (2026-12-06): Opportunity Attacks are AUTOMATIC, not a
    // reaction — no OA reaction is attached to enemies anymore.
    const reactions = [
      ...(template.reactions || []).map(r => ({ ...r, isReaction: true }))
    ];
    const charges = {};
    for (const a of abilities) {
      if (a.chargesPerArena) charges[a.id] = a.chargesPerArena;
    }
    for (const r of reactions) {
      if (r.chargesPerArena) charges[r.id] = r.chargesPerArena;
    }
    const badge = template.isBoss
      ? `FINAL BOSS • Lv ${level}`
      : template.isMiniBoss
      ? `MINI-BOSS • Lv ${level}`
      : `${isElite ? `ELITE • ${eliteTitle ? eliteTitle.name + ' • ' : ''}` : ''}Lv ${level}`;
    return {
      uid: `enemy_${idx}`,
      isBG3: true,
      isSummon: false,
      role: template.role || 'frontline',
      team: 'enemies',
      name: `${isElite && !template.isMiniBoss && !template.isBoss ? 'Elite ' : ''}${template.name}`,
      subtitle: badge,
      portrait: template.portrait,
      standee: template.standee,
      color: template.color,
      ringColor: template.isBoss ? '#facc15' : isElite ? '#fb7185' : '#64748b',
      level,
      isElite: !!isElite || !!template.isMiniBoss || !!template.isBoss,
      eliteTitle: eliteTitle ? eliteTitle.id : null,
      eliteTitleName: eliteTitle ? eliteTitle.name : null,
      isMiniBoss: !!template.isMiniBoss,
      isBoss: !!template.isBoss,
      q: pos.q,
      r: pos.r,
      hp: maxHp,
      maxHp,
      shield: startSh,
      knockedOut: false,
      dead: false,
      damageReduction: template.damageReduction || 0,
      knockbackImmune: !!template.knockbackImmune,
      ignoreDifficultTerrain: !!template.ignoreDifficultTerrain,
      baseSpeed: spd,
      regenPerTurn: (template.regenPerTurn || 0) + (eliteTitle?.regenPerTurn || 0),
      sightRange: 11,
      initiative: template.isBoss ? 3 : template.isMiniBoss ? 2 : 1,
      movLeft: spd,
      maxMovThisTurn: spd,
      actionsLeft: 1,
      bonusActionsLeft: 1,
      freeExtraAttacks: 0,
      reactionAvailable: true,
      disabledReactions: [],
      condImmunities: [...(template.condImmunities || [])],
      resistTypes: [...(template.resistTypes || [])],
      walkedThisTurn: 0,
      revealedUntilRound: 0,
      weapon: { name: 'Weapon', ranged: isRanged, range: template.range || 1 },
      weaponRange: template.range || 1,
      fixedDamage,
      concentration: null,
      charges,
      abilities,
      reactions,
      passives: [
        ...(template.passives || []),
        ...(eliteTitle?.passive ? [eliteTitle.passive] : []),
        ...reactions.filter(r => r.id !== 'react_opportunity').map(r => ({
          name: r.name,
          description: r.description || 'Special creature reaction.'
        }))
      ],
      mechanics: collectUnitMechanics(null, null, template),
      enemyFaction: template.enemyFaction || null,
      enemyFactionId: template.enemyFaction?.id || template.factionId || null,
      reactionChargesThisRound: 1,
      reactionMaxPerRound: 1,
      reactionUsedThisRound: false,
      reactionArmedIds: [],
      attacksMade: 0,
      mechanicUsedOnce: {},
      cooldowns: {},
      prepLocks: {},
      conditions: []
    };
  }

  // ==================== FOG OF WAR (NÉVOA DE GUERRA BG3) ====================
  function doesZoneBlindHex(state, q, r) {
    if (!state?.concentrationZones) return false;
    const key = Hex.hexKey(q, r);
    return state.concentrationZones.some(z => ZONE_META[z.type]?.blinds && z.hexKeys.has(key));
  }

  function hasVisionLine(state, observer, targetHex) {
    const line = Hex.hexLine(observer, targetHex);
    for (let i = 1; i < line.length - 1; i++) {
      const k = Hex.hexKey(line[i].q, line[i].r);
      const tile = state.board.tiles.get(k);
      if (!tile || tile.blocked && tile.blocksLos) return false;
      if (tile.blocksLos) return false;
      if (doesZoneBlindHex(state, line[i].q, line[i].r) && (observer.sightRange || 10) < 12) {
        return false;
      }
    }
    return true;
  }

  function recomputeFogOfWar(state) {
    if (!state || !state.isBG3) return;
    if (!state.exploredHexes) state.exploredHexes = new Set();
    const visible = new Set();

    const observers = state.units.filter(u => u.team === 'heroes' && !u.knockedOut && !u.dead);
    for (const obs of observers) {
      const range = obs.sightRange || 10;
      const obsBlind = doesZoneBlindHex(state, obs.q, obs.r) && range < 12;
      const effRange = obsBlind ? 1 : range;

      for (const [key, tile] of state.board.tiles.entries()) {
        const d = Hex.hexDistance(obs, tile);
        if (d <= effRange && hasVisionLine(state, obs, tile)) {
          visible.add(key);
          state.exploredHexes.add(key);
        }
      }
    }

    for (const [key, tile] of state.board.tiles.entries()) {
      if (tile.surface === 'fire') {
        visible.add(key);
        state.exploredHexes.add(key);
      }
    }
    for (const u of state.units) {
      if (!u.dead && !u.knockedOut && (getCondition(u, 'illuminated') || (u.revealedUntilRound && u.revealedUntilRound >= state.round))) {
        const k = Hex.hexKey(u.q, u.r);
        visible.add(k);
        state.exploredHexes.add(k);
      }
    }

    state.visibleHexes = visible;
  }

  function isHexVisible(state, q, r) {
    if (!state || !state.isBG3 || !state.visibleHexes) return true;
    return state.visibleHexes.has(Hex.hexKey(q, r));
  }

  function isHexExplored(state, q, r) {
    if (!state || !state.isBG3 || !state.exploredHexes) return true;
    return state.exploredHexes.has(Hex.hexKey(q, r));
  }

  function isUnitVisibleToHeroes(state, unit) {
    if (!state || !state.isBG3 || !unit) return true;
    if (unit.team === 'heroes') return true;
    if (getCondition(unit, 'illuminated')) return true;
    if (unit.revealedUntilRound && unit.revealedUntilRound >= state.round) return true;
    return isHexVisible(state, unit.q, unit.r);
  }

  // ==================== REGRAS DE AMEAÇADO & REAÇÕES (↺) ====================
  // v3 review: hardened — a unit without a conditions array (hand-built or
  // future summon shapes) must not crash the whole game; it simply has no
  // condition. All spawn paths still initialise conditions: [].
  function getCondition(unit, id) {
    return (unit?.conditions || []).find(c => c.id === id) || null;
  }

  // Checks whether an active enemy is adjacent (1 hex) threatening the unit!
  function isThreatenedInMelee(state, unit) {
    if (!state || !unit) return false;
    return state.units.some(
      u =>
        !u.knockedOut &&
        !u.dead &&
        u.team !== unit.team &&
        !getCondition(u, 'paralyzed') &&
        !(doesZoneBlindHex(state, u.q, u.r) && (u.sightRange || 10) < 12) &&
        Hex.hexDistance(u, unit) <= 1
    );
  }

  // ALT balance (2026-12-06): Opportunity Attacks. Threat is ALWAYS
  // adjacent (range 1), regardless of weapon reach — the Guardian (basic
  // range 2) threatens adjacent hexes only. Only melee/reach weapons
  // threaten (basic range <= 2); ranged weapons never threaten. An OA is
  // AUTOMATIC (no prompt), deals the attacker's basic attack fixed damage
  // (always hits), and each unit may make at most 1 OA per round, reset at
  // the start of its own turn (like reactions). OAs have their own budget —
  // they do NOT consume the unit's reaction.
  function threatensAdjacentHexes(state, unit) {
    if (!unit || unit.knockedOut || unit.dead) return false;
    if (getCondition(unit, 'paralyzed') || getCondition(unit, 'blinded') || getCondition(unit, 'reaction_denied')) return false;
    // v3.5 Impure: a Staggered unit cannot make Opportunity Attacks.
    if (getCondition(unit, 'staggered')) return false;
    if ((unit.weaponRange || 1) > 2) return false; // ranged weapons do not threaten
    if (state && doesZoneBlindHex(state, unit.q, unit.r) && (unit.sightRange || 10) < 12) return false;
    return true;
  }
  // v3.5 Impure — Shadow Step: move `unit` up to `maxSteps` hexes AWAY
  // from `enemy` (BFS over free hexes, preferring the farthest reachable
  // hex). Off-turn movement never provokes OAs. Returns true if moved.
  function moveAwayFromEnemy(state, unit, enemy, maxSteps, vfxEvents) {
    if (!state || !unit || !enemy || unit.knockedOut || unit.dead || !maxSteps) return false;
    const occ = getOccupiedMap(state);
    const startKey = Hex.hexKey(unit.q, unit.r);
    const queue = [{ q: unit.q, r: unit.r, path: [] }];
    const seen = new Set([startKey]);
    let best = null;
    let bestDist = Hex.hexDistance(unit, enemy);
    while (queue.length) {
      const cur = queue.shift();
      if (cur.path.length >= maxSteps) continue;
      for (const n of Hex.hexNeighbors(cur)) {
        const k = Hex.hexKey(n.q, n.r);
        if (seen.has(k)) continue;
        seen.add(k);
        const tile = state.board.tiles.get(k);
        if (!tile || tile.blocked) continue;
        if (occ.has(k)) continue;
        const path = [...cur.path, n];
        const d = Hex.hexDistance(n, enemy);
        if (d > bestDist) { bestDist = d; best = n; }
        queue.push({ q: n.q, r: n.r, path });
      }
    }
    if (!best) return false;
    unit.q = best.q; unit.r = best.r;
    unit.walkedThisTurn = (unit.walkedThisTurn || 0) + 1;
    recomputeFogOfWar(state);
    return true;
  }
  function canMakeOpportunityAttack(state, unit) {
    if (!threatensAdjacentHexes(state, unit)) return false;
    if (unit.oaUsedThisRound) return false;
    return true;
  }
  // An attack counts as RANGED for OA purposes (trigger 2) when it is made
  // from beyond reach. Basic attacks use the weapon's range (> 2 = ranged).
  // Abilities are judged by the ACTUAL distance to the target hex, not
  // their max range — a range-3 lash used on an adjacent enemy is a
  // melee-range use and must not provoke (Briar Lash bug, 2026-12-07: the
  // old max-range check made every Briar Lash provoke, even point-blank).
  // Move-then-strike abilities (Intercept, Charge) strike adjacent, so
  // they are melee.
  function isRangedAttackForOA(caster, ability, targetHex) {
    if (!ability) return false;
    if (ability.effect?.type === 'charge_strike') return false;
    if (ability.isBasicAttack) return (caster.weaponRange || 1) > 2;
    if (targetHex) return Hex.hexDistance(caster, targetHex) > 2;
    return getAbilityRange(caster, ability) > 2;
  }
  function getOpportunityAttackSpec(attacker, target, state) {
    const oppBasic = attacker.abilities?.find(a => a.isBasicAttack);
    return oppBasic
      ? getAbilityRollSummarySpec(attacker, oppBasic, target, state)
      : { total: attacker.fixedDamage || 5, damageType: attacker.damageType || 'piercing' };
  }
  // Resolves ONE automatic OA. Returns the damage result, or null if the
  // attacker cannot make one right now. Visuals ride on vfxEvents: a
  // floating "OPPORTUNITY ATTACK!" label + slash marker (the renderer draws
  // the slash and plays the sword SFX) + the damage number.
  function makeOpportunityAttack(state, attacker, target, vfxEvents) {
    if (!canMakeOpportunityAttack(state, attacker)) return null;
    attacker.oaUsedThisRound = true;
    const oSpec = getOpportunityAttackSpec(attacker, target, state);
    const res = applyDamageToUnit(state, target, oSpec.total, { attacker, damageType: oSpec.damageType, vfxEvents });
    state.logs.push(`⚔️ OPPORTUNITY ATTACK! ${attacker.name} struck ${target.name} for ${res.dealt} damage!`);
    vfxEvents.push({ type: 'hit', q: target.q, r: target.r, text: '⚔️ OPPORTUNITY ATTACK!', color: '#facc15', sfx: 'melee', slash: true });
    vfxEvents.push({ type: 'hit', q: target.q, r: target.r, text: `-${res.dealt}`, color: '#f87171' });
    return res;
  }
  // v3.5 Ascended: Levitation / Untethered — a unit that never provokes
  // OAs when moving: the Barbarian's Unstoppable mechanic, or a
  // {type:'never_provokes_oa'} passive (Dawnwing Untethered, Paragon
  // Levitation). The disengaged condition is checked separately at the
  // call sites (it is temporary, this is permanent).
  function unitNeverProvokesOA(unit) {
    if (!unit) return false;
    if (hasMechanic(unit, 'unstoppable')) return true;
    return passiveEffectsOfType(unit, 'never_provokes_oa').length > 0;
  }
  // OA trigger 1 — leaving adjacency: the mover stepped from `fromHex` to
  // `toHex`; every enemy that was adjacent before and is not adjacent now
  // makes an OA (if it still can).
  function checkLeaveAdjacencyOAs(state, mover, fromHex, toHex, vfxEvents) {
    if (!state || !mover || mover.knockedOut || mover.dead) return;
    // v3.5 Impure: Unstoppable (Beastkin Barbarian) never provokes OAs.
    // v3.5 Ascended: Levitation / Untethered never provoke either.
    if (unitNeverProvokesOA(mover)) return;
    if (getCondition(mover, 'disengaged')) return; // disengaged: no OAs
    for (const enemy of state.units) {
      if (enemy.team === mover.team || enemy.knockedOut || enemy.dead) continue;
      if (Hex.hexDistance(enemy, fromHex) > 1) continue; // was not adjacent
      if (Hex.hexDistance(enemy, toHex) <= 1) continue; // still adjacent
      if (mover.knockedOut || mover.dead) break;
      makeOpportunityAttack(state, enemy, mover, vfxEvents);
    }
  }
  // OA trigger 2 — ranged attack while adjacent: every adjacent threatening
  // enemy makes an OA against the attacker.
  function checkRangedAttackOAs(state, attacker, vfxEvents) {
    if (!state || !attacker || attacker.knockedOut || attacker.dead) return;
    // v3.5 Impure: Unstoppable never provokes OAs — including when making
    // ranged attacks while adjacent (the Barbarian's javelin never provokes).
    // v3.5 Ascended: Levitation / Untethered never provoke either.
    if (unitNeverProvokesOA(attacker)) return;
    for (const enemy of state.units) {
      if (enemy.team === attacker.team || enemy.knockedOut || enemy.dead) continue;
      if (Hex.hexDistance(enemy, attacker) > 1) continue;
      if (attacker.knockedOut || attacker.dead) break;
      makeOpportunityAttack(state, enemy, attacker, vfxEvents);
    }
  }
  // ALT (2026-12-06): shortest path of at most `maxSteps` hexes ending on a
  // free hex adjacent to `target` (blocked and occupied hexes are avoided).
  // Returns the path (array of hexes) or null if unreachable. Pure — it does
  // not move the unit.
  function findChargePath(state, unit, target, maxSteps) {
    if (!state || !unit || !target || unit.knockedOut || unit.dead) return null;
    if (Hex.hexDistance(unit, target) <= 1) return [];
    const occ = getOccupiedMap(state);
    const startKey = Hex.hexKey(unit.q, unit.r);
    const queue = [{ q: unit.q, r: unit.r, path: [] }];
    const seen = new Set([startKey]);
    while (queue.length) {
      const cur = queue.shift();
      if (cur.path.length >= maxSteps) continue;
      for (const n of Hex.hexNeighbors(cur)) {
        const k = Hex.hexKey(n.q, n.r);
        if (seen.has(k)) continue;
        seen.add(k);
        const tile = state.board.tiles.get(k);
        if (!tile || tile.blocked) continue;
        if (occ.has(k)) continue;
        const path = [...cur.path, n];
        if (Hex.hexDistance(n, target) <= 1) return path;
        queue.push({ q: n.q, r: n.r, path });
      }
    }
    return null;
  }
  // Can `unit` reach a hex adjacent to `target` within `maxSteps` hexes?
  // Used to decide whether the Intercept reaction can answer an attack.
  function canReachAdjacentWithin(state, unit, target, maxSteps) {
    if (!state || !unit || !target) return false;
    if (Hex.hexDistance(unit, target) <= 1) return true;
    return findChargePath(state, unit, target, maxSteps) !== null;
  }
  // ALT balance (2026-12-06): charge movement — move up to `maxSteps`
  // hexes toward `target`, stopping on the nearest free hex adjacent to it
  // (shortest path; blocked and occupied hexes are avoided). Each step
  // follows normal OA rules (leaving adjacency can provoke) UNLESS
  // `opts.noOA` is set — off-turn movement (Intercept) never provokes OAs
  // (Renato's ruling, 2026-12-06). Returns true if the unit ends adjacent
  // to the target. Does not consume movLeft — the movement is part of the
  // charge Action (like Intercept).
  function moveTowardForCharge(state, unit, target, maxSteps, vfxEvents, opts) {
    if (!state || !unit || !target || unit.knockedOut || unit.dead) return false;
    if (Hex.hexDistance(unit, target) <= 1) return true;
    const best = findChargePath(state, unit, target, maxSteps);
    if (!best) return false;
    for (const stepHex of best) {
      const prevStep = { q: unit.q, r: unit.r };
      if (!opts || !opts.noOA) checkLeaveAdjacencyOAs(state, unit, prevStep, stepHex, vfxEvents);
      if (unit.knockedOut || unit.dead) return false;
      unit.q = stepHex.q; unit.r = stepHex.r;
      unit.walkedThisTurn = (unit.walkedThisTurn || 0) + 1;
      applySurfaceOrHazardOnEnter(state, unit, state.board.tiles.get(Hex.hexKey(stepHex.q, stepHex.r)), vfxEvents);
      recomputeFogOfWar(state);
      if (unit.knockedOut) return false;
    }
    return Hex.hexDistance(unit, target) <= 1;
  }

  // v3.5 Impure: move `unit` up to `maxSteps` hexes toward `target`,
  // moving as far as the BFS path allows even when adjacency is NOT
  // reachable (Flanking Orders is a reposition, not a charge — the ally
  // should move partway, not stand still). Returns true if the unit moved.
  function moveTowardPartial(state, unit, target, maxSteps, vfxEvents, opts) {
    if (!state || !unit || !target || unit.knockedOut || unit.dead) return false;
    if (Hex.hexDistance(unit, target) <= 1) return false;
    const occ = getOccupiedMap(state);
    const startKey = Hex.hexKey(unit.q, unit.r);
    const queue = [{ q: unit.q, r: unit.r, path: [] }];
    const seen = new Set([startKey]);
    let best = null;
    while (queue.length) {
      const cur = queue.shift();
      if (cur.path.length >= maxSteps) continue;
      for (const n of Hex.hexNeighbors(cur)) {
        const k = Hex.hexKey(n.q, n.r);
        if (seen.has(k)) continue;
        seen.add(k);
        const tile = state.board.tiles.get(k);
        if (!tile || tile.blocked) continue;
        if (occ.has(k)) continue;
        const path = [...cur.path, n];
        const d = Hex.hexDistance(n, target);
        if (!best || d < best.dist || (d === best.dist && path.length > best.path.length)) best = { path, dist: d };
        queue.push({ q: n.q, r: n.r, path });
      }
    }
    if (!best) return false;
    for (const stepHex of best.path) {
      const prevStep = { q: unit.q, r: unit.r };
      if (!opts || !opts.noOA) checkLeaveAdjacencyOAs(state, unit, prevStep, stepHex, vfxEvents);
      if (unit.knockedOut || unit.dead) return false;
      unit.q = stepHex.q; unit.r = stepHex.r;
      unit.walkedThisTurn = (unit.walkedThisTurn || 0) + 1;
      applySurfaceOrHazardOnEnter(state, unit, state.board.tiles.get(Hex.hexKey(stepHex.q, stepHex.r)), vfxEvents);
      recomputeFogOfWar(state);
      if (unit.knockedOut) return false;
    }
    return true;
  }

  function toggleReactionEnabled(unit, reactionId) {
    if (!unit) return;
    if (!unit.disabledReactions) unit.disabledReactions = [];
    const idx = unit.disabledReactions.indexOf(reactionId);
    if (idx >= 0) unit.disabledReactions.splice(idx, 1);
    else unit.disabledReactions.push(reactionId);
  }

  // v3.5 Impure reaction-effect readers. Data writes the effect either as
  // a top-level field on the reaction (bloodShield / shadowStep) or as
  // effect:{type:'blood_shield'|'shadow_step', ...} — both are accepted.
  function getBloodShieldEffect(r) {
    if (!r) return null;
    if (r.bloodShield) return r.bloodShield;
    if (r.effect?.type === 'blood_shield') return r.effect;
    return null;
  }
  function getShadowStepEffect(r) {
    if (!r) return null;
    if (r.shadowStep) return r.shadowStep;
    if (r.effect?.type === 'shadow_step') return r.effect;
    return null;
  }
  // v3.5 Ascended: Root Grasp (Briar Warden reaction) — same reader shape
  // as Blood Shield / Shadow Step above.
  function getRootGraspEffect(r) {
    if (!r) return null;
    if (r.rootGrasp) return r.rootGrasp;
    if (r.effect?.type === 'root_grasp') return r.effect;
    return null;
  }

  function isReactionUsableNow(unit, r, state) {
    if (!unit || unit.knockedOut || unit.dead || !unit.reactionAvailable) return false;
    if (getCondition(unit, 'paralyzed') || getCondition(unit, 'blinded') || getCondition(unit, 'reaction_denied')) return false;
    if (state && doesZoneBlindHex(state, unit.q, unit.r) && (unit.sightRange || 10) < 12) return false;
    if (unit.disabledReactions?.includes(r.id)) return false;
    if (r.disabledByRangedWeapon) return false;
    if ((unit.cooldowns?.[r.id] || 0) > 0) return false;
    if (r.chargesPerArena && (unit.charges?.[r.id] ?? 0) <= 0) return false;
    // v3.5 Impure: Blood Shield costs HP — it cannot be offered (or fired)
    // if paying would drop the caster to 0 (1-HP floor: hp must stay > cost).
    const bs = getBloodShieldEffect(r);
    if (bs && (unit.hp || 0) <= (bs.hpCost || 0)) return false;
    // v3: 1 reaction use per ROUND per hero.
    if ((unit.reactionChargesThisRound ?? 1) <= 0) return false;
    return true;
  }

  function spendReactionCost(unit, r) {
    unit.reactionAvailable = false;
    unit.reactionChargesThisRound = Math.max(0, (unit.reactionChargesThisRound ?? 1) - 1);
    unit.reactionUsedThisRound = true;
    if (r.cooldown) unit.cooldowns[r.id] = r.cooldown;
    if (r.chargesPerArena) unit.charges[r.id] = Math.max(0, (unit.charges[r.id] ?? 0) - 1);
  }

  function findUsableReaction(unit, trigger, state) {
    if (!unit?.reactions) return null;
    return unit.reactions.find(r => r.trigger === trigger && isReactionUsableNow(unit, r, state)) || null;
  }

  function addOrRefreshCondition(unit, condSpec) {
    if (!condSpec) return null;
    // ALT: Frightened does not exist in the fixed system — it is applied as
    // Weakened (-2 damage dealt) instead.
    if (condSpec.id === 'frightened') condSpec = { ...condSpec, id: 'weakened' };
    // v3 Dwarf Stoneform: ignore the first Prone each arena (tracked;
    // the dwarf's knockback immunity covers later ones).
    if (condSpec.id === 'prone' && hasMechanic(unit, 'dwarf_stoneform') && !unit.mechanicUsedOnce?.dwarf_stoneform_prone) {
      unit.mechanicUsedOnce = unit.mechanicUsedOnce || {};
      unit.mechanicUsedOnce.dwarf_stoneform_prone = true;
      return null;
    }
    // v3 Ascended Purifying Light: Illuminated units cannot benefit from
    // Stealth; gaining Illuminated strips Stealth.
    if (condSpec.id === 'stealth' && getCondition(unit, 'illuminated')) return null;
    if (condSpec.id === 'illuminated') unit.conditions = unit.conditions.filter(c => c.id !== 'stealth');
    if (condSpec.id === 'prone' && unit.knockbackImmune) return null;
    if (unit.condImmunities && unit.condImmunities.includes(condSpec.id)) return null;
    // v3.5 Impure: Mutant Resistance — immune to debuffs (any condition in
    // DEBUFF_CONDITIONS). Buffs and non-debuff conditions still apply.
    if (passiveEffectsOfType(unit, 'debuff_immune').length && DEBUFF_CONDITIONS.includes(condSpec.id)) return null;
    const duration = condSpec.duration || 1;
    const potency = condSpec.potency || 1;
    const existing = getCondition(unit, condSpec.id);
    if (existing) {
      existing.duration = Math.max(existing.duration, duration);
      if (condSpec.spellName) existing.spellName = condSpec.spellName;
      // ALT redesign: stacking conditions (Demolished, Overloaded) keep a
      // stack count (max 3); re-applying adds 1 stack. v3.5 Ascended:
      // Karmic Debt stacks the same way (max 3). v3.5 Ascended: Starred
      // stacks the same way (max 3 on one enemy) so the Starcaller can
      // detonate by stacking Stars on a single target.
      if (condSpec.id === 'demolished' || condSpec.id === 'overloaded' || condSpec.id === 'karmic_debt' || condSpec.id === 'starred') {
        existing.stacks = Math.min(3, (existing.stacks || 1) + (condSpec.stacks || 1));
      }
      if (condSpec.taunterUid) existing.taunterUid = condSpec.taunterUid;
      // v3.5 Ascended: Impending Doom — the visible count rides on the
      // condition (the authoritative count lives on the Oracle unit).
      if (condSpec.doomCount !== undefined) existing.doomCount = condSpec.doomCount;
    } else {
      const rec = { id: condSpec.id, potency, duration, spellName: condSpec.spellName || null };
      if (condSpec.taunterUid) rec.taunterUid = condSpec.taunterUid;
      if (condSpec.id === 'demolished' || condSpec.id === 'overloaded' || condSpec.id === 'karmic_debt' || condSpec.id === 'starred') rec.stacks = condSpec.stacks || 1;
      if (condSpec.damageBonus !== undefined) rec.damageBonus = condSpec.damageBonus;
      if (condSpec.moveBonus !== undefined) rec.moveBonus = condSpec.moveBonus;
      if (condSpec.doomCount !== undefined) rec.doomCount = condSpec.doomCount;
      unit.conditions.push(rec);
    }
    return CONDITION_META[condSpec.id] ? CONDITION_META[condSpec.id].name : condSpec.id;
  }

  // v3.5 Impure — Grave Might (Ghoulkin Stalker): +N damage until the end
  // of his next turn (Ravenous Feast +1, Grave Mist +1/+2/+3, Rend +2).
  // Conditions tick down 1 at the end of the owner's own turn (endUnitTurn),
  // so the duration depends on whose turn it is when granted: duration 1
  // when the Stalker is NOT the current turn unit (the buff must survive
  // through his next turn, then tick off at its end), duration 2 when he IS
  // (a kill on his own turn — it must survive the end of THIS turn AND his
  // next turn). A re-grant refreshes to the HIGHER bonus, never down
  // (addOrRefreshCondition only takes max duration and never updates
  // damageBonus, so both fields are fixed up here).
  function grantGraveMight(state, unit, bonus) {
    if (!unit || unit.knockedOut || unit.dead || !bonus) return;
    const isCurrentTurn = state?.turnOrder?.[state.turnIndex] === unit;
    const duration = isCurrentTurn ? 2 : 1;
    addOrRefreshCondition(unit, { id: 'grave_might', duration, damageBonus: bonus });
    const gm = getCondition(unit, 'grave_might');
    if (gm) {
      gm.damageBonus = Math.max(gm.damageBonus || 0, bonus);
      gm.duration = Math.max(gm.duration, duration);
    }
  }

  // ALT: a Taunted condition must remember WHO taunted (the Guardian), or
  // the AI cannot force the victim to attack its taunter. Every path that
  // applies a condition from an ability routes Taunted through here.
  function withTaunter(caster, condSpec) {
    return condSpec && condSpec.id === 'taunted' ? { ...condSpec, taunterUid: caster.uid } : condSpec;
  }

  // v3.5 Impure — passive on-hit effects shared by every attack path
  // (standard loop, charge strike, auto-hit branch): Hunter's Mark
  // (apply_condition_on_hit passives) and Unstable Surge (irradiated).
  function applyOnHitPassives(state, caster, target, vfxEvents) {
    if (!caster || !target || target.knockedOut || target.dead) return;
    for (const eff of passiveEffectsOfType(caster, 'apply_condition_on_hit')) {
      if (!eff.conditionId) continue;
      addOrRefreshCondition(target, { id: eff.conditionId, duration: eff.duration || 2 });
    }
    if (caster._unstableSurge) {
      addOrRefreshCondition(target, { id: 'irradiated', duration: 2 });
    }
  }

  // ALT redesign: Overloaded stacks (Sparkbearer). Each stack: +1 damage
  // taken from lightning. At 3 stacks: discharges for 6 damage and clears.
  function applyOverloadStack(state, target, n, attacker, vfxEvents) {
    if (!target || target.dead || target.knockedOut || !n) return;
    for (let i = 0; i < n; i++) {
      if (target.dead || target.knockedOut) return;
      addOrRefreshCondition(target, { id: 'overloaded', duration: 2, stacks: 1 });
      const cur = getCondition(target, 'overloaded');
      if (cur && (cur.stacks || 1) >= 3) {
        target.conditions = target.conditions.filter(c => c.id !== 'overloaded');
        const res = applyDamageToUnit(state, target, 6, { attacker, damageType: 'lightning', isReactionDmg: true, vfxEvents });
        if (state) state.logs.push(`⚡ OVERLOAD DISCHARGE! ${target.name} took ${res.dealt} damage as its Overload stacks detonated!`);
        if (vfxEvents) vfxEvents.push({ type: 'hit', q: target.q, r: target.r, text: `-${res.dealt} DISCHARGE!`, color: '#eab308' });
        return;
      }
    }
  }

  // ALT redesign: Powder Keg detonation — damages every enemy in the keg's
  // burst hexes, applies Burning, and removes the keg.
  function detonatePowderKeg(state, zone, vfxEvents) {
    if (!state?.concentrationZones) return;
    state.concentrationZones = state.concentrationZones.filter(z => z.id !== zone.id);
    const caster = state.units.find(u => u.uid === zone.casterUid);
    for (const h of zone.hexes || []) {
      const u = getUnitAt(state, h.q, h.r);
      if (u && u.team !== zone.casterTeam && !u.dead && !u.knockedOut) {
        const res = applyDamageToUnit(state, u, zone.fixedDamage || 8, { attacker: caster, damageType: 'fire', vfxEvents });
        if (zone.applyCondition) addOrRefreshCondition(u, zone.applyCondition);
        if (state) state.logs.push(`💥 Powder Keg! ${u.name} took ${res.dealt} damage and is Burning!`);
        if (vfxEvents) vfxEvents.push({ type: 'hit', q: u.q, r: u.r, text: `-${res.dealt} KEG!`, color: '#f97316' });
      }
    }
  }

  // STRICT RULE: at most 1 Concentration Skill/Lore (🧠) active per character at a time!
  // v3 review: Ritualist tree rule 'maintain_2_hexes' (Hex Lord) lets the
  // caster hold TWO hex concentrations at once. Without it, starting a new
  // concentration ends the old one (max 1). With it, a second 'hexed'
  // concentration merges into the same record (targetUids capped at 2: a
  // third hex drops the oldest target's hex). Non-hex concentrations still
  // break the old one, and breaking concentration clears every held hex.
  function startConcentration(state, caster, spellName, data) {
    if (caster.concentration) {
      // ALT: at most 1 concentration at a time (no tree rule to hold two).
      const prevName = prev.spellName;
      breakConcentration(state, caster, false);
      if (state) {
        state.logs.push(`🧠 ${caster.name} ended "${prevName}" (max 1 Concentration at a time) to keep "${spellName}"!`);
      }
    }
    caster.concentration = {
      spellName,
      targetUids: data.targetUids || [],
      condId: data.condId || null,
      zoneId: data.zoneId || null
    };
    addOrRefreshCondition(caster, { id: 'concentrating', duration: 99, spellName });
  }

  function breakConcentration(state, caster, logBreak = false) {
    if (!caster.concentration) return;
    const conc = caster.concentration;
    if (conc.condId && conc.targetUids?.length) {
      for (const uid of conc.targetUids) {
        const t = state.units.find(u => u.uid === uid);
        if (t) t.conditions = t.conditions.filter(c => c.id !== conc.condId);
      }
    }
    if (conc.zoneId && state.concentrationZones) {
      state.concentrationZones = state.concentrationZones.filter(z => z.id !== conc.zoneId);
    }
    caster.conditions = caster.conditions.filter(c => c.id !== 'concentrating');
    if (logBreak && state) {
      state.logs.push(`🧠💔 ${caster.name} lost Concentration on "${conc.spellName}"!`);
    }
    caster.concentration = null;
  }


  function hasAlchemicalCondition(state, target) {
    if (!target) return false;
    const debuffIds = ['hamstrung', 'prone', 'bleeding', 'poisoned', 'ensnared', 'paralyzed', 'sundered', 'hex_curse', 'blinded'];
    if (target.conditions?.some(c => debuffIds.includes(c.id))) return true;
    const tile = state?.board?.tiles?.get(Hex.hexKey(target.q, target.r));
    return !!(tile && (tile.surface === 'fire' || tile.surface === 'ice'));
  }

  // v3 Warlord Warband Tactician aura: allies within 3 hexes of a Warlord
  // gain +1 Attack and +1 Damage (tree rules expand the radius to 5 / 6).
  // Warlord Warband Tactician aura, now read from the generic aura_stat_bonus
  // effect (damageBonus). Kept as wrappers for callers.
  // v3 review: attacker-aware — a Stalker with the Eagle-Eye passive
  // ('ignore_cover') ignores the defender's brush-cover AC. Callers that
  // resolve an attack should pass the attacker; display/AI callers may omit
  // it (cover then applies as before).

  function getEffectiveSpeed(unit) {
    if (getCondition(unit, 'paralyzed')) return 0;
    if (unit._siegeMode) return 0; // ALT redesign: Siege Mode — cannot move
    let spd = unit.baseSpeed;
    if (getCondition(unit, 'hasted')) spd += 2;
    if (getCondition(unit, 'raging')) spd += 1;
    if (getCondition(unit, 'hamstrung')) spd -= 1;
    const adrenal = getCondition(unit, 'adrenal');
    if (adrenal) spd += adrenal.moveBonus || 2;
    const swift = getCondition(unit, 'swiftness');
    if (swift) spd += swift.moveBonus || 2;
    // v3.5 Ascended: Temporal Echo (Oracle) — +moveBonus movement.
    const temporalEcho = getCondition(unit, 'temporal_echo');
    if (temporalEcho) spd += temporalEcho.moveBonus || 3;
    // v3.5 Ascended: Wings of Dawn (Dawnwing) — +moveBonus movement.
    const dawnWings = getCondition(unit, 'dawn_wings');
    if (dawnWings) spd += dawnWings.moveBonus || 3;
    if (getCondition(unit, 'ensnared')) return 0; // ALT redesign: Ensnared cannot move
    return Math.max(1, spd);
  }

  function getAbilityRange(unit, ability) {
    let r;
    if (ability.range !== undefined && ability.range !== null) r = ability.range;
    else r = unit.weaponRange || 1;
    // ALT redesign: Siege Mode — attacks gain +1 range while sieged.
    if (unit._siegeMode && (ability.fixedDamage !== undefined || ability.isBasicAttack)) r += 1;
    return r;
  }

  function getEffectiveCooldown(unit, ability) {
    const cd = ability?.cooldown || 0;
    return cd <= 0 ? 0 : Math.max(1, cd);
  }





  // ALT ability spec: every offensive ability always hits for a fixed
  // number. Returns { isOffensive, isHeal, isAutoHit: true (for attacks),
  // fixedDamage, mod (fixed passive/aura/condition modifiers), formula
  // (e.g. "8 fire"), damageType, beams }. No attack bonus, no DC, no dice.
  function getAbilityRollSummarySpec(caster, ability, optionalTarget, state) {
    if (
      ability.isHelpAction ||
      ability.isJump ||
      ability.applyBuff ||
      ability.applyAllyAreaBuff ||
      ability.effect?.type === 'summon' ||
      ability.effect?.type === 'teleport' ||
      ability.effect?.type === 'teleport_recover_arrow' ||
      ability.effect?.type === 'phalanx_fortify' ||
      ability.effect?.type === 'unbreakable_bastion' ||
      ability.effect?.type === 'hawkeye_focus' ||
      ability.effect?.type === 'rogue_shadowstep' ||
      ability.effect?.type === 'blood_shield_frenzy' ||
      ability.effect?.type === 'command_ally_strike' ||
      ability.effect?.type === 'commander_strike' ||
      ability.effect?.type === 'cunning_dash_disengage' ||
      ability.effect?.type === 'indomitable_ward' ||
      ability.effect?.type === 'hide_stealth' ||
      ability.effect?.type === 'action_surge' ||
      ability.effect?.type === 'quicken_spell' ||
      ability.effect?.type === 'rage' ||
      ability.effect?.type === 'armor_agathys' ||
      ability.effect?.type === 'agathys_pact' ||
      ability.effect?.type === 'mass_heal_and_haste' ||
      ability.effect?.type === 'party_mass_heal' ||
      ability.effect?.type === 'single_heal_and_haste' ||
      ability.effect?.type === 'heal_and_action_surge' ||
      ability.effect?.type === 'werebeast_form' ||
      ability.effect?.type === 'woodfolk_camouflage' ||
      ability.effect?.type === 'forged_overcharge' ||
      ability.effect?.type === 'overclock_core' ||
      ability.effect?.type === 'siege_mode_toggle' ||
      ability.effect?.type === 'master_brewer' ||
      ability.effect?.type === 'war_doctrine' ||
      ability.effect?.type === 'unstable_surge' ||
      ability.effect?.type === 'mass_shield' ||
      ability.effect?.type === 'blood_tithe' ||
      ability.effect?.type === 'flanking_orders' ||
      ability.effect?.type === 'war_banner' ||
      ability.effect?.type === 'call_beast' ||
      ability.effect?.type === 'revive_ally' ||
      ability.effect?.type === 'cleanse_allies' ||
      ability.effect?.type === 'second_wind' ||
      ability.effect?.type === 'teleport_and_hide' ||
      ability.effect?.type === 'leap_strike' ||
      ability.effect?.type === 'skyfall_strike' ||
      ability.effect?.type === 'summon_illusion' ||
      ability.effect?.type === 'decoy_call' ||
      ability.effect?.type === 'doom_mark' ||
      ability.effect?.type === 'sacred_bond_mark' ||
      ability.effect?.type === 'attune_well' ||
      ability.effect?.type === 'psychic_discharge' ||
      ability.effect?.type === 'shapeshift' ||
      ability.effect?.type === 'debt_transfer' ||
      ability.effect?.type === 'karmic_cleanse' ||
      ability.effect?.type === 'karmic_shield' ||
      ability.effect?.type === 'guardians_leap' ||
      ability.effect?.type === 'aegis_stand' ||
      ability.effect?.type === 'add_shield_self' ||
      ability.effect?.type === 'rally_shield' ||
      ability.effect?.type === 'vanish' ||
      (ability.createZone && !ability.fixedDamage)
    ) {
      return { isOffensive: false, isHeal: false, fixedDamage: 0, mod: 0, formula: 'Tactical', atkMod: null };
    }
    if (ability.effect?.type === 'heal' || ability.effect?.type === 'mass_heal' || ability.effect?.type === 'heal_and_ward' || ability.effect?.type === 'mass_heal_and_haste' || ability.effect?.type === 'party_mass_heal' || ability.effect?.type === 'single_heal_and_haste' || ability.effect?.type === 'heal_and_action_surge') {
      const eff = ability.effect;
      const healFlat = eff.healFlat !== undefined ? eff.healFlat : (eff.healDice ? fixedDiceAvg(eff.healDice) : 0);
      return { isOffensive: false, isHeal: true, fixedDamage: 0, healFlat, mod: 0, formula: `${healFlat} HP`, atkMod: null };
    }
    const passiveFlat = optionalTarget ? computePassiveFlat(state, caster, ability, optionalTarget) : computePassiveFlat(state, caster, ability, null);
    const passiveFixed = optionalTarget ? computePassiveBonus(state, caster, ability, optionalTarget).fixed : 0;
    const overloadFixed = getCondition(caster, 'arcane_overload') ? 5 : 0;
    const hawkeyeFixed = getCondition(caster, 'hawkeye') && (ability.range || 0) > 1 ? 5 : 0;
    const blessedFixed = getCondition(caster, 'blessed') ? 2 : 0;
    const hexFixed = optionalTarget && getCondition(optionalTarget, 'hex_curse') ? 4 : 0;
    const markFixed = optionalTarget && getCondition(optionalTarget, 'hunters_mark') ? 4 : 0;
    let baseFixed = ability.fixedDamage !== undefined ? ability.fixedDamage : (caster.fixedDamage || 0);
    // ALT redesign: while Overheated, an ability with an overheatedVariant
    // uses the variant damage (Executioner Blow: 10 instead of 12).
    if (getCondition(caster, 'overheated') && ability.overheatedVariant?.fixedDamage !== undefined) {
      baseFixed = ability.overheatedVariant.fixedDamage;
    }
    // ALT redesign: while Overheated, overheatedBonus.bonusDamage applies
    // (Core Vent: +4 damage while Overheated).
    const overheatedBonusFixed = getCondition(caster, 'overheated') && ability.overheatedBonus?.bonusDamage
      ? ability.overheatedBonus.bonusDamage : 0;
    let mod = passiveFlat + passiveFixed + overloadFixed + hawkeyeFixed + blessedFixed + hexFixed + markFixed + overheatedBonusFixed - weakenedPenalty(caster);
    // v3.5 Ascended: Soaring Strike — +value if the caster moved >= hexes
    // this turn.
    if (ability.bonusDamageIfMoved && (caster.walkedThisTurn || 0) >= (ability.bonusDamageIfMoved.hexes || 3)) {
      mod += ability.bonusDamageIfMoved.value || 0;
    }
    const total = Math.max(0, baseFixed + mod);
    const beams = ability.multiShot || 1;
    return {
      isOffensive: true,
      isAutoHit: true,
      isRanged: (ability.range || 0) > 1,
      beams,
      fixedDamage: baseFixed,
      passiveFixed,
      mod,
      total,
      damageType: ability.damageType || caster.damageType || 'piercing',
      formula: formatFixedDamage(total, 0), // ALT redesign: only the damage number is shown (no damage-type text)
      atkMod: null
    };
  }



  function applyDamageToUnit(state, target, rawAmount, options = {}) {
    if (target.dead) return { dealt: 0 };
    // NaN guard (bug fix 2026-12-05): a non-finite damage amount must never
    // poison hp — treat it as the minimum hit (1). A unit whose hp was
    // already poisoned (NaN) by the pre-fix bug is treated as already at 0
    // so the knockout/death check below can fire.
    let amount = Number.isFinite(rawAmount) ? Math.max(1, Math.round(rawAmount)) : 1;
    if (!Number.isFinite(target.hp)) target.hp = 0;
    const vfxEvents = options.vfxEvents || null;

    // ALT redesign: elemental damage resistance is GONE (heroes, enemies,
    // Alchemical Adaptation, Adaptive Hide) — no damage type is halved.
    const isMagicalDmg = ['fire', 'radiant', 'lightning', 'cold', 'shadow', 'arcane', 'psychic', 'poison', 'bleeding', 'acid'].includes(options.damageType);
    if (!isMagicalDmg && getCondition(target, 'raging')) {
      amount = Math.max(1, Math.floor(amount * 0.5));
    }
    // ALT: Sundered / Illuminated / Exposed — the target takes +2 damage
    // from every attack while the condition lasts (data assumption).
    if (getCondition(target, 'sundered') || getCondition(target, 'illuminated') || getCondition(target, 'exposed')) {
      amount += 2;
    }
    // ALT redesign: Corroded — +2 damage from physical attacks.
    if (getCondition(target, 'corroded') && ['piercing', 'bludgeoning', 'slashing'].includes(options.damageType)) {
      amount += 2;
    }
    // ALT redesign: Demolished — +1 damage taken per stack (max 3).
    const demolishedCond = getCondition(target, 'demolished');
    if (demolishedCond) amount += demolishedCond.stacks || 1;
    // ALT redesign: Overloaded — +1 damage taken from lightning per stack.
    const overloadedCond = getCondition(target, 'overloaded');
    if (overloadedCond && options.damageType === 'lightning') amount += overloadedCond.stacks || 1;
    // ALT redesign: Smoke Screen — ranged attacks through smoke deal -2.
    if (options.attacker && state?.concentrationZones && options.attacker !== target) {
      const dist = Hex.hexDistance(options.attacker, target);
      if (dist > 1) {
        const line = Hex.hexLine(options.attacker, target);
        const throughSmoke = state.concentrationZones.some(z => z.type === 'smoke_screen' && line.some(h => z.hexKeys.has(Hex.hexKey(h.q, h.r))));
        if (throughSmoke) amount = Math.max(0, amount - 2);
      }
    }
    if (target.damageReduction > 0) {
      amount = Math.max(0, amount - target.damageReduction);
    }
    // ALT redesign: Bulwark Stance — DR 2 while active.
    const bulwarkCond = getCondition(target, 'bulwark_stance');
    if (bulwarkCond) amount = Math.max(0, amount - (bulwarkCond.potency || 2));
    // v3.5 Impure: Beast Hide — DR 1 while active (Beastmaster's Beast).
    if (getCondition(target, 'beast_hide')) amount = Math.max(0, amount - 1);
    // v3 generic damage_reduction passive (Warrior Veteran Conditioning:
    // DR 1 vs physical melee/ranged damage).
    for (const eff of passiveEffectsOfType(target, 'damage_reduction')) {
      const kinds = eff.damageKinds || [];
      const isPhysical = !options.damageType || ['piercing', 'bludgeoning', 'slashing'].includes(options.damageType);
      const adj = options.attacker ? Hex.hexDistance(target, options.attacker) <= 1 : false;
      const kindOk = !isPhysical ? false : (!kinds.length || (kinds.includes('melee') && adj) || (kinds.includes('ranged') && !adj));
      if (kindOk) amount = Math.max(0, amount - (eff.value || 0));
    }

    // Defensive Reactions on Taking Damage (Dodge ↺ -50% / Parry ↺ -1d8-CON)!
    // v3.5 Impure: Grave Mist negates even a 1-damage hit — the `amount > 1`
    // guard would otherwise skip the whole block (and the approved reaction
    // would never fire), so a usable negate reaction opens the guard too.
    const hasNegateReact = (target.reactions || []).some(r => r.trigger === 'on_damaged' && r.effect?.type === 'negate_attack' && isReactionUsableNow(target, r, state));
    // v3.5 Ascended: a counter-type on_damaged reaction (fixed damage, or
    // Mirror Swap) is NOT spent by the defensive block below — but the
    // findReactionToFire lookup already consumed its approval, so hand it
    // to the retaliation block instead of losing it (no hero had a
    // fixed-damage on_damaged reaction before Radiant Counter / Mirror
    // Swap, so this never bit until now).
    let pendingCounterReact = null;
    if ((amount > 1 || hasNegateReact) && !options.isReactionDmg && options.attacker) {
      const defReact = findReactionToFire(target, 'on_damaged', state, { expectedDamage: amount, attacker: options.attacker });
      // ALT redesign: ally-protection reactions (Interceptor Drone) — an
      // ally within range can halve damage dealt to a teammate. Skipped
      // when the defender is negating the attack (nothing left to halve).
      if ((!defReact || (!defReact.halveDamage && defReact.effect?.type !== 'negate_attack')) && state?.units) {
        const protector = state.units.find(u => u.team === target.team && u.uid !== target.uid && !u.knockedOut && !u.dead &&
          (u.reactions || []).some(r => r.trigger === 'on_ally_damaged' && r.halveDamage && (!r.protectPetOnly || (target.isSummon && target.ownerUid === u.uid)) && Hex.hexDistance(u, target) <= (r.protectRange || 3) && isReactionUsableNow(u, r, state)));
        if (protector) {
          const pr = protector.reactions.find(r => r.trigger === 'on_ally_damaged' && r.halveDamage && (!r.protectPetOnly || (target.isSummon && target.ownerUid === protector.uid)) && Hex.hexDistance(protector, target) <= (r.protectRange || 3) && isReactionUsableNow(protector, r, state));
          const fired = findReactionToFire(protector, 'on_ally_damaged', state, { expectedDamage: amount, attacker: options.attacker, ally: target });
          if (fired === pr) {
            spendReactionCost(protector, pr);
            amount = Math.max(1, Math.floor(amount * 0.5));
            if (state) state.logs.push(`🟣 ${pr.name}! ${protector.name} intercepted the blow on ${target.name} and halved the damage (${amount})!`);
            if (vfxEvents) vfxEvents.push({ type: 'heal', q: target.q, r: target.r, text: '↺ INTERCEPTED -50%!', color: '#38bdf8' });
          }
        }
      }
      if (defReact && (defReact.halveDamage || defReact.reduceDamageFormula)) {
        spendReactionCost(target, defReact);
        if (defReact.halveDamage) {
          amount = Math.max(1, Math.floor(amount * 0.5));
          if (state) state.logs.push(`🟣 ${defReact.name}! ${target.name} used its Reaction (↺) and halved the damage (${amount})!`);
          if (vfxEvents) vfxEvents.push({ type: 'heal', q: target.q, r: target.r, text: '↺ DODGE -50%!', color: '#c084fc' });
        } else if (defReact.reduceDamageFormula === '1d8_con') {
          const red = 5; // ALT fixed: 1d8 avg (5), no CON stat exists
          amount = Math.max(0, amount - red);
          if (state) state.logs.push(`🟣 ${defReact.name}! ${target.name} parried -${red} damage with its Reaction (↺)!`);
          if (vfxEvents) vfxEvents.push({ type: 'heal', q: target.q, r: target.r, text: `↺ APAROU -${red}!`, color: '#c084fc' });
        }
      }
      // v3.5 Impure: Grave Mist (Ghoulkin Stalker) — negate the attack
      // entirely (0 damage) and gain +1 damage on attacks until the end of
      // his next turn (tiered: +2 at tier 1, +3 at tier 2, via the
      // 'negateBonus' upgrade field — effect.damageBonus is already
      // tier-adjusted by applyAbilityTier). Heroes never auto-fire: the
      // reaction only reaches here after the player approved it
      // (findReactionToFire + _reactionApprovedId).
      if (defReact && defReact.effect?.type === 'negate_attack') {
        spendReactionCost(target, defReact);
        amount = 0;
        const negBonus = defReact.effect.damageBonus || 1;
        grantGraveMight(state, target, negBonus);
        if (state) state.logs.push(`🌫️ ${defReact.name}! ${target.name} dissolved into grave mist — the attack was negated entirely (0 damage) and he gains +${negBonus} damage until the end of his next turn!`);
        if (vfxEvents) vfxEvents.push({ type: 'heal', q: target.q, r: target.r, text: '🌫️ GRAVE MIST!', color: '#a78bfa' });
      }
      // v3.5 Ascended: a counter-type reaction (fixed damage / Mirror
      // Swap) is not spent above — keep it for the retaliation block.
      if (defReact && !defReact.halveDamage && !defReact.reduceDamageFormula && defReact.effect?.type !== 'negate_attack') {
        pendingCounterReact = defReact;
      }
      // v3.5 Impure: Blood Shield — when an ally within protectRange is
      // attacked, the Fleshweaver spends HP to grant that ally Temp Shield
      // BEFORE the damage lands (so the shield absorbs it). It never
      // damages the attacker. The 1-HP floor is enforced in
      // isReactionUsableNow (not offered when hp <= hpCost).
      if (state?.units) {
        const bsProtector = state.units.find(u => u.team === target.team && u.uid !== target.uid && !u.knockedOut && !u.dead &&
          (u.reactions || []).some(r => r.trigger === 'on_ally_damaged' && getBloodShieldEffect(r) && Hex.hexDistance(u, target) <= (r.protectRange || 3) && isReactionUsableNow(u, r, state)));
        if (bsProtector) {
          const br = bsProtector.reactions.find(r => r.trigger === 'on_ally_damaged' && getBloodShieldEffect(r) && Hex.hexDistance(bsProtector, target) <= (r.protectRange || 3) && isReactionUsableNow(bsProtector, r, state));
          const fired = findSpecificReactionToFire(bsProtector, br.id, state, { expectedDamage: amount, attacker: options.attacker, ally: target });
          if (fired) {
            const bsEff = getBloodShieldEffect(br);
            const hpCost = bsEff.hpCost || 0;
            const shieldFlat = bsEff.shieldFlat || 0;
            spendReactionCost(bsProtector, br);
            if (hpCost > 0) bsProtector.hp = Math.max(1, bsProtector.hp - hpCost);
            target.shield = (target.shield || 0) + shieldFlat;
            // v3.5 Ascended: Fate's Ward shares this machinery with hpCost
            // 0 — no blood is spent, so the log/vfx use the reaction name
            // instead of the Blood Shield wording (identical output for
            // Blood Shield itself).
            if (state) {
              if (hpCost > 0) state.logs.push(`🩸 ${br.name}! ${bsProtector.name} spent ${hpCost} HP to grant ${target.name} +${shieldFlat} Temp Shield!`);
              else state.logs.push(`✨ ${br.name}! ${bsProtector.name} granted ${target.name} +${shieldFlat} Temp Shield!`);
            }
            if (vfxEvents) vfxEvents.push({ type: 'heal', q: target.q, r: target.r, text: hpCost > 0 ? `↺ BLOOD SHIELD +${shieldFlat}🛡️!` : `↺ ${br.name.toUpperCase()} +${shieldFlat}🛡️!`, color: '#ef4444' });
          }
        }
      }
      // v3.5 Ascended: Mental Aegis (Paragon) — when an ally within
      // protectRange is attacked, reduce the damage by reduceDamage
      // (flat, before the shield absorbs it). Modeled on the Blood Shield
      // block above; a 1-damage hit never opens this window (same
      // convention as Blood Shield — see the amount > 1 guard).
      if (state?.units) {
        const maProtector = state.units.find(u => u.team === target.team && u.uid !== target.uid && !u.knockedOut && !u.dead &&
          (u.reactions || []).some(r => r.trigger === 'on_ally_damaged' && r.reduceDamage !== undefined && Hex.hexDistance(u, target) <= (r.protectRange || 3) && isReactionUsableNow(u, r, state)));
        if (maProtector) {
          const mr = maProtector.reactions.find(r => r.trigger === 'on_ally_damaged' && r.reduceDamage !== undefined && Hex.hexDistance(maProtector, target) <= (r.protectRange || 3) && isReactionUsableNow(maProtector, r, state));
          const fired = findSpecificReactionToFire(maProtector, mr.id, state, { expectedDamage: amount, attacker: options.attacker, ally: target });
          if (fired) {
            spendReactionCost(maProtector, mr);
            const red = mr.reduceDamage || 0;
            amount = Math.max(0, amount - red);
            if (state) state.logs.push(`🧠 ${mr.name}! ${maProtector.name} caught the blow on ${target.name} and reduced the damage by ${red} (${amount} left)!`);
            if (vfxEvents) vfxEvents.push({ type: 'heal', q: target.q, r: target.r, text: `↺ MENTAL AEGIS -${red}!`, color: '#60a5fa' });
          }
        }
      }
      // v3.5 Ascended: Falling Star (Starcaller reaction) — when an enemy
      // within 5 hexes of her damages an ally, place a Star on the
      // attacker. Same prompt/fire convention as Mental Aegis above
      // (findSpecificReactionToFire — heroes must approve/arm it first).
      if (state?.units && options.attacker && options.attacker.team !== target.team) {
        const fsProtector = state.units.find(u => u.team === target.team && u.uid !== target.uid && !u.knockedOut && !u.dead &&
          (u.reactions || []).some(r => r.effect?.type === 'falling_star' && r.trigger === 'on_ally_damaged' && Hex.hexDistance(u, options.attacker) <= (r.protectRange || 5) && isReactionUsableNow(u, r, state)));
        if (fsProtector) {
          const fr = fsProtector.reactions.find(r => r.effect?.type === 'falling_star');
          const fired = findSpecificReactionToFire(fsProtector, fr.id, state, { expectedDamage: amount, attacker: options.attacker, ally: target });
          if (fired) {
            spendReactionCost(fsProtector, fr);
            placeStar(state, fsProtector, options.attacker, vfxEvents);
            if (state) state.logs.push(`⭐ ${fr.name}! ${fsProtector.name} charts a Star onto ${options.attacker.name} for striking ${target.name}!`);
          }
        }
      }
    }

    if (amount <= 0) return { dealt: 0 };

    const hadAgathys = target.shield > 0 && !!getCondition(target, 'agathys');
    let remaining = amount;
    // v3.5 Ascended: Transcendent Focus (Karmic Archer passive) — her
    // attacks ignore Temp Shield entirely (the shield is not even touched).
    const ignoreShield = options.attacker && passiveEffectsOfType(options.attacker, 'ignore_shield').length > 0;
    if (target.shield > 0 && !ignoreShield) {
      const absorbed = Math.min(target.shield, remaining);
      target.shield -= absorbed;
      remaining -= absorbed;
      // v3.5 Ascended: Aegis Charge (Paragon Mental Shield) — damage his
      // shield absorbs is stored (cap 12, resets each arena — the field
      // is a runtime unit field, never persisted).
      if (absorbed > 0 && hasMechanic(target, 'mental_shield')) {
        target._aegisCharge = Math.min(12, (target._aegisCharge || 0) + absorbed);
      }
      if (target.shield <= 0) {
        target.conditions = target.conditions.filter(c => c.id !== 'agathys');
      }
    }

    // Orckin Racial Passive (1×/Arena automatically survives with 6 + Level HP!) + Relentless Vigor Reaction ↺
    if (target.hp - remaining <= 0 && !target.knockedOut) {
      // v3 mechanic "revive_once": survive a lethal hit at 1 HP, once per arena.
      if (dispatchMechanic(state, 'revive_once', { unit: target, vfxEvents })) {
        return { dealt: amount };
      }
      // v3 real data: "on_drop_to_zero" mechanics (human Second Wind, undead
      // Deathless Hunger) + tree refuse-death rules.
      // The killing damage type is passed so Deathless Hunger can check its
      // radiant/fire exception (preventedByDamageTypes).
      if (dispatchMechanic(state, 'on_drop_to_zero', { unit: target, damageType: options.damageType, vfxEvents })) {
        return { dealt: amount };
      }
      // v3.5 Ascended: Written in Stars (Starcaller passive) — the first
      // time each arena she would be knocked out, she survives at 1 HP
      // and all Stars detonate.
      if (hasMechanic(target, 'constellation') && !target.mechanicUsedOnce?.written_in_stars) {
        target.mechanicUsedOnce = target.mechanicUsedOnce || {};
        target.mechanicUsedOnce.written_in_stars = true;
        target.hp = 1;
        if (state) state.logs.push(`⭐ Written in Stars! ${target.name} refuses to fall at 1 HP — and her Stars detonate!`);
        if (vfxEvents) vfxEvents.push({ type: 'heal', q: target.q, r: target.r, text: 'WRITTEN IN STARS!', color: '#fbbf24' });
        detonateAllStars(state, target, vfxEvents);
        return { dealt: amount };
      }
      if (target.undyingOnce && !target.undyingUsed) {
        target.undyingUsed = true;
        target.hp = Math.min(target.maxHp, 6 + (target.level || 1));
        if (state) state.logs.push(`🔥🪨 Relentless Blood! ${target.name} refused to fall and stays standing with ${target.hp} HP!`);
        if (vfxEvents) vfxEvents.push({ type: 'heal', q: target.q, r: target.r, text: 'RELENTLESS BLOOD!', color: '#fde047' });
        return { dealt: amount };
      }
      const lethalReact = findReactionToFire(target, 'on_lethal', state, { expectedDamage: amount, attacker: options.attacker });
      if (lethalReact) {
        spendReactionCost(target, lethalReact);
        target.hp = Math.min(target.maxHp, 6);
        if (state) state.logs.push(`🟣🪨 ${lethalReact.name}! ${target.name} used their Reaction (↺) to refuse death and stays at ${target.hp} HP!`);
        if (vfxEvents) vfxEvents.push({ type: 'heal', q: target.q, r: target.r, text: '↺ RELENTLESS VIGOR!', color: '#fde047' });
        return { dealt: amount };
      }
    }


    target.hp = Math.max(0, target.hp - remaining);
    if (!Number.isFinite(target.hp)) target.hp = 0; // NaN guard: hp must stay finite

    // v3.5 Ascended: damage-landed hooks (remaining > 0 = the hit actually
    // reached HP; a hit fully absorbed by shield/DR counts as no damage,
    // the same convention as the thorns dispatch below).
    if (remaining > 0 && options.attacker && !options.attacker.knockedOut && !options.attacker.dead) {
      // Sacred Bond (Paladin) — whenever he deals damage to an enemy, his
      // marked ally heals 2 HP (any distance). Fires per damage instance,
      // including reaction damage; a downed marked ally revives via the
      // heal, like any other engine heal.
      if (options.attacker.team !== target.team && hasMechanic(options.attacker, 'sacred_bond')) {
        const bondUid = options.attacker._sacredBondUid;
        const bonded = bondUid && state?.units ? state.units.find(u => u.uid === bondUid && !u.dead && u.team === options.attacker.team) : null;
        if (bonded) {
          const bHg = healUnit(state, bonded, 2, options.attacker);
          if (bHg > 0 && state) state.logs.push(`⚔️ Sacred Bond! ${bonded.name} heals +${bHg} HP from ${options.attacker.name}'s blow!`);
        }
      }
      // Impending Doom feeding (Oracle) — damaging the marked enemy raises
      // the count by 1 (+doomFeedExtra for Doomcall, threaded through the
      // attack loop's options). DoT ticks never feed (no attacker).
      if (!options.isDot && options.attacker.team !== target.team && hasMechanic(options.attacker, 'impending_doom') && getCondition(target, 'impending_doom')) {
        feedDoom(state, options.attacker, target, 1 + (options.doomFeedExtra || 0));
      }
      // v3.5 Ascended: Constellation (Starcaller) — damaging an enemy
      // places a Star on it (Stars stack up to 3 on one enemy, max 3
      // total on the board); the 3rd Star detonates them all. Same
      // convention as Doom feeding: only HP damage counts (remaining > 0),
      // DoT and detonation damage never place Stars (no recursion).
      // Exception: an ability whose effect CONSUMES a Star (Meteor's
      // detonate_target_star) does not place one from its own hit — otherwise
      // Meteor could never net-consume a Star, and at 2 stacks its own hit
      // would trigger the full detonation instead of a single Star.
      if (!options.isDot && !options.isStarDetonation && options.attacker.team !== target.team && hasMechanic(options.attacker, 'constellation') && !target.dead && !target.knockedOut && options.ability?.effect?.type !== 'detonate_target_star') {
        placeStar(state, options.attacker, target, vfxEvents);
      }
      // v3.5 Ascended: Karmic Debt (Karmic Archer) — whenever an ENEMY
      // deals damage that actually lands on HP, it gains 1 Karmic Debt
      // (max 3, lasts until the end of the arena). Karmic Reflection:
      // an enemy within 4 hexes of her that damages an ALLY gains 1
      // extra Debt (2 total). Karmic Shield: the next enemy that damages
      // a shield-marked ally gains 2 Debt and the mark is consumed.
      // Same convention as Doom feeding above: only HP damage counts
      // (remaining > 0); DoT, detonation and reaction damage never grant
      // Debt.
      if (!options.isDot && !options.isReactionDmg && options.attacker.team === 'enemies' && !target.dead && !target.knockedOut) {
        const archer = state?.units?.find(u => u.team === 'heroes' && !u.dead && !u.knockedOut && hasMechanic(u, 'karmic_debt'));
        if (archer) {
          let n = 1;
          if (target.team === 'heroes' && target.uid !== archer.uid && Hex.hexDistance(archer, options.attacker) <= 4) n = 2;
          gainKarmicDebt(state, options.attacker, n, vfxEvents);
        }
        if (getCondition(target, 'karmic_shield')) {
          target.conditions = (target.conditions || []).filter(c => c.id !== 'karmic_shield');
          gainKarmicDebt(state, options.attacker, 2, vfxEvents);
          if (state) state.logs.push(`⚖️ Karmic Shield! ${options.attacker.name} struck a shielded ally and gains 2 Karmic Debt!`);
        }
      }
      // Phantasmal Killer — whenever the bearer deals damage to someone,
      // the bearer takes 4 damage (no attack = no damage). The recoil is
      // reaction damage with no attacker, so it never re-triggers itself
      // (and never triggers thorns or reactions).
      if (getCondition(options.attacker, 'phantasmal_killer') && !options.isPhantasmalRecoil) {
        const pRes = applyDamageToUnit(state, options.attacker, 4, { damageType: 'psychic', isReactionDmg: true, isPhantasmalRecoil: true, vfxEvents });
        if (state) state.logs.push(`👻 Phantasmal Killer! ${options.attacker.name} takes ${pRes.dealt} damage for striking while haunted!`);
        if (vfxEvents) vfxEvents.push({ type: 'hit', q: options.attacker.q, r: options.attacker.r, text: `-${pRes.dealt} PHANTASMAL!`, color: '#f472b6' });
      }
    }

    // --- hooks on taking damage (only when damage actually landed) ---
    if (remaining > 0 && !target.knockedOut) {
      // ALT redesign: Asleep — wakes up if damaged (but NOT by its own
      // turn-start DoT ticks: a Sleeping Gas target is always Poisoned
      // first, and the poison tick must not wake it before it skips a turn).
      if (getCondition(target, 'asleep') && !options.isDot) {
        target.conditions = target.conditions.filter(c => c.id !== 'asleep');
        if (state) state.logs.push(`😴 ${target.name} woke up!`);
      }
      dispatchMechanic(state, 'on_damaged', { unit: target, damageType: options.damageType, vfxEvents });
    }

    // Retaliação de Manto de Cinzas & Espinhos
    if (hadAgathys && options.attacker && !options.isReactionDmg && Hex.hexDistance(target, options.attacker) <= 1) {
      const thornDmg = 7; // ALT fixed: 2d6 avg
      const cRes = applyDamageToUnit(state, options.attacker, thornDmg, { damageType: 'shadow', isReactionDmg: true, vfxEvents });
      if (state) state.logs.push(`🌑 Ashen Mantle & Thorns! ${options.attacker.name} took -${cRes.dealt} HP striking ${target.name}!`);
      if (vfxEvents) vfxEvents.push({ type: 'hit', q: options.attacker.q, r: options.attacker.r, text: `-${cRes.dealt} ESPINHOS!`, color: '#c084fc' });
    }

    // v3.5 enemy expansion (2026-12-06): Thorns passive — data-driven
    // ({type: 'thorns', value: N} on the unit's passives). A melee attacker
    // that damages the unit takes N damage back. Melee only (adjacent),
    // only when damage actually landed on HP (remaining > 0 — a hit fully
    // absorbed by shield/DR does not trigger it), and reaction damage never
    // triggers it (no thorns chains). Unlike the Ashen Mantle block above,
    // this needs no condition — the passive IS the thorns. Only fires while
    // the target is still alive: a killing blow does not get answered (the
    // thorns die with the beast).
    if (remaining > 0 && target.hp > 0 && options.attacker && !options.isReactionDmg && Hex.hexDistance(target, options.attacker) <= 1) {
      for (const eff of passiveEffectsOfType(target, 'thorns')) {
        // v3.5 Impure: thorns scale +scalePer3Levels every 3 levels
        // (Anomaly: 3 + 3 per 3 levels), and Spiked Growth adds +3.
        let thornDmg = eff.value || 0;
        if (eff.scalePer3Levels) thornDmg += eff.scalePer3Levels * Math.floor(((target.level || 1) - 1) / 3);
        if (getCondition(target, 'spiked_growth')) thornDmg += 3;
        if (thornDmg <= 0) continue;
        const cRes = applyDamageToUnit(state, options.attacker, thornDmg, { damageType: 'piercing', isReactionDmg: true, vfxEvents });
        if (state) state.logs.push(`🌵 Thorns! ${options.attacker.name} took -${cRes.dealt} HP striking ${target.name}!`);
        if (vfxEvents) vfxEvents.push({ type: 'hit', q: options.attacker.q, r: options.attacker.r, text: `-${cRes.dealt} THORNS!`, color: '#84cc16' });
      }
    }

    // v3.5 Ascended: Daredevil (Challenger passive) — when a TAUNTED enemy
    // damages him, gain 2 Temp Shield (the dare pays him back). Only when
    // damage actually landed on HP (remaining > 0), only while he is still
    // alive, and only if the attacker was taunted BY HIM (taunterUid matches
    // — the Guardian's taunts do not feed the Challenger's shield). Reaction
    // damage never triggers it. Additive shield (stacks with Shield Wall).
    if (remaining > 0 && target.hp > 0 && options.attacker && !options.isReactionDmg) {
      const atkTaunt = getCondition(options.attacker, 'taunted');
      if (atkTaunt && atkTaunt.taunterUid === target.uid) {
        for (const eff of passiveEffectsOfType(target, 'daredevil')) {
          const shVal = eff.value || 2;
          target.shield = (target.shield || 0) + shVal;
          if (state) state.logs.push(`😤 Daredevil! ${target.name} gained +${shVal} Temp Shield from ${options.attacker.name}'s taunted blow!`);
          if (vfxEvents) vfxEvents.push({ type: 'heal', q: target.q, r: target.r, text: `+${shVal}🛡️ DAREDEVIL!`, color: '#facc15' });
        }
      }
    }

    // v3.5 Ascended: Thorn Armor (Briar Warden) — while the condition is
    // active, melee attackers take 3 damage back. Same shape as Thorns
    // above (melee only, only when damage actually landed on HP, reaction
    // damage never triggers it, only while the target is still alive),
    // but condition-driven: the Warden carries no thorns passive.
    if (remaining > 0 && target.hp > 0 && options.attacker && !options.isReactionDmg && Hex.hexDistance(target, options.attacker) <= 1 && getCondition(target, 'thorn_armor')) {
      const cRes = applyDamageToUnit(state, options.attacker, 3, { damageType: 'piercing', isReactionDmg: true, vfxEvents });
      if (state) state.logs.push(`🌵 Thorn Armor! ${options.attacker.name} took -${cRes.dealt} HP striking ${target.name}!`);
      if (vfxEvents) vfxEvents.push({ type: 'hit', q: options.attacker.q, r: options.attacker.r, text: `-${cRes.dealt} THORN ARMOR!`, color: '#16a34a' });
    }

    // ALT concentration: taking any damage breaks Concentration (no save).
    if (target.hp > 0 && target.concentration && remaining > 0) {
      breakConcentration(state, target, true);
      if (vfxEvents) vfxEvents.push({ type: 'miss', q: target.q, r: target.r, text: '💔 CONCENTRATION!', color: '#f87171' });
    }

    // Offensive Reactions on Taking Damage (Hex Gaze ↺, Pain Retaliation ↺)!
    if (target.hp > 0 && options.attacker && !options.isReactionDmg && !options.attacker.knockedOut && !options.attacker.dead) {
      const meleeHit = Hex.hexDistance(target, options.attacker) <= 1;
      const meleeReact = meleeHit ? findReactionToFire(target, 'on_damaged_melee', state, { expectedDamage: amount, attacker: options.attacker }) : null;
      // v3.5 Ascended: fall back to a counter reaction the defensive block
      // already looked up (its approval was consumed there — see
      // pendingCounterReact above).
      const anyDmgReact = !meleeReact ? (findReactionToFire(target, 'on_damaged', state, { expectedDamage: amount, attacker: options.attacker }) || pendingCounterReact) : null;
      const retReact = meleeReact || (anyDmgReact && (anyDmgReact.damageDice || anyDmgReact.fixedDamage !== undefined || anyDmgReact.applyConditionToAttacker || anyDmgReact.effect?.type === 'mirror_swap' || anyDmgReact.effect?.type === 'wild_reflex') ? anyDmgReact : null);

      if (retReact) {
        spendReactionCost(target, retReact);
        if (retReact.counterWeaponStrike) {
          const counterBasic = target.abilities?.find(a => a.isBasicAttack);
          const cSpec = counterBasic ? getAbilityRollSummarySpec(target, counterBasic, options.attacker, state) : { total: target.fixedDamage || 5 };
          const rRes = applyDamageToUnit(state, options.attacker, cSpec.total, { attacker: target, damageType: target.damageType || 'piercing', isReactionDmg: true, vfxEvents });
          if (state) state.logs.push(`🟣💢 ${retReact.name}! ${target.name} counter-struck ${options.attacker.name} for ${rRes.dealt} damage!`);
          if (vfxEvents) vfxEvents.push({ type: 'hit', q: options.attacker.q, r: options.attacker.r, text: `↺ REVIDE -${rRes.dealt}!`, color: '#fb923c' });
        } else if (retReact.damageDice || retReact.fixedDamage !== undefined) {
          const rebDmg = retReact.fixedDamage !== undefined ? retReact.fixedDamage : fixedDiceAvg(retReact.damageDice);
          const rRes = applyDamageToUnit(state, options.attacker, rebDmg, { attacker: target, damageType: retReact.damageType || 'shadow', isReactionDmg: true, vfxEvents });
          if (state) state.logs.push(`🟣🔮 ${retReact.name}! ${target.name} retaliated against ${options.attacker.name} for ${rRes.dealt} damage!`);
          if (vfxEvents) vfxEvents.push({ type: 'hit', q: options.attacker.q, r: options.attacker.r, text: `↺ REAÇÃO -${rRes.dealt}!`, color: '#c084fc' });
          // ALT redesign: Arc Rebuke — +1 Overload stack on the attacker.
          if (retReact.overloadStacksToAttacker) {
            applyOverloadStack(state, options.attacker, retReact.overloadStacksToAttacker, target, vfxEvents);
          }
        } else if (retReact.effect?.type === 'wild_reflex') {
          // v3.5 Ascended: Wild Reflex (Wildshaper) — when damaged, she
          // shapeshifts (if able) and moves 2 hexes away from the
          // attacker without provoking OAs (off-turn movement never
          // provokes). The shapeshift heals 2 (Wild Heart). If she has
          // nowhere to retreat to, the shapeshift still happens.
          const shifted = doShapeshift(state, target, vfxEvents);
          const slipped = moveAwayFromEnemy(state, target, options.attacker, retReact.effect.moveHexes || 2, vfxEvents);
          if (state) state.logs.push(`🌿 ${retReact.name}! ${target.name} ${shifted ? 'shapeshifted and ' : ''}slipped away from ${options.attacker.name}${slipped ? '' : ' (nowhere to run)'}!`);
          if (vfxEvents) vfxEvents.push({ type: 'heal', q: target.q, r: target.r, text: '🌿 WILD REFLEX!', color: '#16a34a' });
        } else if (retReact.effect?.type === 'mirror_swap') {
          // v3.5 Ascended: Mirror Swap (Trickster) — he retreats up to 3
          // hexes (off-turn movement never provokes OAs) and his Illusion
          // takes his old hex (summoned fresh when it is not on the
          // field). If he has nowhere to retreat to, the reaction fizzles
          // after the cost was spent (mirrors Shadow Step).
          const oldHex = { q: target.q, r: target.r };
          const slipped = moveAwayFromEnemy(state, target, options.attacker, retReact.effect.moveHexes || 3, vfxEvents);
          if (slipped) {
            placeIllusionAt(state, target, oldHex, vfxEvents);
            if (state) state.logs.push(`🪞 ${retReact.name}! ${target.name} swapped with his Illusion and slipped away from ${options.attacker.name}!`);
            if (vfxEvents) vfxEvents.push({ type: 'heal', q: target.q, r: target.r, text: '🪞 MIRROR SWAP!', color: '#f472b6' });
          } else {
            if (state) state.logs.push(`🪞 ${retReact.name}! ${target.name} had nowhere to slip away to!`);
          }
        }
        // ALT redesign: condition-only retaliation (Volatile Flask — Corroded;
        // Retaliatory Plating — Bleeding on top of its damage).
        if (retReact.applyConditionToAttacker && !retReact.counterWeaponStrike) {
          const applied = addOrRefreshCondition(options.attacker, retReact.applyConditionToAttacker);
          if (applied && state) state.logs.push(`🟣🧪 ${retReact.name}! ${target.name} splashed ${options.attacker.name} — ${applied}!`);
        }
      }
      // ALT redesign: Riposte Guard — when an adjacent enemy damages an ALLY,
      // the Guardian counter-strikes for 6 and Taunts the attacker.
      // ALT (2026-12-06): scoped to the Riposte reaction only — the Guardian
      // also carries Intercept on the same trigger (resolved below), and a
      // Riposte block must never fire Intercept's damage without its move.
      // v3.5 Impure: fixed-damage on_ally_damaged reactions use the
      // protector's protectRange when the data sets it (Covering Blow /
      // Acidic Spew: the protected ally must be within protectRange of the
      // protector, instead of the protector being adjacent to the attacker);
      // without protectRange the old Riposte rule stands (protector adjacent
      // to the attacker). protectPetOnly restricts the protected ally to
      // the protector's own pet (Protective Snarl).
      if (state?.units) {
        const riposter = state.units.find(u => u.team === target.team && u.uid !== target.uid && !u.knockedOut && !u.dead &&
          (u.reactions || []).some(r => r.trigger === 'on_ally_damaged' && r.fixedDamage !== undefined && !r.interceptStrike && !getBloodShieldEffect(r) &&
            (!r.protectPetOnly || (target.isSummon && target.ownerUid === u.uid)) &&
            (r.protectRange !== undefined ? Hex.hexDistance(u, target) <= r.protectRange : Hex.hexDistance(u, options.attacker) <= 1) &&
            isReactionUsableNow(u, r, state)));
        if (riposter) {
          const rr = riposter.reactions.find(r => r.trigger === 'on_ally_damaged' && r.fixedDamage !== undefined && !r.interceptStrike && !getBloodShieldEffect(r) &&
            (!r.protectPetOnly || (target.isSummon && target.ownerUid === riposter.uid)) &&
            (r.protectRange !== undefined ? Hex.hexDistance(riposter, target) <= r.protectRange : Hex.hexDistance(riposter, options.attacker) <= 1) &&
            isReactionUsableNow(riposter, r, state));
          const fired = findSpecificReactionToFire(riposter, rr.id, state, { expectedDamage: amount, attacker: options.attacker, ally: target });
          if (fired) {
            spendReactionCost(riposter, rr);
            const rRes = applyDamageToUnit(state, options.attacker, rr.fixedDamage, { attacker: riposter, damageType: riposter.damageType || 'slashing', isReactionDmg: true, vfxEvents });
            if (rr.applyConditionToAttacker) {
              addOrRefreshCondition(options.attacker, { ...rr.applyConditionToAttacker, taunterUid: riposter.uid });
            }
            if (state) state.logs.push(`🟣⚔️ ${rr.name}! ${riposter.name} riposted against ${options.attacker.name} for ${rRes.dealt} damage${rr.applyConditionToAttacker ? ' and Taunted it' : ''}!`);
            if (vfxEvents) vfxEvents.push({ type: 'hit', q: options.attacker.q, r: options.attacker.r, text: `↺ RIPOSTE -${rRes.dealt}!`, color: '#facc15' });
          }
        }
      }
      // ALT (2026-12-06): Intercept — when an enemy damages an ALLY, the
      // Guardian may move up to 5 hexes toward the attacker and strike it
      // for 8 damage. Off-turn movement never provokes OAs (Renato's
      // ruling), so the move uses the no-OA charge path. Always prompts
      // (Use/Save) like every reaction; shares the trigger with Riposte
      // Guard, so the player is prompted for each and picks which to use.
      if (state?.units) {
        const interceptor = state.units.find(u => u.team === target.team && u.uid !== target.uid && !u.knockedOut && !u.dead &&
          (u.reactions || []).some(r => r.trigger === 'on_ally_damaged' && r.interceptStrike && isReactionUsableNow(u, r, state) && canReachAdjacentWithin(state, u, options.attacker, 5)));
        if (interceptor) {
          const ir = interceptor.reactions.find(r => r.trigger === 'on_ally_damaged' && r.interceptStrike && isReactionUsableNow(interceptor, r, state));
          const fired = findSpecificReactionToFire(interceptor, ir.id, state, { expectedDamage: amount, attacker: options.attacker, ally: target });
          if (fired) {
            spendReactionCost(interceptor, ir);
            const moveVfx = vfxEvents || [];
            const reached = moveTowardForCharge(state, interceptor, options.attacker, 5, moveVfx, { noOA: true });
            if (!interceptor.knockedOut && !interceptor.dead && reached) {
              const rRes = applyDamageToUnit(state, options.attacker, ir.fixedDamage, { attacker: interceptor, damageType: ir.damageType || 'slashing', isReactionDmg: true, vfxEvents });
              if (state) state.logs.push(`🛡️ ${ir.name}! ${interceptor.name} intercepted ${options.attacker.name} for ${rRes.dealt} damage!`);
              if (vfxEvents) vfxEvents.push({ type: 'hit', q: options.attacker.q, r: options.attacker.r, text: `↺ INTERCEPT -${rRes.dealt}!`, color: '#facc15' });
            }
          }
        }
      }
      // v3.5 Ascended: Stand Fast (Challenger reaction) — when an enemy
      // damages an ALLY within 4 hexes, the Challenger teleports adjacent
      // to the attacker (no attack — the point is positioning: he is now
      // next to the attacker and can hit it on his own turn). Always
      // prompts (Use/Save) like every reaction. Teleport is his own
      // movement (not a push/pull). The prompt gate below only offers it
      // when a free hex is adjacent to the attacker.
      if (state?.units) {
        const stander = state.units.find(u => u.team === target.team && u.uid !== target.uid && !u.knockedOut && !u.dead &&
          (u.reactions || []).some(r => r.trigger === 'on_ally_damaged' && r.teleportIntercept && Hex.hexDistance(u, target) <= (r.protectRange || 4) && isReactionUsableNow(u, r, state)));
        if (stander) {
          const sr = stander.reactions.find(r => r.trigger === 'on_ally_damaged' && r.teleportIntercept && isReactionUsableNow(stander, r, state));
          const fired = findSpecificReactionToFire(stander, sr.id, state, { expectedDamage: amount, attacker: options.attacker, ally: target });
          if (fired) {
            spendReactionCost(stander, sr);
            // Teleport to the nearest free hex adjacent to the attacker
            // (same selection as Guardian's Leap: nearest free neighbour).
            let dest = null;
            for (const n of Hex.hexNeighbors(options.attacker)) {
              const t = state.board.tiles.get(Hex.hexKey(n.q, n.r));
              if (t && !t.blocked && !getUnitAt(state, n.q, n.r, true)) {
                if (!dest || Hex.hexDistance(stander, n) < Hex.hexDistance(stander, dest)) dest = n;
              }
            }
            if (dest && !stander.knockedOut && !stander.dead) {
              stander.q = dest.q; stander.r = dest.r;
              recomputeFogOfWar(state);
              if (state) state.logs.push(`🛡️ ${sr.name}! ${stander.name} teleported beside ${options.attacker.name}!`);
              if (vfxEvents) vfxEvents.push({ type: 'hit', q: options.attacker.q, r: options.attacker.r, text: `↺ STAND FAST!`, color: '#facc15' });
            }
          }
        }
      }
      // v3.5 Ascended: Karmic Rebound — when an enemy damages an ALLY
      // within 4 hexes of the Karmic Archer, the attacker takes 2 + its
      // Karmic Debt stacks (3-5). The Debt is counted AFTER the
      // triggering attack's Debt gain, so the minimum is 3. Always
      // prompts (Use/Save) like every reaction.
      if (state?.units) {
        const rebounder = state.units.find(u => u.team === target.team && u.uid !== target.uid && !u.knockedOut && !u.dead &&
          (u.reactions || []).some(r => r.trigger === 'on_ally_damaged' && r.effect?.type === 'karmic_rebound' && Hex.hexDistance(u, target) <= (r.protectRange || 4) && isReactionUsableNow(u, r, state)));
        if (rebounder) {
          const kr = rebounder.reactions.find(r => r.trigger === 'on_ally_damaged' && r.effect?.type === 'karmic_rebound' && isReactionUsableNow(rebounder, r, state));
          const fired = findSpecificReactionToFire(rebounder, kr.id, state, { expectedDamage: amount, attacker: options.attacker, ally: target });
          if (fired) {
            spendReactionCost(rebounder, kr);
            const debt = karmicDebtStacks(options.attacker);
            const rebDmg = (kr.effect.baseDamage || 2) + debt;
            const rRes = applyDamageToUnit(state, options.attacker, rebDmg, { attacker: rebounder, damageType: 'radiant', isReactionDmg: true, vfxEvents });
            if (state) state.logs.push(`⚖️ ${kr.name}! ${rebounder.name} rebounded ${options.attacker.name} for ${rRes.dealt} damage (${kr.effect.baseDamage || 2} + ${debt} Debt)!`);
            if (vfxEvents) vfxEvents.push({ type: 'hit', q: options.attacker.q, r: options.attacker.r, text: `↺ REBOUND -${rRes.dealt}!`, color: '#fde047' });
          }
        }
      }
    }

    if (target.hp <= 0 && !target.knockedOut) {
      target.knockedOut = true;
      breakConcentration(state, target, false);

      if (target.isSummon) {
        target.dead = true;
        handleDeathFeast(state, target);
        handleRavenousFeast(state, target, vfxEvents);
        if (state) state.logs.push(`💨 ${target.name} foi dispensado!`);
      } else if (target.team === 'heroes') {
        target.conditions = [{ id: 'downed', potency: 1, duration: 99 }];
        // v3.5 Ascended: Impending Doom — the mark is cancelled if the
        // Oracle falls (the condition is removed from the marked enemy).
        if (hasMechanic(target, 'impending_doom')) clearDoomMark(state, target);
        if (state) state.logs.push(`💀 ${target.name} fell DOWNED (0 HP)! Use an ally Heal / Revive skill to bring them back!`);
      } else {
        // v3 fix: the Ritualist's Wither Hex applies 'hexed', not
        // 'hex_curse' (the curse is only the jump target) — every
        // "hexed kill" handler below (Soul Siphon / Malediction Harvest,
        // hex jump, heal_5_on_hexed_kill) must fire on a 'hexed' kill,
        // matching the descriptions and the Malediction Web no-heal check
        // (which already accepts both). Without this, Soul Siphon could
        // never fire: a 'hex_curse' is only ever applied by a hex jump
        // that itself requires a 'hex_curse' kill. NOTE (2026-12-05,
        // Renato's decision): Malediction Harvest heals ONLY on the
        // Ritualist's OWN killing blow — there is no any-kill Hex
        // Harvest heal anymore (the old block was removed).
        const hadHexOnDeath = !!getCondition(target, 'hex_curse') || !!getCondition(target, 'hexed');
        target.dead = true;
        // v3.5 Impure: Death Feast — the Ghoulkin feed on any death.
        handleDeathFeast(state, target);
        // v3.5 Impure: Ravenous Feast — the Stalker feeds on deaths near him.
        handleRavenousFeast(state, target, vfxEvents);
        // v3.5 enemy expansion (2026-12-06): the dying unit's OWN death
        // mechanics fire here (hook 'on_death' — e.g. Corpse-Bloom Horror's
        // Death Burst). The death path previously only dispatched 'on_kill'
        // for the killer and 'on_ally_death'/'formation' for allies.
        dispatchMechanic(state, 'on_death', { unit: target, vfxEvents });
        // v3 real mechanics on a kill / ally death.
        if (options.attacker) {
          dispatchMechanic(state, 'on_kill', { unit: options.attacker, vfxEvents });
          const killHeal = statModValue(options.attacker, 'killHealFlat');
          if (killHeal !== undefined) {
            const perLevel = statModValue(options.attacker, 'killHealPerLevel') || 0;
            const kh = healUnit(state, options.attacker, Math.floor(killHeal + (options.attacker.level || 1) * perLevel));
            if (kh > 0 && state) state.logs.push(`🍖 Adaptive Feast! ${options.attacker.name} recovered +${kh} HP from the kill!`);
          }
          // v3.5 Impure: Undying Hunger (Ghoulkin Stalker passive
          // {type:'shield_on_kill'}) — the killer gains Temp Shield on a kill.
          for (const eff of passiveEffectsOfType(options.attacker, 'shield_on_kill')) {
            const shVal = eff.value || 0;
            if (shVal <= 0) continue;
            options.attacker.shield = (options.attacker.shield || 0) + shVal;
            if (state) state.logs.push(`🛡️ Undying Hunger! ${options.attacker.name} gains +${shVal} Temp Shield from the kill!`);
            if (vfxEvents) vfxEvents.push({ type: 'heal', q: options.attacker.q, r: options.attacker.r, text: `+${shVal}🛡️ HUNGER!`, color: '#a78bfa' });
          }
          for (const eff of passiveEffectsOfType(options.attacker, 'heal_on_hexed_death')) {
            if (hadHexOnDeath) {
              if (options.attacker.hp >= options.attacker.maxHp) {
                options.attacker.shield = Math.max(options.attacker.shield || 0, eff.shieldIfFull || 0);
                if (state) state.logs.push(`🔮 Soul Siphon! ${options.attacker.name} is full — +${eff.shieldIfFull || 0} Shield instead!`);
              } else {
                const sh = healUnit(state, options.attacker, eff.healFlat || 0);
                if (sh > 0 && state) state.logs.push(`🔮 Soul Siphon! ${options.attacker.name} drained +${sh} HP from the cursed kill!`);
              }
            }
          }
        }
        for (const ally of state.units) {
          if (ally.team === target.team && ally.uid !== target.uid && !ally.dead && !ally.knockedOut) {
            dispatchMechanic(state, 'on_ally_death', { unit: ally, vfxEvents });
            // v3 Order Bandits Salvage Discipline (hook 'formation' in data):
            // the survivor's +3 mov fires on an ally's death. The 'formation'
            // hook has no other dispatch site, so it is wired here.
            dispatchMechanic(state, 'formation', { unit: ally, vfxEvents });
          }
        }
        if (state) state.logs.push(`⚔️ ${target.name} foi eliminado!`);
      }
      recomputeFogOfWar(state);
    }

    return { dealt: amount };
  }

  function healUnit(state, target, rawAmount, healer = null) {
    if (target.dead) return 0;
    const wasDowned = target.knockedOut;
    let safeAmount = Number.isFinite(rawAmount) ? rawAmount : 0;
    // v3.5 Impure: Malleable Flesh — healing the healer does is increased
    // by the value of its {type:'healing_bonus'} passive (Fleshweaver +2).
    // Callers pass the healer for heals the Fleshweaver performs (incl.
    // self-heals like Death Feast); heals with no healer get no bonus.
    if (healer) {
      for (const eff of passiveEffectsOfType(healer, 'healing_bonus')) safeAmount += eff.value || 0;
    }
    const amount = Math.max(1, Math.round(safeAmount));
    const before = Number.isFinite(target.hp) ? target.hp : 0;
    target.hp = Math.min(target.maxHp, before + amount);
    if (!Number.isFinite(target.hp)) target.hp = before;
    if (wasDowned && target.hp > 0) {
      target.knockedOut = false;
      target.conditions = target.conditions.filter(c => c.id !== 'downed');
      if (state) state.logs.push(`✨ ${target.name} rose back to the fight (${target.hp} HP)!`);
      recomputeFogOfWar(state);
    }
    const healed = target.hp - before;
    // v3.5 Ascended: Compassion (Paladin) — whenever he heals an ally, he
    // heals himself for 1 HP. The self-heal passes healer === target, so
    // it never re-triggers itself.
    if (healed > 0 && healer && healer !== target && healer.team === target.team && passiveEffectsOfType(healer, 'compassion').length) {
      const selfHg = healUnit(state, healer, (passiveEffectsOfType(healer, 'compassion')[0].value || 1), healer);
      if (selfHg > 0 && state) state.logs.push(`💛 Compassion! ${healer.name} heals +${selfHg} HP for mending an ally!`);
    }
    return healed;
  }

  // v3.5 Impure — Ravenous Feast (Ghoulkin Stalker mechanic
  // 'ravenous_feast'): whenever a unit dies within 4 hexes of him, he
  // heals 3 HP and gains +1 damage until the end of his next turn
  // (grantGraveMight). Called from the death path for enemy and summon
  // deaths; heroes go DOWNED, not dead, so they never feed it. The dying
  // unit itself never feeds. dispatchMechanic cannot reach bystander
  // Stalkers (it only fires mechanics on ctx.unit), so this is a direct
  // scan like handleDeathFeast below.
  function handleRavenousFeast(state, deadUnit, vfxEvents) {
    if (!state?.units || !deadUnit) return;
    for (const u of state.units) {
      if (u.uid === deadUnit.uid || u.dead || u.knockedOut || u.team !== 'heroes' || u.isSummon) continue;
      if (!hasMechanic(u, 'ravenous_feast')) continue;
      if (Hex.hexDistance(u, deadUnit) > 4) continue;
      const hg = healUnit(state, u, 3, u);
      grantGraveMight(state, u, 1);
      if (state) state.logs.push(`🍖 Ravenous Feast! ${u.name} feeds on the death within 4 hexes (+${hg} HP, +1 damage until the end of his next turn)!`);
      if (vfxEvents) vfxEvents.push({ type: 'heal', q: u.q, r: u.r, text: `+${hg} FEAST 🍖!`, color: '#a78bfa' });
    }
  }
  // v3.5 Ascended — Karmic Debt (Karmic Archer mechanic): an enemy gains
  // n Debt stacks (max 3, duration 99 = until the end of the arena).
  // Returns the enemy's total stacks after the gain (0 if it could not
  // gain — e.g. a debuff-immune target).
  function gainKarmicDebt(state, enemy, n, vfxEvents) {
    if (!enemy || enemy.dead || enemy.knockedOut || !n) return 0;
    const before = (getCondition(enemy, 'karmic_debt')?.stacks || 0);
    addOrRefreshCondition(enemy, { id: 'karmic_debt', duration: 99, stacks: n });
    const after = (getCondition(enemy, 'karmic_debt')?.stacks || 0);
    if (after > before) {
      if (state) state.logs.push(`⚖️ ${enemy.name} gains ${after - before} Karmic Debt (${after}/3)!`);
      if (vfxEvents) vfxEvents.push({ type: 'hit', q: enemy.q, r: enemy.r, text: `+${after - before} DEBT!`, color: '#fde047' });
    }
    return after;
  }
  function karmicDebtStacks(unit) {
    return (getCondition(unit, 'karmic_debt')?.stacks || 0);
  }
  // v3.5 Ascended — Constellation (Starcaller mechanic): place a Star on
  // an enemy. Stars STACK up to 3 on one enemy (max 3 total on the board).
  // When the 3rd Star is placed, ALL Stars detonate at once (4 damage per
  // Star) and reset. Detonation damage is isDot + isStarDetonation so it
  // never places Stars itself (no recursion) and never triggers
  // thorns/reactions.
  function countStars(state) {
    if (!state?.units) return 0;
    return state.units
      .filter(u => u.team !== 'heroes' && !u.dead && !u.knockedOut && getCondition(u, 'starred'))
      .reduce((n, u) => n + ((getCondition(u, 'starred')?.stacks) || 1), 0);
  }
  function placeStar(state, starcaller, target, vfxEvents) {
    if (!state || !starcaller || !target || target.dead || target.knockedOut) return false;
    if (target.team === starcaller.team) return false;
    if (countStars(state) >= 3) return false;
    addOrRefreshCondition(target, { id: 'starred', duration: 99, stacks: 1 });
    starcaller._starsPlaced = (starcaller._starsPlaced || 0) + 1;
    if (state) state.logs.push(`⭐ ${starcaller.name} charts a Star onto ${target.name} (${countStars(state)}/3)!`);
    if (vfxEvents) vfxEvents.push({ type: 'hit', q: target.q, r: target.r, text: '⭐ STAR!', color: '#fbbf24' });
    if (countStars(state) >= 3) detonateAllStars(state, starcaller, vfxEvents);
    return true;
  }
  function detonateAllStars(state, starcaller, vfxEvents) {
    if (!state?.units) return 0;
    const starred = state.units.filter(u => u.team !== 'heroes' && !u.dead && !u.knockedOut && getCondition(u, 'starred'));
    if (!starred.length) return 0;
    let n = 0;
    for (const enemy of starred) {
      const stacks = (getCondition(enemy, 'starred')?.stacks) || 1;
      enemy.conditions = (enemy.conditions || []).filter(c => c.id !== 'starred');
      const res = applyDamageToUnit(state, enemy, 4 * stacks, { attacker: starcaller, damageType: 'radiant', isDot: true, isStarDetonation: true, vfxEvents });
      starcaller._detonationDamage = (starcaller._detonationDamage || 0) + (res.dealt || 0);
      n += stacks;
      if (state) state.logs.push(`⭐ Constellation detonates! ${enemy.name} takes ${res.dealt} star damage (${stacks} Star${stacks === 1 ? '' : 's'})!`);
      if (vfxEvents) vfxEvents.push({ type: 'hit', q: enemy.q, r: enemy.r, text: `-${res.dealt} CONSTELLATION!`, color: '#fbbf24' });
    }
    starcaller._detonations = (starcaller._detonations || 0) + 1;
    checkArenaEnd(state);
    return n;
  }
  function detonateTargetStar(state, starcaller, target, vfxEvents) {
    if (!state || !starcaller || !target || !getCondition(target, 'starred')) return 0;
    const stacks = (getCondition(target, 'starred')?.stacks) || 1;
    if (stacks <= 1) {
      target.conditions = (target.conditions || []).filter(c => c.id !== 'starred');
    } else {
      getCondition(target, 'starred').stacks = stacks - 1;
    }
    const res = applyDamageToUnit(state, target, 4, { attacker: starcaller, damageType: 'radiant', isDot: true, isStarDetonation: true, vfxEvents });
    starcaller._detonationDamage = (starcaller._detonationDamage || 0) + (res.dealt || 0);
    if (state) state.logs.push(`⭐ ${target.name}'s Star detonates for ${res.dealt} damage!`);
    if (vfxEvents) vfxEvents.push({ type: 'hit', q: target.q, r: target.r, text: `-${res.dealt} STAR!`, color: '#fbbf24' });
    checkArenaEnd(state);
    return res.dealt || 0;
  }
  // v3.5 Impure — Death Feast (Ghoulkin Fleshweaver): when ANY unit dies
  // (ally or enemy, pet or hero — but NOT a downed hero, which is not dead),
  // every living hero unit with mechanic 'blood_magic' (Fleshweaver) heals 4.
  // (The Stalker's old {type:'heal_on_any_death'} passive was removed in the
  // 2026-12-07 Carrion Feeder redesign — his feeding is Ravenous Feast now.)
  // The dying unit itself never heals. The healer is the healed unit itself,
  // so Malleable Flesh (+2 healing done) applies to the Fleshweaver's 4.
  function handleDeathFeast(state, deadUnit) {
    if (!state?.units || !deadUnit) return;
    for (const u of state.units) {
      if (u.uid === deadUnit.uid || u.dead || u.knockedOut || u.team !== 'heroes' || u.isSummon) continue;
      if (hasMechanic(u, 'blood_magic')) {
        const hg = healUnit(state, u, 4, u);
        if (hg > 0 && state) state.logs.push(`🩸 Death Feast! ${u.name} feeds on the death and recovers +${hg} HP!`);
      }
      for (const eff of passiveEffectsOfType(u, 'heal_on_any_death')) {
        const hg = healUnit(state, u, eff.value || eff.healFlat || 0, u);
        if (hg > 0 && state) state.logs.push(`🩸 Death Feast! ${u.name} feeds on the death and recovers +${hg} HP!`);
      }
    }
  }

  // v3.5 Ascended — Shapeshift (Wildshaper mechanic): swap between
  // Woodfolk form (ranged vines, range 4, speed 5) and Beast form (melee
  // bite, range 1, +2 basic damage, speed 6). The basic attack fields,
  // weapon and speed are swapped from the derived form basics; the
  // speed applies from the next turn (beginUnitTurn resets movLeft from
  // baseSpeed). Wild Heart: shapeshifting heals 2 HP.
  function doShapeshift(state, caster, vfxEvents) {
    if (!caster || !caster._formBasics) return false;
    const next = caster._form === 'beast' ? 'woodfolk' : 'beast';
    const fb = caster._formBasics[next];
    if (!fb) return false;
    caster._form = next;
    caster.weapon = { name: fb.name, ranged: fb.range > 1 };
    caster.weaponRange = fb.range;
    caster.fixedDamage = fb.fixedDamage;
    caster.damageType = fb.damageType;
    caster.baseSpeed = fb.speed;
    // The unit's basic attack action mirrors the new form (the skill bar
    // and tooltips read it from here).
    const basic = (caster.abilities || []).find(a => a.isBasicAttack);
    if (basic) {
      basic.name = fb.name;
      basic.range = fb.range;
      basic.fixedDamage = fb.fixedDamage;
      basic.damageType = fb.damageType;
      basic.description = fb.description;
      basic.vfxStyle = fb.vfxStyle;
      if (fb.icon) basic.icon = fb.icon;
    }
    const healed = healUnit(state, caster, 2, caster);
    if (state) state.logs.push(`🌿 ${caster.name} shapeshifts into ${next === 'beast' ? 'Beast' : 'Woodfolk'} form${healed > 0 ? ` (+${healed} HP Wild Heart)` : ''}!`);
    if (vfxEvents) vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: next === 'beast' ? 'BEAST FORM!' : 'WOODFOLK FORM!', color: '#16a34a' });
    return true;
  }
  // v3.5 Ascended — Predator's Instinct (Wildshaper passive): her ABILITIES
  // (not the basic attack) apply Bleeding (2 turns) in Beast form or
  // Ensnared (1 turn) in Woodfolk form. Called from the attack loop and
  // the leap handler, after the ability's own on-hit condition.
  function applyPredatorInstinct(state, caster, target, ability) {
    if (!caster || !target || !ability || ability.isBasicAttack) return;
    if (!hasMechanic(caster, 'shapeshift')) return;
    if (target.dead || target.knockedOut || target.team === caster.team) return;
    if (caster._form === 'beast') {
      addOrRefreshCondition(target, { id: 'bleeding', duration: 2 });
    } else {
      addOrRefreshCondition(target, { id: 'ensnared', duration: 1 });
    }
  }

  // v3.5 Ascended — Impending Doom (Elf Oracle mechanic): one mark at a
  // time. The count starts at 1; it rises by 1 at the start of the marked
  // enemy's turn (ticks 2, then 3, then 4... — see beginUnitTurn) and by 1
  // each time the Oracle damages the marked enemy (see the feed hook in
  // applyDamageToUnit). The authoritative count lives on the Oracle unit
  // (_doomCount); the condition's doomCount is display-only. The mark is
  // cancelled by a new mark or by the Oracle falling (see applyDamageToUnit);
  // otherwise it cannot be cancelled.
  function clearDoomMark(state, oracle) {
    if (!state || !oracle) return;
    const oldUid = oracle._doomTargetUid;
    oracle._doomTargetUid = null;
    oracle._doomCount = 0;
    if (!oldUid) return;
    const old = (state.units || []).find(u => u.uid === oldUid);
    if (old) old.conditions = (old.conditions || []).filter(c => c.id !== 'impending_doom');
  }
  function feedDoom(state, oracle, target, n = 1) {
    if (!state || !oracle || !target || !n) return;
    if (oracle._doomTargetUid !== target.uid) return;
    oracle._doomCount = (oracle._doomCount || 1) + n;
    const cond = getCondition(target, 'impending_doom');
    if (cond) cond.doomCount = oracle._doomCount;
    if (state) state.logs.push(`🔮 Impending Doom on ${target.name} rises to ${oracle._doomCount}!`);
  }

  function getOccupiedMap(state) {
    const map = new Map();
    for (const u of state.units) {
      if (!u.dead && !(u.team === 'enemies' && u.knockedOut)) {
        map.set(Hex.hexKey(u.q, u.r), u);
      }
    }
    return map;
  }

  function getUnitAt(state, q, r, includeDowned = false) {
    return (
      state.units.find(
        u =>
          !u.dead &&
          (includeDowned ? !(u.team === 'enemies' && u.knockedOut) : !u.knockedOut) &&
          u.q === q &&
          u.r === r
      ) || null
    );
  }

  function getAbilityAreaPreview(state, caster, ability, targetHex) {
    const casterHex = { q: caster.q, r: caster.r };
    const dist = Hex.hexDistance(casterHex, targetHex);
    const maxRange = getAbilityRange(caster, ability);
    const minRange = ability.minRange || 0;

    if (ability.targetType === 'self') {
      if (!Hex.hexEquals(casterHex, targetHex)) return { valid: false, hexes: [] };
      const hexes = ability.aoeType === 'burst'
        ? Hex.getHexBurst(state.board, casterHex, ability.aoeRadius || 1)
        : [casterHex];
      return { valid: true, hexes };
    }

    if (dist > maxRange || dist < minRange || (dist === 0 && ability.targetType !== 'ally_or_self' && ability.targetType !== 'any_hex')) {
      return { valid: false, hexes: [] };
    }

    const tile = state.board.tiles.get(Hex.hexKey(targetHex.q, targetHex.r));
    if (!tile || tile.blocked) return { valid: false, hexes: [] };

    if (caster.team === 'heroes' && !isHexVisible(state, targetHex.q, targetHex.r)) {
      return { valid: false, hexes: [] };
    }

    if (ability.effect?.type === 'teleport' || ability.effect?.type === 'teleport_recover_arrow' || ability.effect?.type === 'tiger_leap' || ability.effect?.type === 'summon' || ability.effect?.type === 'summon_illusion' || ability.effect?.type === 'decoy_call' || ability.effect?.type === 'skyfall_strike') {
      if (getUnitAt(state, targetHex.q, targetHex.r, true)) return { valid: false, hexes: [] };
      return { valid: true, hexes: [targetHex] };
    }

    if (ability.targetType === 'downed_ally') {
      const u = getUnitAt(state, targetHex.q, targetHex.r, true);
      if (!u || u.team !== caster.team || !u.knockedOut) return { valid: false, hexes: [] };
      return { valid: true, hexes: [targetHex] };
    }

    if (!Hex.hasLineOfSight(state.board, casterHex, targetHex)) {
      return { valid: false, hexes: [] };
    }

    if (ability.aoeType === 'burst') {
      return { valid: true, hexes: Hex.getHexBurst(state.board, targetHex, ability.aoeRadius || 1) };
    }

    if (ability.targetType === 'ally_only') {
      const u = getUnitAt(state, targetHex.q, targetHex.r, false);
      if (!u || u.team !== caster.team || u.uid === caster.uid) return { valid: false, hexes: [] };
      return { valid: true, hexes: [targetHex] };
    }

    if (ability.targetType === 'ally_or_self') {
      const u = getUnitAt(state, targetHex.q, targetHex.r, !!ability.canTargetDowned);
      if (!u || u.team !== caster.team) return { valid: false, hexes: [] };
      return { valid: true, hexes: [targetHex] };
    }

    if (ability.targetType === 'pet_only') {
      // v3.5 Impure: only a living allied summon (same team as the caster)
      // — Beast Mend / Beast Hide target the Beastmaster's Beast.
      const u = getUnitAt(state, targetHex.q, targetHex.r, false);
      if (!u || u.team !== caster.team || !u.isSummon) return { valid: false, hexes: [] };
      return { valid: true, hexes: [targetHex] };
    }

    if (ability.targetType === 'enemy') {
      const u = getUnitAt(state, targetHex.q, targetHex.r);
      if (!u || u.team === caster.team) return { valid: false, hexes: [] };
      if (caster.team === 'heroes' && !isUnitVisibleToHeroes(state, u)) return { valid: false, hexes: [] };
      if (ability.requiresTargetBloodied && u.hp > Math.ceil(u.maxHp * ability.requiresTargetBloodied)) {
        return { valid: false, hexes: [] };
      }
      if (ability.requiresTargetDebuffed) {
        const hasDebuff = u.conditions?.some(c => ['prone', 'sundered', 'bleeding', 'paralyzed', 'hamstrung', 'frightened', 'burning', 'corroded', 'taunted', 'demolished', 'asleep', 'overloaded', 'ensnared', 'blinded', 'poisoned', 'weakened', 'terrified', 'irradiated', 'staggered', 'beast_marked', 'diseased', 'withered', 'hunted'].includes(c.id));
        if (!hasDebuff) return { valid: false, hexes: [] };
      }
      if (ability.requiresTargetCondition) {
        const okCond = ability.requiresTargetCondition.some(cid => getCondition(u, cid));
        const overheatedOk = ability.overheatedVariant && getCondition(caster, 'overheated');
        if (!okCond && !overheatedOk) return { valid: false, hexes: [] };
      }
      return { valid: true, hexes: [targetHex] };
    }

    return { valid: true, hexes: [targetHex] };
  }

  function getAbilityHpCost(caster, ability) {
    return ability?.hpCost || 0;
  }

  function getEffectiveCostType(caster, ability, state) {
    // ALT: quickened (next action spell costs a bonus action) is the only
    // cost-type override; no spell slots / quiver / combo / morale exist.
    if (ability.costType === 'action' && getCondition(caster, 'quickened')) {
      return 'bonus';
    }
    return ability.costType || 'action';
  }

  function canUseAbility(caster, ability, state) {
    if (caster.knockedOut || caster.dead || getCondition(caster, 'paralyzed')) {
      return { ok: false, reason: 'Unable to act.' };
    }
    if (ability.onlyRound1 && state && state.round > 1) {
      return { ok: false, reason: 'Available only in Round 1!' };
    }
    const cd = caster.cooldowns?.[ability.id] || 0;
    if (cd > 0) {
      return { ok: false, reason: `On cooldown (${cd} turn${cd > 1 ? 's' : ''}).` };
    }
    if (ability.chargesPerArena && (caster.charges?.[ability.id] ?? 0) <= 0) {
      return { ok: false, reason: 'No uses left in this Arena.' };
    }
    const effHpCost = getAbilityHpCost(caster, ability);
    if (effHpCost > 0 && caster.hp <= effHpCost) {
      return { ok: false, reason: `Not enough HP for the Blood Cost (requires >${effHpCost} HP).` };
    }
    if (ability.requiresSelfWounded && caster.hp > Math.ceil(caster.maxHp * ability.requiresSelfWounded)) {
      return { ok: false, reason: `🔒 Conditional: only unlocks when wounded (≤${Math.round(ability.requiresSelfWounded * 100)}% HP)!` };
    }
    // ALT redesign: skill-bar Overclock Core cannot be used while Overheated
    // or while already Overclocked.
    if (ability.id === 'skill_overclock_core') {
      if (getCondition(caster, 'overheated')) return { ok: false, reason: 'Overheated — the core must cool down first!' };
      if (getCondition(caster, 'overclocked')) return { ok: false, reason: 'Already Overclocked!' };
    }
    // v3.5 Ascended: Psychic Discharge needs stored Aegis Charge — with
    // 0 charge the damage would floor to a 1-damage hit, so reject before
    // any cost is spent.
    if (ability.id === 'skill_psychic_discharge' && (caster._aegisCharge || 0) <= 0) {
      return { ok: false, reason: 'No Aegis Charge stored yet — your shield must absorb damage first!' };
    }
    // v3.5 Ascended: Wildshaper — form abilities only work in their form
    // (a Beast ability cannot be used while in Woodfolk form and vice
    // versa; shared abilities have no form field). The shapeshift
    // skill-bar ability itself has no form restriction. Guarded on
    // state?.units: the test driver calls canUseAbility with the
    // arguments swapped (canUseAbility(st, hero, ab)), which makes
    // state the hero object — never throw on that call.
    if (caster._formBasics && ability.form && caster._form !== ability.form) {
      return { ok: false, reason: `That ability only works in ${ability.form === 'beast' ? 'Beast' : 'Woodfolk'} form — shapeshift first!` };
    }
    // v3.5 Ascended: Karmic Volley / Debt Transfer need at least one
    // enemy carrying Karmic Debt — with no Debt the volley would hit
    // nothing and the transfer would have no source.
    if (state?.units && (ability.effect?.type === 'karmic_volley' || ability.effect?.type === 'debt_transfer')) {
      const hasDebt = state.units.some(u => u.team === 'enemies' && !u.dead && !u.knockedOut && getCondition(u, 'karmic_debt'));
      if (!hasDebt) return { ok: false, reason: 'No enemy carries Karmic Debt yet!' };
    }
    // v3.5 Ascended: Decoy's Call needs a living Illusion on the field.
    if (ability.effect?.type === 'decoy_call' && !findTricksterIllusion(state, caster)) {
      return { ok: false, reason: 'No Illusion on the field to move!' };
    }
    // ALT redesign: Executioner Blow needs a Prone or Bleeding target —
    // unless Overheated (reckless: any enemy, 10 damage).
    if (state && ability.requiresTargetCondition && !getCondition(caster, 'overheated')) {
      const anyEligible = state.units.some(u => u.team !== caster.team && !u.dead && !u.knockedOut && isUnitVisibleToHeroes(state, u) && ability.requiresTargetCondition.some(cid => getCondition(u, cid)));
      if (!anyEligible) return { ok: false, reason: `🔒 Conditional: requires a ${ability.requiresTargetCondition.join(' or ')} enemy!` };
    }
    if (state && ability.requiresTargetBloodied) {
      const anyEligible = state.units.some(
        u => u.team !== caster.team && !u.dead && !u.knockedOut && isUnitVisibleToHeroes(state, u) && u.hp <= Math.ceil(u.maxHp * ability.requiresTargetBloodied)
      );
      if (!anyEligible) {
        return { ok: false, reason: `🔒 Conditional: requires a visible enemy with ≤${Math.round(ability.requiresTargetBloodied * 100)}% HP!` };
      }
    }
    if (state && ability.requiresTargetDebuffed) {
      const anyDebuffed = state.units.some(
        u =>
          u.team !== caster.team &&
          !u.dead &&
          !u.knockedOut &&
          isUnitVisibleToHeroes(state, u) &&
          u.conditions?.some(c => ['prone', 'sundered', 'bleeding', 'paralyzed', 'hamstrung', 'frightened', 'hex_curse', 'burning', 'corroded', 'taunted', 'demolished', 'asleep', 'overloaded', 'ensnared', 'blinded', 'poisoned', 'weakened', 'terrified', 'irradiated', 'staggered', 'beast_marked', 'diseased', 'withered', 'hunted'].includes(c.id))
      );
      if (!anyDebuffed) {
        return { ok: false, reason: '🔒 Conditional: requires a Prone, Bleeding or Sundered enemy!' };
      }
    }
    if (ability.movCost && caster.movLeft < ability.movCost) {
      return { ok: false, reason: 'Not enough movement to Leap (requires 1 hex of mov).' };
    }

    const effCost = getEffectiveCostType(caster, ability, state);
    if (effCost === 'action') {
      if (caster.actionsLeft < 1 && caster.freeExtraAttacks <= 0) {
        return { ok: false, reason: 'No Action (🟢 ●).' };
      }
    } else if (effCost === 'bonus') {
      if (caster.bonusActionsLeft < 1) {
        return { ok: false, reason: 'No Bonus Action (🟠 ▲).' };
      }
    }
    return { ok: true };
  }

  // v3.5 Ascended: Radiant Well (Dawnwing Skyfall) — one Well at a time
  // per caster; a new leap replaces the old Well. Burst 1 around the
  // landing hex, 2 turns. Allies inside deal +2 damage (see
  // computePassiveFlat); the second effect toggles between Radiance
  // (allies inside heal 2 at the start of their turn) and Wrath (enemies
  // inside take 3 at the start of their turn) — see
  // applyZonesOnEnterOrStart. Default mode is Radiance.
  function createRadiantWell(state, caster) {
    if (!state || !caster) return null;
    if (!state.concentrationZones) state.concentrationZones = [];
    state.concentrationZones = state.concentrationZones.filter(z => !(z.type === 'radiant_well' && z.casterUid === caster.uid));
    const hexes = Hex.getHexBurst(state.board, { q: caster.q, r: caster.r }, 1);
    const zone = {
      id: `zone_${caster.uid}_well_${Date.now()}_${Math.floor(Math.random() * 999)}`,
      type: 'radiant_well',
      casterUid: caster.uid,
      casterTeam: caster.team,
      damageDice: null,
      fixedDamage: 0,
      damageType: 'radiant',
      applyCondition: null,
      overloadStacks: 0,
      onEnterOnly: false,
      turnsLeft: 2,
      hexes,
      hexKeys: new Set(hexes.map(h => Hex.hexKey(h.q, h.r))),
      wellMode: caster._wellMode || 'radiance',
      healFlat: 2,
      wrathDamage: 3,
      damageBonus: 2
    };
    state.concentrationZones.push(zone);
    recomputeFogOfWar(state);
    return zone;
  }

  function applyZonesOnEnterOrStart(state, unit, vfxEvents, isEnter = false) {
    if (!state?.concentrationZones || unit.knockedOut || unit.dead) return;
    const key = Hex.hexKey(unit.q, unit.r);
    for (const z of [...state.concentrationZones]) {
      if (!z.hexKeys.has(key)) continue;
      // v3.5 Ascended: Radiant Well — start-of-turn only (never on
      // entering). Radiance: allies inside heal 2. Wrath: enemies inside
      // take 3 radiant damage.
      if (z.type === 'radiant_well') {
        if (isEnter) continue;
        const mode = z.wellMode || 'radiance';
        if (mode === 'radiance' && unit.team === z.casterTeam) {
          const hg = healUnit(state, unit, z.healFlat || 2, null);
          if (hg > 0) {
            state.logs.push(`☀️ ${unit.name} is bathed in Radiance (+${hg} HP from the Radiant Well)!`);
            vfxEvents.push({ type: 'heal', q: unit.q, r: unit.r, text: `+${hg} RADIANCE`, color: '#fde047' });
          }
        } else if (mode === 'wrath' && unit.team !== z.casterTeam) {
          const caster = state.units.find(u => u.uid === z.casterUid);
          const res = applyDamageToUnit(state, unit, z.wrathDamage || 3, { attacker: caster, damageType: 'radiant', vfxEvents });
          state.logs.push(`☀️ ${unit.name} took ${res.dealt} damage from the Radiant Well's Wrath!`);
          vfxEvents.push({ type: 'hit', q: unit.q, r: unit.r, text: `-${res.dealt} WRATH`, color: '#fde047' });
          if (unit.knockedOut) break;
        }
        continue;
      }
      // ALT redesign: Static Field only triggers on entering, not on turn start.
      if (z.onEnterOnly && !isEnter) continue;
      // ALT redesign: Powder Keg detonates when an enemy enters it.
      if (z.type === 'powder_keg') {
        if (unit.team === z.casterTeam) continue;
        detonatePowderKeg(state, z, vfxEvents);
        continue;
      }
      if ((z.damageDice || z.fixedDamage) && (z.type === 'cloud_daggers' || unit.team !== z.casterTeam)) {
        const caster = state.units.find(u => u.uid === z.casterUid);
        const raw = z.fixedDamage !== undefined ? z.fixedDamage : fixedDiceAvg(z.damageDice);
        const res = applyDamageToUnit(state, unit, raw, { attacker: caster, damageType: z.damageType || undefined, vfxEvents });
        const meta = ZONE_META[z.type] || { icon: '✨', name: 'Zona' };
        state.logs.push(`${meta.icon} ${unit.name} took ${res.dealt} damage from ${meta.name}!`);
        vfxEvents.push({ type: 'hit', q: unit.q, r: unit.r, text: `-${res.dealt} ${meta.name.toUpperCase()}`, color: '#e2e8f0' });
        if (z.applyCondition && !unit.knockedOut) addOrRefreshCondition(unit, z.applyCondition);
        if (z.overloadStacks && !unit.knockedOut) applyOverloadStack(state, unit, z.overloadStacks, caster, vfxEvents);
        if (unit.knockedOut) break;
      }
    }
  }

  // Traps were removed in v2 (see MANUAL.md).
  function applySurfaceOrHazardOnEnter(state, unit, tile, vfxEvents) {
    if (!tile || unit.knockedOut || unit.dead) return;
    if (unit.knockedOut || unit.dead) return;

    if (tile.surface === 'fire') {
      const dmg = 3; // ALT fixed: 1d4+1 avg
      const res = applyDamageToUnit(state, unit, dmg, { damageType: 'fire', vfxEvents });
      state.logs.push(`🔥 ${unit.name} stepped into the flames and took ${res.dealt} damage!`);
      vfxEvents.push({ type: 'hit', q: unit.q, r: unit.r, text: `-${res.dealt} FIRE`, color: '#f97316' });
    } else if (tile.surface === 'blight') {
      // v3 Unnatural Beasts Meteor Corruption: heroes entering a blighted
      // hex take 1d4 shadow damage.
      if (unit.team === 'heroes') {
        const res = applyDamageToUnit(state, unit, 3, { damageType: 'shadow', vfxEvents }); // ALT fixed: blighted hex deals 3 shadow
        state.logs.push(`☄️ ${unit.name} stepped into blight and took ${res.dealt} shadow damage!`);
        vfxEvents.push({ type: 'hit', q: unit.q, r: unit.r, text: `-${res.dealt} BLIGHT`, color: '#a855f7' });
      }
    } else if (tile.surface === 'ice') {
      // ALT: no saving throw — slipping on ice always knocks you Prone.
      const slipped = addOrRefreshCondition(unit, { id: 'prone', duration: 1 });
      if (slipped) {
        unit.movLeft = 0;
        state.logs.push(`❄️ ${unit.name} slipped on the Ice and fell PRONE!`);
        vfxEvents.push({ type: 'hit', q: unit.q, r: unit.r, text: 'SLIPPED!', color: '#38bdf8' });
      } else {
        state.logs.push(`🪨 ${unit.name} kept its balance on the Ice (Unshakable)!`);
      }
    }
    applyZonesOnEnterOrStart(state, unit, vfxEvents, true);
  }


  // v3 Oracle Foreseen Paths: the save target loop, extracted from
  // executeAbility so a failed save can PAUSE for the player's reroll
  // Returns {paused, choice, firstBanner, affectedUids}.

  // v3 save-branch tail (zone + concentration), shared by executeAbility
  // and the Foreseen resume path.

  // v3 Oracle Foreseen Paths: the attack target/beam loop, extracted from
  // executeAbility so a missed roll can PAUSE for the player's reroll
  // decision and resume afterwards. The driver
  // runs the loop from (startTarget, startBeam); on a resume it reuses the
  // paused beam's stored setup and only re-rolls the die on "Yes".
  // Returns {paused, choice, firstBanner, gainedComboFromAttack}.
  // ALT attack resolution: attacks ALWAYS hit for exactly the ability's
  // fixed damage. spec.total (from getAbilityRollSummarySpec) already
  // includes fixed passive / aura / condition modifiers. No d20, no AC,
  // no crit, no advantage, no miss, no Foreseen pause. Conditions from
  // onHitCondition apply on hit, always (no save).
  function runAttackTargetLoop(state, actx) {
    const { caster, ability, hitUnits, vfxEvents, impacts, wasStealthed, wasHawkeye, hadOverload } = actx;
    let firstBanner = actx.firstBanner;
    for (let ti = 0; ti < hitUnits.length; ti++) {
      const target = hitUnits[ti];
      if (target.knockedOut || target.dead) continue;
      const spec = getAbilityRollSummarySpec(caster, ability, target, state);
      const beams = spec.beams || ((ability.multiShot || 1) + (ability.extraStrikes || 0));
      for (let b = 0; b < beams; b++) {
        if (target.knockedOut || target.dead) break;
        let raw = spec.total;
        // v3.5 Impure: splashDamage — non-primary targets in the burst
        // take splashDamage instead of the primary damage (Piercing
        // Javelin: 5 primary / 3 others). Primary = the unit on the
        // targeted hex (burst hex order is NOT center-first).
        const isPrimaryHit = !actx.targetHex || (target.q === actx.targetHex.q && target.r === actx.targetHex.r);
        if (!isPrimaryHit && ability.splashDamage !== undefined) raw = ability.splashDamage;
        const bonusNotes = [];
        if ((caster._feralDamage || 0) > 0) { raw += caster._feralDamage; bonusNotes.push(`🐺 Feral +${caster._feralDamage}`); }
        if ((caster._overclockDamageFlat || 0) > 0) { raw += caster._overclockDamageFlat; bonusNotes.push(`⚡ Overclock +${caster._overclockDamageFlat}`); }
        if (spec.halfDamage) raw = Math.max(1, Math.floor(raw * 0.5));
        // Marked detonation: +4 fixed, mark consumed.
        const markedCond = getCondition(target, 'marked');
        if (markedCond && (!markedCond.appliedByUid || markedCond.appliedByUid !== caster.uid)) {
          raw += 4;
          target.conditions = target.conditions.filter(c => c.id !== 'marked');
          bonusNotes.push('🎯 Mark detonates +4');
        }
        caster.attacksMade = (caster.attacksMade || 0) + 1;
        const targetWasAlive = !target.dead && !target.knockedOut;
        // v3.5 Ascended: Doomcall feeds Impending Doom +1 extra (2 total
        // with the hit itself — see the feed hook in applyDamageToUnit).
        const res = applyDamageToUnit(state, target, raw, { attacker: caster, damageType: spec.damageType, doomFeedExtra: ability.doomFeedExtra || 0, vfxEvents, ability });
        // v3.5 Impure: healOnKill — after the ability's damage kills the
        // target, heal the caster (Devour: heal 6 on a kill).
        if ((target.dead || target.knockedOut) && ability.healOnKill && !caster.knockedOut) {
          const kh = healUnit(state, caster, ability.healOnKill, caster);
          if (kh > 0) {
            state.logs.push(`🩸 ${caster.name} feasts on the kill (+${kh} HP)!`);
            vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: `+${kh} FEAST`, color: '#22c55e' });
          }
        }
        // v3.5 Impure: Rend onKill — if THIS ability lands the killing
        // blow, heal + grant Grave Might. It fires here, immediately
        // after the ability's own damage call, so a later DoT/thorns
        // death can never trigger it.
        if ((target.dead || target.knockedOut) && ability.onKill && !caster.knockedOut) {
          const ok = ability.onKill;
          const okParts = [];
          if (ok.healFlat) {
            const rh = healUnit(state, caster, ok.healFlat, caster);
            if (rh > 0) okParts.push(`+${rh} HP`);
          }
          if (ok.mightBonus) {
            grantGraveMight(state, caster, ok.mightBonus);
            okParts.push(`+${ok.mightBonus} damage until the end of your next turn`);
          }
          if (okParts.length) {
            state.logs.push(`🩸 ${ability.name}! ${caster.name} rends the kill (${okParts.join(', ')})!`);
            vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: `REND ${okParts.join(' ')}`, color: '#a78bfa' });
          }
        }
        firstBanner = `⚔️ Always hits — ${spec.formula}`;
        const bonusTagStr = bonusNotes.length ? ` [${bonusNotes.join(' • ')}!]` : '';
        state.logs.push(`⚔️ ${caster.name} → ${ability.name} on ${target.name} (always hits, ${spec.formula}): ${res.dealt} damage!${bonusTagStr}`);
        vfxEvents.push({ type: 'hit', q: target.q, r: target.r, text: `-${res.dealt}`, color: '#f87171' });
        impacts.push({ uid: target.uid, q: target.q, r: target.r, isHit: true, isCrit: false });
        if (res.dealt > 0 && !caster.knockedOut) {
          // ALT redesign: Momentum is spent on the first attack after moving 3+ hexes.
          if (!caster._momentumUsed && (caster.walkedThisTurn || 0) >= 3 && passiveEffectsOfType(caster, 'momentum').length) caster._momentumUsed = true;
          for (const eff of passiveEffectsOfType(caster, 'shield_on_hit_vs_condition')) {
            if ((eff.conditions || []).some(c => passiveConditionMet(state, caster, target, c))) {
              caster.shield = Math.max(caster.shield || 0, eff.shieldFlat || 0);
              vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: `+${eff.shieldFlat || 0}🛡️ SPOILS!`, color: '#fde047' });
            }
          }
          for (const eff of passiveEffectsOfType(caster, 'lifesteal_on_hit')) {
            const afflicted = (eff.afflictedConditions || []).some(c => getCondition(target, c));
            const healAmt = afflicted && eff.healFlatVsAfflicted !== undefined ? eff.healFlatVsAfflicted : (eff.healFlat || 0);
            if (healAmt > 0) {
              const lh = healUnit(state, caster, healAmt);
              if (lh > 0) vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: `+${lh} SANGUINE!`, color: '#22c55e' });
            }
          }
          for (const eff of passiveEffectsOfType(caster, 'leech_on_hit_vs_condition')) {
            if ((eff.conditions || []).some(c => getCondition(target, c))) {
              const lh = healUnit(state, caster, eff.healFlat || 0);
              if (lh > 0) vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: `+${lh} FEAST!`, color: '#22c55e' });
            }
          }
          dispatchMechanic(state, 'on_hit', { unit: caster, target, vfxEvents });
          if (!caster._damagedUids) caster._damagedUids = [];
          if (!caster._damagedUids.includes(target.uid)) caster._damagedUids.push(target.uid);
        }
        if (ability.lifeLeechPerHit && !caster.knockedOut) {
          const lHeal = healUnit(state, caster, ability.lifeLeechPerHit);
          if (lHeal > 0) vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: `+${lHeal} DRAIN`, color: '#22c55e' });
        }
        if (ability.lifeLeechHalf && res.dealt > 0 && !caster.knockedOut) {
          const hHeal = healUnit(state, caster, Math.max(1, Math.floor(res.dealt * 0.5)));
          if (hHeal > 0) {
            state.logs.push(`🔮🩸 ${caster.name} drained +${hHeal} HP from ${target.name}!`);
            vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: `+${hHeal} DRAIN 🔮!`, color: '#c084fc' });
          }
        }
        if (ability.lifeLeechFull && res.dealt > 0 && !caster.knockedOut) {
          const fHeal = healUnit(state, caster, res.dealt);
          if (fHeal > 0) {
            state.logs.push(`🔮🩸 ${caster.name} drained +${fHeal} HP from ${target.name}!`);
            vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: `+${fHeal} DRAIN 🔮!`, color: '#c084fc' });
          }
        }
        if (ability.partyWardOnHit && state) {
          for (const al of state.units) {
            if (al.team === caster.team && !al.dead && !al.knockedOut) {
              al.shield = Math.max(al.shield || 0, ability.partyWardOnHit);
            }
          }
          vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: `🚩 +${ability.partyWardOnHit}🛡️ GRUPO!`, color: '#fde047' });
        }
        if (!target.knockedOut) {
          // ALT redesign: Sleeping Gas — Asleep only if the target was
          // ALREADY Poisoned before this hit.
          const prePoisoned = ability.alsoApplyIfCondition ? !!getCondition(target, ability.alsoApplyIfCondition.ifId) : false;
          // v3.5 Impure: splash hits (non-primary targets of a splashDamage
          // ability) take the splash damage only — the ability's on-hit
          // conditions belong to the primary hit (Piercing Javelin's
          // Bleeding is on the 5-damage target, not the pierced one).
          const isSplashHit = ability.splashDamage !== undefined && !isPrimaryHit;
          if (!isSplashHit) {
            if (ability.onHitCondition) addOrRefreshCondition(target, withTaunter(caster, ability.onHitCondition));
            if (ability.secondaryOnHitCondition) addOrRefreshCondition(target, withTaunter(caster, ability.secondaryOnHitCondition));
            // ALT: damaging abilities with applyCondition apply it on hit, always (no save).
            if (ability.applyCondition) addOrRefreshCondition(target, withTaunter(caster, ability.applyCondition));
            if (ability.alsoApplyIfCondition && prePoisoned) addOrRefreshCondition(target, ability.alsoApplyIfCondition.apply);
            // ALT redesign: Warrior Overclocked payoff conditions.
            if (ability.overclockedApplyCondition && getCondition(caster, 'overclocked')) addOrRefreshCondition(target, ability.overclockedApplyCondition);
          }
          // v3.5 Ascended: Predator's Instinct (Wildshaper passive) — her
          // ABILITIES (not the basic attack) apply Bleeding (2 turns) in
          // Beast form or Ensnared (1 turn) in Woodfolk form. Splash hits
          // are excluded, like the other on-hit conditions above.
          if (!isSplashHit && !ability.isBasicAttack) applyPredatorInstinct(state, caster, target, ability);
          // v3.5 Impure: passive on-hit effects (Hunter's Mark, Unstable Surge).
          applyOnHitPassives(state, caster, target, vfxEvents);
          // ALT redesign: Overload stacks (Chain Lightning, Storm Burst).
          if (ability.overloadStacks) applyOverloadStack(state, target, ability.overloadStacks, caster, vfxEvents);
          // ALT redesign: Lightning attunement — lightning abilities apply
          // +1 extra Overload stack.
          if (caster._attunement === 'lightning' && spec.damageType === 'lightning') applyOverloadStack(state, target, 1, caster, vfxEvents);
          // ALT redesign: Overload (finisher) discharges all stacks.
          if (ability.dischargeOverload) {
            target.conditions = target.conditions.filter(c => c.id !== 'overloaded');
          }
          // ALT redesign: Siphon — gain Temp Shield equal to damage dealt.
          if (ability.shieldOnDamageDealt && res.dealt > 0) {
            caster.shield = (caster.shield || 0) + res.dealt;
            vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: `+${res.dealt} SIPHON`, color: '#c084fc' });
          }
          // ALT redesign: Core Vent while Overheated clears Overheated.
          if (ability.overheatedBonus?.clearOverheated && getCondition(caster, 'overheated')) {
            caster.conditions = caster.conditions.filter(c => c.id !== 'overheated');
            state.logs.push(`💨 ${caster.name} vented the heat — Overheated cleared!`);
          }
          // ALT redesign: Whirlwind while Overheated — heat radiates for 2
          // damage to all adjacent enemies.
          if (ability.overheatedBonus?.splashDamage && getCondition(caster, 'overheated') && ti === 0 && b === 0) {
            for (const adj of state.units) {
              if (adj.team !== caster.team && !adj.dead && !adj.knockedOut && Hex.hexDistance(caster, adj) <= 1) {
                const sRes = applyDamageToUnit(state, adj, ability.overheatedBonus.splashDamage, { attacker: caster, damageType: spec.damageType, isReactionDmg: true, vfxEvents });
                if (state) state.logs.push(`🔥 Overheated Whirlwind! ${adj.name} took ${sRes.dealt} heat damage!`);
              }
            }
          }
          if (ability.chainTarget && !target.knockedOut) {
            // ALT redesign: Chain Lightning chains to up to chainCount
            // enemies (5 damage each by default), each gaining Overload stacks.
            let from = target;
            const chained = new Set([target.uid]);
            for (let ci = 0; ci < (ability.chainCount || 1); ci++) {
              const chain = state.units.filter(u => u.team !== caster.team && !u.dead && !u.knockedOut && !chained.has(u.uid) && Hex.hexDistance(u, from) <= 3).sort((a, b) => Hex.hexDistance(from, a) - Hex.hexDistance(from, b))[0];
              if (!chain) break;
              chained.add(chain.uid);
              const chainDmg = ability.chainDamage !== undefined ? ability.chainDamage : Math.max(1, Math.floor(res.dealt * 0.5));
              const cRes = applyDamageToUnit(state, chain, chainDmg, { attacker: caster, damageType: spec.damageType, isReactionDmg: true, vfxEvents });
              state.logs.push(`⛓️ Chain! ${chain.name} took -${cRes.dealt} HP from the chained strike!`);
              vfxEvents.push({ type: 'hit', q: chain.q, r: chain.r, text: `-${cRes.dealt} CHAIN!`, color: '#f87171' });
              if (ability.overloadStacks && !chain.knockedOut) applyOverloadStack(state, chain, ability.overloadStacks, caster, vfxEvents);
              from = chain;
            }
          }
          if (ability.poisonAdjacent && !target.knockedOut) {
            for (const n of Hex.hexNeighbors(target)) {
              const u = getUnitAt(state, n.q, n.r);
              if (u && u.team !== caster.team && !u.dead && !u.knockedOut) addOrRefreshCondition(u, { id: 'poisoned', duration: 2 });
            }
          }
          if (ability.extraEffect === 'weaken_minus2_damage_2_turns' && !target.knockedOut) {
            addOrRefreshCondition(target, { id: 'weakened', duration: 2 });
            state.logs.push(`🥀 ${target.name} is Weakened (-2 damage for 2 turns)!`);
          }
        }
      }
    }
    return { paused: false, firstBanner, gainedComboFromAttack: false };
  }

  // v3.5 Impure: splashDamage on a single-target ability (Piercing
  // Javelin) — enemies adjacent to the primary target are added as splash
  // targets (they take splashDamage via runAttackTargetLoop, without the
  // ability's on-hit conditions). Burst abilities already include all
  // burst enemies in hitUnits, so they need no expansion here.
  function addSplashTargets(state, caster, ability, hitUnits, primary) {
    if (ability.splashDamage === undefined || ability.aoeType === 'burst' || !primary) return hitUnits;
    for (const u of state.units) {
      if (u.team !== caster.team && !u.dead && !u.knockedOut && !hitUnits.includes(u) && Hex.hexDistance(u, primary) <= 1) hitUnits.push(u);
    }
    return hitUnits;
  }

  // Builds the ability animation payload (shared by executeAbility and the
  // Foreseen resume path, which finishes the ability after the prompt).
  function buildAbilityAnim(caster, ability, originHex, targetHex, previewHexes, vfxStyle, firstBanner, impacts, vfxEvents) {
    return {
      kind: 'ability',
      vfxStyle,
      casterUid: caster.uid,
      fromHex: originHex,
      targetHex,
      aoeHexes: previewHexes,
      bannerText: firstBanner || `${caster.name} • ${ability.name}`,
      impacts,
      vfxEvents
    };
  }

  // Resumes a paused Foreseen Paths roll. "Yes" spends 1 oracle charge and
  // re-rolls the die/save; "No" keeps the charge and the original miss/fail
  // stands. A later beam/target may pause again (the app drains in a loop).

  function executeAbility(state, caster, ability, targetHex) {
    const check = canUseAbility(caster, ability, state);
    if (!check.ok) return { ok: false, reason: check.reason };

    const preview = getAbilityAreaPreview(state, caster, ability, targetHex);
    if (!preview.valid) return { ok: false, reason: 'Invalid target or hidden in the Fog.' };

    // v3.5 Impure: Blood Tithe cannot drop the ally below 1 HP — reject
    // BEFORE any cost (Action/Bonus, cooldown, charges) is spent.
    if (ability.effect?.type === 'blood_tithe') {
      const drainTarget = getUnitAt(state, targetHex.q, targetHex.r, false);
      const drain = ability.effect.drain || 0;
      if (drainTarget && drainTarget.hp - drain < 1) return { ok: false, reason: 'Blood Tithe cannot drop the ally below 1 HP.' };
    }

    const originHex = { q: caster.q, r: caster.r };
    const faceDx = (targetHex.q + targetHex.r * 0.5) - (originHex.q + originHex.r * 0.5);
    if (Math.abs(faceDx) > 0.25) caster.faceLeft = faceDx < 0;
    const effCost = getEffectiveCostType(caster, ability, state);

    if (effCost === 'action') {
      // ALT: no extra attacks. A free extra attack (commander orders) is
      // spent instead of the normal action when one is banked.
      if (caster.freeExtraAttacks > 0) caster.freeExtraAttacks -= 1;
      else caster.actionsLeft -= 1;
    } else if (effCost === 'bonus') {
      caster.bonusActionsLeft -= 1;
      if (ability.costType === 'action' && getCondition(caster, 'quickened')) {
        caster.conditions = caster.conditions.filter(c => c.id !== 'quickened');
      }
    }

    if (ability.movCost) caster.movLeft = Math.max(0, caster.movLeft - ability.movCost);
    const effCd = getEffectiveCooldown(caster, ability);
    if (effCd > 0) caster.cooldowns[ability.id] = effCd;
    if (ability.chargesPerArena) caster.charges[ability.id] -= 1;
    const effHp = getAbilityHpCost(caster, ability);
    if (effHp > 0 && caster.hp > effHp) {
      caster.hp -= effHp;
    }
    // v3: top-level grantSelfTempHp (war_taunt_challenge: +6 Temp Shield).
    if (ability.grantSelfTempHp) {
      caster.shield = Math.max(caster.shield || 0, ability.grantSelfTempHp);
    }
    // v3: generic shield_on_cast passive (Oracle Weaver of Fate: +3 shield
    // when casting a non-basic, non-common ability).
    if (!ability.isBasicAttack && !ability.isCommonAction) {
      for (const eff of passiveEffectsOfType(caster, 'shield_on_cast')) {
        caster.shield = Math.max(caster.shield || 0, eff.shieldFlat || 0);
      }
    }

    if (caster.team === 'enemies') {
      caster.revealedUntilRound = state.round + 1;
      recomputeFogOfWar(state);
    }

    const vfxEvents = [];
    const impacts = [];
    const vfxStyle = ability.vfxStyle || 'slash';

    // ALT balance (2026-12-06): Opportunity Attack, trigger 2 — a ranged
    // attack made while adjacent to a threatening enemy provokes an OA from
    // each adjacent threatener, resolved before the attack lands. If an OA
    // knocks the attacker out, the attack never happens (the Action was
    // already spent — the attacker committed to the attack).
    // NOTE (2026-12-06, Renato found it in playtest): trigger 2 is for
    // ranged ATTACKS only. Support abilities carry fixedDamage: 0 as a
    // placeholder (Aegis Wall, heals, shields, zones, Grapple Line, Taunts),
    // so the old `!== undefined` check treated them as attacks and they
    // provoked OAs. Require actual damage (> 0) instead.
    if ((ability.isBasicAttack || (ability.fixedDamage || 0) > 0) && isRangedAttackForOA(caster, ability, targetHex)) {
      checkRangedAttackOAs(state, caster, vfxEvents);
      if (caster.knockedOut || caster.dead) {
        state.logs.push(`⚔️ ${caster.name}'s attack was interrupted by an Opportunity Attack!`);
        checkArenaEnd(state);
        return { ok: true, vfxEvents, anim: buildAbilityAnim(caster, ability, originHex, targetHex, preview.hexes, 'slash', '⚔️ OPPORTUNITY ATTACK!', [{ uid: caster.uid, q: caster.q, r: caster.r, isHit: true, isCrit: false }], vfxEvents) };
      }
    }

    // COUNTERSPELL Reaction ↺ when an enemy casts a special ability in sight!
    if (!ability.isBasicAttack && !ability.isCommonAction && isUnitVisibleToHeroes(state, caster)) {
      const counterers = state.units.filter(
        u => u.team !== caster.team && !u.knockedOut && !u.dead && Hex.hexDistance(u, caster) <= 8
      );
      for (const reactor of counterers) {
        const cs = findReactionToFire(reactor, 'on_enemy_ability', state, { caster, ability });
        if (cs) {
          spendReactionCost(reactor, cs);
          state.logs.push(`🟣🌀 ${cs.name}! ${reactor.name} used its Reaction (↺) and NULLIFIED "${ability.name}" from ${caster.name}!`);
          vfxEvents.push({ type: 'miss', q: caster.q, r: caster.r, text: '↺ COUNTERSPELL!', color: '#c084fc' });
          return {
            ok: true,
            vfxEvents,
            anim: {
              kind: 'ability',
              vfxStyle: 'aoe_void',
              casterUid: reactor.uid,
              fromHex: { q: reactor.q, r: reactor.r },
              targetHex: originHex,
              aoeHexes: [originHex],
              bannerText: `🟣 ${reactor.name} • Counterspell nullified ${ability.name}!`,
              impacts,
              vfxEvents
            }
          };
        }
      }
    }

    if (ability.selfCondition) {
      addOrRefreshCondition(caster, ability.selfCondition);
    }

    if (ability.createSurface) {
      for (const h of preview.hexes) {
        const t = state.board.tiles.get(Hex.hexKey(h.q, h.r));
        if (t && !t.blocked) {
          t.surface = ability.createSurface;
          t.surfaceTurns = 2;
        }
      }
      const surfLabel = ability.createSurface === 'fire'
        ? '🔥 Fire Surface (burns whoever steps on it / starts a turn on it!)'
        : '❄️ Ice Surface (slip risk!)';
      state.logs.push(`⚡ ${caster.name} usou ${ability.name} → criou ${surfLabel}!`);
      recomputeFogOfWar(state);
    }

    let createdZoneId = null;
    if (ability.createZone) {
      if (!state.concentrationZones) state.concentrationZones = [];
      createdZoneId = `zone_${caster.uid}_${Date.now()}_${Math.floor(Math.random() * 999)}`;
      const hexKeys = new Set(preview.hexes.map(h => Hex.hexKey(h.q, h.r)));
      state.concentrationZones.push({
        id: createdZoneId,
        type: ability.createZone.type,
        casterUid: caster.uid,
        casterTeam: caster.team,
        damageDice: null,
        fixedDamage: ability.createZone.fixedDamage || (ability.createZone.damageDice ? fixedDiceAvg(ability.createZone.damageDice) : null),
        damageType: ability.createZone.damageType || ability.damageType || null,
        applyCondition: ability.createZone.applyCondition || null,
        overloadStacks: ability.createZone.overloadStacks || 0,
        onEnterOnly: !!ability.createZone.onEnterOnly,
        turnsLeft: ability.createZone.duration || 3,
        hexes: preview.hexes,
        hexKeys
      });
      if (ability.isConcentration) {
        startConcentration(state, caster, ability.name, { zoneId: createdZoneId });
      }
      const zm = ZONE_META[ability.createZone.type] || { icon: '✨', name: ability.name };
      state.logs.push(`${zm.icon} ${caster.name} conjured the Concentration zone "${zm.name}"!`);
      recomputeFogOfWar(state);
    }

    // 1. Controllable Companion (🐺 STRICT RULE: Limit of 1 active Summon per character!)
    if (ability.effect?.type === 'summon') {
      const summonId = ability.effect.summonId;
      // v3: summon_command maxSummons (Engineer Master Artificer: 1 turret;
      // tree second_turret_allowed raises it to 2).
      const cmdEff = passiveEffectsOfType(caster, 'summon_command').find(e => !e.summonId || e.summonId === summonId);
      const maxSummons = cmdEff?.maxSummons || 1; // ALT: 1 companion per character
      const sameType = state.units.filter(u => u.isSummon && u.ownerUid === caster.uid && u.summonType === summonId && !u.dead);
      if (sameType.length >= maxSummons) {
        const old = sameType[0];
        old.dead = true;
        old.knockedOut = true;
        state.logs.push(`🐺 ${caster.name} dismissed ${old.name} (limit of ${maxSummons} companion${maxSummons > 1 ? 's' : ''} per character).`);
      }
      state.turnOrder = state.turnOrder.filter(u => !u.dead);

      const sumUnit = instantiateSummonUnit(state, caster, summonId, targetHex);
      state.units.push(sumUnit);
      const casterTurnIdx = state.turnOrder.findIndex(u => u.uid === caster.uid);
      if (casterTurnIdx >= 0) {
        state.turnOrder.splice(casterTurnIdx + 1, 0, sumUnit);
      } else {
        state.turnOrder.push(sumUnit);
      }

      recomputeFogOfWar(state);
      state.logs.push(`🐺 ${caster.name} summoned ${sumUnit.name} (${sumUnit.maxHp} HP, Mov ${sumUnit.baseSpeed})!`);
      vfxEvents.push({ type: 'heal', q: targetHex.q, r: targetHex.r, text: `${sumUnit.name.toUpperCase()}!`, color: '#4ade80' });
      return {
        ok: true,
        vfxEvents,
        anim: {
          kind: 'ability',
          vfxStyle,
          casterUid: caster.uid,
          fromHex: originHex,
          targetHex,
          aoeHexes: [targetHex],
          bannerText: `🐺 Summon: ${sumUnit.name}!`,
          impacts,
          vfxEvents
        }
      };
    }

    // 1b. Illusion Summon (🪞 v3.5 Ascended: Woodfolk Trickster) — a decoy
    // that looks like the Trickster, deals NO damage (Thorns 3), HP 6
    // +1/level. Unlike a normal summon it takes NO turn in the order (it
    // never acts); one Illusion at a time — summoning again dismisses the
    // old one.
    if (ability.effect?.type === 'summon_illusion') {
      const summonId = ability.effect.summonId || 'trickster_illusion';
      const old = state.units.find(u => u.isSummon && u.ownerUid === caster.uid && u.summonType === summonId && !u.dead);
      if (old) {
        old.dead = true;
        old.knockedOut = true;
        state.logs.push(`🪞 ${caster.name} dismissed the old Illusion.`);
      }
      state.turnOrder = state.turnOrder.filter(u => !u.dead);
      const sumUnit = instantiateSummonUnit(state, caster, summonId, targetHex);
      state.units.push(sumUnit);
      // NOTE: deliberately NOT spliced into state.turnOrder — the Illusion
      // never takes a turn (decoy, not an acting unit).
      recomputeFogOfWar(state);
      state.logs.push(`🪞 ${caster.name} summoned an Illusion (${sumUnit.maxHp} HP, Thorns 3)!`);
      vfxEvents.push({ type: 'heal', q: targetHex.q, r: targetHex.r, text: 'ILLUSION!', color: '#f472b6' });
      return {
        ok: true,
        vfxEvents,
        anim: {
          kind: 'ability',
          vfxStyle,
          casterUid: caster.uid,
          fromHex: originHex,
          targetHex,
          aoeHexes: [targetHex],
          bannerText: `🪞 Summon: Illusion!`,
          impacts,
          vfxEvents
        }
      };
    }

    // 2. Buffs (Shield of Faith, Haste, Blessing, Spirit Guardians, Runic Overload)
    if (ability.applyBuff) {
      const target = getUnitAt(state, targetHex.q, targetHex.r) || caster;
      const bName = addOrRefreshCondition(target, { ...ability.applyBuff, spellName: ability.name });
      // v3 race ability grave_mist: the Hidden part (its applyBuff
      // disengaged already applied above).
      if (ability.effect?.type === 'grave_mist') {
        addOrRefreshCondition(target, { id: 'stealth', duration: 2 });
        state.logs.push(`🌫️ ${caster.name} vanished into Grave Mist (Hidden)!`);
        vfxEvents.push({ type: 'heal', q: target.q, r: target.r, text: 'HIDDEN!', color: '#38bdf8' });
      }
      // v3 grant_shield on abilities that also carry applyBuff
      // (spark_alloy_aegis, oracle_blessing_threads, halo ward).
      if (ability.effect?.type === 'grant_shield' && ability.effect.shieldFlat) {
        target.shield = Math.max(target.shield || 0, ability.effect.shieldFlat);
        state.logs.push(`🛡️ ${caster.name} shielded ${target.name} (+${ability.effect.shieldFlat} Temp Shield)!`);
      }
      // ALT redesign: Bulwark Stance while Overheated also grants +4 Shield.
      if (ability.overheatedBonus?.bonusShield && getCondition(caster, 'overheated')) {
        caster.shield = (caster.shield || 0) + ability.overheatedBonus.bonusShield;
        state.logs.push(`🛡️ ${caster.name} hunkers down while Overheated (+${ability.overheatedBonus.bonusShield} Temp Shield)!`);
      }
      if (ability.applyBuff.id === 'hasted' && target.uid === caster.uid) {
        caster.actionsLeft += 1;
        caster.movLeft += 2;
        caster.maxMovThisTurn += 2;
      }
      if (ability.isConcentration) {
        startConcentration(state, caster, ability.name, { targetUids: [target.uid], condId: ability.applyBuff.id });
      }
      if (ability.applyBuff.id === 'spirit_guardians') {
        triggerSpiritGuardiansPulse(state, caster, vfxEvents, impacts);
      }
      state.logs.push(`${ability.isConcentration ? '🧠✨' : '⚙️'} ${caster.name} ativou ${bName} em ${target.name}!`);
      vfxEvents.push({ type: 'heal', q: target.q, r: target.r, text: bName.toUpperCase(), color: '#fde047' });
      checkArenaEnd(state);
      return { ok: true, vfxEvents, anim: { kind: 'ability', vfxStyle, casterUid: caster.uid, fromHex: originHex, targetHex, aoeHexes: [targetHex], bannerText: `✨ ${ability.name}`, impacts, vfxEvents } };
    }

    if (ability.applyAllyAreaBuff) {
      const buffedUids = [];
      for (const h of preview.hexes) {
        const u = getUnitAt(state, h.q, h.r);
        if (u && u.team === caster.team) {
          addOrRefreshCondition(u, { ...ability.applyAllyAreaBuff, spellName: ability.name });
          buffedUids.push(u.uid);
          vfxEvents.push({ type: 'heal', q: u.q, r: u.r, text: 'BLESSED!', color: '#fde047' });
        }
      }
      if (ability.isConcentration) {
        startConcentration(state, caster, ability.name, { targetUids: buffedUids, condId: ability.applyAllyAreaBuff.id });
      }
      state.logs.push(`🌟 ${caster.name} blessed ${buffedUids.length} ally(ies) with Concentration!`);
      return { ok: true, vfxEvents, anim: { kind: 'ability', vfxStyle, casterUid: caster.uid, fromHex: originHex, targetHex, aoeHexes: preview.hexes, bannerText: `🌟 ${ability.name}`, impacts, vfxEvents } };
    }

    // 3. Aid a Downed Ally (●)
    if (ability.isHelpAction) {
      const ally = getUnitAt(state, targetHex.q, targetHex.r, true);
      if (ally) {
        healUnit(state, ally, 1, caster);
        vfxEvents.push({ type: 'heal', q: ally.q, r: ally.r, text: 'LEVANTADO!', color: '#4ade80' });
      }
      return { ok: true, vfxEvents, anim: { kind: 'ability', vfxStyle: 'heal_water', casterUid: caster.uid, fromHex: originHex, targetHex, aoeHexes: [targetHex], bannerText: `🤝 ${caster.name} helped ${ally?.name} up!`, impacts, vfxEvents } };
    }

    // 4. Leap / Leaf Step / Arrow-Recovering Leap / Rending Leap (▲)
    if (ability.effect?.type === 'teleport' || ability.effect?.type === 'teleport_recover_arrow' || ability.effect?.type === 'tiger_leap') {
      caster.q = targetHex.q;
      caster.r = targetHex.r;
      // v3: eff.grantTempHp on teleports (spark_polarity_shift: +6 Shield).
      if (ability.effect?.grantTempHp) {
        caster.shield = Math.max(caster.shield || 0, ability.effect.grantTempHp);
        state.logs.push(`🛡️ ${caster.name} gained +${ability.effect.grantTempHp} Temp Shield from ${ability.name}!`);
      }
      recomputeFogOfWar(state);
      const destTile = state.board.tiles.get(Hex.hexKey(targetHex.q, targetHex.r));
      applySurfaceOrHazardOnEnter(state, caster, destTile, vfxEvents);

      if (ability.effect.type === 'tiger_leap' && !caster.knockedOut) {
        for (const n of Hex.hexNeighbors(targetHex)) {
          const enemy = getUnitAt(state, n.q, n.r);
          if (enemy && enemy.team !== caster.team) {
            const raw = ability.fixedDamage || 5; // ALT fixed leap damage
            const res = applyDamageToUnit(state, enemy, raw, { attacker: caster, vfxEvents });
            addOrRefreshCondition(enemy, { id: 'bleeding', duration: 2 });
            vfxEvents.push({ type: 'hit', q: enemy.q, r: enemy.r, text: `-${res.dealt} SANGRAR!`, color: '#ef4444' });
            impacts.push({ uid: enemy.uid, q: enemy.q, r: enemy.r, isHit: true });
          }
        }
      }

      state.logs.push(`💨 ${caster.name} usou ${ability.name}!`);
      checkArenaEnd(state);
      return { ok: true, vfxEvents, anim: { kind: 'ability', vfxStyle: 'teleport', casterUid: caster.uid, fromHex: originHex, targetHex, aoeHexes: [targetHex], bannerText: `💨 ${caster.name} • ${ability.name}`, impacts, vfxEvents } };
    }

    // 5. Efeitos Puros & Mecânicas Exclusivas de Classe
    if (ability.effect) {
      const eff = ability.effect;
      // v3.5 Impure: abilities that BOTH deal damage and carry an effect
      // (Commanding Strike, Leech, Tracking Shot, and Skirmish Throw's
      // grant_move_self) — the effect chain below returns before the normal
      // attack loop, so the damage is resolved here first via the standard
      // loop (conditions, splash, healOnKill, on-hit passives included),
      // then the side effect runs.
      // v3.5 Ascended: detonate_target_star (Starcaller Meteor/Comet),
      // karmic_volley and consume_karmic_debt (Karmic Archer Volley /
      // Retribution) are damage-first too — their side effects run after
      // the hit lands.
      if ((eff.type === 'commanding_strike' || eff.type === 'leech' || eff.type === 'tracking_shot' || eff.type === 'grant_move_self' || eff.type === 'karmic_volley' || eff.type === 'consume_karmic_debt' || eff.type === 'detonate_target_star') && (ability.fixedDamage || 0) > 0) {
        const dmgTarget = getUnitAt(state, targetHex.q, targetHex.r);
        const dmgHitUnits = [];
        for (const h of preview.hexes) {
          const u = getUnitAt(state, h.q, h.r);
          if (u && u.team !== caster.team) dmgHitUnits.push(u);
        }
        // v3.5 Impure: single-target splashDamage — add enemies adjacent
        // to the primary target as splash targets.
        addSplashTargets(state, caster, ability, dmgHitUnits, dmgTarget);
        // v3.5 Ascended: Karmic Volley — the volley hits EVERY enemy
        // carrying Karmic Debt within 6 (the single target chosen is only
        // the aim point). Each target's per-stack bonus is computed by
        // computePassiveBonus against its own Debt stacks.
        if (eff.type === 'karmic_volley') {
          dmgHitUnits.length = 0;
          for (const u of state.units || []) {
            if (u.team !== caster.team && !u.dead && !u.knockedOut && getCondition(u, 'karmic_debt') && Hex.hexDistance(caster, u) <= 6) dmgHitUnits.push(u);
          }
        }
        let dmgFirstBanner = '';
        if (dmgHitUnits.length > 0) {
          const wasStealthed = !!getCondition(caster, 'stealth');
          if (wasStealthed) caster.conditions = caster.conditions.filter(c => c.id !== 'stealth');
          const wasHawkeye = !!getCondition(caster, 'hawkeye');
          if (wasHawkeye && (caster.weapon?.ranged || caster.weaponRange > 1)) caster.conditions = caster.conditions.filter(c => c.id !== 'hawkeye');
          const dActx = { caster, ability, hitUnits: dmgHitUnits, vfxEvents, impacts, wasStealthed, wasHawkeye, hadOverload: false, firstBanner: '', originHex, targetHex, previewHexes: preview.hexes, vfxStyle };
          dmgFirstBanner = runAttackTargetLoop(state, dActx).firstBanner;
        }
        if (eff.type === 'leech') {
          const lh = healUnit(state, caster, eff.healFlat || 0, caster);
          if (lh > 0) {
            state.logs.push(`🩸 ${caster.name} leeched +${lh} HP from ${dmgTarget?.name || 'the target'}!`);
            vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: `+${lh} LEECH`, color: '#22c55e' });
          }
        } else if (eff.type === 'consume_karmic_debt') {
          // v3.5 Ascended: Retribution — after the hit, ALL Karmic Debt
          // on the target is consumed (removed); the per-stack bonus was
          // already baked into the hit via computePassiveBonus.
          if (dmgTarget && !dmgTarget.dead && !dmgTarget.knockedOut && getCondition(dmgTarget, 'karmic_debt')) {
            const spent = karmicDebtStacks(dmgTarget);
            dmgTarget.conditions = (dmgTarget.conditions || []).filter(c => c.id !== 'karmic_debt');
            if (state) state.logs.push(`⚖️ Retribution! ${spent} Karmic Debt consumed from ${dmgTarget.name}!`);
            if (vfxEvents) vfxEvents.push({ type: 'hit', q: dmgTarget.q, r: dmgTarget.r, text: `DEBT PAID!`, color: '#fde047' });
          }
        } else if (eff.type === 'detonate_target_star') {
          // v3.5 Ascended: Meteor / Comet — after the hit, if the target
          // is Starred, its Star detonates for 4 more damage.
          if (dmgTarget && !dmgTarget.dead && !dmgTarget.knockedOut && getCondition(dmgTarget, 'starred')) {
            detonateTargetStar(state, caster, dmgTarget, vfxEvents);
          }
        } else if (eff.type === 'tracking_shot') {
          if (dmgTarget && !dmgTarget.knockedOut && !dmgTarget.dead && getCondition(dmgTarget, 'beast_marked')) {
            const beast = state.units.find(u => u.isSummon && u.summonType === 'beastmaster_beast' && u.ownerUid === caster.uid && !u.dead && !u.knockedOut);
            if (beast && Hex.hexDistance(beast, dmgTarget) <= 1) {
              const bBasic = beast.abilities.find(a => a.isBasicAttack);
              const bSpec = bBasic ? getAbilityRollSummarySpec(beast, bBasic, dmgTarget, state) : { total: beast.fixedDamage || 6 };
              const bRes = applyDamageToUnit(state, dmgTarget, bSpec.total, { attacker: beast, damageType: bSpec.damageType || 'piercing', vfxEvents });
              state.logs.push(`🐺 Tracking Shot! ${beast.name} pounced on the Marked ${dmgTarget.name} for ${bRes.dealt} damage!`);
              vfxEvents.push({ type: 'hit', q: dmgTarget.q, r: dmgTarget.r, text: `-${bRes.dealt} TRACKED!`, color: '#22c55e' });
              impacts.push({ uid: dmgTarget.uid, q: dmgTarget.q, r: dmgTarget.r, isHit: true, isCrit: false });
            }
          }
        } else if (eff.type === 'commanding_strike') {
          if (dmgTarget && !dmgTarget.knockedOut && !dmgTarget.dead) {
            const allyRange = eff.allyRange || 3;
            const csOptions = state.units
              .filter(a => a.team === caster.team && a.uid !== caster.uid && !a.dead && !a.knockedOut && Hex.hexDistance(caster, a) <= allyRange)
              .filter(a => {
                const ab = a.abilities?.find(x => x.isBasicAttack);
                if (!ab) return false;
                return Hex.hexDistance(a, dmgTarget) <= (a.weaponRange || 1) && Hex.hasLineOfSight(state.board, a, dmgTarget);
              })
              .map(a => ({ id: a.uid, name: a.name, description: `${a.name} makes a free basic attack against ${dmgTarget.name}.` }));
            if (csOptions.length > 0) {
              pushPendingChoice(state, {
                choiceId: 'commanding_strike',
                unitUid: caster.uid, unitName: caster.name,
                title: 'Commanding Strike',
                description: `Choose an ally to make a free basic attack against ${dmgTarget.name}.`,
                options: csOptions,
                frame: { targetUid: dmgTarget.uid, casterUid: caster.uid },
              });
              state.logs.push(`🚩 ${caster.name} orders an ally to strike ${dmgTarget.name}!`);
            } else {
              state.logs.push(`🚩 ${caster.name} found no ally in range to answer the Commanding Strike.`);
            }
          }
        } else if (eff.type === 'grant_move_self') {
          const mv = eff.moveHexes || ability.moveHexes || 0;
          caster.movLeft = (caster.movLeft || 0) + mv;
          caster.maxMovThisTurn = (caster.maxMovThisTurn || 0) + mv;
          state.logs.push(`💨 ${caster.name} slips away after the throw (+${mv} movement)!`);
          vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: `+${mv} MOV!`, color: '#4ade80' });
        }
        checkArenaEnd(state);
        return { ok: true, vfxEvents, anim: buildAbilityAnim(caster, ability, originHex, targetHex, preview.hexes, vfxStyle, dmgFirstBanner, impacts, vfxEvents) };
      }
      // ALT: Dash and Disengage (generic actions) were deleted. The
      // cunning_dash_disengage effect survives as a hero/enemy ability:
      // disengage (no Opportunity Attacks) + 2 hexes of movement.
      if (eff.type === 'cunning_dash_disengage') {
        addOrRefreshCondition(caster, { id: 'disengaged', duration: 1 });
        caster.movLeft += 2;
        caster.maxMovThisTurn += 2;
        state.logs.push(`💨 ${ability.name}! ${caster.name} disengaged (no Opportunity ↺) and gained +2 hexes of movement!`);
        vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: 'EVASION +2 MOV!', color: '#4ade80' });
      } else if (eff.type === 'phalanx_fortify') {
        const wardMax = caster.maxPhalanxWard || (5 + (caster.level || 1));
        caster.shield = Math.max(caster.shield || 0, wardMax);
        let scaredCount = 0;
        for (const n of Hex.hexNeighbors(originHex)) {
          const enemy = getUnitAt(state, n.q, n.r);
          if (enemy && enemy.team !== caster.team) {
            // ALT: no save — adjacent enemies are Weakened, always.
            addOrRefreshCondition(enemy, { id: 'weakened', duration: 1 });
            scaredCount++;
            vfxEvents.push({ type: 'hit', q: enemy.q, r: enemy.r, text: 'WEAKENED!', color: '#fde047' });
          }
        }
        state.logs.push(`🛡️ ${ability.name}! ${caster.name} restored +${wardMax} Ward${scaredCount > 0 ? ` and weakened ${scaredCount} enemy(ies)` : ''}!`);
        vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: `🛡️ WARD ${wardMax}`, color: '#38bdf8' });
      } else if (eff.type === 'unbreakable_bastion') {
        caster.shield = (caster.shield || 0) + 12;
        caster.retaliationReady = true;
        addOrRefreshCondition(caster, { id: 'shield_of_faith', duration: 3 });
        state.logs.push(`🛡️✨ ${ability.name}! ${caster.name} gained +12 Guard and unlocked Iron Counter-Strike!`);
        vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: '+12 GUARD!', color: '#fde047' });
      } else if (eff.type === 'hawkeye_focus') {
        addOrRefreshCondition(caster, { id: 'hawkeye', duration: 2 });
        state.logs.push(`🎯 ${ability.name}! ${caster.name}'s next ranged attack deals +5 damage!`);
        vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: '🎯 DEADEYE!', color: '#4ade80' });
      } else if (eff.type === 'rogue_shadowstep') {
        addOrRefreshCondition(caster, { id: 'disengaged', duration: 1 });
        addOrRefreshCondition(caster, { id: 'stealth', duration: 2 });
        caster.movLeft += 1;
        caster.maxMovThisTurn += 1;
        state.logs.push(`🔮🌑 ${ability.name}! ${caster.name} became Disengaged (+1 mov) and Hidden!`);
        vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: 'HIDDEN!', color: '#c084fc' });
      } else if (eff.type === 'blood_shield_frenzy') {
        const missing = Math.max(0, caster.maxHp - caster.hp);
        const gainSh = Math.max(5, Math.floor(missing * 0.5));
        caster.shield = Math.max(caster.shield || 0, gainSh);
        caster.freeExtraAttacks = (caster.freeExtraAttacks || 0) + 1;
        state.logs.push(`🩸🔥 ${ability.name}! ${caster.name} turned their wounds into +${gainSh} Shield and gained +1 Free Attack!`);
        vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: `+${gainSh} SHIELD & +1 ATK!`, color: '#f97316' });
      } else if (eff.type === 'command_ally_strike') {
        const ally = getUnitAt(state, targetHex.q, targetHex.r, false);
        if (ally && ally.team === caster.team) {
          ally.shield = Math.max(ally.shield || 0, 5);
          const allyBasic = ally.abilities.find(a => a.isBasicAttack);
          const inAllyRange = state.units
            .filter(e => e.team !== ally.team && !e.dead && !e.knockedOut && isUnitVisibleToHeroes(state, e))
            .filter(e => Hex.hexDistance(ally, e) <= (ally.weaponRange || 1) && Hex.hasLineOfSight(state.board, ally, e))
            .sort((a, b) => a.hp - b.hp);
          if (allyBasic && inAllyRange.length > 0) {
            const foe = inAllyRange[0];
            const aSpec = getAbilityRollSummarySpec(ally, allyBasic, foe, state);
            const rStrike = applyDamageToUnit(state, foe, aSpec.total, { attacker: ally, damageType: aSpec.damageType, vfxEvents });
            state.logs.push(`🚩⚔️ CAPTAIN'S ORDER! ${ally.name} gained +5 Shield and attacked ${foe.name} immediately (-${rStrike.dealt} HP)!`);
            vfxEvents.push({ type: 'heal', q: ally.q, r: ally.r, text: '🚩 TO ARMS!', color: '#fde047' });
            vfxEvents.push({ type: 'hit', q: foe.q, r: foe.r, text: `-${rStrike.dealt} COMMAND!`, color: '#f87171' });
            impacts.push({ uid: foe.uid, q: foe.q, r: foe.r, isHit: true, isCrit: false });
          } else {
            addOrRefreshCondition(ally, { id: 'blessed', duration: 2 });
            ally.freeExtraAttacks = Math.max(ally.freeExtraAttacks || 0, 1);
            state.logs.push(`🚩 ${caster.name} inspired ${ally.name}: +5 Shield, Blessing and +1 Extra Attack on their turn!`);
            vfxEvents.push({ type: 'heal', q: ally.q, r: ally.r, text: '🚩 +1 ATK NEXT TURN!', color: '#fde047' });
          }
          checkArenaEnd(state);
        }
      } else if (eff.type === 'indomitable_ward') {
        const sh = 6 + (caster.level || 1);
        caster.shield = Math.max(caster.shield || 0, sh);
        caster.conditions = caster.conditions.filter(c => !['bleeding', 'poisoned', 'frightened', 'hamstrung', 'sundered', 'hex_curse'].includes(c.id));
        state.logs.push(`🛡️ ${ability.name}! ${caster.name} gained +${sh} Temporary Shield and cleansed debuffs!`);
        vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: `+${sh} SHIELD!`, color: '#fde047' });
      } else if (eff.type === 'rage') {
        addOrRefreshCondition(caster, { id: 'raging', duration: 3 });
        state.logs.push(`💢🩸 RAGING! ${caster.name} paid in blood to enter Fury (-50% physical damage, +2 damage and +1 mov)!`);
        vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: 'RAGING!', color: '#ef4444' });
      } else if (eff.type === 'armor_agathys' || eff.type === 'agathys_pact') {
        const sh = eff.type === 'agathys_pact' ? 10 + (caster.level || 1) : 6 + 2 * (caster.level || 1);
        caster.shield = Math.max(caster.shield || 0, sh);
        addOrRefreshCondition(caster, { id: 'agathys', duration: 3 });
        state.logs.push(`🌑 ${ability.name}! ${caster.name} gained +${sh} retaliatory Shadow Shield (7 shadow on melee attackers)!`);
        vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: `+${sh} MANTO SOMBRIO!`, color: '#c084fc' });
      } else if (eff.type === 'action_surge') {
        caster.actionsLeft += 1;
        state.logs.push(`⚡ ACTION SURGE! ${caster.name} gained +1 Action (🟢 ●) this turn!`);
        vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: '+1 ACTION ●!', color: '#4ade80' });
      } else if (eff.type === 'quicken_spell') {
        addOrRefreshCondition(caster, { id: 'quickened', duration: 1 });
        state.logs.push(`⚡ Quickened Spell! ${caster.name}'s next spell will cost a Bonus Action (🟠 ▲)!`);
        vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: 'QUICKENED SPELL!', color: '#fde047' });
      } else if (eff.type === 'hide_stealth') {
        if (isThreatenedInMelee(state, caster)) {
          state.logs.push(`👁️ ${caster.name} tried to Hide, but is ⚠️ Threatened in melee!`);
          vfxEvents.push({ type: 'miss', q: caster.q, r: caster.r, text: 'THREATENED!', color: '#f87171' });
        } else {
          addOrRefreshCondition(caster, { id: 'stealth', duration: 2 });
          state.logs.push(`🌑 ${caster.name} hid in the shadows!`);
          vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: 'HIDDEN', color: '#38bdf8' });
        }
      } else if (eff.type === 'heal_and_ward') {
        const target = getUnitAt(state, targetHex.q, targetHex.r, true) || caster;
        const healFlat = eff.healFlat !== undefined ? eff.healFlat : (eff.healDice ? fixedDiceAvg(eff.healDice) : 4);
        const healed = healUnit(state, target, healFlat, caster);
        const ward = eff.wardAmount || 4;
        target.shield = Math.max(target.shield || 0, ward);
        target.conditions = target.conditions.filter(c => c.id !== 'sundered');
        state.logs.push(`✨ ${caster.name} healed ${target.name} on the front line (+${healed} HP and +${ward} Shield)!`);
        vfxEvents.push({ type: 'heal', q: target.q, r: target.r, text: `+${healed} HP & +${ward}🛡️`, color: '#fde047' });
      } else if (eff.type === 'heal') {
        const target = getUnitAt(state, targetHex.q, targetHex.r, true) || caster;
        const wasDowned = target.knockedOut;
        const spec = getAbilityRollSummarySpec(caster, ability);
        const healed = healUnit(state, target, spec.healFlat || 0, caster);
        target.conditions = target.conditions.filter(c => !['bleeding', 'frightened'].includes(c.id));
        if (eff.grantTempHp) target.shield = Math.max(target.shield || 0, eff.grantTempHp);
        if (eff.cleanseOneCondition) {
          const debuff = target.conditions.find(c => DEBUFF_CONDITIONS.includes(c.id));
          if (debuff) {
            target.conditions = target.conditions.filter(c => c.id !== debuff.id);
            state.logs.push(`✨ ${caster.name} cleansed ${CONDITION_META[debuff.id]?.name || debuff.id} from ${target.name}!`);
          }
        }
        if (ability.extraTargets) {
          const others = state.units.filter(u => u.team === caster.team && !u.dead && u.uid !== target.uid && u.uid !== caster.uid && Hex.hexDistance(caster, u) <= (ability.range || 3)).slice(0, ability.extraTargets);
          for (const other of others) healUnit(state, other, spec.healFlat || 0, caster);
        }
        state.logs.push(`🌿 ${caster.name} used ${ability.name} on ${target.name}: +${healed} HP!`);
        vfxEvents.push({ type: 'heal', q: target.q, r: target.r, text: `+${healed} HP`, color: '#22c55e' });
      } else if (eff.type === 'mass_heal') {
        const spec = getAbilityRollSummarySpec(caster, ability);
        for (const ally of state.units) {
          if (ally.team === caster.team && !ally.dead) {
            if (eff.radius && Hex.hexDistance(caster, ally) > eff.radius) continue;
            const healed = healUnit(state, ally, spec.healFlat || 0, caster);
            if (healed > 0) vfxEvents.push({ type: 'heal', q: ally.q, r: ally.r, text: `+${healed} HP`, color: '#22c55e' });
          }
        }
        state.logs.push(`🌟 ${caster.name} healed the party with ${ability.name}!`);
      } else if (eff.type === 'commander_strike') {
        const ally = getUnitAt(state, targetHex.q, targetHex.r, false);
        if (ally && ally.team === caster.team) {
          const allyBasic = ally.abilities.find(a => a.isBasicAttack);
          const inAllyRange = state.units
            .filter(e => e.team !== ally.team && !e.dead && !e.knockedOut && isUnitVisibleToHeroes(state, e))
            .filter(e => Hex.hexDistance(ally, e) <= (ally.weaponRange || 1) && Hex.hasLineOfSight(state.board, ally, e))
            .sort((a, b) => a.hp - b.hp);
          if (allyBasic && inAllyRange.length > 0) {
            const foe = inAllyRange[0];
            const aSpec = getAbilityRollSummarySpec(ally, allyBasic, foe, state);
            const bonus = eff.bonusDice ? fixedDiceAvg(eff.bonusDice) : 0;
            const rStrike = applyDamageToUnit(state, foe, aSpec.total + bonus, { attacker: ally, damageType: aSpec.damageType, vfxEvents });
            state.logs.push(`🚩⚔️ COMMAND! ${ally.name} struck ${foe.name} on ${caster.name}'s order (-${rStrike.dealt} HP)!`);
            vfxEvents.push({ type: 'hit', q: foe.q, r: foe.r, text: `-${rStrike.dealt} COMMAND!`, color: '#f87171' });
            impacts.push({ uid: foe.uid, q: foe.q, r: foe.r, isHit: true, isCrit: false });
          } else {
            addOrRefreshCondition(ally, { id: 'blessed', duration: 2 });
            ally.freeExtraAttacks = Math.max(ally.freeExtraAttacks || 0, 1);
            state.logs.push(`🚩 ${caster.name} inspired ${ally.name}: Blessing and +1 Extra Attack on their turn!`);
            vfxEvents.push({ type: 'heal', q: ally.q, r: ally.r, text: '🚩 +1 ATTACK NEXT TURN!', color: '#fde047' });
          }
          checkArenaEnd(state);
        }
      } else if (eff.type === 'mass_heal_and_haste') {
        const healFlat = eff.healFlat !== undefined ? eff.healFlat : fixedDiceAvg(eff.healDice || '2d6');
        for (const ally of state.units) {
          if (ally.team === caster.team && !ally.dead) {
            const healed = healUnit(state, ally, healFlat, caster);
            if (healed > 0) vfxEvents.push({ type: 'heal', q: ally.q, r: ally.r, text: `+${healed} HP`, color: '#22c55e' });
          }
        }
        if (ability.grantAllyHaste) {
          for (const ally of state.units) if (ally.team === caster.team && !ally.dead) addOrRefreshCondition(ally, { id: 'hasted', duration: 2 });
        } else {
          addOrRefreshCondition(caster, { id: 'hasted', duration: 2 });
        }
        state.logs.push(`⚡ ${caster.name} rallied the party with ${ability.name}: healed allies and gained Haste!`);
      } else if (eff.type === 'werebeast_form') {
        const sh = 8 + (caster.level || 1);
        caster.shield = Math.max(caster.shield || 0, sh);
        addOrRefreshCondition(caster, { id: 'raging', duration: 3 });
        caster.movLeft += 1;
        caster.maxMovThisTurn += 1;
        state.logs.push(`🐺 ${caster.name} shifted into Were-Beast form: +${sh} Temp HP, Fury and +1 movement for 3 turns!`);
        vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: 'WERE-BEAST FORM!', color: '#f97316' });
      } else if (eff.type === 'heal_and_action_surge') {
        const healed = healUnit(state, caster, eff.healFlat || 14, caster);
        caster.shield = Math.max(caster.shield || 0, 8);
        caster.actionsLeft += 1;
        // v3 tree upgrade applyBuff (hasted): the surge also hastes you.
        if (ability.applyBuff) addOrRefreshCondition(caster, { ...ability.applyBuff, spellName: ability.name });
        state.logs.push(`🧬 ${caster.name} evolved with ${ability.name}: +${healed} HP, +8 Carapace Shield and +1 Action!`);
        vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: `+${healed} HP & +1 ACTION!`, color: '#22c55e' });
      } else if (eff.type === 'party_mass_heal') {
        const healFlat = eff.healFlat !== undefined ? eff.healFlat : fixedDiceAvg(eff.healDice || '2d8');
        for (const ally of state.units) {
          if (ally.team === caster.team && !ally.dead) {
            const healed = healUnit(state, ally, healFlat, caster);
            if (healed > 0) {
              ally.shield = Math.max(ally.shield || 0, eff.grantTempHp || 6);
              vfxEvents.push({ type: 'heal', q: ally.q, r: ally.r, text: `+${healed} HP`, color: '#22c55e' });
            }
          }
        }
        if (ability.grantAllyHaste) {
          for (const ally of state.units) if (ally.team === caster.team && !ally.dead) addOrRefreshCondition(ally, { id: 'hasted', duration: 2 });
        }
        state.logs.push(`🌟 ${caster.name} renewed the whole party with ${ability.name}!`);
      } else if (eff.type === 'teleport_and_hide') {
        if (!getUnitAt(state, targetHex.q, targetHex.r, true)) {
          caster.q = targetHex.q;
          caster.r = targetHex.r;
          recomputeFogOfWar(state);
        }
        addOrRefreshCondition(caster, { id: 'disengaged', duration: 1 });
        addOrRefreshCondition(caster, { id: 'stealth', duration: 2 });
        state.logs.push(`🌑 ${caster.name} slipped away with ${ability.name} and vanished into Stealth!`);
        vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: 'HIDDEN (ADVANTAGE)', color: '#38bdf8' });
      } else if (eff.type === 'leap_strike') {
        const target = getUnitAt(state, targetHex.q, targetHex.r);
        if (target && target.team !== caster.team) {
          let dest = null;
          for (const n of Hex.hexNeighbors(target)) {
            const t = state.board.tiles.get(Hex.hexKey(n.q, n.r));
            if (t && !t.blocked && !getUnitAt(state, n.q, n.r, true)) {
              if (!dest || Hex.hexDistance(caster, n) < Hex.hexDistance(caster, dest)) dest = n;
            }
          }
          if (dest) {
            caster.q = dest.q;
            caster.r = dest.r;
            recomputeFogOfWar(state);
          }
          const raw = (ability.fixedDamage || 0) + (eff.bonusDamageFlat || 0);
          const rHit = applyDamageToUnit(state, target, raw, { attacker: caster, damageType: ability.damageType || 'radiant', vfxEvents });
          if (eff.knockProne) addOrRefreshCondition(target, { id: 'prone', duration: 1 });
          // v3.5 Ascended: leaps bypass the normal attack loop, so apply
          // the ability's on-hit condition here (Pounce: Bleeding 2) plus
          // Predator's Instinct for the Wildshaper (Beast: Bleeding 2 —
          // same condition, so it just refreshes the duration).
          if (ability.onHitCondition && !target.knockedOut && !target.dead) addOrRefreshCondition(target, withTaunter(caster, ability.onHitCondition));
          if (!target.knockedOut && !target.dead) applyPredatorInstinct(state, caster, target, ability);
          // v3.5 Ascended: Skyfall — a leap creates a Radiant Well at the
          // landing hex (one at a time; a new leap replaces the old Well).
          if (ability.createsRadiantWell) {
            const well = createRadiantWell(state, caster);
            if (well) state.logs.push(`☀️ A Radiant Well opens where ${caster.name} landed (allies inside deal +2 damage)!`);
          }
          state.logs.push(`💥 ${caster.name} crashed down on ${target.name} with ${ability.name} (-${rHit.dealt} HP${eff.knockProne ? ', knocked Prone' : ''})!`);
          vfxEvents.push({ type: 'hit', q: target.q, r: target.r, text: `-${rHit.dealt} LEAP!`, color: '#fde047' });
          impacts.push({ uid: target.uid, q: target.q, r: target.r, isHit: true, isCrit: false });
          checkArenaEnd(state);
        }
      } else if (eff.type === 'skyfall_strike') {
        // v3.5 Ascended: Skyfall Strike (Dawnwing) — leap to any hex, slam
        // down for fixedDamage to all enemies within 1 hex of the landing
        // hex, then a Radiant Well opens there.
        caster.q = targetHex.q;
        caster.r = targetHex.r;
        recomputeFogOfWar(state);
        const destTile = state.board.tiles.get(Hex.hexKey(targetHex.q, targetHex.r));
        applySurfaceOrHazardOnEnter(state, caster, destTile, vfxEvents);
        if (!caster.knockedOut) {
          for (const n of Hex.hexNeighbors(targetHex)) {
            const enemy = getUnitAt(state, n.q, n.r);
            if (enemy && enemy.team !== caster.team) {
              const rHit = applyDamageToUnit(state, enemy, ability.fixedDamage || 0, { attacker: caster, damageType: 'radiant', vfxEvents });
              state.logs.push(`💥 ${caster.name} crashed down on ${enemy.name} with ${ability.name} (-${rHit.dealt} HP)!`);
              vfxEvents.push({ type: 'hit', q: enemy.q, r: enemy.r, text: `-${rHit.dealt} SKYFALL!`, color: '#fde047' });
              impacts.push({ uid: enemy.uid, q: enemy.q, r: enemy.r, isHit: true, isCrit: false });
            }
          }
          if (ability.createsRadiantWell) {
            const well = createRadiantWell(state, caster);
            if (well) state.logs.push(`☀️ A Radiant Well opens where ${caster.name} landed (allies inside deal +2 damage)!`);
          }
          checkArenaEnd(state);
        }
      } else if (eff.type === 'woodfolk_camouflage') {
        addOrRefreshCondition(caster, { id: 'disengaged', duration: 1 });
        addOrRefreshCondition(caster, { id: 'stealth', duration: 2 });
        const sh = eff.grantTempHp || 4;
        caster.shield = Math.max(caster.shield || 0, sh);
        state.logs.push(`🍃 ${caster.name} blended into the surroundings with ${ability.name}: Hidden, Disengaged and +${sh} Shield!`);
        vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: 'CAMOUFLAGED!', color: '#4ade80' });
      } else if (eff.type === 'second_wind') {
        const healed = healUnit(state, caster, 6 + (caster.level || 1), caster); // ALT fixed: 1d10 avg (6) + level
        caster.shield = Math.max(caster.shield || 0, 4);
        state.logs.push(`💨 ${caster.name} drew a Second Wind: +${healed} HP and +4 Brace Shield!`);
        vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: `+${healed} HP`, color: '#22c55e' });
      } else if (eff.type === 'single_heal_and_haste') {
        const target = getUnitAt(state, targetHex.q, targetHex.r, true) || caster;
        const healed = healUnit(state, target, eff.healFlat !== undefined ? eff.healFlat : fixedDiceAvg(eff.healDice || '3d6'), caster);
        addOrRefreshCondition(target, { id: 'hasted', duration: 2 });
        state.logs.push(`⚗️ ${caster.name} gave ${target.name} ${ability.name}: +${healed} HP and Haste!`);
        vfxEvents.push({ type: 'heal', q: target.q, r: target.r, text: `+${healed} HP & HASTE!`, color: '#22c55e' });
      } else if (eff.type === 'grant_shield') {
        const target = getUnitAt(state, targetHex.q, targetHex.r, true) || caster;
        target.shield = Math.max(target.shield || 0, eff.shieldFlat || 0);
        state.logs.push(`🛡️ ${caster.name} shielded ${target.name} with ${ability.name} (+${eff.shieldFlat || 0} Temp Shield)!`);
        vfxEvents.push({ type: 'heal', q: target.q, r: target.r, text: `+${eff.shieldFlat || 0}🛡️`, color: '#38bdf8' });
      } else if (eff.type === 'overclock_core') {
        // ALT redesign: Overclock Core (skill bar) — Overclocked until end of
        // turn (+1 Bonus Action, +4 damage); Overheated follows (endUnitTurn).
        addOrRefreshCondition(caster, { id: 'overclocked', duration: 1 });
        caster.bonusActionsLeft = (caster.bonusActionsLeft || 0) + 1;
        state.logs.push(`⚡ Overclock Core! ${caster.name} is Overclocked (+1 Bonus Action, +4 damage until end of turn)!`);
        vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: 'OVERCLOCKED!', color: '#fb923c' });
      } else if (eff.type === 'siege_mode_toggle') {
        // ALT redesign: Siege Mode toggle — immobile, +2 damage, +1 range.
        caster._siegeMode = !caster._siegeMode;
        if (caster._siegeMode) {
          caster.movLeft = 0;
          state.logs.push(`🏰 Siege Mode ON! ${caster.name} plants itself: cannot move, +2 damage, +1 range!`);
          vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: 'SIEGE MODE!', color: '#c084fc' });
        } else {
          state.logs.push(`🏰 Siege Mode OFF! ${caster.name} is mobile again.`);
          vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: 'MOBILE!', color: '#c084fc' });
        }
      } else if (eff.type === 'master_brewer') {
        // ALT redesign: Master Brewer — choose one tonic for the whole party.
        pushPendingChoice(state, {
          choiceId: 'master_brewer',
          unitUid: caster.uid, unitName: caster.name,
          title: 'Master Brewer',
          description: 'Choose a tonic for your whole party (1 charge per arena).',
          options: [
            { id: 'vitality', name: 'Vitality Tonic', description: '+6 HP to all allies.' },
            { id: 'swiftness', name: 'Swiftness Tonic', description: '+2 movement to all allies until end of arena.' },
            { id: 'iron', name: 'Iron Tonic', description: '+4 Temp Shield to all allies.' },
          ],
        });
        state.logs.push(`⚗️ ${caster.name} brews a tonic for the party...`);
      } else if (eff.type === 'war_doctrine') {
        // v3.5 Impure: War Doctrine (skill bar, 1 charge/arena) — choose
        // one doctrine for the whole party until end of arena. Options are
        // ordered [assault, fortify, swift] so the naive driver (which
        // drains choices picking options[0]) picks Assault.
        pushPendingChoice(state, {
          choiceId: 'war_doctrine',
          unitUid: caster.uid, unitName: caster.name,
          title: 'War Doctrine',
          description: 'Choose one doctrine for the whole party until end of arena.',
          options: [
            { id: 'assault', name: 'Assault (+1 damage to all allies)', description: 'All allies deal +1 damage.' },
            { id: 'fortify', name: 'Fortify (+2 Temp Shield at the start of each ally turn)', description: 'All allies gain +2 Temp Shield at the start of their turn.' },
            { id: 'swift', name: 'Swift (+1 movement to all allies)', description: 'All allies gain +1 movement.' },
          ],
        });
        state.logs.push(`🚩 ${caster.name} declares a War Doctrine for the party...`);
      } else if (eff.type === 'unstable_surge') {
        // v3.5 Impure: Unstable Surge (skill bar, 1 charge/arena) — until
        // end of turn, attacks deal +3 damage and apply Irradiated
        // (see computePassiveFlat + applyOnHitPassives; cleared in
        // endUnitTurn / beginUnitTurn).
        caster._unstableSurge = true;
        state.logs.push(`☢️ Unstable Surge! ${caster.name}'s attacks deal +3 damage and apply Irradiated until end of turn!`);
        vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: '☢️ UNSTABLE SURGE!', color: '#84cc16' });
      } else if (eff.type === 'mass_shield') {
        // v3.5 Impure: Rallying Cry — all allies within radius gain
        // shieldFlat Temp Shield (mirrors mass_heal).
        const msRadius = eff.radius || 4;
        const msShield = eff.shieldFlat || 0;
        let msN = 0;
        for (const ally of state.units) {
          if (ally.team !== caster.team || ally.dead || ally.knockedOut) continue;
          if (Hex.hexDistance(caster, ally) > msRadius) continue;
          ally.shield = (ally.shield || 0) + msShield;
          msN++;
          vfxEvents.push({ type: 'heal', q: ally.q, r: ally.r, text: `+${msShield}🛡️`, color: '#38bdf8' });
        }
        state.logs.push(`🛡️ ${caster.name} rallied ${msN} ${msN === 1 ? 'ally' : 'allies'} with ${ability.name} (+${msShield} Temp Shield)!`);
      } else if (eff.type === 'pet_strike') {
        // v3.5 Impure: Goblin Gambit / Sic 'Em — the caster's pet moves up
        // to moveHexes toward the target (off-turn movement never provokes
        // OA), stopping adjacent, then attacks it. Damage: the effect's
        // explicit damage field, else the ability's fixedDamage, else the
        // pet's basic damage.
        const psTarget = getUnitAt(state, targetHex.q, targetHex.r);
        const pet = state.units.find(u => u.isSummon && u.ownerUid === caster.uid && u.summonType === (eff.petType || 'goblin_squire') && !u.dead && !u.knockedOut);
        if (!psTarget || psTarget.team === caster.team) {
          state.logs.push(`🐾 ${caster.name} had no enemy to send the pet against with ${ability.name}.`);
        } else if (!pet) {
          state.logs.push(`🐾 ${caster.name}'s pet is not on the field — ${ability.name} fizzles!`);
          vfxEvents.push({ type: 'miss', q: caster.q, r: caster.r, text: 'NO PET!', color: '#f87171' });
        } else {
          const reached = moveTowardForCharge(state, pet, psTarget, eff.moveHexes || 4, vfxEvents, { noOA: true });
          if (!pet.knockedOut && !pet.dead && reached) {
            const pBasic = pet.abilities.find(a => a.isBasicAttack);
            const pSpec = pBasic ? getAbilityRollSummarySpec(pet, pBasic, psTarget, state) : { total: pet.fixedDamage || 3 };
            const pDmg = eff.damage !== undefined ? eff.damage : ((ability.fixedDamage || 0) > 0 ? ability.fixedDamage : pSpec.total);
            const pRes = applyDamageToUnit(state, psTarget, pDmg, { attacker: pet, damageType: pSpec.damageType || 'piercing', vfxEvents });
            state.logs.push(`🐾 ${pet.name} struck ${psTarget.name} for ${pRes.dealt} damage on ${caster.name}'s orders!`);
            vfxEvents.push({ type: 'hit', q: psTarget.q, r: psTarget.r, text: `-${pRes.dealt} PET!`, color: '#f87171' });
            impacts.push({ uid: psTarget.uid, q: psTarget.q, r: psTarget.r, isHit: true, isCrit: false });
            checkArenaEnd(state);
          } else if (!pet.knockedOut && !pet.dead) {
            state.logs.push(`🐾 ${pet.name} could not reach ${psTarget.name} with ${ability.name}!`);
          }
        }
      } else if (eff.type === 'flanking_orders') {
        // v3.5 Impure: Flanking Orders — one ally within range moves up to
        // moveHexes toward the nearest living enemy (off-turn movement
        // never provokes OA). Auto-move: the target ally is chosen by the
        // ability's target, the destination by the engine. Partial move:
        // the ally moves as far as it can even when it cannot reach the
        // enemy within moveHexes (moveTowardPartial, not the charge path).
        const foAlly = getUnitAt(state, targetHex.q, targetHex.r, false);
        if (foAlly && foAlly.team === caster.team && foAlly.uid !== caster.uid) {
          const nearest = state.units.filter(e => e.team !== caster.team && !e.dead && !e.knockedOut).sort((a, b) => Hex.hexDistance(foAlly, a) - Hex.hexDistance(foAlly, b))[0];
          if (nearest) {
            const beforeQ = foAlly.q, beforeR = foAlly.r;
            moveTowardPartial(state, foAlly, nearest, eff.moveHexes || 3, vfxEvents, { noOA: true });
            const didMove = foAlly.q !== beforeQ || foAlly.r !== beforeR;
            state.logs.push(`🚩 ${caster.name} ordered ${foAlly.name} to flank ${nearest.name} (${didMove ? 'moved into position' : 'could not move'})!`);
            vfxEvents.push({ type: 'heal', q: foAlly.q, r: foAlly.r, text: 'FLANK!', color: '#4ade80' });
          } else {
            state.logs.push(`🚩 ${caster.name} found no enemy for ${foAlly.name} to flank!`);
          }
        }
      } else if (eff.type === 'war_banner') {
        // v3.5 Impure: War Banner — plant a banner at the targeted hex;
        // allies within radius of it deal +2 damage until untilRound
        // (see computePassiveFlat). Expired banners are ignored lazily.
        state._warBanners = state._warBanners || [];
        state._warBanners.push({ q: targetHex.q, r: targetHex.r, team: caster.team, radius: eff.radius || 3, untilRound: state.round + (eff.duration || 3) });
        state.logs.push(`🚩 ${caster.name} planted a War Banner! Allies within ${eff.radius || 3} hexes deal +2 damage for ${eff.duration || 3} turns!`);
        vfxEvents.push({ type: 'heal', q: targetHex.q, r: targetHex.r, text: '🚩 WAR BANNER!', color: '#fde047' });
      } else if (eff.type === 'blood_tithe') {
        // v3.5 Impure: Blood Tithe — drain HP from an ally (direct HP
        // loss, NOT an attack: it ignores Temp Shield and never triggers
        // thorns/reactions — it is blood magic, not a strike), then heal
        // the caster. The 1-HP floor was already enforced before costs
        // were spent (see the pre-spend guard above executeAbility).
        const btAlly = getUnitAt(state, targetHex.q, targetHex.r, false);
        const btDrain = eff.drain || 0;
        const btHeal = eff.heal || 0;
        if (btAlly && btAlly.team === caster.team && btAlly.uid !== caster.uid) {
          btAlly.hp = Math.max(1, btAlly.hp - btDrain);
          const btHg = healUnit(state, caster, btHeal, caster);
          state.logs.push(`🩸 Blood Tithe! ${caster.name} drained ${btDrain} HP from ${btAlly.name} and recovered +${btHg} HP!`);
          vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: `+${btHg} BLOOD TITHE`, color: '#ef4444' });
        }
      } else if (eff.type === 'call_beast') {
        // v3.5 Impure: Call the Beast — if the Beast is dead/missing,
        // revive/summon it at full HP on an empty hex adjacent to the
        // caster (reusing the dead unit when it still exists on the
        // board); if alive, heal it to full HP.
        const cbPetType = eff.petType || 'beastmaster_beast';
        let cbPet = state.units.find(u => u.isSummon && u.ownerUid === caster.uid && u.summonType === cbPetType && !u.dead && !u.knockedOut);
        if (cbPet) {
          const cbHg = healUnit(state, cbPet, cbPet.maxHp - cbPet.hp, caster);
          state.logs.push(`🐺 ${caster.name} called ${cbPet.name} — restored to full HP (+${cbHg})!`);
          vfxEvents.push({ type: 'heal', q: cbPet.q, r: cbPet.r, text: '🐺 CALLED!', color: '#4ade80' });
        } else {
          const cbHex = findEmptyHexNear(state, caster, 2);
          const deadPet = state.units.find(u => u.isSummon && u.ownerUid === caster.uid && u.summonType === cbPetType && u.dead);
          if (deadPet && cbHex) {
            deadPet.dead = false; deadPet.knockedOut = false;
            deadPet.hp = deadPet.maxHp; deadPet.shield = 0;
            deadPet.q = cbHex.q; deadPet.r = cbHex.r;
            deadPet.conditions = [];
            if (!state.turnOrder.some(u => u.uid === deadPet.uid)) {
              const ci = state.turnOrder.findIndex(u => u.uid === caster.uid);
              if (ci >= 0) state.turnOrder.splice(ci + 1, 0, deadPet); else state.turnOrder.push(deadPet);
            }
            cbPet = deadPet;
          } else if (cbHex) {
            cbPet = instantiateSummonUnit(state, caster, cbPetType, cbHex);
            state.units.push(cbPet);
            const ci = state.turnOrder.findIndex(u => u.uid === caster.uid);
            if (ci >= 0) state.turnOrder.splice(ci + 1, 0, cbPet); else state.turnOrder.push(cbPet);
          }
          if (cbPet) {
            state.logs.push(`🐺 ${caster.name} called ${cbPet.name} back to the fight at full HP!`);
            vfxEvents.push({ type: 'heal', q: cbPet.q, r: cbPet.r, text: '🐺 CALLED!', color: '#4ade80' });
          } else {
            state.logs.push(`🐺 ${caster.name} found no free hex to call the Beast!`);
          }
        }
      } else if (eff.type === 'revive_ally') {
        // v3.5 Impure: Reconstruct — revive a downed ally at a fraction
        // of max HP (healUnit clears the downed state when hp > 0).
        const rvAlly = getUnitAt(state, targetHex.q, targetHex.r, true);
        if (rvAlly && rvAlly.team === caster.team && rvAlly.knockedOut) {
          const rvFrac = eff.fraction || 0.5;
          const rvHg = healUnit(state, rvAlly, Math.floor(rvAlly.maxHp * rvFrac), caster);
          state.logs.push(`✨ ${caster.name} reconstructed ${rvAlly.name} (+${rvHg} HP)!`);
          vfxEvents.push({ type: 'heal', q: rvAlly.q, r: rvAlly.r, text: `+${rvHg} HP RECONSTRUCTED!`, color: '#22c55e' });
        }
      } else if (eff.type === 'grant_move_self') {
        // v3.5 Impure: Shadowstep (no-damage case) — the caster gains
        // moveHexes of movement. (The damaging case, Skirmish Throw, is
        // handled by the damage+effect block above.)
        const gm = eff.moveHexes || ability.moveHexes || 0;
        caster.movLeft = (caster.movLeft || 0) + gm;
        caster.maxMovThisTurn = (caster.maxMovThisTurn || 0) + gm;
        state.logs.push(`💨 ${caster.name} gained +${gm} movement with ${ability.name}!`);
        vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: `+${gm} MOV!`, color: '#4ade80' });
      } else if (eff.type === 'charge_strike') {
        // ALT balance (2026-12-06): Charge — move up to chargeHexes (3)
        // toward the target, stopping adjacent, then strike with the
        // ability's damage and on-hit condition. Charge movement follows
        // normal OA rules; if an OA knocks the caster out mid-charge, the
        // strike never lands (the effect block returns without damage).
        const chTarget = getUnitAt(state, targetHex.q, targetHex.r);
        if (chTarget && chTarget.team !== caster.team) {
          const reached = moveTowardForCharge(state, caster, chTarget, eff.chargeHexes || 3, vfxEvents);
          if (!caster.knockedOut && !caster.dead && reached) {
            const spec = getAbilityRollSummarySpec(caster, ability, chTarget, state);
            caster.attacksMade = (caster.attacksMade || 0) + 1;
            const rHit = applyDamageToUnit(state, chTarget, spec.total, { attacker: caster, damageType: spec.damageType, vfxEvents });
            let condName = null;
            if (ability.onHitCondition) {
              const condSpec = ability.onHitCondition.id === 'taunted'
                ? { ...ability.onHitCondition, taunterUid: caster.uid }
                : ability.onHitCondition;
              condName = addOrRefreshCondition(chTarget, condSpec);
            }
            if (ability.overclockedApplyCondition && getCondition(caster, 'overclocked')) {
              addOrRefreshCondition(chTarget, ability.overclockedApplyCondition);
            }
            // v3.5 Impure: passive on-hit effects (Hunter's Mark, Unstable
            // Surge) and healOnKill also apply on charge strikes.
            applyOnHitPassives(state, caster, chTarget, vfxEvents);
            if ((chTarget.dead || chTarget.knockedOut) && ability.healOnKill && !caster.knockedOut) {
              const kh = healUnit(state, caster, ability.healOnKill, caster);
              if (kh > 0) state.logs.push(`🩸 ${caster.name} feasts on the kill (+${kh} HP)!`);
            }
            if (rHit.dealt > 0 && !caster.knockedOut) {
              // ALT redesign parity with the standard attack loop: Momentum
              // is spent on the first attack after moving 3+ hexes (a charge
              // that detours around terrain can trigger it).
              if (!caster._momentumUsed && (caster.walkedThisTurn || 0) >= 3 && passiveEffectsOfType(caster, 'momentum').length) caster._momentumUsed = true;
              dispatchMechanic(state, 'on_hit', { unit: caster, target: chTarget, vfxEvents });
              if (!caster._damagedUids) caster._damagedUids = [];
              if (!caster._damagedUids.includes(chTarget.uid)) caster._damagedUids.push(chTarget.uid);
            }
            state.logs.push(`💥 ${caster.name} charged ${chTarget.name} with ${ability.name} (-${rHit.dealt} HP${condName ? `, ${condName}` : ''})!`);
            vfxEvents.push({ type: 'hit', q: chTarget.q, r: chTarget.r, text: `-${rHit.dealt} CHARGE!`, color: '#f87171' });
            impacts.push({ uid: chTarget.uid, q: chTarget.q, r: chTarget.r, isHit: true, isCrit: false });
            checkArenaEnd(state);
          } else if (!caster.knockedOut && !caster.dead) {
            state.logs.push(`💨 ${caster.name} could not reach ${chTarget.name} with ${ability.name} — no adjacent hex within reach!`);
          }
        }
      } else if (eff.type === 'cleanse_allies') {
        // ALT redesign: Mending Mist — cleanse all conditions from allies
        // within radius (caster included).
        const radius = eff.radius || 3;
        let n = 0;
        for (const ally of state.units) {
          if (ally.team !== caster.team || ally.dead || ally.knockedOut) continue;
          if (Hex.hexDistance(caster, ally) > radius) continue;
          const before = ally.conditions.length;
          ally.conditions = ally.conditions.filter(c => !DEBUFF_CONDITIONS.includes(c.id));
          if (ally.conditions.length < before) {
            n++;
            if (eff.healFlat) healUnit(state, ally, eff.healFlat, caster);
            vfxEvents.push({ type: 'heal', q: ally.q, r: ally.r, text: 'CLEANSED!', color: '#4ade80' });
          } else if (eff.healFlat) {
            healUnit(state, ally, eff.healFlat, caster);
          }
        }
        state.logs.push(`🌿 ${caster.name} cleansed ${n} ${n === 1 ? 'ally' : 'allies'} with ${ability.name}!`);
      } else if (eff.type === 'temporal_echo') {
        const gain = eff.bonusMovement || 3;
        caster.movLeft = (caster.movLeft || 0) + gain;
        caster.maxMovThisTurn = (caster.maxMovThisTurn || 0) + gain;
        caster._temporalEchoNoOA = true;
        state.logs.push(`⏳ ${caster.name} slipped through time with ${ability.name}: +${gain} movement, no Opportunity Attacks until end of turn!`);
        vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: `+${gain} MOV (NO OA)!`, color: '#38bdf8' });
      } else if (eff.type === 'root_swap') {
        const ally = getUnitAt(state, targetHex.q, targetHex.r, false);
        if (ally && ally.team === caster.team && ally.uid !== caster.uid) {
          const cq = caster.q, cr = caster.r;
          caster.q = ally.q; caster.r = ally.r;
          ally.q = cq; ally.r = cr;
          recomputeFogOfWar(state);
          state.logs.push(`🌿 ${caster.name} swapped places with ${ally.name} via ${ability.name}!`);
          vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: 'SWAPPED!', color: '#4ade80' });
        } else {
          state.logs.push(`🌿 ${caster.name} had no ally to swap with for ${ability.name}.`);
        }
      } else if (eff.type === 'grave_mist') {
        // Fallback if the applyBuff branch is ever removed: mist hides you.
        addOrRefreshCondition(caster, { id: 'disengaged', duration: 1 });
        addOrRefreshCondition(caster, { id: 'stealth', duration: 2 });
        state.logs.push(`🌫️ ${caster.name} vanished into Grave Mist (Hidden, Disengaged)!`);
        vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: 'HIDDEN!', color: '#38bdf8' });
      } else if (eff.type === 'forged_overcharge') {
        const sh = 5 + (caster.level || 1);
        caster.shield = Math.max(caster.shield || 0, sh);
        addOrRefreshCondition(caster, { id: 'arcane_overload', duration: 2 });
        state.logs.push(`⚙️ ${caster.name} awakened the Memory of the Ore: +${sh} Shield and the next strike deals +5!`);
        vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: `+${sh} SHIELD & +5!`, color: '#fde047' });
      } else if (eff.type === 'doom_mark') {
        // v3.5 Ascended: Impending Doom (Oracle skill bar) — Bonus-action
        // mark, one at a time. The count starts at 1; it rises by 1 at the
        // start of the marked enemy's turn and by 1 each time the Oracle
        // damages it (see the feed hook in applyDamageToUnit). Marking
        // another enemy cancels the first (clearDoomMark).
        const dmTarget = getUnitAt(state, targetHex.q, targetHex.r);
        if (dmTarget && dmTarget.team !== caster.team) {
          clearDoomMark(state, caster);
          caster._doomTargetUid = dmTarget.uid;
          caster._doomCount = 1;
          addOrRefreshCondition(dmTarget, { id: 'impending_doom', duration: 99, doomCount: 1 });
          state.logs.push(`🔮 ${caster.name} marked ${dmTarget.name} with Impending Doom (count 1 — it will only grow)!`);
          vfxEvents.push({ type: 'hit', q: dmTarget.q, r: dmTarget.r, text: 'DOOMED!', color: '#e879f9' });
        }
      } else if (eff.type === 'sacred_bond_mark') {
        // v3.5 Ascended: Sacred Bond (Paladin skill bar) — Bonus-action
        // mark on one ally. Whenever the Paladin deals damage to an enemy,
        // the marked ally heals 2 HP (any distance) — see the hook in
        // applyDamageToUnit.
        const sbTarget = getUnitAt(state, targetHex.q, targetHex.r, false);
        if (sbTarget && sbTarget.team === caster.team && sbTarget.uid !== caster.uid) {
          const prevUid = caster._sacredBondUid;
          if (prevUid && prevUid !== sbTarget.uid) {
            const prev = state.units.find(u => u.uid === prevUid);
            if (prev) prev.conditions = (prev.conditions || []).filter(c => c.id !== 'sacred_bond');
          }
          caster._sacredBondUid = sbTarget.uid;
          addOrRefreshCondition(sbTarget, { id: 'sacred_bond', duration: 99 });
          state.logs.push(`⚔️ ${caster.name} bound ${sbTarget.name} with his Sacred Bond (heals 2 whenever ${caster.name} deals damage)!`);
          vfxEvents.push({ type: 'heal', q: sbTarget.q, r: sbTarget.r, text: 'SACRED BOND!', color: '#fde047' });
        }
      } else if (eff.type === 'attune_well') {
        // v3.5 Ascended: Attune the Well (Dawnwing skill bar) — switch the
        // Radiant Well between Radiance and Wrath, applying immediately to
        // the active Well (and remembered for the next one). Works with no
        // Well on the ground (sets the mode for the next leap).
        caster._wellMode = (caster._wellMode || 'radiance') === 'radiance' ? 'wrath' : 'radiance';
        const mode = caster._wellMode;
        let wellN = 0;
        for (const z of (state.concentrationZones || [])) {
          if (z.type === 'radiant_well' && z.casterUid === caster.uid) { z.wellMode = mode; wellN++; }
        }
        const modeName = mode === 'radiance' ? 'Radiance (allies inside heal 2)' : 'Wrath (enemies inside take 3)';
        state.logs.push(`☀️ ${caster.name} attuned the Radiant Well to ${modeName}${wellN === 0 ? ' — the next Well will use it' : ''}!`);
        vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: mode === 'radiance' ? 'RADIANCE!' : 'WRATH!', color: '#fde047' });
      } else if (eff.type === 'psychic_discharge') {
        // v3.5 Ascended: Psychic Discharge (Paragon skill bar) — release
        // ALL stored Aegis Charge as damage to one enemy within 5, then
        // reset to 0. Guarded in canUseAbility (no charge = cannot use),
        // so a 0 charge can never reach here — the floor in
        // applyDamageToUnit would otherwise turn it into a 1-damage hit.
        const pdTarget = getUnitAt(state, targetHex.q, targetHex.r);
        const charge = caster._aegisCharge || 0;
        if (pdTarget && pdTarget.team !== caster.team && charge > 0) {
          caster._aegisCharge = 0;
          const pdRes = applyDamageToUnit(state, pdTarget, charge, { attacker: caster, damageType: 'psychic', vfxEvents });
          state.logs.push(`🧠 ${caster.name} discharged ${charge} Aegis Charge into ${pdTarget.name} (-${pdRes.dealt} HP)!`);
          vfxEvents.push({ type: 'hit', q: pdTarget.q, r: pdTarget.r, text: `-${pdRes.dealt} DISCHARGE!`, color: '#60a5fa' });
          impacts.push({ uid: pdTarget.uid, q: pdTarget.q, r: pdTarget.r, isHit: true, isCrit: false });
          checkArenaEnd(state);
        }
      } else if (eff.type === 'shapeshift') {
        // v3.5 Ascended: Shapeshift (Wildshaper skill bar, Bonus, no
        // cooldown) — switch between Woodfolk and Beast form. The Bonus
        // action itself is the once-per-turn limit.
        doShapeshift(state, caster, vfxEvents);
      } else if (eff.type === 'debt_transfer') {
        // v3.5 Ascended: Debt Transfer — move ALL Karmic Debt from the
        // most indebted OTHER enemy within 5 of the caster onto the
        // targeted enemy (capped at 3 on the target). The target is the
        // enemy to RECEIVE the Debt.
        const targetUnit = getUnitAt(state, targetHex.q, targetHex.r);
        if (targetUnit && targetUnit.team !== caster.team && !targetUnit.dead && !targetUnit.knockedOut) {
          let source = null;
          let best = 0;
          for (const u of state.units || []) {
            if (u.uid === targetUnit.uid || u.team !== 'enemies' || u.dead || u.knockedOut) continue;
            if (Hex.hexDistance(caster, u) > 5) continue;
            const s = karmicDebtStacks(u);
            if (s > best) { best = s; source = u; }
          }
          if (source) {
            source.conditions = (source.conditions || []).filter(c => c.id !== 'karmic_debt');
            const after = gainKarmicDebt(state, targetUnit, best, vfxEvents);
            if (state) state.logs.push(`⚖️ Debt Transfer! ${best} Karmic Debt moves from ${source.name} to ${targetUnit.name} (${after}/3)!`);
          } else {
            if (state) state.logs.push(`⚖️ Debt Transfer fizzles — no other enemy within 5 carries Karmic Debt!`);
          }
        }
      } else if (eff.type === 'karmic_cleanse') {
        // v3.5 Ascended: Karmic Cleanse — remove a condition from an ally
        // within 5; the nearest enemy within 5 of the caster gains 1
        // Karmic Debt. The Debt lands whenever the ability is used on a
        // valid ally (even if the ally had nothing to cleanse); 'downed'
        // is never cleansed.
        const ally = getUnitAt(state, targetHex.q, targetHex.r, true);
        if (ally && ally.team === caster.team && !ally.dead && !ally.knockedOut) {
          const removable = (ally.conditions || []).filter(c => c.id !== 'downed');
          if (removable.length) {
            const removed = removable[0];
            ally.conditions = ally.conditions.filter(c => c.id !== removed.id);
            if (state) state.logs.push(`⚖️ Karmic Cleanse! ${caster.name} cleansed ${removed.id} from ${ally.name}!`);
            vfxEvents.push({ type: 'heal', q: ally.q, r: ally.r, text: `CLEANSED!`, color: '#fde047' });
          } else {
            if (state) state.logs.push(`⚖️ Karmic Cleanse! ${ally.name} had no condition to cleanse — but the karma still lands!`);
          }
          let nearest = null;
          let bestD = Infinity;
          for (const u of state.units || []) {
            if (u.team !== 'enemies' || u.dead || u.knockedOut) continue;
            const d = Hex.hexDistance(caster, u);
            if (d <= 5 && d < bestD) { bestD = d; nearest = u; }
          }
          if (nearest) gainKarmicDebt(state, nearest, 1, vfxEvents);
        }
      } else if (eff.type === 'karmic_shield') {
        // v3.5 Ascended: Karmic Shield — an ally within 4 gains +6 Temp
        // Shield and a Karmic Shield mark; the next enemy that damages
        // that ally gains 2 Karmic Debt (the mark is consumed on trigger,
        // see applyDamageToUnit).
        const ally = getUnitAt(state, targetHex.q, targetHex.r, true) || caster;
        ally.shield = Math.max(ally.shield || 0, eff.shieldFlat || 6);
        addOrRefreshCondition(ally, { id: 'karmic_shield', duration: 99 });
        if (state) state.logs.push(`⚖️ ${caster.name} shielded ${ally.name} with ${ability.name} (+${eff.shieldFlat || 6} Temp Shield, Karmic Shield)!`);
        vfxEvents.push({ type: 'heal', q: ally.q, r: ally.r, text: `+${eff.shieldFlat || 6}🛡️ KARMA!`, color: '#fde047' });
      } else if (eff.type === 'starfall') {
        // v3.5 Ascended: Starfall — manual cash-in: detonate all current
        // Stars immediately (4 each) and reset.
        const n = detonateAllStars(state, caster, vfxEvents);
        if (n > 0) {
          state.logs.push(`⭐ ${caster.name} calls down the Starfall — ${n} Star${n === 1 ? '' : 's'} detonate!`);
        } else {
          state.logs.push(`⭐ ${caster.name} calls down the Starfall — but no Stars are on the board!`);
        }
      } else if (eff.type === 'star_map') {
        // v3.5 Ascended: Star Map — place a Star on an enemy with no
        // damage (a free Star; a 3rd Star detonates them all).
        const smTarget = getUnitAt(state, targetHex.q, targetHex.r);
        if (smTarget && smTarget.team !== caster.team && !smTarget.dead && !smTarget.knockedOut) {
          placeStar(state, caster, smTarget, vfxEvents);
        }
      } else if (eff.type === 'decoy_call') {
        // v3.5 Ascended: Decoy's Call — move the Trickster's Illusion up
        // to moveHexes toward a hex within range. Guarded in canUseAbility
        // (no living Illusion = cannot use); the fizzle below only covers
        // a hex the Illusion cannot reach.
        const ill = findTricksterIllusion(state, caster);
        if (!ill) {
          state.logs.push(`🪞 ${caster.name} has no Illusion to call with ${ability.name}!`);
          vfxEvents.push({ type: 'miss', q: caster.q, r: caster.r, text: 'NO ILLUSION!', color: '#f87171' });
        } else {
          const savedMov = ill.movLeft;
          ill.movLeft = eff.moveHexes || ability.moveHexes || 4;
          const reach = getBg3ReachableHexes(state, ill, getOccupiedMap(state));
          const info = reach.get(Hex.hexKey(targetHex.q, targetHex.r));
          if (info) {
            ill.q = targetHex.q; ill.r = targetHex.r;
            ill.walkedThisTurn = (ill.walkedThisTurn || 0) + info.path.length;
            recomputeFogOfWar(state);
            state.logs.push(`🪞 ${caster.name} called the Illusion to a new hex with ${ability.name}!`);
            vfxEvents.push({ type: 'heal', q: ill.q, r: ill.r, text: 'DECOY MOVED!', color: '#f472b6' });
          } else {
            state.logs.push(`🪞 The Illusion could not reach that hex with ${ability.name}!`);
          }
          ill.movLeft = savedMov;
        }
      } else if (eff.type === 'guardians_leap') {
        // v3.5 Ascended: Guardian's Leap — teleport to a free hex adjacent
        // to the target ally and grant them +4 Temp Shield (Math.max —
        // the house single-target shield semantic).
        const glAlly = getUnitAt(state, targetHex.q, targetHex.r, false);
        if (glAlly && glAlly.team === caster.team && glAlly.uid !== caster.uid) {
          let dest = null;
          for (const n of Hex.hexNeighbors(glAlly)) {
            const t = state.board.tiles.get(Hex.hexKey(n.q, n.r));
            if (t && !t.blocked && !getUnitAt(state, n.q, n.r, true)) {
              if (!dest || Hex.hexDistance(caster, n) < Hex.hexDistance(caster, dest)) dest = n;
            }
          }
          if (dest) {
            caster.q = dest.q; caster.r = dest.r;
            recomputeFogOfWar(state);
          }
          glAlly.shield = Math.max(glAlly.shield || 0, eff.shieldFlat || 0);
          state.logs.push(`🛡️ ${caster.name} leapt to ${glAlly.name}'s side with ${ability.name} (+${eff.shieldFlat || 0} Temp Shield)!`);
          vfxEvents.push({ type: 'heal', q: glAlly.q, r: glAlly.r, text: `+${eff.shieldFlat || 0}🛡️`, color: '#60a5fa' });
        }
      } else if (eff.type === 'aegis_stand') {
        // v3.5 Ascended: Aegis Stand / Bulwark Stance — +shieldFlat Temp
        // Shield (adds) and the Aegis Stand condition for 2 turns: enemies
        // within 3 hexes deal -2 damage (see auraDamagePenaltyOn).
        caster.shield = (caster.shield || 0) + (eff.shieldFlat || 0);
        addOrRefreshCondition(caster, { id: 'aegis_stand', duration: 2 });
        state.logs.push(`🛡️ ${caster.name} took ${ability.name} (+${eff.shieldFlat || 0} Temp Shield; nearby enemies deal -2 damage)!`);
        vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: 'BULWARK!', color: '#60a5fa' });
      } else if (eff.type === 'add_shield_self') {
        // v3.5 Ascended: Mental Bulwark — ADD shield (stacks above the
        // Mental Shield mechanic's refresh-to-8 — the design explicitly
        // says it stacks).
        caster.shield = (caster.shield || 0) + (eff.shieldFlat || 0);
        state.logs.push(`🧠 ${caster.name} raised his Mental Bulwark (+${eff.shieldFlat || 0} Temp Shield)!`);
        vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: `+${eff.shieldFlat || 0}🛡️`, color: '#60a5fa' });
      } else if (eff.type === 'rally_shield') {
        // v3.5 Ascended: Rally (Challenger) — all allies within range
        // hexes of the caster (including the caster) gain shieldFlat Temp
        // Shield (ADDITIVE — stacks with Daredevil and Shield Wall).
        const rRange = eff.range || ability.range || 3;
        const rShield = eff.shieldFlat || 2;
        let rN = 0;
        for (const al of (state.units || [])) {
          if (al.team !== caster.team || al.dead || al.knockedOut) continue;
          if (Hex.hexDistance(caster, al) > rRange) continue;
          al.shield = (al.shield || 0) + rShield;
          rN++;
          vfxEvents.push({ type: 'heal', q: al.q, r: al.r, text: `+${rShield}🛡️ RALLY!`, color: '#60a5fa' });
        }
        if (state) state.logs.push(`🚩 ${caster.name} rallied the party with ${ability.name} (+${rShield} Temp Shield to ${rN} ${rN === 1 ? 'ally' : 'allies'} within ${rRange} hexes)!`);
      } else if (eff.type === 'vanish') {
        // v3.5 Ascended: Vanish — Disengaged (no OAs) + moveHexes of
        // movement this turn.
        addOrRefreshCondition(caster, { id: 'disengaged', duration: 1 });
        const mv = eff.moveHexes || ability.moveHexes || 0;
        caster.movLeft = (caster.movLeft || 0) + mv;
        caster.maxMovThisTurn = (caster.maxMovThisTurn || 0) + mv;
        state.logs.push(`🌑 ${caster.name} vanished with ${ability.name} (+${mv} movement, no Opportunity Attacks)!`);
        vfxEvents.push({ type: 'heal', q: caster.q, r: caster.r, text: `+${mv} MOV!`, color: '#f472b6' });
      }
      const hideInFog = caster.team === 'enemies' && !isUnitVisibleToHeroes(state, caster);
      return { ok: true, vfxEvents, anim: { kind: 'ability', hiddenInFog: hideInFog, vfxStyle, casterUid: caster.uid, fromHex: originHex, targetHex, aoeHexes: [targetHex], bannerText: `✨ ${caster.name} • ${ability.name}`, impacts, vfxEvents } };
    }

    if (ability.createZone && !ability.fixedDamage) {
      return { ok: true, vfxEvents, anim: { kind: 'ability', vfxStyle, casterUid: caster.uid, fromHex: originHex, targetHex, aoeHexes: preview.hexes, bannerText: `🌑 ${ability.name}`, impacts, vfxEvents } };
    }

    // 7. Mark / Witchcraft / Vow without a save
    if (ability.applyCondition && !ability.fixedDamage) {
      // v3.5 Impure: AoE condition abilities (Radioactive Roar, Blood
      // Plague — fixedDamage 0, targetType self, burst) apply the
      // condition to EVERY enemy in the burst, not just the targeted hex.
      if (ability.aoeType === 'burst') {
        let aoeN = 0;
        for (const h of preview.hexes) {
          const u = getUnitAt(state, h.q, h.r);
          if (u && u.team !== caster.team && !u.dead && !u.knockedOut) {
            if (addOrRefreshCondition(u, withTaunter(caster, ability.applyCondition))) aoeN++;
            if (ability.secondaryApplyCondition) addOrRefreshCondition(u, withTaunter(caster, ability.secondaryApplyCondition));
            if (ability.onHitCondition) addOrRefreshCondition(u, withTaunter(caster, ability.onHitCondition));
          }
        }
        if (aoeN > 0) {
          state.logs.push(`🔮 ${caster.name} applied ${CONDITION_META[ability.applyCondition.id]?.name || ability.applyCondition.id} to ${aoeN} ${aoeN === 1 ? 'enemy' : 'enemies'} with ${ability.name}!`);
          vfxEvents.push({ type: 'hit', q: targetHex.q, r: targetHex.r, text: (CONDITION_META[ability.applyCondition.id]?.name || ability.applyCondition.id).toUpperCase(), color: '#c084fc' });
        } else {
          state.logs.push(`🛡️ No enemy was caught by ${ability.name}!`);
        }
        return { ok: true, vfxEvents, anim: { kind: 'ability', vfxStyle, casterUid: caster.uid, fromHex: originHex, targetHex, aoeHexes: preview.hexes, bannerText: `🔮 ${ability.name}`, impacts, vfxEvents } };
      }
      const target = getUnitAt(state, targetHex.q, targetHex.r);
      if (target) {
        // ALT redesign: Taunted remembers WHO taunted (the Guardian).
        const condSpec = ability.applyCondition.id === 'taunted'
          ? { ...ability.applyCondition, taunterUid: caster.uid }
          : ability.applyCondition;
        const cName = addOrRefreshCondition(target, condSpec);
        const secSpec = ability.secondaryApplyCondition && ability.secondaryApplyCondition.id === 'taunted'
          ? { ...ability.secondaryApplyCondition, taunterUid: caster.uid }
          : ability.secondaryApplyCondition;
        const secName = secSpec ? addOrRefreshCondition(target, secSpec) : null;
        const appliedNames = [cName, secName].filter(Boolean);
        if (ability.isConcentration && appliedNames.length > 0) {
          startConcentration(state, caster, ability.name, { targetUids: [target.uid], condId: ability.applyCondition.id });
        }
        if (appliedNames.length > 0) {
          state.logs.push(`🔮 ${caster.name} applied ${appliedNames.join(' and ')} to ${target.name}!`);
          vfxEvents.push({ type: 'hit', q: target.q, r: target.r, text: appliedNames[0].toUpperCase(), color: '#c084fc' });
        } else {
          state.logs.push(`🛡️ ${target.name} is immune to ${ability.name}'s effect!`);
          vfxEvents.push({ type: 'miss', q: target.q, r: target.r, text: 'IMMUNE!', color: '#fde047' });
        }
      }
      return { ok: true, vfxEvents, anim: { kind: 'ability', vfxStyle, casterUid: caster.uid, fromHex: originHex, targetHex, aoeHexes: [targetHex], bannerText: `🔮 ${ability.name}`, impacts, vfxEvents } };
    }

    let hitUnits = [];
    for (const h of preview.hexes) {
      const u = getUnitAt(state, h.q, h.r);
      if (u && u.team !== caster.team) hitUnits.push(u);
    }
    if (ability.maxTargets && hitUnits.length > ability.maxTargets) {
      hitUnits = hitUnits.slice(0, ability.maxTargets);
    }
    // ALT redesign: Overclock Strike while Overclocked hits all adjacent enemies.
    if (ability.overclockedAoe && getCondition(caster, 'overclocked')) {
      const extra = state.units.filter(u => u.team !== caster.team && !u.dead && !u.knockedOut && !hitUnits.includes(u) && Hex.hexDistance(caster, u) <= 1);
      hitUnits = hitUnits.concat(extra);
    }
    // v3 cleaveTargets (Sweeping Steel Arc: up to N adjacent enemies).
    if (ability.cleaveTargets && hitUnits.length > 0) {
      const primary = hitUnits[0];
      const extra = state.units.filter(u => u.team !== caster.team && !u.dead && !u.knockedOut && !hitUnits.includes(u) && Hex.hexDistance(u, primary) <= 1).slice(0, Math.max(0, ability.cleaveTargets - 1));
      hitUnits = hitUnits.concat(extra);
    }
    if (ability.extraTargets && (ability.usesWeapon || ability.fixedDamage !== undefined)) {
      const extra = state.units.filter(u => u.team !== caster.team && !u.dead && !u.knockedOut && !hitUnits.includes(u) && Hex.hexDistance(caster, u) <= (ability.range || caster.weaponRange || 3)).sort((a, b) => Hex.hexDistance(caster, a) - Hex.hexDistance(caster, b)).slice(0, ability.extraTargets);
      hitUnits = hitUnits.concat(extra);
    }
    // v3.5 Impure: single-target splashDamage (Piercing Javelin) — add
    // enemies adjacent to the primary target as splash targets.
    addSplashTargets(state, caster, ability, hitUnits, getUnitAt(state, targetHex.q, targetHex.r));

    let firstBanner = '';
    const hadOverload = !!getCondition(caster, 'arcane_overload');

    // 8. Automatic Damage (always hits, fixed damage).
    if ((ability.autoHit || ability.autoHitZone) && hitUnits.length > 0) {
      if (hadOverload) caster.conditions = caster.conditions.filter(c => c.id !== 'arcane_overload');
      for (const target of hitUnits) {
        const aSpec = getAbilityRollSummarySpec(caster, ability, target, state);
        // v3.5 Impure: splashDamage — non-primary targets take the splash
        // value instead of the primary damage (see runAttackTargetLoop).
        const ahPrimary = target.q === targetHex.q && target.r === targetHex.r;
        const ahDmg = (!ahPrimary && ability.splashDamage !== undefined) ? ability.splashDamage : aSpec.total;
        const res = applyDamageToUnit(state, target, ahDmg, { attacker: caster, damageType: aSpec.damageType, doomFeedExtra: ability.doomFeedExtra || 0, vfxEvents });
        if ((target.dead || target.knockedOut) && ability.healOnKill && !caster.knockedOut) {
          const kh = healUnit(state, caster, ability.healOnKill, caster);
          if (kh > 0) state.logs.push(`🩸 ${caster.name} feasts on the kill (+${kh} HP)!`);
        }
        firstBanner = '✨ Guaranteed Damage!';
        state.logs.push(`🦅 ${caster.name} → ${ability.name} on ${target.name}: ${res.dealt} damage!`);
        vfxEvents.push({ type: 'hit', q: target.q, r: target.r, text: `-${res.dealt}`, color: '#38bdf8' });
        impacts.push({ uid: target.uid, q: target.q, r: target.r, isHit: true });
        if (ability.onHitCondition) addOrRefreshCondition(target, withTaunter(caster, ability.onHitCondition));
        if (ability.applyCondition) addOrRefreshCondition(target, withTaunter(caster, ability.applyCondition));
        // v3.5 Impure: passive on-hit effects (Hunter's Mark, Unstable Surge).
        applyOnHitPassives(state, caster, target, vfxEvents);
      }
    } else if (ability.autoHitZone) {
      firstBanner = `🧠 Zona "${ability.name}" ativa!`;
    }
    // 10. Fixed Attacks + REACTIONS + Exclusive Class Triggers!
    else {
      const wasStealthed = !!getCondition(caster, 'stealth');
      const wasHawkeye = !!getCondition(caster, 'hawkeye');
      if (wasStealthed) caster.conditions = caster.conditions.filter(c => c.id !== 'stealth');
      if (wasHawkeye && (caster.weapon?.ranged || caster.weaponRange > 1)) {
        caster.conditions = caster.conditions.filter(c => c.id !== 'hawkeye');
      }
      if (hadOverload) caster.conditions = caster.conditions.filter(c => c.id !== 'arcane_overload');
      let gainedComboFromAttack = false;

      const actx = { caster, ability, hitUnits, vfxEvents, impacts, wasStealthed, wasHawkeye, hadOverload, firstBanner, originHex, targetHex, previewHexes: preview.hexes, vfxStyle };
      const atkRes = runAttackTargetLoop(state, actx);
      firstBanner = atkRes.firstBanner;
      recomputeFogOfWar(state);
    }

    checkArenaEnd(state);
    return {
      ok: true,
      vfxEvents,
      anim: buildAbilityAnim(caster, ability, originHex, targetHex, preview.hexes, vfxStyle, firstBanner, impacts, vfxEvents)
    };
  }

  function triggerSpiritGuardiansPulse(state, caster, vfxEvents, impacts = []) {
    if (!getCondition(caster, 'spirit_guardians') || caster.knockedOut) return;
    for (const enemy of state.units) {
      if (enemy.team === caster.team || enemy.knockedOut || enemy.dead) continue;
      if (Hex.hexDistance(caster, enemy) <= 1) {
        const raw = 9; // ALT fixed: 2d8 avg
        const res = applyDamageToUnit(state, enemy, raw, { attacker: caster, damageType: 'slashing', vfxEvents });
        addOrRefreshCondition(enemy, { id: 'hamstrung', duration: 1 });
        state.logs.push(`⚔️ Circle of Spears wounded ${enemy.name} for ${res.dealt} slashing!`);
        vfxEvents.push({ type: 'hit', q: enemy.q, r: enemy.r, text: `-${res.dealt} SPEARS`, color: '#fde047' });
        impacts.push({ uid: enemy.uid, q: enemy.q, r: enemy.r, isHit: true });
      }
    }
  }

  // v3.5 Ascended: the on_enemy_move_adjacent reaction check, shared by
  // executeMove's per-step scan — an enemy that becomes adjacent to a hero
  // mid-route is caught on THAT step. Returns true when the mover was
  // rooted (Ensnared) and must stop moving.
  function checkMoveAdjacentReaction(state, mover, vfxEvents) {
    if (!state || !mover || mover.team !== 'enemies' || mover.knockedOut || mover.dead) return false;
    for (const hero of state.units) {
      if (hero.team !== 'heroes' || hero.knockedOut || hero.dead) continue;
      if (Hex.hexDistance(hero, mover) > 1) continue;
      const trap = findReactionToFire(hero, 'on_enemy_move_adjacent', state, { attacker: mover, mover });
      if (!trap) continue;
      spendReactionCost(hero, trap);
      // Root Grasp (Briar Warden) — the mover is Ensnared until the end
      // of its turn (rooted, cannot move further).
      const rgEff = getRootGraspEffect(trap);
      if (rgEff) {
        addOrRefreshCondition(mover, { id: 'ensnared', duration: rgEff.duration || 1 });
        if (state) state.logs.push(`🌿 ${trap.name}! ${hero.name}'s roots ensnared ${mover.name} (cannot move until the end of its turn)!`);
        if (vfxEvents) vfxEvents.push({ type: 'hit', q: mover.q, r: mover.r, text: 'ENSNARED!', color: '#16a34a' });
        return true;
      }
      const ssEff = getShadowStepEffect(trap);
      if (ssEff) {
        const slipped = moveAwayFromEnemy(state, hero, mover, ssEff.moveHexes || 2, vfxEvents);
        if (slipped) {
          state.logs.push(`🟣🌑 ${trap.name}! ${hero.name} slipped away from ${mover.name}!`);
          vfxEvents.push({ type: 'heal', q: hero.q, r: hero.r, text: '🌑 SHADOW STEP!', color: '#c084fc' });
        } else {
          state.logs.push(`🟣🌑 ${trap.name}! ${hero.name} had nowhere to slip away to!`);
        }
        return false;
      }
      const tRes = applyDamageToUnit(state, mover, trap.fixedDamage || 5, { attacker: hero, damageType: 'fire', isReactionDmg: true, vfxEvents });
      if (trap.applyConditionOnTrigger) addOrRefreshCondition(mover, trap.applyConditionOnTrigger);
      state.logs.push(`🟣💥 ${trap.name}! ${hero.name}'s trap caught ${mover.name} (-${tRes.dealt} HP, Burning)!`);
      vfxEvents.push({ type: 'hit', q: mover.q, r: mover.r, text: `-${tRes.dealt} TRAP!`, color: '#f97316' });
      return false;
    }
    return false;
  }

  // Free Movement (3 hexes standard) + Opportunity Attack ↺ (melee weapons only!)
  function executeMove(state, unit, destHex) {
    // v3.5 Ascended: Ensnared cannot move — enforced here (not only via
    // getEffectiveSpeed at turn start) so a mid-turn root stops further
    // movement too (Root Grasp).
    if (unit.knockedOut || unit.movLeft < 1 || getCondition(unit, 'paralyzed') || getCondition(unit, 'ensnared')) return { ok: false };

    const occ = getOccupiedMap(state);
    const reachable = getBg3ReachableHexes(state, unit, occ);
    const destKey = Hex.hexKey(destHex.q, destHex.r);
    if (!reachable.has(destKey)) return { ok: false };

    const originHex = { q: unit.q, r: unit.r };
    const wasUnitVisible = isUnitVisibleToHeroes(state, unit);
    const info = reachable.get(destKey);
    const vfxEvents = [];

    const previouslySpotted = new Set(
      state.units.filter(e => e.team === 'enemies' && !e.dead && isUnitVisibleToHeroes(state, e)).map(e => e.uid)
    );

    const walkedPath = [];
    let prevStep = { q: unit.q, r: unit.r };

    for (let i = 0; i < info.path.length; i++) {
      const stepHex = info.path[i];

      // ALT balance (2026-12-06): Opportunity Attack, trigger 1 — leaving
      // adjacency. Automatic, no prompt; max 1 OA per round per threatener.
      checkLeaveAdjacencyOAs(state, unit, prevStep, stepHex, vfxEvents);
      if (unit.knockedOut) {
        checkArenaEnd(state);
        return { ok: true, path: walkedPath.length ? walkedPath : [originHex], vfxEvents, anim: { kind: 'move', casterUid: unit.uid, fromHex: originHex, path: walkedPath.length ? walkedPath : [originHex], vfxEvents } };
      }

      const stepTile = state.board.tiles.get(Hex.hexKey(stepHex.q, stepHex.r));
      const zoneSpike = state.concentrationZones?.some(z => z.type === 'spikes' && z.hexKeys.has(Hex.hexKey(stepHex.q, stepHex.r)));
      // v3 Elf Aether Field: allies within 3 hexes of an Elf ignore
      // difficult terrain.
      const stepCost = unit.ignoreDifficultTerrain
        ? 1
        : (stepTile?.terrain === 'rubble' || stepTile?.terrain === 'bush' || zoneSpike ? 2 : 1);

      const prevX = prevStep.q + prevStep.r * 0.5;
      const nextX = stepHex.q + stepHex.r * 0.5;
      if (Math.abs(nextX - prevX) > 0.1) unit.faceLeft = nextX < prevX;

      unit.q = stepHex.q;
      unit.r = stepHex.r;
      unit.movLeft = Math.max(0, unit.movLeft - stepCost);
      unit.walkedThisTurn = (unit.walkedThisTurn || 0) + 1;
      walkedPath.push(stepHex);
      prevStep = stepHex;

      applySurfaceOrHazardOnEnter(state, unit, stepTile, vfxEvents);
      recomputeFogOfWar(state);
      // v3.5 Ascended: on_enemy_move_adjacent reactions (Root Grasp,
      // Booby Trap, Shadow Step) — an enemy that becomes adjacent to a
      // hero mid-route is caught on THAT step, not only if it ends
      // adjacent. A root stops the rest of the path.
      if (unit.team === 'enemies' && !unit.knockedOut) {
        if (checkMoveAdjacentReaction(state, unit, vfxEvents)) break;
      }
      if (unit.knockedOut || (i < info.path.length - 1 && unit.movLeft <= 0)) break;

      if (unit.team === 'heroes' && i < info.path.length - 1 && !occ.has(Hex.hexKey(unit.q, unit.r))) {
        const newlySpotted = state.units.filter(
          e => e.team === 'enemies' && !e.dead && !e.knockedOut && !previouslySpotted.has(e.uid) && isUnitVisibleToHeroes(state, e)
        );
        if (newlySpotted.length > 0) {
          state.logs.push(`👁️ Ambush spotted in the Fog: ${newlySpotted.map(x => x.name).join(', ')}!`);
          vfxEvents.push({ type: 'hit', q: unit.q, r: unit.r, text: '👁️ ENEMY SPOTTED!', color: '#fde047' });
          break;
        }
      }
    }

    // v3 on_move mechanics / rules (stalker hidden, aetherborn ready,
    // unnatural blight).
    if (unit.walkedThisTurn >= 3) {
      if (hasMechanic(unit, 'aetherborn_winged_momentum')) unit._wingedReady = true;
    }
    dispatchMechanic(state, 'on_move', { unit, vfxEvents });
    if (hasMechanic(unit, 'unnatural_beasts_meteor_corruption')) {
      const tile = state.board.tiles.get(Hex.hexKey(originHex.q, originHex.r));
      if (tile && !tile.blocked && tile.surface !== 'blight') { tile.surface = 'blight'; tile.surfaceTurns = 2; }
    }
    // ALT redesign: Booby Trap / Shadow Step / Root Grasp — the
    // on_enemy_move_adjacent check now runs per step inside the path loop
    // above (checkMoveAdjacentReaction), so an enemy passing through
    // adjacency is caught mid-route, not only if it ends adjacent. The
    // final step is covered by that same per-step call.
    if (getCondition(unit, 'spirit_guardians') && !unit.knockedOut) {
      triggerSpiritGuardiansPulse(state, unit, vfxEvents);
    }

    const nowUnitVisible = isUnitVisibleToHeroes(state, unit);
    if (unit.team === 'heroes' || wasUnitVisible || nowUnitVisible) {
      state.logs.push(`👟 ${unit.name} moved (${unit.movLeft} hex left).`);
    }

    checkArenaEnd(state);
    return {
      ok: true,
      path: walkedPath,
      vfxEvents,
      anim: {
        kind: 'move',
        hiddenInFog: unit.team === 'enemies' && !wasUnitVisible && !nowUnitVisible,
        casterUid: unit.uid,
        fromHex: originHex,
        path: walkedPath,
        vfxEvents
      }
    };
  }

  // Tactical BG3 pathfinding: automatically routes around known hazards and flames when a safe route exists!
  function getBg3ReachableHexes(state, unit, occupiedMap) {
    const occ = occupiedMap || getOccupiedMap(state);
    const filteredOcc = new Map();
    for (const [k, u] of occ.entries()) {
      if (unit.team === 'heroes' && u.team === 'enemies' && !isUnitVisibleToHeroes(state, u)) continue;
      filteredOcc.set(k, u);
    }

    const maxMove = unit.movLeft || 0;
    if (maxMove <= 0) return new Map();
    const ignoreDiff = !!unit.ignoreDifficultTerrain;
    // v3.5 Ascended: Levitation (Paragon) — blocked tiles are fly-over
    // terrain (traversable, never a destination).
    const ignoreBlocked = !!unit.ignoreBlockedTiles;
    const startKey = Hex.hexKey(unit.q, unit.r);

    // Each state keeps (q, r, movCost, dangerScore, path) to never lose range and always prefer safe detours!
    const frontier = [{ q: unit.q, r: unit.r, mov: 0, score: 0, path: [] }];
    const bestMinMov = new Map([[startKey, 0]]);
    const bestSafeChoice = new Map();

    while (frontier.length > 0) {
      frontier.sort((a, b) => a.score - b.score || a.mov - b.mov);
      const cur = frontier.shift();

      for (const next of Hex.hexNeighbors(cur)) {
        const nKey = Hex.hexKey(next.q, next.r);
        const tile = state.board.tiles.get(nKey);
        if (!tile || (tile.blocked && !ignoreBlocked)) continue;

        const occUnit = filteredOcc.get(nKey);
        if (occUnit && occUnit.team !== unit.team) continue;

        const zoneSpike = state.concentrationZones?.some(z => z.type === 'spikes' && z.hexKeys.has(nKey));
        const stepMov = ignoreDiff
          ? 1
          : (tile.terrain === 'rubble' || tile.terrain === 'bush' || zoneSpike ? 2 : 1);
        const newMov = cur.mov + stepMov;
        if (newMov > maxMove) continue;

        const trapDanger = 0; // Traps removed in v2.
        const fireDanger = tile.surface === 'fire' ? 5 : 0;
        const newScore = cur.score + stepMov + trapDanger + fireDanger;

        const prevMinMov = bestMinMov.get(nKey);
        const prevSafe = bestSafeChoice.get(nKey);
        const improvesMov = prevMinMov === undefined || newMov < prevMinMov;
        const improvesSafety = !prevSafe || newScore < prevSafe.score;

        if (improvesMov || improvesSafety) {
          if (improvesMov) bestMinMov.set(nKey, newMov);
          const nextPath = [...cur.path, { q: next.q, r: next.r }];
          if (improvesSafety) {
            bestSafeChoice.set(nKey, { cost: newMov, score: newScore, path: nextPath });
          }
          frontier.push({ q: next.q, r: next.r, mov: newMov, score: newScore, path: nextPath });
        }
      }
    }

    const reachable = new Map();
    for (const [k, info] of bestSafeChoice.entries()) {
      if (k === startKey) continue;
      if (filteredOcc.has(k)) continue;
      // v3.5 Ascended: Levitation never ENDS on a blocked tile.
      if (state.board.tiles.get(k)?.blocked) continue;
      reachable.set(k, { cost: info.cost, path: info.path });
    }
    return reachable;
  }

  function hasAnyActionOrMoveLeft(unit) {
    if (!unit || unit.knockedOut || unit.dead) return false;
    return unit.actionsLeft > 0 || unit.freeExtraAttacks > 0 || unit.bonusActionsLeft > 0 || unit.movLeft > 0;
  }

  function beginUnitTurn(state) {
    if (state.outcome) return [];
    const unit = state.turnOrder[state.turnIndex];
    if (!unit || unit.knockedOut || unit.dead) return [];

    const vfxEvents = [];
    unit.reactionAvailable = true;
    // v3: reaction recharge — 1 use per ROUND per hero (reset at round start /
    // at the start of the unit's turn), plus the reaction's own cooldown.
    unit.reactionChargesThisRound = getMaxReactionCharges(unit);
    unit.reactionUsedThisRound = false;
    // ALT balance (2026-12-06): Opportunity Attack budget — 1 OA per round,
    // reset at the start of the unit's own turn (like reactions).
    unit.oaUsedThisRound = false;
    unit._slipstreamUsedThisTurn = false;
    unit._sylvanSwapUsedThisTurn = false;
    unit._momentumUsed = false;
    unit.usedSneakThisTurn = false;
    unit.walkedThisTurn = 0;
    unit.execRingUsedThisTurn = false;
    unit.execStrideUsedThisTurn = false;
    unit.alchStaffUsedThisRound = false;
    unit.freeExtraAttacks = unit._pendingFreeExtraAttacks || 0;
    unit._pendingFreeExtraAttacks = 0;
    unit.conditions = unit.conditions.filter(c => c.id !== 'reckless_exposed' && c.id !== 'disengaged');


    if (getCondition(unit, 'bleeding')) {
      const res = applyDamageToUnit(state, unit, 3, { damageType: 'bleeding', isDot: true, vfxEvents });
      vfxEvents.push({ type: 'hit', q: unit.q, r: unit.r, text: `-${res.dealt} BLEEDING`, color: '#ef4444' });
    }
    if (!unit.knockedOut && getCondition(unit, 'poisoned')) {
      const resP = applyDamageToUnit(state, unit, 2, { damageType: 'poison', isDot: true, vfxEvents });
      vfxEvents.push({ type: 'hit', q: unit.q, r: unit.r, text: `-${resP.dealt} POISON`, color: '#22c55e' });
    }
    // ALT redesign: Burning — 3 damage at the start of the turn.
    if (!unit.knockedOut && getCondition(unit, 'burning')) {
      const resB = applyDamageToUnit(state, unit, 3, { damageType: 'fire', isDot: true, vfxEvents });
      vfxEvents.push({ type: 'hit', q: unit.q, r: unit.r, text: `-${resB.dealt} BURNING`, color: '#f97316' });
    }
    // v3.5 Impure: Irradiated and Diseased — 2 damage at the start of the
    // turn (same shape as Bleeding/Burning; isDot so Asleep is not woken).
    if (!unit.knockedOut && getCondition(unit, 'irradiated')) {
      const resI = applyDamageToUnit(state, unit, 2, { damageType: 'poison', isDot: true, vfxEvents });
      vfxEvents.push({ type: 'hit', q: unit.q, r: unit.r, text: `-${resI.dealt} IRRADIATED`, color: '#84cc16' });
    }
    if (!unit.knockedOut && getCondition(unit, 'diseased')) {
      const resD = applyDamageToUnit(state, unit, 2, { damageType: 'poison', isDot: true, vfxEvents });
      vfxEvents.push({ type: 'hit', q: unit.q, r: unit.r, text: `-${resD.dealt} DISEASED`, color: '#65a30d' });
    }
    // v3.5 Ascended: Impending Doom — at the start of the marked enemy's
    // turn the count rises by 1 and it takes that much damage (2, then 3,
    // then 4...). The mark is cancelled if the Oracle fell or marked
    // someone else (clearDoomMark); otherwise it cannot be cancelled.
    if (!unit.knockedOut && getCondition(unit, 'impending_doom')) {
      const oracle = (state.units || []).find(u => !u.dead && !u.knockedOut && hasMechanic(u, 'impending_doom') && u._doomTargetUid === unit.uid);
      if (!oracle) {
        unit.conditions = unit.conditions.filter(c => c.id !== 'impending_doom');
      } else {
        const newCount = (oracle._doomCount || 1) + 1;
        oracle._doomCount = newCount;
        const cond = getCondition(unit, 'impending_doom');
        if (cond) cond.doomCount = newCount;
        const resDoom = applyDamageToUnit(state, unit, newCount, { damageType: 'shadow', isDot: true, vfxEvents });
        vfxEvents.push({ type: 'hit', q: unit.q, r: unit.r, text: `-${resDoom.dealt} DOOM (${newCount})`, color: '#e879f9' });
        if (state) state.logs.push(`🔮 Impending Doom! ${unit.name} takes ${resDoom.dealt} damage as the count rises to ${newCount}!`);
      }
    }
    // ALT redesign: Demolished stacks clear at the start of the target's next turn.
    if (getCondition(unit, 'demolished')) {
      unit.conditions = unit.conditions.filter(c => c.id !== 'demolished');
    }
    // ALT redesign: Overheated — Weakened during the first turn of Overheated.
    const overheatedCond = getCondition(unit, 'overheated');
    if (overheatedCond && overheatedCond.firstTurn) {
      overheatedCond.firstTurn = false;
      addOrRefreshCondition(unit, { id: 'weakened', duration: 1 });
      if (state) state.logs.push(`🌡️ ${unit.name} is Overheated and Weakened while the core cools!`);
    }
    const curTile = state.board.tiles.get(Hex.hexKey(unit.q, unit.r));
    if (!unit.knockedOut && curTile?.surface === 'fire') {
      const res = applyDamageToUnit(state, unit, 3, { damageType: 'fire', vfxEvents }); // ALT fixed: 1d4 avg
      vfxEvents.push({ type: 'hit', q: unit.q, r: unit.r, text: `-${res.dealt} FLAMES`, color: '#f97316' });
    }
    if (!unit.knockedOut) {
      applyZonesOnEnterOrStart(state, unit, vfxEvents);
    }
    if (!unit.knockedOut && getCondition(unit, 'spirit_guardians')) {
      triggerSpiritGuardiansPulse(state, unit, vfxEvents);
    }

    if (unit.knockedOut) {
      checkArenaEnd(state);
      return vfxEvents;
    }

    if (getCondition(unit, 'paralyzed')) {
      unit.actionsLeft = 0;
      unit.bonusActionsLeft = 0;
      unit.movLeft = 0;
      state.logs.push(`⛓️ ${unit.name} is PARALYZED and loses its turn!`);
      return vfxEvents;
    }

    // ALT redesign: Asleep — skips its next turn (wakes early if damaged).
    if (getCondition(unit, 'asleep')) {
      unit.actionsLeft = 0;
      unit.bonusActionsLeft = 0;
      unit.movLeft = 0;
      state.logs.push(`😴 ${unit.name} is Asleep and skips its turn!`);
      return vfxEvents;
    }

    // v3.5 Impure: Unstable Mutation — at the start of each ENEMY's turn,
    // enemies adjacent to the Anomaly become Irradiated.
    if (unit.team === 'enemies') {
      for (const hero of state.units) {
        if (hero.team !== 'heroes' || hero.isSummon || hero.dead || hero.knockedOut) continue;
        if (!hasMechanic(hero, 'unstable_mutation')) continue;
        if (Hex.hexDistance(hero, unit) <= 1) {
          if (addOrRefreshCondition(unit, { id: 'irradiated', duration: 2 })) {
            state.logs.push(`☢️ ${hero.name}'s unstable mutation irradiates ${unit.name}!`);
            vfxEvents.push({ type: 'hit', q: unit.q, r: unit.r, text: 'IRRADIATED!', color: '#84cc16' });
          }
        }
      }
    }
    // v3.5 Impure: Unstable Surge never survives into a new turn.
    unit._unstableSurge = false;

    const baseSpd = getEffectiveSpeed(unit);
    const r1Bonus = state.round === 1 ? (unit.round1BonusMov || 0) : 0;
    let mov = baseSpd + r1Bonus;
    // v3.5 Impure: War Doctrine — Swift (+1 movement to all hero-team units).
    if (state._warDoctrine?.id === 'swift' && unit.team === 'heroes') mov += 1;
    if (getCondition(unit, 'prone')) {
      unit.conditions = unit.conditions.filter(c => c.id !== 'prone');
      mov = Math.max(1, Math.floor(mov * 0.5));
      state.logs.push(`⬆️ ${unit.name} stood up, spending half of their Movement!`);
    }

    if (!unit.knockedOut && (unit.regenPerTurn || 0) > 0 && unit.hp < unit.maxHp) {
      const healedR = healUnit(state, unit, unit.regenPerTurn, unit);
      if (healedR > 0) {
        state.logs.push(`🌿 ${unit.name} regenerated +${healedR} HP!`);
        vfxEvents.push({ type: 'heal', q: unit.q, r: unit.r, text: `+${healedR} REGEN`, color: '#22c55e' });
      }
    }
    unit.actionsLeft = getCondition(unit, 'hasted') ? 2 : 1;
    if (unit._cannotMoveNextTurn) {
      unit._cannotMoveNextTurn = false;
      mov = 0;
      if (state) state.logs.push(`🧲 Iron Grip! ${unit.name} cannot move this turn!`);
    }
    unit.bonusActionsLeft = 1;
    // v3.5 Impure: a Staggered unit loses its Bonus Action on its next turn.
    if (getCondition(unit, 'staggered')) unit.bonusActionsLeft = 0;
    unit.movLeft = mov;
    unit.maxMovThisTurn = mov;
    // v3.5 Impure: War Doctrine — Fortify (all hero-team units gain +2
    // Temp Shield at the start of their turn).
    if (state._warDoctrine?.id === 'fortify' && unit.team === 'heroes') {
      unit.shield = (unit.shield || 0) + 2;
      state.logs.push(`🚩 War Doctrine (Fortify)! ${unit.name} gains +2 Temp Shield!`);
      vfxEvents.push({ type: 'heal', q: unit.q, r: unit.r, text: '+2🛡️ FORTIFY', color: '#38bdf8' });
    }
    // ALT redesign: powder kegs placed by this unit detonate at the start of
    // its next turn.
    if (state.concentrationZones) {
      for (const z of [...state.concentrationZones]) {
        if (z.type === 'powder_keg' && z.casterUid === unit.uid) {
          detonatePowderKeg(state, z, vfxEvents);
        }
      }
    }
    // ALT redesign: Elemental Cycle — attune Fire/Lightning, alternating
    // each turn (Fire first).
    for (const eff of passiveEffectsOfType(unit, 'elemental_cycle')) {
      unit._attunement = unit._attunement === 'fire' ? 'lightning' : 'fire';
      if (state) state.logs.push(unit._attunement === 'fire'
        ? `🔥 Elemental Cycle! ${unit.name} attunes to Fire (+2 damage on fire abilities this turn)!`
        : `⚡ Elemental Cycle! ${unit.name} attunes to Lightning (+1 extra Overload stack on lightning abilities this turn)!`);
    }
    // ALT redesign: Field Repairs — the Artificer's turret regains 3 HP.
    for (const eff of passiveEffectsOfType(unit, 'field_repairs')) {
      for (const sum of state.units) {
        if (sum.isSummon && sum.ownerUid === unit.uid && !sum.dead && !sum.knockedOut && sum.hp < sum.maxHp) {
          const hg = healUnit(state, sum, eff.healFlat || 3);
          if (hg > 0 && state) state.logs.push(`🔧 Field Repairs! ${unit.name}'s turret regains +${hg} HP!`);
        }
      }
    }
    // v3.5 Ascended: Transcendence (Oracle) — he AWAKENS on his fifth
    // turn: +2 damage and +6 Temp Shield for the rest of the combat.
    if (passiveEffectsOfType(unit, 'transcendence').length && !getCondition(unit, 'awakened')) {
      unit._turnsTaken = (unit._turnsTaken || 0) + 1;
      if (unit._turnsTaken >= 5) {
        addOrRefreshCondition(unit, { id: 'awakened', duration: 99, damageBonus: 2 });
        unit.shield = (unit.shield || 0) + 6;
        if (state) state.logs.push(`🌟 Transcendence! ${unit.name} AWAKENS on his fifth turn (+2 damage, +6 Temp Shield for the rest of the combat)!`);
        vfxEvents.push({ type: 'heal', q: unit.q, r: unit.r, text: 'AWAKENED!', color: '#e879f9' });
      }
    }
    // v3.5 Ascended: Living Bark (Briar Warden) — allies within 2 hexes
    // regenerate 1 HP at the start of his turn (his own regen 2 rides on
    // the compound stat_modifiers passive, wired in computeHeroDerived).
    for (const eff of passiveEffectsOfType(unit, 'living_bark_aura')) {
      for (const ally of state.units) {
        if (ally.team !== unit.team || ally.uid === unit.uid || ally.dead || ally.knockedOut) continue;
        if (Hex.hexDistance(unit, ally) > (eff.radius || 2)) continue;
        const hg = healUnit(state, ally, eff.healFlat || 1, unit);
        if (hg > 0 && state) state.logs.push(`🌿 Living Bark! ${ally.name} regenerates +${hg} HP near ${unit.name}!`);
      }
    }
    // v3 mechanics on turn start — AFTER actions/movement are set, so
    // turn-start shields are not overwritten (ordering bug fixed 2026-12-05).
    dispatchMechanic(state, 'on_turn_start', { unit, vfxEvents });
    // ALT: no turn-start choice mechanics remain (Overclock Core, Master
    // Brewer and Siege Mode are skill-bar abilities the player presses).
    dispatchMechanic(state, 'on_turn_start_choice', { unit, vfxEvents });
    recomputeFogOfWar(state);
    return vfxEvents;
  }

  function spawnEdgeReinforcements(state, templatesWithScale, bannerPrefix) {
    if (!templatesWithScale || templatesWithScale.length === 0) return [];
    const occ = getOccupiedMap(state);
    const heroes = state.units.filter(u => u.team === 'heroes' && !u.dead);
    const halfC = state.board.halfCols || 8;
    const halfR = state.board.halfRows || 4;

    const candidateHexes = Array.from(state.board.tiles.values())
      .filter(t => !t.blocked && !occ.has(Hex.hexKey(t.q, t.r)))
      .filter(t => {
        const isEdge = Math.abs(t.col || 0) >= halfC - 2 || Math.abs(t.r) >= halfR - 1;
        const minHeroDist = heroes.length ? Math.min(...heroes.map(h => Hex.hexDistance(t, h))) : 6;
        return isEdge && minHeroDist >= 4;
      })
      .sort((a, b) => {
        const da = heroes.length ? Math.min(...heroes.map(h => Hex.hexDistance(a, h))) : 6;
        const db = heroes.length ? Math.min(...heroes.map(h => Hex.hexDistance(b, h))) : 6;
        return db - da + (Math.random() - 0.5) * 2;
      });

    const vfx = [];
    const avgHeroX = heroes.length ? heroes.reduce((s, h) => s + (h.q + h.r * 0.5), 0) / heroes.length : 0;

    for (let i = 0; i < templatesWithScale.length && i < candidateHexes.length; i++) {
      const spec = templatesWithScale[i];
      const pos = candidateHexes[i];
      state.enemyCounter = (state.enemyCounter || 10) + 1;
      const newEnemy = instantiateEnemyForArena(spec.tpl, state.arenaLevel, state.enemyCounter, pos, !!spec.isElite, spec.hpScale || 0.8);
      newEnemy.name = `${newEnemy.name} (${bannerPrefix})`;
      newEnemy.faceLeft = avgHeroX <= (pos.q + pos.r * 0.5);
      newEnemy.initiative = newEnemy.initiative || 1; // ALT: fixed initiative
      newEnemy.revealedUntilRound = state.round + 1;
      state.units.push(newEnemy);
      state.turnOrder.push(newEnemy);
      vfx.push({ type: 'hit', q: pos.q, r: pos.r, text: `⚠️ ${bannerPrefix}!`, color: '#fb923c' });
    }
    recomputeFogOfWar(state);
    return vfx;
  }

  function endUnitTurn(state) {
    const unit = state.turnOrder[state.turnIndex];
    if (unit && !unit.knockedOut && !unit.dead) {
      const hadOverclocked = !!getCondition(unit, 'overclocked');
      for (const c of unit.conditions) {
        if (c.id !== 'concentrating' && c.id !== 'downed') c.duration -= 1;
      }
      unit.conditions = unit.conditions.filter(c => c.duration > 0);
      // ALT redesign: when Overclocked ends, the Warrior gains Overheated
      // for 2 turns (Weakened during the first turn of Overheated).
      if (hadOverclocked && !getCondition(unit, 'overclocked')) {
        addOrRefreshCondition(unit, { id: 'overheated', duration: 2 });
        const oh = getCondition(unit, 'overheated');
        if (oh) oh.firstTurn = true;
        if (state) state.logs.push(`🌡️ ${unit.name}'s core overheats — Overheated for 2 turns!`);
      }
      if (unit.cooldowns) {
        for (const k of Object.keys(unit.cooldowns)) {
          if (unit.cooldowns[k] > 0) unit.cooldowns[k] -= 1;
          if (unit.cooldowns[k] <= 0) delete unit.cooldowns[k];
        }
      }
      unit.actionsLeft = 0;
      unit.bonusActionsLeft = 0;
      unit.freeExtraAttacks = 0;
      unit.movLeft = 0;
      unit._temporalEchoNoOA = false;
      // v3.5 Impure: Unstable Surge ends with the turn.
      unit._unstableSurge = false;
      unit._overclockDamageFlat = null;
    }

    checkArenaEnd(state);
    if (state.outcome) return [];

    state.turnOrder = state.turnOrder.filter(u => !u.dead);
    if (state.turnIndex >= state.turnOrder.length) state.turnIndex = 0;

    const roundEvents = [];
    const startIdx = state.turnIndex;
    const total = state.turnOrder.length;
    for (let step = 1; step <= total; step++) {
      const candidateIdx = (startIdx + step) % total;
      if (candidateIdx === 0) {
        state.round += 1;
        state._reactionDeclined = {}; // v3: declined reaction prompts can be asked again next round
        for (const t of state.board.tiles.values()) {
          if (t.surfaceTurns) {
            t.surfaceTurns -= 1;
            if (t.surfaceTurns <= 0) t.surface = null;
          }
        }
        if (state.concentrationZones) {
          for (const z of state.concentrationZones) z.turnsLeft -= 1;
          state.concentrationZones = state.concentrationZones.filter(z => z.turnsLeft > 0);
        }

        // Processes Special Arena Objectives on Round turn-over!
        const obj = state.objective;
        if (obj && !state.outcome) {
          if (obj.type === 'survive') {
            if (state.round > obj.targetRounds) {
              const aliveHeroes = state.units.filter(u => u.team === 'heroes' && !u.isSummon && !u.knockedOut && !u.dead);
              if (aliveHeroes.length > 0) {
                state.outcome = 'victory';
                state.logs.push(`🏆🛡️ OBJECTIVE COMPLETE! Your company survived all ${obj.targetRounds} Rounds of the siege!`);
                return roundEvents;
              }
            } else if ((state.round === 2 || state.round === 4) && obj.reinforceSpecs?.length) {
              const aliveEnemies = state.units.filter(u => u.team === 'enemies' && !u.dead && !u.knockedOut);
              if (aliveEnemies.length < 5) {
                const reinfVfx = spawnEdgeReinforcements(state, obj.reinforceSpecs, `R${state.round}`);
                roundEvents.push(...reinfVfx);
                state.logs.push(`🛡️⚠️ Siege (Round ${state.round}/${obj.targetRounds}): Enemy reinforcements entered from the edges!`);
              }
            }
          } else if (obj.type === 'capture' && obj.hexKeys) {
            const heroesInZone = state.units.filter(
              u => u.team === 'heroes' && !u.isSummon && !u.knockedOut && !u.dead && obj.hexKeys.has(Hex.hexKey(u.q, u.r))
            );
            const enemiesInZone = state.units.filter(
              u => u.team === 'enemies' && !u.knockedOut && !u.dead && obj.hexKeys.has(Hex.hexKey(u.q, u.r))
            );
            if (heroesInZone.length > 0 && enemiesInZone.length === 0) {
              obj.progress += 1;
              state.logs.push(`🚩✨ Strategic Point held (${obj.progress}/${obj.targetProgress})!`);
              roundEvents.push({ type: 'heal', q: obj.centerHex.q, r: obj.centerHex.r, text: `🚩 CAPTURE ${obj.progress}/${obj.targetProgress}!`, color: '#fde047' });
              if (obj.progress >= obj.targetProgress) {
                state.outcome = 'victory';
                state.logs.push(`🏆🚩 OBJECTIVE COMPLETE! Your company captured the Strategic Point (${obj.targetProgress}/${obj.targetProgress})!`);
                return roundEvents;
              }
            } else if (heroesInZone.length > 0 && enemiesInZone.length > 0) {
              state.logs.push(`⚔️🚩 Strategic Point CONTESTED (${obj.progress}/${obj.targetProgress})! Drive the enemies out of the golden zone!`);
              roundEvents.push({ type: 'miss', q: obj.centerHex.q, r: obj.centerHex.r, text: '⚔️ CONTESTED!', color: '#fb923c' });
            }
          }
        }
      }
      const cand = state.turnOrder[candidateIdx];
      if (cand && !cand.knockedOut && !cand.dead) {
        state.turnIndex = candidateIdx;
        break;
      }
    }

    recomputeFogOfWar(state);
    return [...roundEvents, ...beginUnitTurn(state)];
  }

  function getUpcomingTurnQueue(state, maxEntries = 9) {
    if (!state || !state.turnOrder.length) return [];
    const activeUnits = state.turnOrder.filter(u => !u.knockedOut && !u.dead);
    if (activeUnits.length === 0) return [];

    const queue = [];
    let idx = state.turnIndex % state.turnOrder.length;
    let simRound = state.round;
    let safety = 0;
    while (queue.length < maxEntries && safety < 50) {
      safety++;
      const u = state.turnOrder[idx];
      if (u && !u.knockedOut && !u.dead && isUnitVisibleToHeroes(state, u)) {
        queue.push({ unit: u, isCurrent: idx === state.turnIndex && simRound === state.round, orderNum: queue.length + 1, round: simRound });
      }
      idx = (idx + 1) % state.turnOrder.length;
      if (idx === 0) simRound += 1;
    }
    return queue;
  }

  function checkArenaEnd(state) {
    const aliveCoreHeroes = state.units.filter(u => u.team === 'heroes' && !u.isSummon && !u.knockedOut && !u.dead);
    const aliveEnemies = state.units.filter(u => u.team === 'enemies' && !u.knockedOut && !u.dead);

    if (aliveCoreHeroes.length === 0) {
      state.outcome = 'defeat';
      return;
    }

    if (aliveEnemies.length === 0) {
      const obj = state.objective;
      // If it is a WAVES Arena, summons the next Wave immediately WITHOUT restoring heroes' HP or resources!
      if (obj && obj.type === 'waves' && obj.currentWave < obj.totalWaves) {
        obj.currentWave += 1;
        const nextWaveSpecs = obj.waveSpecs?.[obj.currentWave - 2] || [];
        spawnEdgeReinforcements(state, nextWaveSpecs, `Wave ${obj.currentWave}`);
        state.logs.push(`🌊⚔️ WAVE ${obj.currentWave}/${obj.totalWaves}! New enemies advance from the edges (no rest or healing between waves)!`);
        const stillAlive = state.units.filter(u => u.team === 'enemies' && !u.knockedOut && !u.dead);
        if (stillAlive.length > 0) return;
      }
      // If Survival before Round 4 and reinforcements are still pending, brings them early; otherwise victory!
      if (obj && obj.type === 'survive' && state.round < 4 && obj.reinforceSpecs?.length && !obj.earlyWaveSpawned) {
        obj.earlyWaveSpawned = true;
        spawnEdgeReinforcements(state, obj.reinforceSpecs, 'Reforço');
        state.logs.push(`🛡️⚔️ You wiped out the vanguard, but a wave of reinforcements appeared at the edges — hold out until Round ${obj.targetRounds}!`);
        const stillAlive = state.units.filter(u => u.team === 'enemies' && !u.knockedOut && !u.dead);
        if (stillAlive.length > 0) return;
      }
      state.outcome = 'victory';
    }
  }

  // ==================== COMPLETE MONSTER TACTICAL AI (Same ● + ▲ + ↺ Rules, Flanking, Hazards & Focus!) ====================
  // ALT AI target scoring (fixed system — no AC, no advantage):
  //   +18 if the hero is killable by a typical hit (hp <= 8 + 2*enemy level)
  //   +12 * (1 - hp/maxHp) — prefer wounded heroes
  //   +8 if the hero is concentrating
  //   -0.5 per point of the hero's shield (temp HP), capped at -6
  //   -2 per point of the hero's flat DR
  //   + the hero's basic-attack fixed damage (threat: dangerous heroes
  //     draw fire), +6 if another enemy is already adjacent to the hero
  //     (Pack Hunt synergy: the pack focuses a flanked target).
  function scoreHeroTargetForAI(state, enemy, hero, isRangedEnemy) {
    // ALT redesign: Taunted — must attack the Guardian if able.
    const taunt = getCondition(enemy, 'taunted');
    if (taunt) return hero.uid === taunt.taunterUid ? 1000 : -1000;
    let sc = 0;
    const estKillThreshold = 8 + (enemy.level || 1) * 2;
    if (hero.hp <= estKillThreshold) sc += 18;
    sc += (1 - hero.hp / Math.max(1, hero.maxHp)) * 12;
    if (hero.concentration) sc += 8;
    sc -= Math.min(6, (hero.shield || 0) * 0.5);
    sc -= (hero.damageReduction || 0) * 2;
    sc += hero.fixedDamage || 0;
    const packAlly = state.units.some(u => u.team === enemy.team && u.uid !== enemy.uid && !u.dead && !u.knockedOut && Hex.hexDistance(u, hero) <= 1);
    if (packAlly) sc += 6;
    return sc;
  }

  function performEnemySingleStep(state, enemy) {
    if (state.outcome || enemy.knockedOut || enemy.dead || getCondition(enemy, 'paralyzed')) {
      return { done: true, vfxEvents: [], anim: null };
    }

    const heroes = state.units.filter(u => u.team === 'heroes' && !u.knockedOut && !u.dead);
    if (heroes.length === 0) return { done: true, vfxEvents: [], anim: null };

    const threatened = isThreatenedInMelee(state, enemy);
    const isRangedEnemy = !!enemy.weapon?.ranged;
    const isHealer = enemy.role === 'healer';
    const sortedTargets = heroes.slice().sort(
      (a, b) => scoreHeroTargetForAI(state, enemy, b, isRangedEnemy) - scoreHeroTargetForAI(state, enemy, a, isRangedEnemy)
    );
    // ALT redesign: Taunted — the enemy may only attack its taunter. The
    // taunter is sorted first (score 1000), but range filters below must
    // not fall through to a non-taunter who happens to be in range.
    const tauntCond = getCondition(enemy, 'taunted');
    const tauntHero = tauntCond ? heroes.find(h => h.uid === tauntCond.taunterUid) : null;

    // v3 REACTION PROMPT GATE: before an enemy attacks (or walks out of a
    // hero's melee reach), a hero with a usable reaction is asked via the UI
    // modal ("Use <Reaction>? [Use] [Save]") instead of auto-firing. The step
    // is retried after the player answers; a declined prompt is not re-asked
    // for the same enemy/hero/reaction this round.
    {
      const prompt = checkEnemyStepReactionPrompt(state, enemy, sortedTargets);
      if (prompt) return { done: false, needsReactionPrompt: prompt, vfxEvents: [], anim: null };
    }

    // 1. TACTICAL BONUS ACTIONS (▲) — Evasion, Heal/Shield, Commands, Curses, Secondary Strikes and Shove into Hazards!
    if (enemy.bonusActionsLeft > 0) {
      if (isRangedEnemy && threatened && !getCondition(enemy, 'disengaged')) {
        const escBonus = enemy.abilities.find(a => a.costType === 'bonus' && a.onlyWhenThreatened && canUseAbility(enemy, a, state).ok);
        if (escBonus) {
          const res = executeAbility(state, enemy, escBonus, { q: enemy.q, r: enemy.r });
          if (res.ok) return { done: false, vfxEvents: res.vfxEvents, anim: res.anim };
        }
      }

      // 1b. Bonus Heal / Shield (▲) prioritizing wounded Front-Line Tanks!
      const bonusHeal = enemy.abilities.find(
        a => a.costType === 'bonus' && (a.effect?.type === 'heal' || a.effect?.type === 'heal_and_ward') && canUseAbility(enemy, a, state).ok
      );
      if (bonusHeal) {
        const woundedAlly = state.units
          .filter(u => u.team === 'enemies' && !u.dead && !u.knockedOut && u.hp / u.maxHp < 0.90 && getAbilityAreaPreview(state, enemy, bonusHeal, { q: u.q, r: u.r }).valid)
          .sort((a, b) => {
            const frontA = a.role === 'frontline' || a.role === 'brute' ? -0.18 : 0;
            const frontB = b.role === 'frontline' || b.role === 'brute' ? -0.18 : 0;
            return (a.hp / a.maxHp + frontA) - (b.hp / b.maxHp + frontB);
          })[0];
        if (woundedAlly) {
          const res = executeAbility(state, enemy, bonusHeal, { q: woundedAlly.q, r: woundedAlly.r });
          if (res.ok) return { done: false, vfxEvents: res.vfxEvents, anim: res.anim };
        }
      }

      // 1c. Bonus Command Order (▲ e.g. Castellan commanding an ally in range!)
      const cmdBonus = enemy.abilities.find(
        a => a.costType === 'bonus' && a.effect?.type === 'command_ally_strike' && canUseAbility(enemy, a, state).ok
      );
      if (cmdBonus) {
        const readyAlly = state.units.find(
          u =>
            u.team === 'enemies' &&
            u.uid !== enemy.uid &&
            !u.dead &&
            !u.knockedOut &&
            getAbilityAreaPreview(state, enemy, cmdBonus, { q: u.q, r: u.r }).valid &&
            heroes.some(h => Hex.hexDistance(u, h) <= (u.weaponRange || 1))
        );
        if (readyAlly) {
          const res = executeAbility(state, enemy, cmdBonus, { q: readyAlly.q, r: readyAlly.r });
          if (res.ok) return { done: false, vfxEvents: res.vfxEvents, anim: res.anim };
        }
      }

      // 1d. Buffs & Area Roars as Bonus (▲ Deadly Aim, Shield Wall, Dread Wail!)
      const bonusSelf = enemy.abilities.find(
        a =>
          a.costType === 'bonus' &&
          !a.isCommonAction &&
          !a.onlyWhenThreatened &&
          a.targetType === 'self' &&
          (!a.isConcentration || !enemy.concentration) &&
          canUseAbility(enemy, a, state).ok &&
          (!a.aoeType || heroes.some(hr => Hex.hexDistance(enemy, hr) <= (a.aoeRadius || 1)))
      );
      if (bonusSelf && Hex.hexDistance(enemy, sortedTargets[0]) <= 7) {
        const res = executeAbility(state, enemy, bonusSelf, { q: enemy.q, r: enemy.r });
        if (res.ok) return { done: false, vfxEvents: res.vfxEvents, anim: res.anim };
      }

      // 1e. Offensive Skills / Debuffs as Bonus Action (▲ Thorn Venom, Sand in the Eyes, Prey Frenzy!)
      const bonusOff = enemy.abilities.filter(
        a => a.costType === 'bonus' && !a.isCommonAction && a.targetType === 'enemy' && canUseAbility(enemy, a, state).ok
      );
      for (const bo of bonusOff) {
        for (const h of sortedTargets) {
          if (tauntHero && h.uid !== tauntHero.uid) continue; // Taunted: only the taunter
          if (bo.applyCondition && getCondition(h, bo.applyCondition.id)) continue;
          if (getAbilityAreaPreview(state, enemy, bo, { q: h.q, r: h.r }).valid) {
            const res = executeAbility(state, enemy, bo, { q: h.q, r: h.r });
            if (res.ok) return { done: false, vfxEvents: res.vfxEvents, anim: res.anim };
          }
        }
      }

    }

    // 2. Archer/Healer retreat when threatened!
    if (isRangedEnemy && threatened && enemy.movLeft >= 1 && (getCondition(enemy, 'disengaged') || isHealer)) {
      const occ = getOccupiedMap(state);
      const reachable = getBg3ReachableHexes(state, enemy, occ);
      let bestKite = null;
      let bestKiteScore = -Infinity;
      for (const [k] of reachable.entries()) {
        const h = Hex.parseHexKey(k);
        const minHeroDist = Math.min(...heroes.map(hr => Hex.hexDistance(h, hr)));
        if (minHeroDist >= 2 && minHeroDist <= Math.max(5, enemy.weaponRange)) {
          const t = state.board.tiles.get(k);
          const sc = minHeroDist * 3 + (t?.surface === 'fire' || t?.terrain === 'hazard' ? -15 : 0);
          if (sc > bestKiteScore) {
            bestKiteScore = sc;
            bestKite = h;
          }
        }
      }
      if (bestKite) {
        const mv = executeMove(state, enemy, bestKite);
        if (mv.ok) return { done: false, vfxEvents: mv.vfxEvents, anim: mv.anim };
      }
    }

    // 2b. HEALER PRIORITY: Uses an Action (●) to heal the front-line warriors!
    const mainHeal = enemy.abilities.find(
      a => (a.costType || 'action') === 'action' && (a.effect?.type === 'heal' || a.effect?.type === 'heal_and_ward') && canUseAbility(enemy, a, state).ok
    );
    if (mainHeal) {
      const woundedFront = state.units
        .filter(u => u.team === 'enemies' && !u.dead && !u.knockedOut && u.hp < u.maxHp - 2 && getAbilityAreaPreview(state, enemy, mainHeal, { q: u.q, r: u.r }).valid)
        .sort((a, b) => {
          const frontA = a.role === 'frontline' || a.role === 'brute' ? -0.2 : 0;
          const frontB = b.role === 'frontline' || b.role === 'brute' ? -0.2 : 0;
          return (a.hp / a.maxHp + frontA) - (b.hp / b.maxHp + frontB);
        })[0];
      if (woundedFront) {
        const res = executeAbility(state, enemy, mainHeal, { q: woundedFront.q, r: woundedFront.r });
        if (res.ok) return { done: false, vfxEvents: res.vfxEvents, anim: res.anim };
      }
    }

    // 3. Tries an offensive Special Skill as Action (●) on the best target (or biggest AoE cluster!)
    const specials = enemy.abilities.filter(
      a => !a.isBasicAttack && !a.isCommonAction && a.effect?.type !== 'heal' && (a.costType || 'action') === 'action' && canUseAbility(enemy, a, state).ok
    );
    for (const sp of specials) {
      if (sp.isConcentration && enemy.concentration) continue;
      if (sp.targetType === 'self') {
        const hitsAnyone = !sp.aoeType || heroes.some(hr => Hex.hexDistance(enemy, hr) <= (sp.aoeRadius || 1));
        if (hitsAnyone && getAbilityAreaPreview(state, enemy, sp, { q: enemy.q, r: enemy.r }).valid) {
          const res = executeAbility(state, enemy, sp, { q: enemy.q, r: enemy.r });
          if (res.ok) return { done: false, vfxEvents: res.vfxEvents, anim: res.anim };
        }
      } else {
        const candTargets = sortedTargets
          .filter(h => (!tauntHero || h.uid === tauntHero.uid) && getAbilityAreaPreview(state, enemy, sp, { q: h.q, r: h.r }).valid)
          .sort((a, b) => {
            if (sp.aoeType === 'burst') {
              const ca = heroes.filter(x => Hex.hexDistance(a, x) <= (sp.aoeRadius || 1)).length;
              const cb = heroes.filter(x => Hex.hexDistance(b, x) <= (sp.aoeRadius || 1)).length;
              if (cb !== ca) return cb - ca;
            }
            return scoreHeroTargetForAI(state, enemy, b, isRangedEnemy) - scoreHeroTargetForAI(state, enemy, a, isRangedEnemy);
          });
        if (candTargets.length > 0) {
          const res = executeAbility(state, enemy, sp, { q: candTargets[0].q, r: candTargets[0].r });
          if (res.ok) return { done: false, vfxEvents: res.vfxEvents, anim: res.anim };
        }
      }
    }

    // 4. Tries a Basic Attack (● + Extra Attack) picking the most vulnerable/priority target!
    const basic = enemy.abilities.find(a => a.isBasicAttack);
    if (basic && canUseAbility(enemy, basic, state).ok) {
      const inRange = sortedTargets.filter(h => (!tauntHero || h.uid === tauntHero.uid) && getAbilityAreaPreview(state, enemy, basic, { q: h.q, r: h.r }).valid);
      if (inRange.length > 0) {
        const res = executeAbility(state, enemy, basic, { q: inRange[0].q, r: inRange[0].r });
        if (res.ok) return { done: false, vfxEvents: res.vfxEvents, anim: res.anim };
      }
    }

    // 5. Tactical Movement (Pack Flanking & Stealth, Avoiding Known Hazards, Healers behind!)
    const focusHero = sortedTargets[0] || heroes[0];
    const nearest = heroes.slice().sort((a, b) => Hex.hexDistance(enemy, a) - Hex.hexDistance(enemy, b))[0];
    // ALT redesign: a Taunted enemy moves toward its taunter, even if
    // another hero is adjacent (it may not attack that hero instead).
    const moveAnchor = tauntHero || nearest;
    const frontAllies = state.units.filter(
      u => u.team === 'enemies' && u.uid !== enemy.uid && !u.dead && !u.knockedOut && (u.role === 'frontline' || u.role === 'brute' || u.isMiniBoss || u.isBoss)
    );

    if (enemy.movLeft >= 1) {
      const occ = getOccupiedMap(state);
      const reachable = getBg3ReachableHexes(state, enemy, occ);

      if (isHealer && frontAllies.length > 0 && reachable.size > 0) {
        const anchor = frontAllies.slice().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
        let bestHealHex = null;
        let bestHealScore = -Infinity;
        for (const [k] of reachable.entries()) {
          const h = Hex.parseHexKey(k);
          const t = state.board.tiles.get(k);
          const dAnchor = Hex.hexDistance(h, anchor);
          const dHero = Math.min(...heroes.map(hr => Hex.hexDistance(h, hr)));
          const anchorToHero = Math.min(...heroes.map(hr => Hex.hexDistance(anchor, hr)));
          const staysBehind = dHero > anchorToHero ? 8 : -6;
          const rangeOk = dAnchor >= 2 && dAnchor <= 4 ? 7 : -Math.abs(dAnchor - 3) * 3;
          const hazardPen = (t?.terrain === 'hazard' || t?.surface === 'fire' ? -15 : 0);
          const sc = staysBehind + rangeOk + Math.min(6, dHero) + hazardPen;
          if (sc > bestHealScore) {
            bestHealScore = sc;
            bestHealHex = h;
          }
        }
        if (bestHealHex && !Hex.hexEquals(bestHealHex, enemy)) {
          const curHeroDist = Math.min(...heroes.map(hr => Hex.hexDistance(enemy, hr)));
          const curAnchorDist = Hex.hexDistance(enemy, anchor);
          if (curAnchorDist > 5 || curHeroDist <= 2) {
            const mv = executeMove(state, enemy, bestHealHex);
            if (mv.ok) return { done: false, vfxEvents: mv.vfxEvents, anim: mv.anim };
          }
        }
      } else if (Hex.hexDistance(enemy, moveAnchor) > enemy.weaponRange || !Hex.hasLineOfSight(state.board, enemy, moveAnchor)) {
        if (reachable.size > 0) {
          let bestHex = null;
          const goalHero = Hex.hexDistance(enemy, focusHero) <= enemy.movLeft + 2 ? focusHero : nearest;

          // If it can reach a hero right now, picks the adjacent hex with Flanking and no Hazard!
          if (!isRangedEnemy) {
            let bestMeleeScore = -Infinity;
            for (const [k] of reachable.entries()) {
              const h = Hex.parseHexKey(k);
              const adjTarget = sortedTargets.find(hr => (!tauntHero || hr.uid === tauntHero.uid) && Hex.hexDistance(h, hr) <= enemy.weaponRange);
              if (!adjTarget) continue;
              const t = state.board.tiles.get(k);
              const firePen = t?.terrain === 'hazard' || t?.surface === 'fire' ? -14 : 0;
              const hasFlankAlly = state.units.some(al => al.team === 'enemies' && al.uid !== enemy.uid && !al.dead && !al.knockedOut && Hex.hexDistance(al, adjTarget) <= 1);
              const sc = scoreHeroTargetForAI(state, enemy, adjTarget, false) + (hasFlankAlly ? 8 : 0) + firePen;
              if (sc > bestMeleeScore) {
                bestMeleeScore = sc;
                bestHex = h;
              }
            }
          }

          if (!bestHex) {
            const captureGoal = state.objective?.type === 'capture' && state.objective.centerHex && !isRangedEnemy
              ? state.objective.centerHex
              : goalHero;
            const fullRoute = Hex.findFullPathToward(state.board, enemy, captureGoal, occ, enemy.team);
            if (!isRangedEnemy && fullRoute.length > 0) {
              for (let i = fullRoute.length - 1; i >= 0; i--) {
                const k = Hex.hexKey(fullRoute[i].q, fullRoute[i].r);
                if (reachable.has(k)) {
                  bestHex = fullRoute[i];
                  break;
                }
              }
            }
          }

          if (!bestHex) {
            const desired = isRangedEnemy ? Math.max(4, enemy.weaponRange - 1) : 1;
            let bestScore = -Infinity;
            for (const [k] of reachable.entries()) {
              const h = Hex.parseHexKey(k);
              const t = state.board.tiles.get(k);
              const dist = Hex.hexDistance(h, goalHero);
              const hasLos = Hex.hasLineOfSight(state.board, h, goalHero) ? 6 : 0;
              const capBonus = state.objective?.type === 'capture' && state.objective.hexKeys?.has(k) ? 8 : 0;
              const zoneBad = state.concentrationZones?.some(z => (z.fixedDamage || z.damageDice) && z.hexKeys.has(k)) ? -14 : 0;
              const score = -Math.abs(dist - desired) * 3 - dist * 0.5 + hasLos + capBonus + zoneBad + (t?.terrain === 'hazard' || t?.surface === 'fire' ? -12 : 0);
              if (score > bestScore) {
                bestScore = score;
                bestHex = h;
              }
            }
          }

          if (bestHex && !Hex.hexEquals(bestHex, enemy)) {
            const mv = executeMove(state, enemy, bestHex);
            if (mv.ok) return { done: false, vfxEvents: mv.vfxEvents, anim: mv.anim };
          }
        }
      }
    }


    return { done: true, vfxEvents: [], anim: null };
  }

  // ==================== ARENAS RETANGULARES VARIADAS (HEXÁGONOS EM GRADE WIDESCREEN) ====================
  let lastArenaLayoutId = null;

  function offsetToAxial(col, r) {
    return { q: col - Math.floor(r / 2), r };
  }

  function applyTerrainKind(tile, terrain) {
    if (!tile) return;
    tile.terrain = terrain;
    if (terrain === 'tree' || terrain === 'pillar') {
      tile.blocked = true;
      tile.blocksLos = true;
    } else if (terrain === 'wall' || terrain === 'water') {
      // Low Walls and Rivers/Moats block walking, but ALLOW sight/shots and Leaping (▲) over them!
      tile.blocked = true;
      tile.blocksLos = false;
    } else {
      tile.blocked = false;
      tile.blocksLos = false;
    }
  }

  // 12 EXPANDED Arena-Shaped Tactical Arenas (15×13 hexes!) Low-Magic: FORESTS, HILLS and CAVES!
  const BG3_ARENA_LAYOUTS = [
    {
      id: 'floresta_emboscada',
      name: 'Ancient Forest Trail',
      tacticalTag: 'Expanded Forest (15×13) • Flank Ambush, Trees & Bushes',
      mapBg: 'assets/maps/map_forest.jpg',
      subBiome: 'forest',
      wilderness: true,
      heroSpawns: [
        [0, 5],
        [-1, 5],
        [1, 5]
      ],
      enemySpawns: [
        [-5, -3],
        [5, -3],
        [0, -4],
        [-4, 0],
        [4, 0]
      ],
      features: [
        { t: 'tree', p: [[-6, -5], [-6, -3], [-4, -4], [-3, -2], [-6, 3], [-4, 4], [-3, 3], [6, -5], [6, -4], [4, -4], [3, -2], [6, 3], [4, 4], [3, 3], [0, -2], [-3, 1], [3, 1], [-7, 0], [7, 0]] },
        { t: 'wall', p: [[-2, 2], [2, 2], [-2, -3], [2, -3], [0, 2]] },
        { t: 'bush', p: [[-4, 1], [-1, 0], [1, 0], [4, 1], [-2, 4], [2, 4], [0, -1]] }
      ],
      halfCols: 7,
      halfRows: 6
    },
    {
      id: 'colinas_vento_norte',
      name: 'Howling Wind Hills',
      tacticalTag: 'Expanded Hills (15×13) • South → North Climb, Boulders & Ridges',
      mapBg: 'assets/maps/map_hills.jpg',
      subBiome: 'hills',
      wilderness: true,
      heroSpawns: [
        [-1, 5],
        [0, 5],
        [1, 5]
      ],
      enemySpawns: [
        [0, -4],
        [-3, -4],
        [3, -4],
        [-4, -3],
        [4, -3]
      ],
      features: [
        { t: 'pillar', p: [[-3, -2], [3, -2], [-3, 2], [3, 2], [-5, -4], [5, -4], [0, -2], [-4, 1], [4, 1], [-6, -2], [6, -2]] },
        { t: 'wall', p: [[-2, -2], [2, -2], [-1, 3], [1, 3], [-4, 0], [4, 0]] },
        { t: 'tree', p: [[-6, -1], [-6, 4], [6, -1], [6, 4], [-7, -5], [7, -5]] },
        { t: 'rubble', p: [[0, 1], [-2, -3], [2, -3], [-3, 3], [3, 3], [-1, 0], [1, 0]] },
        { t: 'bush', p: [[-3, -1], [3, -1], [-2, 4], [2, 4], [-5, 2], [5, 2]] }
      ],
      halfCols: 7,
      halfRows: 6
    },
    {
      id: 'caverna_estalagmites',
      name: 'Deep Limestone Caverns',
      tacticalTag: 'Expanded Cave (15×13) • Stalagmites, Underground Pits & Passages',
      mapBg: 'assets/maps/map_caves.jpg',
      subBiome: 'cave',
      wilderness: false,
      heroSpawns: [
        [-6, -1],
        [-6, 0],
        [-6, 1]
      ],
      enemySpawns: [
        [4, -3],
        [5, 0],
        [4, 3],
        [3, -4],
        [3, 4]
      ],
      features: [
        { t: 'pillar', p: [[-6, -5], [-6, -4], [-3, -3], [-2, 2], [0, -4], [0, 0], [0, 4], [2, -3], [2, 3], [6, -5], [6, 5], [-6, 5], [-4, 3], [4, -1], [4, 2]] },
        { t: 'water', p: [[-1, -3], [-1, 3], [3, 0], [3, -1]] },
        { t: 'wall', p: [[-4, -1], [-4, 1], [3, -2], [3, 2], [-1, -1], [-1, 1]] },
        { t: 'rubble', p: [[-3, 0], [-1, 0], [1, -1], [1, 1], [3, -3], [3, 3], [-4, -4], [-4, 4], [4, 1]] }
      ],
      halfCols: 7,
      halfRows: 6
    },
    {
      id: 'bosque_sombras_invertido',
      name: 'Wildwood Thicket',
      tacticalTag: 'Expanded Forest (15×13) • East → West Incursion & Stream',
      mapBg: 'assets/maps/map_ascended.jpg',
      subBiome: 'forest',
      wilderness: true,
      heroSpawns: [
        [6, -1],
        [6, 0],
        [6, 1]
      ],
      enemySpawns: [
        [-4, -3],
        [-5, 0],
        [-4, 3],
        [-3, -4],
        [-3, 4]
      ],
      features: [
        { t: 'tree', p: [[-6, -5], [-6, -4], [-2, -3], [-1, -1], [2, -4], [3, -1], [0, 2], [1, 3], [-2, 3], [3, 3], [6, -5], [6, 5], [-6, 5], [0, -5], [0, 5], [4, -3], [4, 3], [-4, -1]] },
        { t: 'water', p: [[0, -4], [0, -3], [-1, 4], [-1, 3]] },
        { t: 'wall', p: [[-3, -2], [-3, 2], [2, 0], [4, 0]] },
        { t: 'bush', p: [[4, -2], [4, 2], [1, -2], [-1, 0], [-3, 0], [-2, -4], [-2, 4], [3, 1], [-4, 2]] }
      ],
      halfCols: 7,
      halfRows: 6
    },
    {
      id: 'vau_colinas_cinzentas',
      name: 'Stony Hills Ford',
      tacticalTag: 'Expanded Hills (15×13) • River Crossing, North Bridge & South Ford',
      mapBg: 'assets/maps/map_wilderness.jpg',
      subBiome: 'hills',
      wilderness: true,
      heroSpawns: [
        [-6, 1],
        [-6, 2],
        [-5, 3]
      ],
      enemySpawns: [
        [4, -3],
        [5, -1],
        [4, 3],
        [5, -4],
        [4, 0]
      ],
      features: [
        { t: 'water', p: [[0, -6], [0, -5], [0, -4], [0, 0], [0, 1], [-1, 1], [0, 5], [0, 6], [1, -5]] },
        { t: 'wall', p: [[-1, -3], [1, -3], [-2, 0], [2, -1], [-3, 2]] },
        { t: 'rubble', p: [[0, 2], [0, 3], [0, 4], [-1, 2], [1, 3], [3, -2], [-3, -1]] },
        { t: 'pillar', p: [[-4, -3], [3, -4], [3, 2], [6, -5], [-6, 5], [4, 1], [-4, 4]] },
        { t: 'tree', p: [[-6, -4], [-3, 5], [6, 4], [3, 5], [-6, 0], [6, -2]] },
        { t: 'bush', p: [[-2, 4], [2, -3], [3, 3], [-4, 0]] }
      ],
      halfCols: 7,
      halfRows: 6
    },
    {
      id: 'abismo_minas_antigas',
      name: 'Abandoned Mine Galleries',
      tacticalTag: 'Expanded Cave (15×13) • North → South Advance, Chasms & Stalagmites',
      mapBg: 'assets/maps/map_caves.jpg',
      subBiome: 'cave',
      wilderness: false,
      heroSpawns: [
        [-1, -5],
        [0, -5],
        [1, -5]
      ],
      enemySpawns: [
        [0, 4],
        [-3, 4],
        [3, 4],
        [-4, 3],
        [4, 3]
      ],
      features: [
        { t: 'water', p: [[-3, -1], [-3, 0], [3, -1], [3, 0], [-4, 0], [4, 0]] },
        { t: 'pillar', p: [[-2, -3], [2, -3], [-2, 2], [2, 2], [-5, 0], [5, 0], [-6, -4], [6, -4], [-6, 4], [6, 4], [0, 1]] },
        { t: 'wall', p: [[0, -2], [-4, -3], [4, -3], [-1, 3], [1, 3]] },
        { t: 'rubble', p: [[-1, 0], [1, 0], [-4, 2], [4, 2], [0, 3], [-3, -2], [3, -2]] }
      ],
      halfCols: 7,
      halfRows: 6
    },
    {
      id: 'palicada_saqueadores',
      name: 'Highland Palisade',
      tacticalTag: 'Expanded Hills (15×13) • Pincer Entry, Fort & Boulders',
      mapBg: 'assets/maps/map_order.jpg',
      subBiome: 'hills',
      wilderness: true,
      heroSpawns: [
        [-6, -4],
        [-5, -4],
        [-6, 3]
      ],
      enemySpawns: [
        [4, 1],
        [5, 3],
        [4, -2],
        [5, 0],
        [3, 4]
      ],
      features: [
        { t: 'wall', p: [[2, -3], [2, -2], [2, 1], [2, 2], [3, -4], [4, -4], [-2, 0]] },
        { t: 'pillar', p: [[2, -4], [2, 4], [-3, 0], [-2, 3], [6, -4], [-4, -2], [4, 2]] },
        { t: 'tree', p: [[-6, -1], [-3, -4], [0, -5], [0, 5], [6, 4], [-6, 5], [6, -2]] },
        { t: 'bush', p: [[-4, -3], [-4, 3], [-1, -1], [0, 2], [3, 0], [-3, 1], [3, -1]] },
        { t: 'rubble', p: [[1, 0], [3, -3], [-3, 2], [1, 3], [-1, -3]] }
      ],
      halfCols: 7,
      halfRows: 6
    },
    {
      // v3.5 (2026-12-08): a ruined ring-fort — low walls form a broken
      // circle around an open plaza, with a single 1-hex gate north and
      // south. Ranged fire crosses the low walls, but melee must funnel
      // through the gates or flank all the way around the outside.
      id: 'anfiteatro_ruinas',
      name: 'Ruined Amphitheatre',
      tacticalTag: 'Expanded Ruins (15×13) • Ring Fort, Two Gates & Open Plaza',
      mapBg: 'assets/maps/map_ruins.jpg',
      subBiome: 'hills',
      wilderness: false,
      heroSpawns: [
        [-1, 5],
        [0, 5],
        [1, 5]
      ],
      enemySpawns: [
        [0, -5],
        [-2, -4],
        [2, -4],
        [-3, -5],
        [3, -5]
      ],
      features: [
        { t: 'wall', p: [[-4, -3], [-3, -3], [-2, -3], [-1, -3], [1, -3], [2, -3], [3, -3], [4, -3], [-4, 3], [-3, 3], [-2, 3], [-1, 3], [1, 3], [2, 3], [3, 3], [4, 3], [-5, -2], [-5, -1], [-5, 0], [-5, 1], [-5, 2], [5, -2], [5, -1], [5, 0], [5, 1], [5, 2]] },
        { t: 'pillar', p: [[-5, -3], [5, -3], [-5, 3], [5, 3], [-2, 0], [2, 0], [-6, -5], [6, -5], [-6, 5], [6, 5]] },
        { t: 'rubble', p: [[-1, -1], [1, 1], [-1, 1], [1, -1], [-3, -5], [3, -5]] },
        { t: 'bush', p: [[-3, 1], [3, -1], [-6, 0], [6, 0], [0, -5], [0, 5]] }
      ],
      halfCols: 7,
      halfRows: 6
    },
    {
      // v3.5 (2026-12-08): two water channels split the board into three
      // land strips; the only dry crossings are the fords — west channel
      // at rows 0 and 4, east channel at rows -4 and 0. Melee must commit
      // to a ford; ranged fights across the water.
      id: 'delta_tres_ilhas',
      name: 'Three-Ford Delta',
      tacticalTag: 'Expanded Hills (15×13) • Twin Channels, Three Fords',
      mapBg: 'assets/maps/map_wilderness.jpg',
      subBiome: 'hills',
      wilderness: true,
      heroSpawns: [
        [-6, 0],
        [-6, -1],
        [-6, 1]
      ],
      enemySpawns: [
        [6, 0],
        [5, -2],
        [5, 2],
        [6, -3],
        [6, 3]
      ],
      features: [
        { t: 'water', p: [[-2, -6], [-2, -5], [-2, -4], [-2, -3], [-2, -2], [-2, -1], [-2, 1], [-2, 2], [-2, 3], [-2, 5], [-2, 6], [2, -6], [2, -5], [2, -3], [2, -2], [2, -1], [2, 1], [2, 2], [2, 3], [2, 4], [2, 5], [2, 6]] },
        { t: 'pillar', p: [[0, -4], [0, 4], [-1, -2], [1, 2], [-4, -5], [4, 5]] },
        { t: 'tree', p: [[-5, -4], [-4, 3], [4, -3], [5, 4], [-6, 5], [6, -5]] },
        { t: 'bush', p: [[-3, 1], [3, -1], [-1, 3], [1, -3], [-4, -1], [4, 1]] },
        { t: 'rubble', p: [[-2, 0], [2, 0], [-2, 4], [2, -4], [0, -1], [0, 1]] }
      ],
      halfCols: 7,
      halfRows: 6
    },
    {
      // v3.5 (2026-12-08): dense tree walls carve three horizontal lanes;
      // the lanes connect only through gaps at columns -4, 0 and 4, plus a
      // walled central gate at (0,0). Diagonal SW → NE advance — pick a
      // lane, or pay to switch lanes mid-fight.
      id: 'bosque_corredores',
      name: 'Hedge Maze',
      tacticalTag: 'Expanded Forest (15×13) • Three Lanes, Gated Crossings',
      mapBg: 'assets/maps/map_forest.jpg',
      subBiome: 'forest',
      wilderness: true,
      heroSpawns: [
        [-6, 5],
        [-5, 5],
        [-6, 4]
      ],
      enemySpawns: [
        [6, -5],
        [5, -5],
        [6, -4],
        [4, -4],
        [5, -3]
      ],
      features: [
        { t: 'tree', p: [[-6, -2], [-5, -2], [-3, -2], [-2, -2], [-1, -2], [1, -2], [2, -2], [3, -2], [5, -2], [6, -2], [-6, 2], [-5, 2], [-3, 2], [-2, 2], [-1, 2], [1, 2], [2, 2], [3, 2], [5, 2], [6, 2]] },
        { t: 'wall', p: [[0, -1], [0, 1]] },
        { t: 'pillar', p: [[-3, 0], [3, 0], [-6, -5], [6, 5]] },
        { t: 'bush', p: [[-5, -4], [5, 4], [-2, 5], [2, -5], [-6, 0], [6, 0]] },
        { t: 'rubble', p: [[-1, -4], [1, 4], [0, -5], [0, 5], [-4, 0], [4, 0]] }
      ],
      halfCols: 7,
      halfRows: 6
    },
    {
      // v3.5 (2026-12-08): two solid pillar peaks (west and east) leave a
      // narrow saddle at the centre column; ponds pinch the north and
      // south edges. Diagonal SW → NE advance — through the saddle, or
      // around a peak.
      id: 'pico_duplo',
      name: 'Twin Peaks Saddle',
      tacticalTag: 'Expanded Hills (15×13) • Twin Peaks, Saddle Pass & Ponds',
      mapBg: 'assets/maps/map_hills.jpg',
      subBiome: 'hills',
      wilderness: true,
      heroSpawns: [
        [-6, 4],
        [-6, 5],
        [-5, 5]
      ],
      enemySpawns: [
        [6, -4],
        [5, -5],
        [6, -5],
        [4, -4],
        [5, -3]
      ],
      features: [
        { t: 'pillar', p: [[-3, -2], [-3, -1], [-3, 0], [-3, 1], [-2, -1], [-2, 0], [-4, 0], [-2, 1], [3, -2], [3, -1], [3, 0], [3, 1], [2, -1], [2, 0], [4, 0], [2, 1]] },
        { t: 'water', p: [[0, -5], [-1, -5], [1, -5], [0, 5], [1, 5], [-1, 5]] },
        { t: 'wall', p: [[-1, -3], [1, -3], [-1, 3], [1, 3]] },
        { t: 'tree', p: [[-6, -4], [6, 4], [-5, -2], [5, 2]] },
        { t: 'bush', p: [[-4, 3], [4, -3], [0, -1], [0, 1]] },
        { t: 'rubble', p: [[-1, 0], [1, 0], [0, -2], [0, 2], [-6, 0], [6, 0]] }
      ],
      halfCols: 7,
      halfRows: 6
    },
    {
      // v3.5 (2026-12-08): a cross of low walls quarters the board; the
      // only crossing between quadrants is the 1-hex central plaza (0,0)
      // or the long way around the wall ends. Diagonal SW → NE advance —
      // the plaza is the chokepoint, the edges are the flank.
      id: 'encruzilhada',
      name: 'Crossroads',
      tacticalTag: 'Expanded Hills (15×13) • Walled Cross, Central Plaza',
      mapBg: 'assets/maps/map_order.jpg',
      subBiome: 'hills',
      wilderness: false,
      heroSpawns: [
        [-6, 5],
        [-5, 5],
        [-6, 4]
      ],
      enemySpawns: [
        [6, -5],
        [5, -5],
        [6, -4],
        [4, -4],
        [5, -3]
      ],
      features: [
        { t: 'wall', p: [[0, -5], [0, -4], [0, -3], [0, -2], [0, -1], [0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [-6, 0], [-5, 0], [-4, 0], [-3, 0], [-2, 0], [-1, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0]] },
        { t: 'pillar', p: [[-1, -1], [1, -1], [-1, 1], [1, 1], [-6, -5], [6, 5]] },
        { t: 'tree', p: [[-4, -4], [4, 4], [-4, 4], [4, -4]] },
        { t: 'bush', p: [[-2, 3], [2, -3], [-3, -2], [3, 2]] },
        { t: 'rubble', p: [[-2, -2], [2, 2], [-5, 2], [5, -2]] }
      ],
      halfCols: 7,
      halfRows: 6
    }
  ];

  const BG3_MINIBOSS_LAYOUT = {
    id: 'portao_ferro_angmar',
    name: 'Fortified Gorge',
    tacticalTag: 'Mini-Boss in the Hills (15×13) • Moat, Bridge & Boulders',
    mapBg: 'assets/maps/map_ruins.jpg',
    subBiome: 'hills',
    wilderness: true,
    halfCols: 7,
    halfRows: 6,
    heroSpawns: [
      [-6, 0],
      [-6, -1],
      [-6, 1]
    ],
    enemySpawns: [
      [4, 0],
      [5, -2],
      [5, 2],
      [4, -4],
      [4, 4]
    ],
    features: [
      { t: 'water', p: [[1, -6], [1, -5], [1, -3], [1, -2], [1, 2], [1, 3], [1, 5], [1, 6]] },
      { t: 'pillar', p: [[2, -2], [2, 2], [-2, -2], [-2, 2], [5, -4], [5, 4], [-4, -3], [-4, 3]] },
      { t: 'wall', p: [[2, -3], [2, 3], [-1, 0], [4, -1], [4, 1], [-3, 0]] },
      { t: 'tree', p: [[-6, -5], [-4, -5], [-6, 5], [-4, 5], [6, -5], [6, 5], [6, 0]] },
      { t: 'bush', p: [[-3, -2], [-3, 2], [-1, -4], [-1, 4], [2, -1], [2, 1]] },
      { t: 'rubble', p: [[1, -4], [1, 4], [1, 0], [-2, -3], [-2, 3], [3, -2], [3, 2]] }
    ]
  };

  const BG3_FINALBOSS_LAYOUT = {
    id: 'salao_reis_esquecidos',
    name: 'Iron Crown Sanctum',
    tacticalTag: 'Final Boss in the Crater (15×13) • Fallen Star Wreck & Chasms',
    mapBg: 'assets/maps/map_impure.jpg',
    subBiome: 'cave',
    wilderness: false,
    halfCols: 7,
    halfRows: 6,
    heroSpawns: [
      [-6, 1],
      [-6, 0],
      [-5, 2]
    ],
    enemySpawns: [
      [5, 0],
      [4, -2],
      [4, 2],
      [5, -1],
      [5, 1]
    ],
    features: [
      { t: 'water', p: [[-2, -6], [-1, -6], [0, -6], [1, -6], [-2, 6], [-1, 6], [0, 6], [1, 6]] },
      { t: 'pillar', p: [[-3, -3], [-3, 3], [-1, -2], [-1, 2], [2, -2], [2, 2], [5, -4], [5, 4], [-2, 0], [1, -4], [1, 4]] },
      { t: 'wall', p: [[-2, -1], [-2, 1], [2, -1], [2, 1], [4, -3], [4, 3], [-4, -2]] },
      { t: 'rubble', p: [[-2, -2], [-2, 2], [1, -3], [1, 3], [4, 0], [-6, -5], [-6, 5], [6, -5], [6, 5], [0, 0]] }
    ]
  };

  function ensureAllSpawnsConnected(board, originHex, targetHexes) {
    const getReachableSet = () => {
      const visited = new Set([Hex.hexKey(originHex.q, originHex.r)]);
      const queue = [originHex];
      while (queue.length > 0) {
        const cur = queue.shift();
        for (const n of Hex.hexNeighbors(cur)) {
          const nk = Hex.hexKey(n.q, n.r);
          if (visited.has(nk)) continue;
          const tile = board.tiles.get(nk);
          if (tile && !tile.blocked) {
            visited.add(nk);
            queue.push(n);
          }
        }
      }
      return visited;
    };

    let reachable = getReachableSet();
    for (const dest of targetHexes) {
      const dk = Hex.hexKey(dest.q, dest.r);
      if (!reachable.has(dk)) {
        for (const step of Hex.hexLine(originHex, dest)) {
          const t = board.tiles.get(Hex.hexKey(step.q, step.r));
          if (t && t.blocked) applyTerrainKind(t, 'floor');
        }
        reachable = getReachableSet();
      }
    }
  }

  let lastArenaSubBiome = null;
  function pickArenaLayout(arenaLevel) {
    if (arenaLevel === 5) return BG3_MINIBOSS_LAYOUT;
    if (arenaLevel === 10) return BG3_FINALBOSS_LAYOUT;
    let candidates = BG3_ARENA_LAYOUTS.filter(l => l.id !== lastArenaLayoutId && l.subBiome !== lastArenaSubBiome);
    if (candidates.length === 0) candidates = BG3_ARENA_LAYOUTS.filter(l => l.id !== lastArenaLayoutId);
    const chosen = candidates[Math.floor(Math.random() * candidates.length)] || BG3_ARENA_LAYOUTS[0];
    lastArenaLayoutId = chosen.id;
    lastArenaSubBiome = chosen.subBiome;
    return chosen;
  }

  let lastEncounterFaction = null;
  let lastSpecialObjective = null;
  let lastWasSpecialObj = false;

  // v3 one-faction-per-arena (issue #8): each arena is one "monster
  // family". chooseEncounterFaction picks a faction whose enemies are in
  // range for this arena level (avoiding repeating the last faction when
  // possible); pickFactionEnemy fills roles from within that faction,
  // falling back to same-faction/different-role, then other-faction/
  // same-role. Repeats are allowed (the arena code numbers duplicates).
  function factionEnemiesForLevel(db, arenaLevel) {
    const byFaction = {};
    for (const e of db.enemies) {
      const fid = e.enemyFaction?.id;
      if (!fid || e.isMiniBoss || e.isBoss) continue;
      if ((e.minArena || 1) > arenaLevel || (e.maxArena || 99) < arenaLevel) continue;
      (byFaction[fid] = byFaction[fid] || []).push(e);
    }
    return byFaction;
  }
  function chooseEncounterFaction(db, arenaLevel) {
    const byFaction = factionEnemiesForLevel(db, arenaLevel);
    const fids = Object.keys(byFaction).filter(f => byFaction[f].length >= 2);
    if (!fids.length) return null;
    const avail = fids.filter(f => f !== lastEncounterFaction);
    const picked = (avail.length ? avail : fids)[Math.floor(Math.random() * (avail.length ? avail : fids).length)];
    lastEncounterFaction = picked;
    return { factionId: picked, enemies: byFaction[picked], factionName: byFaction[picked][0]?.enemyFaction?.name || picked };
  }
  function pickFactionEnemy(factionEnemies, allEnemies, roles, usedIds) {
    const roleList = Array.isArray(roles) ? roles : [roles];
    const unused = e => !usedIds.includes(e.id);
    const pickRandom = list => list.length ? list[Math.floor(Math.random() * list.length)] : null;
    for (const role of roleList) {
      const hit = pickRandom(factionEnemies.filter(e => e.encounterRole === role && unused(e))) ||
        pickRandom(factionEnemies.filter(e => e.encounterRole === role));
      if (hit) return hit;
    }
    return pickRandom(factionEnemies.filter(unused)) ||
      pickRandom(factionEnemies) ||
      pickRandom(allEnemies.filter(e => roleList.includes(e.encounterRole))) ||
      pickRandom(allEnemies);
  }

  function pickArenaObjective(arenaLevel, db, board) {
    if (arenaLevel === 5 || arenaLevel === 10) {
      return { type: 'boss', title: arenaLevel === 5 ? '💀 Defeat the Inquisitor & Garrison' : '👑 Defeat the Fallen Star' };
    }

    // v3: waves/survive reinforcements come from the SAME faction as the
    // arena's opening warband (one monster family per arena). The faction
    // is chosen here so buildVariedEncounterSpecs reuses it.
    const factionChoice = chooseEncounterFaction(db, arenaLevel);
    const factionEnemies = factionChoice?.enemies || db.enemies.filter(e => !e.isMiniBoss && !e.isBoss);
    const allEnemies = db.enemies.filter(e => !e.isMiniBoss && !e.isBoss && (e.minArena || 1) <= arenaLevel && (e.maxArena || 99) >= arenaLevel);
    const enemyFactionId = factionChoice?.factionId || null;
    const pickObj = (roles, used) => {
      const t = pickFactionEnemy(factionEnemies, allEnemies, roles, used);
      if (t) used.push(t.id);
      return t || factionEnemies[0];
    };

    // Not every arena has a special objective (~50% do, alternating naturally!)
    const rollSpecial = lastWasSpecialObj ? Math.random() < 0.35 : Math.random() < 0.72;
    if (!rollSpecial) {
      lastWasSpecialObj = false;
      return { type: 'exterminate', title: '⚔️ Tactical Combat: Eliminate the Enemy Warband', enemyFactionId };
    }

    lastWasSpecialObj = true;
    const objPool = ['survive', 'waves', 'capture'].filter(t => t !== lastSpecialObjective);
    const picked = objPool[Math.floor(Math.random() * objPool.length)] || 'waves';
    lastSpecialObjective = picked;

    if (picked === 'survive') {
      const usedS = [];
      return {
        type: 'survive',
        targetRounds: 5,
        earlyWaveSpawned: false,
        enemyFactionId,
        reinforceSpecs: [
          { tpl: pickObj('front', usedS), hpScale: 0.92 },
          { tpl: pickObj('front', usedS), hpScale: 0.95 }
        ],
        title: '🛡️ OBJECTIVE: Survive 5 Rounds of the Siege (or eliminate everyone after the reinforcements)!'
      };
    }

    if (picked === 'waves') {
      // Balance 2026-12-05: 2 waves, not 3 — with 3 waves the objective
      // stacked a full extra warband onto factions whose mechanic already
      // multiplies effective HP (Undead Deathless revives: waves/undead was
      // 1W/6L in the 0.75 full-run diagnostic, every other combo won).
      const totalWaves = 2;
      // Balance 2026-12-05: reinforcement waves arrive at 0.85 HP scale —
      // they are fresh troops joining a fight the party has already been
      // fighting with no recovery between waves.
      const scale = 0.85;
      const used2 = [];
      const wave2 = [
        { tpl: pickObj('front', used2), hpScale: scale },
        { tpl: pickObj('front', used2), hpScale: scale }
      ];
      return {
        type: 'waves',
        currentWave: 1,
        totalWaves,
        enemyFactionId,
        waveSpecs: [wave2],
        waveInitScale: scale,
        title: `🌊 OBJECTIVE: Assault in ${totalWaves} Waves (No HP or resource recovery between waves!)`
      };
    }

    // Objective 'capture': ensures the central landmark (0,0 and neighbors) is passable!
    const centerHex = { q: 0, r: 0 };
    const centerTile = board.tiles.get(Hex.hexKey(0, 0));
    if (centerTile && centerTile.blocked) applyTerrainKind(centerTile, 'floor');
    const burst = Hex.getHexBurst(board, centerHex, 1);
    let openCount = 0;
    for (const h of burst) {
      const t = board.tiles.get(Hex.hexKey(h.q, h.r));
      if (t && !t.blocked) openCount++;
    }
    if (openCount < 4) {
      for (const h of burst) {
        const t = board.tiles.get(Hex.hexKey(h.q, h.r));
        if (t && t.blocked) applyTerrainKind(t, 'floor');
      }
    }
    const captureKeys = new Set(
      burst.filter(h => {
        const t = board.tiles.get(Hex.hexKey(h.q, h.r));
        return t && !t.blocked;
      }).map(h => Hex.hexKey(h.q, h.r))
    );

    return {
      type: 'capture',
      centerHex,
      hexKeys: captureKeys,
      progress: 0,
      targetProgress: 3,
      enemyFactionId,
      title: '🚩 OBJECTIVE: Capture the Central Landmark for 3 Rounds with no enemies in the zone (or eliminate everyone)!'
    };
  }

  function buildVariedEncounterSpecs(db, arenaLevel, objective, subBiome = 'forest') {
    // v3 one-faction-per-arena (issue #8): the opening warband uses the
    // faction the objective already chose (every objective carries
    // enemyFactionId); if none was chosen, pick one now. Boss arenas 5/10
    // keep their scripted compositions (handled in createArenaState).
    let factionId = objective?.enemyFactionId;
    let factionEnemies = null;
    if (factionId) {
      factionEnemies = factionEnemiesForLevel(db, arenaLevel)[factionId];
    }
    if (!factionEnemies || !factionEnemies.length) {
      const choice = chooseEncounterFaction(db, arenaLevel);
      factionId = choice?.factionId || null;
      factionEnemies = choice?.enemies || db.enemies.filter(e => !e.isMiniBoss && !e.isBoss);
    }
    const factionName = factionEnemies[0]?.enemyFaction?.name || factionId || 'Warband';
    const allEnemies = db.enemies.filter(e => !e.isMiniBoss && !e.isBoss && (e.minArena || 1) <= arenaLevel && (e.maxArena || 99) >= arenaLevel);
    const used = [];
    const pick = roles => {
      const t = pickFactionEnemy(factionEnemies, allEnemies, roles, used);
      if (t) used.push(t.id);
      return t || factionEnemies[0];
    };
    const mk = (tpl, front, hpScale, isElite) => ({ tpl, front, hpScale, ...(isElite ? { isElite: true } : {}) });
    const waveScale = objective?.waveInitScale || 0.92;
    // v3.5 encounter variety (2026-12-08): every run rolls BOTH a warband
    // SIZE and a COMPOSITION (formation), so no two arenas field the same
    // fight. Difficulty swing is capped: opening warband is 3–6 enemies
    // (Lv1 max 4, Lv≥4 max 5, Lv≥8 max 6 — the old fixed count was 3–5),
    // at most 1 elite below Lv6, and a 2nd elite only at Lv≥6 in a 5+
    // warband (30%). Formations with a healer only roll at Lv≥4.
    const FORMATIONS = [
      { id: 'warband', label: 'Warband', roles: ['front', 'front', 'archer'] },
      { id: 'skirmish', label: 'Skirmish Line', roles: ['front', 'front', 'front', 'archer'] },
      { id: 'ambush', label: 'Ambush Pack', roles: ['front', 'front', 'back', 'back'] },
      { id: 'coven', label: 'Hexer Coven', roles: ['front', 'back', 'archer', 'healer'] },
      { id: 'brutes', label: 'Brute Squad', roles: ['front', 'front', 'front', 'front'] },
      { id: 'hunters', label: 'Hunter Pack', roles: ['front', 'archer', 'archer'] }
    ];
    const maxSize = arenaLevel >= 8 ? 6 : arenaLevel >= 4 ? 5 : 4;
    const availFormations = FORMATIONS.filter(f => arenaLevel >= 4 || !f.roles.includes('healer'));
    const formation = availFormations[Math.floor(Math.random() * availFormations.length)] || FORMATIONS[0];
    const roles = [...formation.roles];
    const sizeRoll = Math.random();
    const sizeDelta = sizeRoll < 0.25 ? -1 : sizeRoll < 0.75 ? 0 : 1;
    const targetSize = Math.max(3, Math.min(maxSize, roles.length + sizeDelta));
    while (roles.length > targetSize) {
      // Trim a duplicated role (prefer a spare front); never drop the last front.
      const frontCount = roles.filter(r => r === 'front').length;
      let idx = -1;
      for (let i = roles.length - 1; i >= 0; i--) {
        if (roles[i] === 'front' && frontCount > 1) { idx = i; break; }
      }
      if (idx < 0) {
        for (let i = roles.length - 1; i >= 0; i--) {
          if (roles[i] !== 'front') { idx = i; break; }
        }
      }
      if (idx < 0) idx = roles.length - 1;
      roles.splice(idx, 1);
    }
    while (roles.length < targetSize) {
      const fronts = roles.filter(r => r === 'front').length;
      roles.push(fronts < 3 ? 'front' : (Math.random() < 0.5 ? 'archer' : 'back'));
    }
    // Elites: 1 at Lv≥2 (as before, on the first front); a 2nd only at
    // Lv≥6 in a 5+ warband, on a later front.
    const eliteCount = arenaLevel < 2 ? 0
      : (arenaLevel >= 6 && roles.length >= 5 && Math.random() < 0.3 ? 2 : 1);
    const frontIdx = roles.map((r, i) => (r === 'front' ? i : -1)).filter(i => i >= 0);
    const eliteIdx = new Set(frontIdx.slice(0, eliteCount));
    const specs = roles.map((role, i) => {
      const tpl = pick(role === 'archer' || role === 'back' ? ['archer', 'back'] : role);
      return mk(tpl, role === 'front', eliteIdx.has(i) && i === frontIdx[0] ? 0.98 : 0.95, eliteIdx.has(i));
    });
    const formationLabel = `${factionName} ${formation.label}`;
    if (objective?.type === 'waves') {
      return {
        formationLabel: `Opening Wave (1/${objective.totalWaves}) — ${factionName}`,
        enemyFactionId: factionId,
        specs: specs.slice(0, 3).map(x => ({ ...x, hpScale: waveScale }))
      };
    }
    return { formationLabel, enemyFactionId: factionId, specs };
  }

  function expandAndSortEnemySpawns(board, heroSpawns, baseSpawns, totalNeeded) {
    const used = new Set(heroSpawns.map(h => Hex.hexKey(h.q, h.r)));
    const pool = [];
    for (const s of baseSpawns) {
      const k = Hex.hexKey(s.q, s.r);
      const t = board.tiles.get(k);
      if (t && !t.blocked && !used.has(k)) {
        used.add(k);
        pool.push(s);
      }
    }
    let cursor = 0;
    while (pool.length < totalNeeded && cursor < pool.length) {
      const seedHex = pool[cursor++];
      for (const n of Hex.hexNeighbors(seedHex)) {
        if (pool.length >= totalNeeded) break;
        const nk = Hex.hexKey(n.q, n.r);
        const nt = board.tiles.get(nk);
        const minHeroDist = Math.min(...heroSpawns.map(h => Hex.hexDistance(n, h)));
        if (nt && !nt.blocked && !used.has(nk) && minHeroDist >= 4) {
          used.add(nk);
          pool.push(n);
        }
      }
    }
    // Sorts from CLOSEST to the heroes (Front Line) to FARTHEST (Rearguard / Healers)!
    pool.sort((a, b) => {
      const da = Math.min(...heroSpawns.map(h => Hex.hexDistance(a, h)));
      const db = Math.min(...heroSpawns.map(h => Hex.hexDistance(b, h)));
      return da - db;
    });
    return pool;
  }

  // v3.5 Impure — find an empty, unblocked hex near `unit`: adjacent hexes
  // first (in neighbor order), then the nearest empty hex within
  // `maxDist`. Returns {q, r} or null.
  function findEmptyHexNear(state, unit, maxDist) {
    if (!state?.board) return null;
    const occ = getOccupiedMap(state);
    const seen = new Set([Hex.hexKey(unit.q, unit.r)]);
    let frontier = [{ q: unit.q, r: unit.r }];
    for (let d = 1; d <= (maxDist || 2); d++) {
      const next = [];
      for (const cur of frontier) {
        for (const n of Hex.hexNeighbors(cur)) {
          const k = Hex.hexKey(n.q, n.r);
          if (seen.has(k)) continue;
          seen.add(k);
          const tile = state.board.tiles.get(k);
          if (!tile || tile.blocked) continue;
          if (!occ.has(k)) return { q: n.q, r: n.r };
          next.push(n);
        }
      }
      frontier = next;
      if (!frontier.length) break;
    }
    return null;
  }
  // v3.5 Impure — arena-start pets: a hero with mechanic 'goblin_squire'
  // starts with a Goblin Squire, 'beast_bond' with a Beastmaster's Beast.
  // The pet is inserted into the turn order right after its owner (its
  // initiative is owner.initiative - 0.1, but the splice guarantees it
  // acts right after the owner even when another hero shares the owner's
  // initiative).
  function spawnStartingPet(state, owner, summonId) {
    if (!state || !owner || owner.dead || owner.knockedOut) return null;
    const hex = findEmptyHexNear(state, owner, 2);
    if (!hex) {
      state.logs.push(`🐾 ${owner.name}'s pet found no free hex to spawn on!`);
      return null;
    }
    const pet = instantiateSummonUnit(state, owner, summonId, hex);
    state.units.push(pet);
    const oi = state.turnOrder.findIndex(u => u.uid === owner.uid);
    if (oi >= 0) state.turnOrder.splice(oi + 1, 0, pet);
    else state.turnOrder.push(pet);
    state.logs.push(`🐾 ${owner.name} starts the arena with ${pet.name} at their side!`);
    return pet;
  }

  function createArenaState(db, partyHeroes, arenaLevel) {
    const baseTheme = ARENA_THEMES.find(t => arenaLevel >= t.min && arenaLevel <= t.max) || ARENA_THEMES[0];
    const layout = pickArenaLayout(arenaLevel);
    const subBiome = layout.subBiome || (layout.wilderness ? 'forest' : 'slate');
    const halfCols = layout.halfCols || 7;
    const halfRows = layout.halfRows || 6;
    const cols = halfCols * 2 + 1;
    const rows = halfRows * 2 + 1;

    const theme = {
      ...baseTheme,
      name: `${layout.name} (${layout.tacticalTag})`
    };

    const tiles = new Map();
    for (let r = -halfRows; r <= halfRows; r++) {
      for (let col = -halfCols; col <= halfCols; col++) {
        const { q } = offsetToAxial(col, r);
        const seed = Math.abs((q * 73856093) ^ (r * 19349663) ^ (arenaLevel * 83492791)) % 100;
        tiles.set(Hex.hexKey(q, r), {
          q,
          r,
          col,
          terrain: 'floor',
          surface: null,
          surfaceTurns: 0,
          subBiome,
          propVariant: seed % 2,
          blocked: false,
          blocksLos: false,
          seed
        });
      }
    }

    const heroSpawns = layout.heroSpawns.map(([c, r]) => offsetToAxial(c, r));
    const enemySpawns = layout.enemySpawns.map(([c, r]) => offsetToAxial(c, r));

    const reserved = new Set();
    for (const sp of [...heroSpawns, ...enemySpawns]) {
      reserved.add(Hex.hexKey(sp.q, sp.r));
    }

    for (const feat of layout.features) {
      for (const [c, r] of feat.p) {
        const ax = offsetToAxial(c, r);
        const k = Hex.hexKey(ax.q, ax.r);
        if (reserved.has(k)) continue;
        const tile = tiles.get(k);
        if (tile) applyTerrainKind(tile, feat.t);
      }
    }

    const spawnGuard = new Set(reserved);
    for (const sp of [...heroSpawns, ...enemySpawns]) {
      for (const n of Hex.hexNeighbors(sp)) spawnGuard.add(Hex.hexKey(n.q, n.r));
    }
    const freeFloor = Array.from(tiles.values()).filter(t => t.terrain === 'floor' && !spawnGuard.has(Hex.hexKey(t.q, t.r)));
    freeFloor.sort(() => Math.random() - 0.5);
    const extraScatter = subBiome === 'cave'
      ? ['pillar', 'pillar', 'pillar', 'rubble', 'rubble', 'rubble', 'wall']
      : subBiome === 'hills'
      ? ['pillar', 'pillar', 'tree', 'bush', 'bush', 'rubble', 'rubble']
      : subBiome === 'forest'
      ? ['tree', 'tree', 'tree', 'bush', 'bush', 'bush', 'wall']
      : ['pillar', 'pillar', 'rubble', 'rubble', 'bush'];
    for (let i = 0; i < Math.min(extraScatter.length, freeFloor.length); i++) {
      applyTerrainKind(freeFloor[i], extraScatter[i]);
    }

    const board = {
      isRect: true,
      cols,
      rows,
      halfCols,
      halfRows,
      radius: Math.max(halfCols, halfRows),
      mapBg: layout.mapBg,
      subBiome,
      layoutId: layout.id,
      layoutName: layout.name,
      theme,
      hazardName: subBiome === 'cave' ? 'Underground Embers' : baseTheme.hazardName,
      tiles
    };

    const objective = pickArenaObjective(arenaLevel, db, board);
    ensureAllSpawnsConnected(board, heroSpawns[0], [
      ...heroSpawns.slice(1),
      ...enemySpawns,
      ...(objective.centerHex ? [objective.centerHex] : [])
    ]);

    const units = [];
    const avgEnemyX = enemySpawns.reduce((acc, s) => acc + (s.q + s.r * 0.5), 0) / enemySpawns.length;
    const avgHeroX = heroSpawns.reduce((acc, s) => acc + (s.q + s.r * 0.5), 0) / heroSpawns.length;

    partyHeroes.forEach((h, idx) => {
      const u = instantiateHeroForArena(db, h, idx, heroSpawns[idx]);
      const ux = u.q + u.r * 0.5;
      u.faceLeft = avgEnemyX < ux - 0.5;
      units.push(u);
    });

    let formationTitle = '';
    if (arenaLevel === 5) {
      const mb = db.enemies.find(e => e.id === 'miniboss_inquisitor') || db.enemies.find(e => e.isMiniBoss);
      if (mb) mb.isMiniBoss = true;
      const uruk = db.enemies.find(e => e.id === 'crater_brute') || db.enemies[0];
      const healer = db.enemies.find(e => e.id === 'blight_shaman') || uruk;
      const archer = db.enemies.find(e => e.id === 'sylvan_ambusher') || uruk;
      const sortedSpawns = expandAndSortEnemySpawns(board, heroSpawns, enemySpawns, 4);
      units.push(instantiateEnemyForArena(mb, 5, 0, sortedSpawns[0], true, 1.0));
      units.push(instantiateEnemyForArena(uruk, 5, 1, sortedSpawns[1], false, 0.72));
      units.push(instantiateEnemyForArena(healer, 5, 2, sortedSpawns[2], false, 0.75));
      units.push(instantiateEnemyForArena(archer, 5, 3, sortedSpawns[3], false, 0.75));
      formationTitle = 'Inquisitor Garrison + Shaman in the Rear';
    } else if (arenaLevel === 10) {
      const boss = db.enemies.find(e => e.id === 'boss_fallen_star') || db.enemies.find(e => e.isBoss);
      if (boss) boss.isBoss = true;
      const troll = db.enemies.find(e => e.id === 'crater_brute') || db.enemies[0]; // ALT: Meteor Crater Brute as the arena-10 guardian
      const healer = db.enemies.find(e => e.id === 'blight_shaman') || troll;
      const stygian = db.enemies.find(e => e.id === 'ascended_zealot') || troll;
      const sortedSpawns = expandAndSortEnemySpawns(board, heroSpawns, enemySpawns, 4);
      units.push(instantiateEnemyForArena(boss, 10, 0, sortedSpawns[1] || sortedSpawns[0], true, 1.0));
      units.push(instantiateEnemyForArena(troll, 10, 1, sortedSpawns[0], false, 0.95));
      units.push(instantiateEnemyForArena(healer, 10, 2, sortedSpawns[2], false, 0.92));
      units.push(instantiateEnemyForArena(stygian, 10, 3, sortedSpawns[3], false, 0.92));
      formationTitle = 'Court of the Fallen Star (Automaton Guardian + Shaman & Herbalist)';
    } else {
      const enc = buildVariedEncounterSpecs(db, arenaLevel, objective, subBiome);
      formationTitle = enc.formationLabel;
      const sortedSpawns = expandAndSortEnemySpawns(board, heroSpawns, enemySpawns, enc.specs.length);
      const frontSpecs = enc.specs.filter(s => s.front);
      const backSpecs = enc.specs.filter(s => !s.front);
      const orderedSpecs = [...frontSpecs, ...backSpecs];
      for (let i = 0; i < orderedSpecs.length && i < sortedSpawns.length; i++) {
        const sp = orderedSpecs[i];
        units.push(instantiateEnemyForArena(sp.tpl, arenaLevel, i, sortedSpawns[i], !!sp.isElite, sp.hpScale || 1.0));
      }
    }

    for (const u of units) {
      if (u.team === 'enemies') {
        const ux = u.q + u.r * 0.5;
        u.faceLeft = avgHeroX <= ux + 0.5;
      }
    }

    const nameCounts = {};
    for (const u of units) {
      if (u.team === 'enemies') nameCounts[u.name] = (nameCounts[u.name] || 0) + 1;
    }
    const nameSeen = {};
    for (const u of units) {
      if (u.team === 'enemies' && nameCounts[u.name] > 1) {
        nameSeen[u.name] = (nameSeen[u.name] || 0) + 1;
        u.name = `${u.name} #${nameSeen[u.name]}`;
      }
    }

    // ALT: fixed initiative — heroes use their heroes.json initiative
    // (1-3); enemies use 1 (boss 3, mini-boss 2). Ties break heroes-first.
    // BUG #9: turnOrder MUST be a separate array from units. Array.sort()
    // sorts in place and returns the SAME array, so state.units ===
    // state.turnOrder, and every spawn path that pushes to units AND
    // splices into turnOrder (starting pets, mid-arena summons, wave
    // spawns) inserted the unit TWICE — the Beast and the Goblin Squire
    // each took 2 turns per round.
    const turnOrder = [...units]
      .sort((a, b) => (b.initiative || 1) - (a.initiative || 1) || (a.team === 'heroes' ? -1 : 1));

    const state = {
      isBG3: true,
      arenaLevel,
      board,
      objective,
      formationTitle,
      enemyCounter: units.length + 5,
      units,
      traps: [],
      turnOrder,
      turnIndex: 0,
      round: 1,
      outcome: null,
      summonCounter: 0,
      concentrationZones: [],
      visibleHexes: new Set(),
      exploredHexes: new Set(),
      logs: [
        `🗺️ Arena ${arenaLevel}/10 — ${layout.name} • Encounter: ${formationTitle}!`,
        objective.title
      ]
    };

    // Silver Warhorn relic: +5 Shield for the whole party at the start of the Arena!
    if (units.some(u => u.team === 'heroes' && u.uniqueTraits?.includes('warhorn_start'))) {
      for (const h of units) {
        if (h.team === 'heroes') h.shield = Math.max(h.shield || 0, (h.shield || 0) + 5);
      }
      state.logs.push(`🎺✨ Silver Warhorn! The whole party started the battle with +5 Temporary Shield!`);
    }

    recomputeFogOfWar(state);
    // v3.5 Impure: arena-start pets (Goblin Squire / Beastmaster's Beast)
    // spawn after the state exists (instantiateSummonUnit needs
    // state.summonCounter) and before the first turn begins.
    for (const u of [...state.units]) {
      if (u.team !== 'heroes' || u.isSummon || u.dead || u.knockedOut) continue;
      if (hasMechanic(u, 'goblin_squire')) spawnStartingPet(state, u, 'goblin_squire');
      else if (hasMechanic(u, 'beast_bond')) spawnStartingPet(state, u, 'beastmaster_beast');
    }
    // v3 arena-start mechanic choices (engineer loadout, warlord doctrine).
    for (const u of units) dispatchMechanic(state, 'on_arena_start_choice', { unit: u, vfxEvents: [] });
    beginUnitTurn(state);
    return state;
  }

  // ==========================================================================
  // v3 SYSTEMS (Chronicles v3) — data-driven, tolerant of missing v3 data:
  // if the data agent has not rewritten a file yet, every helper falls back
  // to the v2 behaviour (starters equipped, legacy feats). Nothing here
  // reads data/*.json directly; it reads the `db`
  // object passed in, so the sibling data rewrite can land without code edits.
  // ==========================================================================


  // ================= ALT PASSIVE / MECHANIC HELPERS ===
  // computePassiveBonus returns extra FIXED damage for an attack; it is
  // wired into getAbilityRollSummarySpec (display + fixed attacks) and the
  // auto-hit branch of executeAbility.
  const DEBUFF_CONDITIONS = ['sundered', 'bleeding', 'exposed', 'illuminated', 'hexed', 'hex_curse', 'poisoned', 'paralyzed', 'ensnared', 'hamstrung', 'prone', 'blinded', 'weakened', 'burning', 'taunted', 'corroded', 'demolished', 'asleep', 'overloaded', 'overheated', 'reaction_denied', 'terrified', 'irradiated', 'staggered', 'beast_marked', 'diseased', 'withered', 'hunted', 'impending_doom', 'phantasmal_killer', 'karmic_debt', 'starred']; // ALT: no 'frightened' — it maps to Weakened on application
  function isDebuffed(unit) {
    return !!unit?.conditions?.some(c => DEBUFF_CONDITIONS.includes(c.id));
  }
  function isFlanking(state, attacker, target) {
    if (!state || !attacker || !target) return false;
    return state.units.some(u => u.team === attacker.team && u.uid !== attacker.uid && !u.dead && !u.knockedOut && Hex.hexDistance(u, target) <= 1);
  }
  function isIsolated(state, target) {
    if (!state || !target) return false;
    return !state.units.some(u => u.team === target.team && u.uid !== target.uid && !u.dead && !u.knockedOut && Hex.hexDistance(u, target) <= 1);
  }
  function nearOwnTurret(state, unit) {
    if (!state || !unit) return false;
    return state.units.some(u => u.isSummon && u.summonType === 'clockwork_turret' && u.ownerUid === unit.uid && !u.dead && !u.knockedOut && Hex.hexDistance(u, unit) <= 4);
  }
  function weakenedPenalty(caster) {
    // ALT redesign: Weakened, Poisoned, Blinded and Prone all reduce the
    // damage the unit deals by 2 while active.
    // v3.5 Impure: Terrified and Withered do the same (-2 damage dealt).
    if (getCondition(caster, 'weakened') || getCondition(caster, 'poisoned') ||
        getCondition(caster, 'blinded') || getCondition(caster, 'prone') ||
        getCondition(caster, 'terrified') || getCondition(caster, 'withered')) return 2;
    return 0;
  }
  function getWeaponDamageType(caster, ability) {
    if (ability?.damageType) return ability.damageType;
    const sub = (caster?.weapon?.subCategory || caster?.weapon?.category || '').toLowerCase();
    if (sub.includes('hammer') || sub.includes('mace') || sub.includes('staff') || sub.includes('focus')) return 'bludgeoning';
    if (sub.includes('axe') || sub.includes('blade')) return 'slashing';
    return 'piercing';
  }
  // ALT: extra FIXED damage from passives / faction mechanics on a hit.
  // Returns { fixed: N }. Generic bonus_damage_vs_condition honours a
  // fixedDamage field, else converts a legacy dice string via its average.
  // Pack Hunt (Natural Beasts): +2 vs a flanked target (ally adjacent to
  // the target), +2 after moving 4+ hexes this turn. Purifying Light
  // (Ascended Extremists): +2 vs an Illuminated target.
  // ALT BALANCE 2026-12-06: both were +3; cut to +2 because always-hit
  // combat realises the full bonus on every attack (v3's ~65% hit chance
  // used to shave a third of it off). Numbers only, mechanics unchanged.
  function computePassiveBonus(state, caster, ability, target) {
    if (!caster || !target) return { fixed: 0 };
    let fixed = 0;
    const lvl = caster.level || 1;
    // ALT redesign: ability-level payoff bonuses (data-driven).
    // (minStacks variants are handled by the block below, not here.)
    if (ability?.bonusDamageVsCondition && !ability.bonusDamageVsCondition.minStacks && getCondition(target, ability.bonusDamageVsCondition.id)) {
      fixed += ability.bonusDamageVsCondition.value || 0;
    }
    // v3.5 Ascended: bonusDamageVsCondition.minStacks — +value only when
    // the target carries at least minStacks of the condition (Judgment:
    // +3 at 3 Debt).
    if (ability?.bonusDamageVsCondition?.minStacks) {
      const cond = getCondition(target, ability.bonusDamageVsCondition.id);
      if (cond && (cond.stacks || 1) >= ability.bonusDamageVsCondition.minStacks) fixed += ability.bonusDamageVsCondition.value || 0;
    }
    // v3.5 Ascended: bonusDamagePerConditionStacks — +value per stack of
    // the condition on the target (Karmic Archer: +2 per Karmic Debt
    // stack, on the basic attack and every damaging ability).
    if (ability?.bonusDamagePerConditionStacks) {
      const cond = getCondition(target, ability.bonusDamagePerConditionStacks.id);
      if (cond) fixed += (ability.bonusDamagePerConditionStacks.value || 0) * (cond.stacks || 1);
    }
    // v3.5 Ascended: Ancient Wrath — +value vs any of several conditions
    // (Ensnared OR Bleeding).
    if (ability?.bonusDamageVsConditions && (ability.bonusDamageVsConditions.ids || []).some(cid => getCondition(target, cid))) {
      fixed += ability.bonusDamageVsConditions.value || 0;
    }
    // v3.5 Impure: bonusDamageVsConditionOrWounded — +value if the target
    // has the condition OR is at/below the HP threshold (OR, counted once).
    if (ability?.bonusDamageVsConditionOrWounded) {
      const bw = ability.bonusDamageVsConditionOrWounded;
      const ratio = (target.hp || 0) / Math.max(1, target.maxHp || 1);
      if ((bw.conditionId && getCondition(target, bw.conditionId)) || ratio <= (bw.threshold || 0.5)) fixed += bw.value || 0;
    }
    // v3.5 Impure: Assassin's Focus — +value vs enemies below the HP
    // threshold (Stalker passive).
    for (const eff of passiveEffectsOfType(caster, 'bonus_damage_vs_wounded')) {
      const ratio = (target.hp || 0) / Math.max(1, target.maxHp || 1);
      if (ratio <= (eff.threshold || 0.5)) fixed += eff.value || 0;
    }
    if (ability?.dischargeOverload) {
      const ov = getCondition(target, 'overloaded');
      if (ov) fixed += (ability.dischargePerStack || 2) * (ov.stacks || 1);
    }
    for (const eff of passiveEffectsOfType(caster, 'bonus_damage_vs_condition')) {
      const conds = eff.conditions || [];
      if (conds.length && !conds.some(c => passiveConditionMet(state, caster, target, c))) continue;
      if (eff.appliesTo && eff.appliesTo.length) {
        const ok = eff.appliesTo.some(kind => {
          if (kind === 'weapon') return !!(ability?.isBasicAttack || ability?.fixedDamage !== undefined);
          return true;
        });
        if (!ok) continue;
      }
      fixed += passiveFixedForLevel(eff, lvl);
    }
    for (const eff of passiveEffectsOfType(caster, 'bonus_damage_vs_flanked')) {
      if (isFlanking(state, caster, target)) fixed += eff.fixedDamage !== undefined ? eff.fixedDamage : fixedDiceAvg(eff.dice || '1d6');
    }
    for (const eff of passiveEffectsOfType(caster, 'conditional_bonus_damage')) {
      const ratio = (caster.hp || 0) / Math.max(1, caster.maxHp || 1);
      if (eff.condition === 'hp_below_half' && ratio < 0.5) fixed += eff.fixedDamage !== undefined ? eff.fixedDamage : fixedDiceAvg(eff.dice || '1d6');
      else if (eff.condition === 'hp_at_or_above_half' && ratio >= 0.5) fixed += eff.fixedDamage !== undefined ? eff.fixedDamage : fixedDiceAvg(eff.dice || '1d6');
    }
    if (hasMechanic(caster, 'natural_beasts_pack_hunt')) {
      if (isFlanking(state, caster, target)) fixed += 2;
      if ((caster.walkedThisTurn || 0) >= 4) fixed += 2;
    }
    if (hasMechanic(caster, 'ascended_extremists_purifying_light') && getCondition(target, 'illuminated')) fixed += 2;
    return { fixed };
  }
  // Flat damage from passives: Stalker +2 poison on weapon hits, Warband
  // Tactician +1 damage aura (allies within the warlord's aura).
  // Flat fixed damage from passives: bonus_damage_flat + aura damage bonus
  // (Guardian Bulwark Aura +1) - aura damage penalty (Revenant -1).
  function computePassiveFlat(state, caster, ability, target) {
    if (!caster) return 0;
    let flat = 0;
    for (const eff of passiveEffectsOfType(caster, 'bonus_damage_flat')) {
      if (eff.appliesTo && eff.appliesTo.length && !eff.appliesTo.some(kind => kind === 'weapon' ? (ability?.isBasicAttack || ability?.fixedDamage !== undefined) : true)) continue;
      flat += eff.value || 0;
    }
    // ALT redesign: Overclocked (+4 damage on all attacks).
    if (getCondition(caster, 'overclocked')) flat += 4;
    // ALT redesign: Siege Mode (+2 damage on attacks while sieged).
    if (caster._siegeMode && (ability?.fixedDamage !== undefined || ability?.isBasicAttack)) flat += 2;
    // ALT redesign: Adrenal Surge (+2 damage from the condition).
    const adrenal = getCondition(caster, 'adrenal');
    if (adrenal) flat += adrenal.damageBonus || 2;
    // v3.5 Impure: Grave Might — +N damage until the end of the Stalker's
    // next turn (Ravenous Feast / Grave Mist / Rend).
    const gm = getCondition(caster, 'grave_might');
    if (gm) flat += gm.damageBonus || 1;
    // v3.5 Ascended: Awakened (Oracle Transcendence) — +2 damage.
    const awakened = getCondition(caster, 'awakened');
    if (awakened) flat += awakened.damageBonus || 2;
    // v3.5 Ascended: Dawn Blessing (Blessing of Dawn) — +1 damage.
    if (getCondition(caster, 'dawn_blessing')) flat += 1;
    // v3.5 Ascended: Radiant Well — allies standing inside a Well of
    // their team deal +2 damage.
    if (state?.concentrationZones) {
      const well = state.concentrationZones.find(z => z.type === 'radiant_well' && z.casterTeam === caster.team && z.hexKeys.has(Hex.hexKey(caster.q, caster.r)));
      if (well) flat += well.damageBonus || 2;
    }
    // ALT redesign: Elemental Cycle, Fire attunement (+2 fire damage).
    if (caster._attunement === 'fire' && ability?.damageType === 'fire') flat += 2;
    // ALT redesign: Last Stand — +4 damage while below half HP (or 3/4 at tier 2).
    if (ability?.bonusDamageWhenWounded) {
      const ratio = (caster.hp || 0) / Math.max(1, caster.maxHp || 1);
      if (ratio <= (ability.bonusDamageWhenWounded.threshold || 0.5)) flat += ability.bonusDamageWhenWounded.value || 0;
    }
    // v3.5 Impure: Primal Fury — +value while below the threshold HP.
    for (const eff of passiveEffectsOfType(caster, 'bonus_damage_when_wounded_self')) {
      const ratio = (caster.hp || 0) / Math.max(1, caster.maxHp || 1);
      if (ratio <= (eff.threshold || 0.5)) flat += eff.value || 0;
    }
    // v3.5 Impure: Hunted — the Stalker deals +2 to Hunted targets.
    // (The old alone-with-one-enemy mechanic was removed 2026-12-07 —
    // the bonus is the Stalker's own; Assassin's Blow vs a Hunted target
    // stays 11+2+4.)
    if (target && getCondition(target, 'hunted') && caster.heroId === 'ghoulkin_stalker') flat += 2;
    // v3.5 Impure: Beast Marked — the Beastmaster's Beast deals +3 to
    // Marked targets.
    if (target && caster.isSummon && caster.summonType === 'beastmaster_beast' && getCondition(target, 'beast_marked')) flat += 3;
    // v3.5 Impure: Unstable Surge — +3 damage until end of turn.
    if (caster._unstableSurge) flat += 3;
    // v3.5 Impure: War Doctrine — Assault (+1 damage to all hero-team units).
    if (state?._warDoctrine?.id === 'assault' && caster.team === 'heroes') flat += 1;
    // v3.5 Impure: War Banner — +2 damage while within radius of an
    // active banner of the caster's team (expired banners ignored).
    if (state?._warBanners) {
      for (const b of state._warBanners) {
        if (b.team !== caster.team) continue;
        if (state.round > b.untilRound) continue;
        if (Hex.hexDistance(caster, b) <= (b.radius || 3)) { flat += 2; break; }
      }
    }
    // ALT redesign: Momentum — +2 on the next attack after moving 3+ hexes.
    for (const eff of passiveEffectsOfType(caster, 'momentum')) {
      if ((caster.walkedThisTurn || 0) >= 3 && !caster._momentumUsed) flat += eff.value || 2;
    }
    flat += auraDamageBonus(state, caster);
    // v3.5 Ascended: Guiding Light (Starcaller passive) — allies within 3
    // hexes of a starred enemy deal +1 damage (the stars guide them).
    // The Starcaller herself counts if she is in range.
    if (state && caster.team === 'heroes') {
      const hasStarcaller = state.units.some(u => u.team === 'heroes' && !u.dead && !u.knockedOut && hasMechanic(u, 'constellation'));
      if (hasStarcaller) {
        const nearStarred = state.units.some(u => u.team !== caster.team && !u.dead && !u.knockedOut && getCondition(u, 'starred') && Hex.hexDistance(caster, u) <= 3);
        if (nearStarred) flat += 1;
      }
    }
    flat -= auraDamagePenaltyOn(state, caster);
    return flat;
  }
  // Crit threshold improvements that depend on the target.
  // Pull a unit toward the puller by up to `hexes` hexes (Sparkbearer
  // magnetism, tendril hooks, sky hooks). Applies the pulled-damage /
  // cannot-move tree rules when the puller is a Sparkbearer.
  // Oracle Foreseen Paths: 2 charges per arena (4 with the Fate Mastery
  // tree rule). Lazy-init so units built before this fix still get charges.
  // Elf Aether Field: allies within 3 hexes of an Elf ignore difficult terrain.

  // ---- Generic passive-effect engine (data-driven, 2026-12-05) ----
  // Passives carry {effect:{type,...}} (compound = {type:'compound',effects:[...]}).
  // These read unit.passives (heroes: derived.passives = [lineage.passive,
  // ...class passives]; enemies: template passives), so data-side passive
  // changes work without new hardcoded branches.
  function flattenPassiveEffects(unit) {
    const out = [];
    for (const p of (unit?.passives || [])) {
      const eff = p?.effect;
      if (!eff) continue;
      if (eff.type === 'compound' && Array.isArray(eff.effects)) out.push(...eff.effects);
      else out.push(eff);
    }
    return out;
  }
  function passiveEffectsOfType(unit, type) {
    return flattenPassiveEffects(unit).filter(e => e.type === type);
  }
  // Only the stat_modifiers keys the fixed lineage fields do NOT already
  // cover are read here (killHealFlat, killHealPerLevel, leechOnAfflicted).
  // bonusHp/damageMod/
  // initBonus/speed/sightRange/regenPerTurn/saveAdvantages/condAdvantages/
  // resistTypes/knockbackImmune/proneImmune/ignoreDifficultTerrain/
  // condImmunities/damageReduction/undyingOnce are already applied from
  // the lineage fixed fields in computeHeroDerived — do NOT re-apply them.
  function statModValue(unit, key) {
    for (const e of flattenPassiveEffects(unit)) {
      if (e.type === 'stat_modifiers' && e[key] !== undefined) return e[key];
    }
    return undefined;
  }
  // Does a passive condition token hold for this attack?
  function passiveConditionMet(state, caster, target, cond) {
    switch (cond) {
      case 'flanking': return isFlanking(state, caster, target);
      case 'hidden': return !!getCondition(caster, 'stealth');
      case 'advantage': return false; // ALT: no advantage exists
      case 'brush_cover': {
        const tile = state?.board?.tiles?.get(Hex.hexKey(caster.q, caster.r));
        return tile?.terrain === 'bush';
      }
      case 'hexed': return !!(getCondition(target, 'hex_curse') || getCondition(target, 'hexed'));
      case 'debuffed': return isDebuffed(target);
      case 'isolated': return isIsolated(state, target);
      default: return !!getCondition(target, cond);
    }
  }
  function passiveFixedForLevel(effect, level) {
    if (effect.fixedDamage !== undefined) return effect.fixedDamage;
    if ((level || 1) >= 8 && effect.diceAtLevel8) return fixedDiceAvg(effect.diceAtLevel8);
    if ((level || 1) >= 5 && effect.diceAtLevel5) return fixedDiceAvg(effect.diceAtLevel5);
    return effect.dice ? fixedDiceAvg(effect.dice) : 0;
  }
  // Generic aura: sum a numeric key (damageBonus) from
  // allies' aura_stat_bonus effects within radius (warlord tree rules expand it).
  function sumAuraStatBonus(state, unit, key) {
    if (!state || !unit) return 0;
    let sum = 0;
    for (const holder of state.units) {
      if (holder.team !== unit.team || holder.dead || holder.knockedOut) continue;
      for (const eff of passiveEffectsOfType(holder, 'aura_stat_bonus')) {
        if (!(eff[key] > 0)) continue;
        const radius = eff.radius || 3;
        if (Hex.hexDistance(holder, unit) > radius) continue;
        if (eff.target === 'allies' && holder.uid === unit.uid) continue;
        sum += eff[key];
      }
    }
    return sum;
  }
  function auraDamageBonus(state, unit) { return sumAuraStatBonus(state, unit, 'damageBonus'); }
  // Order Bandits Salvage Discipline: +1 Attack while adjacent to another
  // Order Bandit.
  function auraDamagePenaltyOn(state, caster) {
    if (!state || !caster) return 0;
    let pen = 0;
    for (const holder of state.units) {
      if (holder.team === caster.team || holder.dead || holder.knockedOut) continue;
      for (const eff of passiveEffectsOfType(holder, 'aura_damage_penalty')) {
        if (Hex.hexDistance(holder, caster) <= (eff.radius || 1)) pen += eff.damagePenalty || 0;
      }
    }
    // v3.5 Ascended: Aegis Stand — enemies within 3 hexes of the holder
    // deal -2 damage.
    for (const holder of state.units) {
      if (holder.team === caster.team || holder.dead || holder.knockedOut) continue;
      if (getCondition(holder, 'aegis_stand') && Hex.hexDistance(holder, caster) <= 3) pen += 2;
    }
    return pen;
  }

  // ---------------- ABILITY SLOTS ----------------



  // Equip/swap an ability into a slot. slotKind: 'race' | 'class'.
  // slotIndex (0-based) replaces that exact slot; without it, fills a free
  // slot or reports needsReplace when full.

  // ---------------- CLASS-ONLY TALENT TREE ----------------
  // Contract: classes.json talentTree {branches:[{id,name,description,
  // nodes:[{id,name,level,description,effect}]}]} — 3 branches x 5 nodes,
  // 1 tree point per level. Fallback (v2 data): synthesize a tree from the
  // legacy feat catalog so the UI still works before the data rewrite lands.





  // Level-up: +1 tree point (no random draw). Called by the UI on arena victory.

  // ---------------- RACE / CLASS / ENEMY-FACTION MECHANICS ----------------
  // Mechanics are data-driven: a mechanic object is {id, name, description,
  // hook}. `hook` is the event that fires it (on_turn_start, on_damaged,
  // on_kill, on_move, on_attack, on_defend, on_lethal, on_death). Dispatch
  // matches by hook OR by mechanic id, so either convention in the data
  // works. Unknown mechanic ids log a warning once — they never crash.
  const _warnedMechanicIds = new Set();
  // ALT mechanic handlers. Only mechanics that exist in ALT data survive:
  // the 6 hero mechanics (tech_shield, overclock_core (skill bar),
  // demolish, human_second_wind_protocol, master_brewer (skill bar),
  // siege_mode (skill bar)),
  // the 6 enemy-faction mechanics (Pack Hunt, Purifying Light, Meteor
  // Corruption, Deathless Hunger, Feral Adaptation, Salvage Discipline),
  // plus per-enemy mechanics (v3.5: Corpse-Bloom Death Burst, hook
  // 'on_death'), plus the generic revive_once stub. Deleted v3 handlers:
  // zone_control, rage_on_damage, rise_again (superseded by Deathless Hunger),
  // ambush, overclock (generic), orckin_crater_adaptation,
  // fleshweaver_adaptive_organs, ghoulkin_adaptive_feast,
  // beastkin_primal_metamorphosis, engineer_modular_loadout,
  // warlord_war_doctrine, elf_aether_field, warrior_shield_wall,
  // woodfolk_sylvan_swap, stalker_ghost_trail, aetherborn_winged_momentum,
  // oracle_foreseen_paths, scout_slipstream, ritualist_malediction_web.
  const MECHANIC_HANDLERS = {
    revive_once(state, ctx) {
      const u = ctx.unit;
      if (u.mechanicUsedOnce?.revive_once) return false;
      u.mechanicUsedOnce = u.mechanicUsedOnce || {};
      u.mechanicUsedOnce.revive_once = true;
      u.hp = 1;
      if (state) state.logs.push(`✨ ${u.name} refuses to fall — ${ctx.mechanic?.name || 'Revive Once'} leaves them at 1 HP!`);
      if (ctx.vfxEvents) ctx.vfxEvents.push({ type: 'heal', q: u.q, r: u.r, text: 'REVIVE ONCE! 1 HP', color: '#fde047' });
      return true;
    },
    // ALT redesign: Demolish — each damaging attack applies 1 stack of
    // Demolished (max 3) to the target.
    demolish(state, ctx) {
      const t = ctx.target;
      if (!t || t.dead || t.knockedOut) return false;
      addOrRefreshCondition(t, { id: 'demolished', duration: 1, stacks: 1 });
      return true;
    },
    tech_shield(state, ctx) {
      const u = ctx.unit;
      let n = 0;
      for (const al of state.units) {
        if (al.team !== u.team || al.uid === u.uid || al.dead || al.knockedOut) continue;
        if (Hex.hexDistance(u, al) <= 2) { al.shield = (al.shield || 0) + 2; n++; }
      }
      if (n > 0 && state) state.logs.push(`🛡️ ${u.name}'s Tech Shield grants +2 Shield to ${n} nearby ${n === 1 ? 'ally' : 'allies'}!`);
      return n > 0;
    },
    // Human: once per arena, drop to 0 HP -> rally at 6+Level HP, cleanse,
    // adjacent allies +4 Shield.
    human_second_wind_protocol(state, ctx) {
      const u = ctx.unit;
      if (u.mechanicUsedOnce?.human_second_wind_protocol) return false;
      u.mechanicUsedOnce = u.mechanicUsedOnce || {};
      u.mechanicUsedOnce.human_second_wind_protocol = true;
      u.hp = Math.min(u.maxHp, 6 + (u.level || 1));
      u.conditions = (u.conditions || []).filter(c => c.id === 'downed' || c.id === 'concentrating');
      for (const al of state.units) {
        if (al.team === u.team && al.uid !== u.uid && !al.dead && !al.knockedOut && Hex.hexDistance(u, al) <= 1) {
          al.shield = (al.shield || 0) + 4;
        }
      }
      if (state) state.logs.push(`✨ Healing Device! ${u.name} rallies at ${u.hp} HP and shields nearby allies!`);
      if (ctx.vfxEvents) ctx.vfxEvents.push({ type: 'heal', q: u.q, r: u.r, text: 'HEALING DEVICE!', color: '#fde047' });
      return true;
    },
    // Undead: first time each arena at 0 HP, rise again at half HP —
    // UNLESS the killing blow was radiant or fire (preventedByDamageTypes).
    undead_deathless_hunger(state, ctx) {
      const u = ctx.unit;
      if (u.mechanicUsedOnce?.undead_deathless_hunger) return false;
      const prevented = ctx.mechanic?.preventedByDamageTypes || ['radiant', 'fire'];
      if (ctx.damageType && prevented.includes(ctx.damageType)) {
        if (state) state.logs.push(`🧟 Deathless Hunger denied! ${u.name} was struck down by ${ctx.damageType} and stays dead!`);
        return false;
      }
      u.mechanicUsedOnce = u.mechanicUsedOnce || {};
      u.mechanicUsedOnce.undead_deathless_hunger = true;
      u.hp = Math.max(1, Math.ceil((u.maxHp || 10) / 2));
      if (state) state.logs.push(`🧟 Deathless Hunger! ${u.name} rises again at ${u.hp} HP!`);
      if (ctx.vfxEvents) ctx.vfxEvents.push({ type: 'heal', q: u.q, r: u.r, text: 'DEATHLESS!', color: '#a855f7' });
      return true;
    },
    // v3.5 enemy expansion (2026-12-06): Corpse-Bloom Horror — Death Burst
    // (hook 'on_death', per-enemy mechanic on the template). When it dies,
    // every unit adjacent to the corpse takes 5 damage and is Poisoned for
    // 2 turns. Indiscriminate (allies included) — the burst is a hazard,
    // not an attack. isReactionDmg so it never triggers thorns or
    // reactions; recursion is bounded (each corpse bursts once).
    corpse_bloom_death_burst(state, ctx) {
      const u = ctx.unit;
      if (!state || !u) return false;
      let n = 0;
      for (const other of state.units) {
        if (other.uid === u.uid || other.dead || other.knockedOut) continue;
        if (Hex.hexDistance(u, other) > 1) continue;
        const res = applyDamageToUnit(state, other, 5, { attacker: u, damageType: 'poison', isReactionDmg: true, vfxEvents: ctx.vfxEvents });
        addOrRefreshCondition(other, { id: 'poisoned', duration: 2 });
        n++; // counts every adjacent unit hit — the Poisoned applies even if the 5 damage was fully shielded
      }
      if (n > 0) {
        if (state) state.logs.push(`💥 Death Burst! ${u.name} erupts as it dies — ${n} nearby ${n === 1 ? 'unit takes' : 'units take'} 5 damage and are Poisoned!`);
        if (ctx.vfxEvents) ctx.vfxEvents.push({ type: 'hit', q: u.q, r: u.r, text: 'DEATH BURST!', color: '#65a30d' });
      }
      return n > 0;
    },
    // Wild Impure: when an ally falls, survivors gain +1 damage and heal 4.
    wild_impure_feral_adaptation(state, ctx) {
      const u = ctx.unit;
      u._feralDamage = (u._feralDamage || 0) + 1;
      const hg = healUnit(state, u, 4);
      if (state) state.logs.push(`🐺 Feral Adaptation! ${u.name} grows hungrier (+1 damage${hg > 0 ? `, +${hg} HP` : ''})!`);
      return true;
    },
    // ALT redesign: Overclock Core, Master Brewer and Siege Mode are
    // skill-bar abilities now (effect types overclock_core, master_brewer,
    // siege_mode_toggle in executeAbility) — no turn-start choice prompts.
    // Order Bandits Salvage Discipline: when an ally is slain, the survivor
    // immediately moves up to 3 hexes for free.
    order_bandits_salvage_discipline(state, ctx) {
      const u = ctx.unit;
      u.movLeft = (u.movLeft || 0) + 3;
      u.maxMovThisTurn = (u.maxMovThisTurn || 0) + 3;
      if (state) state.logs.push(`🔧 Salvage Discipline! ${u.name} repositions (+3 mov) after an ally fell!`);
      return true;
    },
    // Ascended Extremists Purifying Light (on_hit, REAL): a hit by an
    // Ascended Extremist leaves the victim Illuminated for 2 turns. The
    // +2 damage vs Illuminated targets lives in computePassiveBonus.
    ascended_extremists_purifying_light(state, ctx) {
      const t = ctx.target;
      if (!t || t.dead || t.knockedOut) return false;
      if (getCondition(t, 'illuminated')) return false;
      addOrRefreshCondition(t, { id: 'illuminated', duration: 2 });
      if (state) state.logs.push(`✨ Purifying Light! ${t.name} is Illuminated (+2 damage taken for 2 turns)!`);
      if (ctx.vfxEvents) ctx.vfxEvents.push({ type: 'hit', q: t.q, r: t.r, text: 'ILLUMINATED!', color: '#fde047' });
      return true;
    },
    // v3.5 Ascended: Overgrowth (Briar Warden, hook on_turn_start) — at
    // the start of his turn, enemies within 2 hexes take 2 piercing
    // damage. isReactionDmg so it never triggers thorns or reactions.
    overgrowth(state, ctx) {
      const u = ctx.unit;
      if (!state || !u) return false;
      let n = 0;
      for (const enemy of state.units) {
        if (enemy.team === u.team || enemy.dead || enemy.knockedOut) continue;
        if (Hex.hexDistance(u, enemy) > 2) continue;
        const res = applyDamageToUnit(state, enemy, 2, { attacker: u, damageType: 'piercing', isReactionDmg: true, vfxEvents: ctx.vfxEvents });
        n++;
        if (state) state.logs.push(`🌿 Overgrowth! ${enemy.name} takes ${res.dealt} damage from ${u.name}'s thorns!`);
      }
      return n > 0;
    },
    // v3.5 Ascended: Mental Shield (Paragon, hook on_turn_start) — at the
    // start of his turn, his Temp Shield is restored to 8 (if lower).
    // Aegis Charge is stored in applyDamageToUnit when the shield absorbs
    // damage (cap 12, resets each arena).
    mental_shield(state, ctx) {
      const u = ctx.unit;
      if (!u) return false;
      const before = u.shield || 0;
      u.shield = Math.max(before, 8);
      if (u.shield > before && state) state.logs.push(`🧠 Mental Shield! ${u.name}'s shield is restored to ${u.shield}!`);
      return u.shield > before;
    },
    // ---- Stubs: these mechanics are handled inline at their trigger point
    // (see the call sites), so dispatch is a no-op rather than a warning. ----
    // Dwarf Stoneform is checked in addOrRefreshCondition (it must
    // answer "ignore this?" synchronously).
    dwarf_stoneform() { return false; },
    // Natural Beasts Pack Hunt: +2 vs flanked, +2 after moving 4+ hexes —
    // computed in computePassiveBonus, not here.
    natural_beasts_pack_hunt() { return false; },
    // v3.5 Ascended: Karmic Debt and Shapeshift are handled inline
    // (Debt gain in applyDamageToUnit; Shapeshift in executeAbility);
    // Constellation is handled inline (star placement in
    // applyDamageToUnit). Stubs so dispatch never warns.
    karmic_debt() { return false; },
    shapeshift() { return false; },
    constellation() { return false; },
    // Unnatural Beasts Meteor Corruption: blighted hexes are left behind
    // inline in executeMove (on_move) and damage on entry in
    // applySurfaceOrHazardOnEnter.
    unnatural_beasts_meteor_corruption() { return false; },
  };

  function collectUnitMechanics(db, heroData, template) {
    const out = [];
    const push = (m, source) => {
      if (!m) return;
      const mech = typeof m === 'string' ? { id: m, name: m, description: '', hook: null } : { ...m };
      if (!mech.id) return;
      if (out.some(x => x.id === mech.id)) return;
      out.push({ ...mech, source: source || mech.source || 'unit' });
    };
    if (heroData && db) {
      const hero = getHeroById(db, heroData.heroId);
      if (hero?.mechanic) push(hero.mechanic, 'hero');
    }
    if (template) {
      push(template.enemyFaction?.mechanic, 'enemyFaction');
      push(template.mechanic, 'enemy');
    }
    return out;
  }

  function hasMechanic(unit, key) {
    if (!unit || !key) return false;
    if ((unit.mechanics || []).some(m => m.id === key || m.hook === key)) return true;
    return unit.mechanicId === key;
  }

  function hasMechanicHook(unit, hook) {
    return (unit?.mechanics || []).some(m => m.hook === hook);
  }

  function dispatchMechanic(state, hook, ctx) {
    const unit = ctx?.unit;
    if (!unit) return false;
    const matched = (unit.mechanics || []).filter(m => m.hook === hook || m.id === hook);
    let handled = false;
    for (const m of matched) {
      const handler = MECHANIC_HANDLERS[m.id];
      if (!handler) {
        if (!_warnedMechanicIds.has(m.id)) {
          _warnedMechanicIds.add(m.id);
          console.warn(`[v3 mechanic] unknown mechanic "${m.id}" (hook "${m.hook}") on ${unit.name} — no handler, ignoring.`);
        }
        continue;
      }
      try {
        if (handler(state, { ...ctx, mechanic: m }) === true) handled = true;
      } catch (err) {
        console.warn(`[v3 mechanic] handler "${m.id}" failed:`, err);
      }
    }
    return handled;
  }

  // Manual trigger for "overclock" (once per arena, take an extra action).

  // ---------------- REACTIONS (prompted, never automatic) ----------------
  // Design (the engine is synchronous, the prompt is a modal):
  //  * Heroes: a reaction fires ONLY if the player pre-approved it — either
  //    by answering [Use] in the prompt modal (sets _reactionApprovedId) or
  //    by arming it on the action bar (reactionArmedIds). findReactionToFire
  //    enforces this everywhere reactions used to auto-fire.
  //  * Enemies: no prompt; decideEnemyReaction (AI) fires only when the
  //    trigger would prevent a kill or save a low-HP ally.
  //  * The UI asks BEFORE the enemy acts: performEnemySingleStep returns
  //    {needsReactionPrompt} when a hero could react to the enemy's next
  //    attack/move; the app shows the modal, calls resolveReactionPrompt,
  //    then retries the step. A declined prompt is not re-asked this round.
  //  * Recharge: 1 use per ROUND per hero (reset in beginUnitTurn) plus the
  //    reaction's own cooldown in turns; "Save" consumes nothing.
  let reactionPromptHandler = null;
  function setReactionPromptHandler(fn) { reactionPromptHandler = typeof fn === 'function' ? fn : null; }
  function getReactionPromptHandler() { return reactionPromptHandler; }

  function getMaxReactionCharges(unit) {
    return 1;
  }

  function decideEnemyReaction(state, unit, reaction, ctx = {}) {
    const expected = Number.isFinite(ctx.expectedDamage) ? ctx.expectedDamage : 0;
    const hpAfter = (unit.hp || 0) + (unit.shield || 0);
    if (reaction.trigger === 'on_ally_damaged') {
      return !!ctx.ally && (ctx.ally.hp / Math.max(1, ctx.ally.maxHp || 1)) <= 0.35;
    }
    if (reaction.trigger === 'on_enemy_ability') return false; // AI saves counterspells
    if (reaction.halveDamage || reaction.reduceDamageFormula) {
      return expected > 0 && expected >= Math.max(1, hpAfter * 0.6); // would kill / nearly kill
    }
    if (reaction.fixedDamage !== undefined || reaction.counterWeaponStrike) {
      // Retaliation only when it would finish a low attacker.
      return !!ctx.attacker && (ctx.attacker.hp || 99) <= 12;
    }
    return expected > 0 && expected >= hpAfter;
  }

  function findReactionToFire(unit, trigger, state, ctx = {}) {
    if (!unit?.reactions) return null;
    const r = unit.reactions.find(x => x.trigger === trigger && isReactionUsableNow(unit, x, state));
    if (!r) return null;
    if (unit.team === 'enemies') {
      return decideEnemyReaction(state, unit, r, ctx) ? r : null;
    }
    if (unit._reactionApprovedId === r.id) { delete unit._reactionApprovedId; return r; }
    if ((unit.reactionArmedIds || []).includes(r.id)) {
      unit.reactionArmedIds = unit.reactionArmedIds.filter(id => id !== r.id);
      return r;
    }
    return null; // heroes never auto-fire
  }

  // ALT (2026-12-06): fire ONE specific reaction by id. Used when a unit
  // carries several reactions on the same trigger (Guardian: Riposte Guard
  // + Intercept, both on_ally_damaged). Unlike findReactionToFire it never
  // returns a different reaction than the one asked for, so an approved
  // Intercept cannot be consumed by the Riposte block or vice versa.
  function findSpecificReactionToFire(unit, reactionId, state, ctx = {}) {
    if (!unit?.reactions) return null;
    const r = unit.reactions.find(x => x.id === reactionId);
    if (!r || !isReactionUsableNow(unit, r, state)) return null;
    if (unit.team === 'enemies') return decideEnemyReaction(state, unit, r, ctx) ? r : null;
    if (unit._reactionApprovedId === r.id) { delete unit._reactionApprovedId; return r; }
    if ((unit.reactionArmedIds || []).includes(r.id)) {
      unit.reactionArmedIds = unit.reactionArmedIds.filter(id => id !== r.id);
      return r;
    }
    return null; // heroes never auto-fire
  }

  function armReaction(unit, reactionId) {
    if (!unit) return false;
    unit.reactionArmedIds = unit.reactionArmedIds || [];
    const i = unit.reactionArmedIds.indexOf(reactionId);
    if (i >= 0) unit.reactionArmedIds.splice(i, 1);
    else unit.reactionArmedIds.push(reactionId);
    return unit.reactionArmedIds.includes(reactionId);
  }

  // Async helper for the UI: asks the registered prompt handler (hero) or
  // decides with the AI heuristic (enemy). Resolves true = use the reaction.
  function requestReactionPrompt(unit, reaction, ctx = {}) {
    if (!unit || !reaction) return Promise.resolve(false);
    if (unit.team === 'enemies') return Promise.resolve(decideEnemyReaction(null, unit, reaction, ctx));
    if (reactionPromptHandler) {
      try { return Promise.resolve(reactionPromptHandler(unit, reaction, ctx)); } catch (_) { return Promise.resolve(false); }
    }
    return Promise.resolve(false);
  }

  function getPendingReactionForAttack(state, defender, attacker) {
    if (!defender || defender.knockedOut || defender.dead) return null;
    for (const trig of ['on_damaged']) { // ALT: on_attacked / on_hit_by_attack cannot exist (no miss, no AC)
      const r = (defender.reactions || []).find(x => x.trigger === trig && isReactionUsableNow(defender, x, state));
      if (r) return { unit: defender, reaction: r, trigger: trig, attacker };
    }
    return null;
  }

  function checkEnemyStepReactionPrompt(state, enemy, sortedTargets) {
    const declined = state._reactionDeclined || {};
    const keyFor = (hero, r) => `${enemy.uid}:${hero.uid}:${r.id}:${state.round}`;
    for (const hero of sortedTargets || []) {
      if (hero.knockedOut || hero.dead) continue;
      const basic = enemy.abilities.find(a => a.isBasicAttack);
      const canBasic = basic && getAbilityAreaPreview(state, enemy, basic, { q: hero.q, r: hero.r }).valid;
      const canSpecial = !canBasic && enemy.abilities.some(a => !a.isBasicAttack && !a.isCommonAction && (a.costType || 'action') === 'action' && canUseAbility(enemy, a, state).ok && getAbilityAreaPreview(state, enemy, a, { q: hero.q, r: hero.r }).valid);
      if (!canBasic && !canSpecial) continue;
      for (const trig of ['on_damaged']) { // ALT: on_attacked / on_hit_by_attack cannot exist (no miss, no AC)
        const r = (hero.reactions || []).find(x => x.trigger === trig && isReactionUsableNow(hero, x, state));
        if (!r) continue;
        const key = keyFor(hero, r);
        if (declined[key] || hero._reactionApprovedId === r.id) continue;
        return { unitUid: hero.uid, unitName: hero.name, reactionId: r.id, reactionName: r.name, description: r.description || '', trigger: trig, attackerUid: enemy.uid, attackerName: enemy.name, key };
      }
    }
    // ALT redesign: ally-protection reactions (Interceptor Drone, Riposte
    // Guard) — ask before the enemy damages ANY hero, and Booby Trap when
    // the enemy could move adjacent to the Demolisher.
    for (const hero of sortedTargets || []) {
      if (hero.knockedOut || hero.dead) continue;
      const basic = enemy.abilities.find(a => a.isBasicAttack);
      const canBasic = basic && getAbilityAreaPreview(state, enemy, basic, { q: hero.q, r: hero.r }).valid;
      const canSpecial = !canBasic && enemy.abilities.some(a => !a.isBasicAttack && !a.isCommonAction && (a.costType || 'action') === 'action' && canUseAbility(enemy, a, state).ok && getAbilityAreaPreview(state, enemy, a, { q: hero.q, r: hero.r }).valid);
      if (!canBasic && !canSpecial) continue;
      for (const protector of state.units) {
        if (protector.team !== 'heroes' || protector.knockedOut || protector.dead || protector.uid === hero.uid) continue;
        // ALT (2026-12-06): a protector may carry several on_ally_damaged
        // reactions (Riposte Guard + Intercept) — prompt for EACH in turn.
        // Once the player approves one for this trigger, the choice is made:
        // the other is not offered (the reaction budget is 1/round anyway).
        const alreadyPicked = (protector.reactions || []).some(x => x.id === protector._reactionApprovedId && x.trigger === 'on_ally_damaged');
        if (alreadyPicked) continue;
        for (const r of (protector.reactions || [])) {
          if (r.trigger !== 'on_ally_damaged' || !isReactionUsableNow(protector, r, state)) continue;
          // Interceptor Drone only reaches allies within 3; Riposte Guard
          // only answers when the attacker is adjacent to the Guardian;
          // Intercept only answers when the Guardian can reach the attacker
          // within 5 hexes of movement.
          if (r.halveDamage && Hex.hexDistance(protector, hero) > (r.protectRange || 3)) continue;
          // v3.5 Impure: Blood Shield — the protected ally must be within
          // protectRange of the protector; protectPetOnly reactions only
          // answer when the damaged ally is the protector's pet.
          if (getBloodShieldEffect(r) && Hex.hexDistance(protector, hero) > (r.protectRange || 3)) continue;
          if (r.protectPetOnly && !(hero.isSummon && hero.ownerUid === protector.uid)) continue;
          // v3.5 Impure: fixed-damage reactions with protectRange
          // (Covering Blow / Acidic Spew) answer when the protected ally
          // is within protectRange of the protector; without it the
          // Riposte rule stands (protector adjacent to the attacker).
          if (r.fixedDamage !== undefined && !r.interceptStrike && !getBloodShieldEffect(r)) {
            if (r.protectRange !== undefined) {
              if (Hex.hexDistance(protector, hero) > r.protectRange) continue;
            } else if (Hex.hexDistance(protector, enemy) > 1) continue;
          }
          if (r.interceptStrike && !canReachAdjacentWithin(state, protector, enemy, 5)) continue;
          // v3.5 Ascended: Stand Fast (Challenger) only answers when the
          // damaged ally is within protectRange (4) and a free hex is
          // adjacent to the attacker (otherwise the teleport has nowhere
          // to go).
          if (r.teleportIntercept) {
            if (Hex.hexDistance(protector, hero) > (r.protectRange || 4)) continue;
            const hasFree = Hex.hexNeighbors(enemy).some(n => { const t = state.board.tiles.get(Hex.hexKey(n.q, n.r)); return t && !t.blocked && !getUnitAt(state, n.q, n.r, true); });
            if (!hasFree) continue;
          }
          // v3.5 Ascended: Karmic Rebound only answers when the damaged
          // ally is within protectRange (4) of the Karmic Archer.
          if (r.effect?.type === 'karmic_rebound' && Hex.hexDistance(protector, hero) > (r.protectRange || 4)) continue;
          const key = keyFor(protector, r);
          if (declined[key] || protector._reactionApprovedId === r.id) continue;
          return { unitUid: protector.uid, unitName: protector.name, reactionId: r.id, reactionName: r.name, description: r.description || '', trigger: 'on_ally_damaged', attackerUid: enemy.uid, attackerName: enemy.name, key };
        }
      }
    }
    // Booby Trap: the enemy has movement left, cannot attack anyone yet,
    // and could end its move adjacent to the Demolisher.
    if ((enemy.movLeft || 0) > 0) {
      const trapper = state.units.find(u => u.team === 'heroes' && !u.knockedOut && !u.dead &&
        (u.reactions || []).some(x => x.trigger === 'on_enemy_move_adjacent' && isReactionUsableNow(u, x, state)));
      if (trapper) {
        const r = trapper.reactions.find(x => x.trigger === 'on_enemy_move_adjacent' && isReactionUsableNow(trapper, x, state));
        if (Hex.hexDistance(enemy, trapper) <= (enemy.movLeft || 0) + 1) {
          const key = keyFor(trapper, r);
          if (!declined[key] && trapper._reactionApprovedId !== r.id) {
            return { unitUid: trapper.uid, unitName: trapper.name, reactionId: r.id, reactionName: r.name, description: r.description || '', trigger: 'on_enemy_move_adjacent', attackerUid: enemy.uid, attackerName: enemy.name, key };
          }
        }
      }
    }
    // ALT balance (2026-12-06): Opportunity Attacks are AUTOMATIC (no
    // prompt) — there is no OA pre-scan here anymore. An enemy that walks
    // out of a hero's reach is struck by the OA dispatch in executeMove.
    return null;
  }

  function resolveReactionPrompt(state, unitUid, reactionId, useIt, key) {
    const unit = state?.units?.find(u => u.uid === unitUid);
    if (!unit) return { ok: false, reason: 'Unit not found.' };
    if (useIt) {
      unit._reactionApprovedId = reactionId; // consumed by findReactionToFire on the next trigger
      return { ok: true, used: true };
    }
    state._reactionDeclined = state._reactionDeclined || {};
    if (key) state._reactionDeclined[key] = true;
    return { ok: true, used: false };
  }

  // ---- v3 player-choice prompts (2026-12-05) ----
  // Choice mechanics never auto-pick: when one triggers, its handler records
  // a pending choice on state._pendingChoices (plain data for the UI modal)
  // and the game pauses there. The app drains the queue (drainPendingChoices)
  // after every engine interaction and resolves each choice through
  // resolveChoicePrompt, which applies the chosen effect (or resumes a paused
  // ability roll, for Oracle Foreseen Paths). The frame (live refs the UI
  // never sees) lives in state._choiceFrames[key]. Declining a choice never
  // consumes it: charges / once-per-arena uses are spent only on "Yes" / on
  // picking a real option.
  function pushPendingChoice(state, choice) {
    if (!state) return null;
    state._pendingChoices = state._pendingChoices || [];
    state._choiceFrames = state._choiceFrames || {};
    state._pendingChoiceSeq = (state._pendingChoiceSeq || 0) + 1;
    const key = `${choice.choiceId}:${choice.unitUid}:${state._pendingChoiceSeq}`;
    const full = { ...choice, key };
    delete full.frame;
    state._pendingChoices.push(full);
    if (choice.frame) state._choiceFrames[key] = choice.frame;
    return full;
  }
  function getPendingChoices(state) {
    return (state && state._pendingChoices) || [];
  }
  function resolveChoicePrompt(state, key, selectionId) {
    const list = state._pendingChoices || [];
    const idx = list.findIndex(c => c.key === key);
    if (idx < 0) return { ok: false, reason: 'no such pending choice' };
    const [choice] = list.splice(idx, 1);
    const frame = (state._choiceFrames || {})[key];
    delete (state._choiceFrames || {})[key];
    return applyChoiceSelection(state, choice, selectionId, frame);
  }
  // Applies one resolved choice. Returns {ok, vfxEvents, anim?} — the anim is
  // only set when the choice resumes a paused ability roll (Foreseen).
  function applyChoiceSelection(state, choice, selectionId, frame) {
    const unit = state?.units?.find(u => u.uid === choice.unitUid);
    const vfxEvents = [];
    const log = (msg) => { if (state) state.logs.push(msg); };
    switch (choice.choiceId) {
      case 'master_brewer': {
        // ALT redesign: one tonic for the whole party.
        if (!unit) return { ok: false, reason: 'Unit not found.' };
        const allies = state.units.filter(u => u.team === unit.team && !u.dead && !u.knockedOut);
        if (selectionId === 'vitality') {
          for (const al of allies) healUnit(state, al, 6, unit);
          log(`⚗️ Master Brewer! ${unit.name} serves Vitality — the whole party heals +6 HP!`);
        } else if (selectionId === 'swiftness') {
          for (const al of allies) addOrRefreshCondition(al, { id: 'swiftness', duration: 99, moveBonus: 2 });
          log(`⚗️ Master Brewer! ${unit.name} serves Swiftness — the whole party gains +2 movement until end of arena!`);
        } else if (selectionId === 'iron') {
          for (const al of allies) { al.shield = (al.shield || 0) + 4; }
          log(`⚗️ Master Brewer! ${unit.name} serves Iron — the whole party gains +4 Temp Shield!`);
        } else {
          return { ok: false, reason: `unknown tonic "${selectionId}"` };
        }
        return { ok: true, vfxEvents };
      }
      case 'war_doctrine': {
        // v3.5 Impure: one doctrine for the whole party until end of arena
        // (state-scoped; see computePassiveFlat / beginUnitTurn).
        if (!unit) return { ok: false, reason: 'Unit not found.' };
        if (!['assault', 'fortify', 'swift'].includes(selectionId)) {
          return { ok: false, reason: `unknown doctrine "${selectionId}"` };
        }
        state._warDoctrine = { id: selectionId };
        log(`🚩 War Doctrine! ${unit.name} declares ${selectionId === 'assault' ? 'Assault (+1 damage to all allies)' : selectionId === 'fortify' ? 'Fortify (+2 Temp Shield at the start of each ally turn)' : 'Swift (+1 movement to all allies)'} until end of arena!`);
        return { ok: true, vfxEvents };
      }
      case 'commanding_strike': {
        // v3.5 Impure: the chosen ally makes a FREE basic attack on the
        // frame's target (consumes no actions). The attack is a normal
        // damage path (thorns/reactions can fire). If the ally is the
        // Fleshweaver, the free basic costs 2 HP — if paying would drop
        // him below 1 HP, the free attack does not happen.
        if (!unit) return { ok: false, reason: 'Unit not found.' };
        const csTarget = state?.units?.find(u => u.uid === frame?.targetUid);
        const csAlly = state?.units?.find(u => u.uid === selectionId);
        if (!csTarget || csTarget.dead || csTarget.knockedOut) return { ok: false, reason: 'Target is gone.' };
        if (!csAlly || csAlly.dead || csAlly.knockedOut) return { ok: false, reason: 'Ally is gone.' };
        const csBasic = csAlly.abilities?.find(a => a.isBasicAttack);
        if (!csBasic) return { ok: false, reason: 'Ally has no basic attack.' };
        const csHpCost = getAbilityHpCost(csAlly, csBasic);
        if (csHpCost > 0) {
          if (csAlly.hp <= csHpCost) {
            log(`🩸 ${csAlly.name} cannot pay the ${csHpCost} HP blood cost for the free attack — it does not happen!`);
            return { ok: true, vfxEvents };
          }
          csAlly.hp -= csHpCost;
        }
        const csSpec = getAbilityRollSummarySpec(csAlly, csBasic, csTarget, state);
        const csRes = applyDamageToUnit(state, csTarget, csSpec.total, { attacker: csAlly, damageType: csSpec.damageType, vfxEvents });
        log(`🚩⚔️ Commanding Strike! ${csAlly.name} struck ${csTarget.name} on ${unit.name}'s orders (-${csRes.dealt} HP)!`);
        vfxEvents.push({ type: 'hit', q: csTarget.q, r: csTarget.r, text: `-${csRes.dealt} COMMAND!`, color: '#f87171' });
        return { ok: true, vfxEvents };
      }
      default:
        return { ok: false, reason: `unknown choice "${choice.choiceId}"` };
    }
  }

  global.TacticsBG3Combat = {
    isBG3Engine: true,
    RESIST_LABELS,
    CONDITION_META,
    ZONE_META,
    getHeroById,
    getHeroVisualPaths,
    parseDice,
    fixedDiceAvg,
    formatFixedDamage,
    formatDiceFormula,
    getEffectiveCooldown,
    computeHeroDerived,
    getHeroAbilityPool,
    applyAbilityTier,
    drawLevelUpChoices,
    applyLevelUpChoice,
    getAbilityRollSummarySpec,
    getEffectiveSpeed,
    applyDamageToUnit,
    getAbilityRange,
    getOccupiedMap,
    getUnitAt,
    getAbilityAreaPreview,
    getAbilityHpCost,
    getEffectiveCostType,
    canUseAbility,
    executeAbility,
    executeMove,
    getBg3ReachableHexes,
    recomputeFogOfWar,
    isHexVisible,
    isHexExplored,
    isUnitVisibleToHeroes,
    isThreatenedInMelee,
    toggleReactionEnabled,
    isReactionUsableNow,
    hasAnyActionOrMoveLeft,
    endUnitTurn,
    getUpcomingTurnQueue,
    performEnemySingleStep,
    createArenaState,
    MECHANIC_HANDLERS,
    collectUnitMechanics,
    hasMechanic,
    hasMechanicHook,
    dispatchMechanic,
    setReactionPromptHandler,
    getReactionPromptHandler,
    getMaxReactionCharges,
    decideEnemyReaction,
    findReactionToFire,
    armReaction,
    requestReactionPrompt,
    getPendingReactionForAttack,
    checkEnemyStepReactionPrompt,
    resolveReactionPrompt,
    getPendingChoices,
    resolveChoicePrompt
  };
})(window);
