// ============================================================================
// src/ui/app.js — v3.5 (branched from v3, 2026-12-06)
// Main Controller — Chronicles of the Arena, ALT fixed-damage build:
// Ready-made heroes (pick 3 of the 6 Order heroes), no races/classes,
// no talent tree, no ability slots, no equipment, no d20: attacks always
// hit for fixed damage. Level-up = 3 random options per hero (new ability
// or +1 upgrade tier), chosen by the player after every won arena.
// ============================================================================
(function (global) {
  'use strict';

  const Hex = global.TacticsHex;
  const BG3Combat = global.TacticsBG3Combat;
  const Icons = global.TacticsIcons;
  const SFX = global.TacticsSFX;
  const BoardRenderer = global.TacticsBoardRenderer;

  const STORAGE_KEY = 'arena_hex_roguelike_meta_v5';
  const STORAGE_KEY_BG3 = 'arena_hex_bg3_custom_v2';

  const App = {
    gameMode: 'normal',
    dbBg3: null,
    db: null,
    meta: {
      bestArenaBg3: 0,
      sfxEnabled: true,
      musicVolume: 1,
      sfxVolume: 1,
      unitStyle: 'standee'
    },
    partyDraftBg3: [],
    partyDraft: [],
    selectedFactionId: null,
    run: null,
    ui: {
      selectedAbilityId: null,
      hoverHex: null,
      reachableMap: null,
      aiBusy: false,
      animBusy: false,
      rewardState: null
    },
    renderer: null
  };

  // v3 issue #13 (2026-12-06): any <img data-fallback="..."> that fails to load
  // swaps to its fallback once instead of showing a broken image. The
  // capture-phase listener catches img errors (they do not bubble).
  document.addEventListener('error', (e) => {
    const t = e.target;
    if (t && t.tagName === 'IMG' && t.dataset && t.dataset.fallback && !t.dataset.fallbackUsed) {
      t.dataset.fallbackUsed = '1';
      t.src = t.dataset.fallback;
    }
  }, true);

  function getEngine() {
    return BG3Combat;
  }

  function isBG3() {
    return true;
  }

  function isGW2() {
    return false;
  }

  // ALT: heroes.json is the 6th file (ready-made heroes). The v3 files
  // (lineages/classes/items) are still fetched so the offline bundle shape
  // stays complete, but the ALT UI never builds heroes from them.
  async function loadSingleDb(folderPath, embeddedKey) {
    try {
      const [heroes, lineages, classes, items, enemies, factions] = await Promise.all([
        fetch(`${folderPath}/heroes.json`).then(r => { if (!r.ok) throw new Error(); return r.json(); }),
        fetch(`${folderPath}/lineages.json`).then(r => { if (!r.ok) throw new Error(); return r.json(); }),
        fetch(`${folderPath}/classes.json`).then(r => { if (!r.ok) throw new Error(); return r.json(); }),
        fetch(`${folderPath}/items.json`).then(r => { if (!r.ok) throw new Error(); return r.json(); }),
        fetch(`${folderPath}/enemies.json`).then(r => { if (!r.ok) throw new Error(); return r.json(); }),
        fetch(`${folderPath}/factions.json`).then(r => { if (!r.ok) throw new Error(); return r.json(); }),
      ]);
      return { heroes, lineages, classes, items, enemies, factions };
    } catch (_) {
      return global[embeddedKey];
    }
  }

  function clamp01(v) {
    v = Number(v);
    if (!isFinite(v)) return 1;
    return Math.max(0, Math.min(1, v));
  }

  function loadMeta() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.sfxEnabled !== undefined) App.meta.sfxEnabled = parsed.sfxEnabled;
        if (parsed.musicVolume !== undefined) App.meta.musicVolume = clamp01(parsed.musicVolume);
        if (parsed.sfxVolume !== undefined) App.meta.sfxVolume = clamp01(parsed.sfxVolume);
        if (parsed.unitStyle) App.meta.unitStyle = parsed.unitStyle;
      }
      const rawBg = localStorage.getItem(STORAGE_KEY_BG3);
      if (rawBg) {
        const parsedBg = JSON.parse(rawBg);
        if (parsedBg.bestArenaBg3 !== undefined) App.meta.bestArenaBg3 = parsedBg.bestArenaBg3;
      }
    } catch (_) {}
  }

  function saveMeta() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(App.meta));
      localStorage.setItem(STORAGE_KEY_BG3, JSON.stringify({ bestArenaBg3: App.meta.bestArenaBg3 || 0 }));
    } catch (_) {}
  }

  function showScreen(screenId) {
    hideFloatingTooltip();
    for (const el of document.querySelectorAll('.screen')) {
      el.classList.toggle('active', el.id === screenId);
    }
    document.getElementById('reward-modal').classList.remove('active');
  }

  function selectGameMode() {
    App.gameMode = 'normal';
    App.db = App.dbBg3;
    App.partyDraft = App.partyDraftBg3;
    renderFactionScreen();
    showScreen('faction-screen');
  }

  // ==================== FACTION SELECTION (ALT) ====================
  // ALT: Order, Impure and Ascended are playable; Mercenaries (a random
  // cross-faction party) arrive only with the Ascended (IMPURE_DESIGN.md
  // §9) — they stay HIDDEN so no random party can be picked yet. Each
  // faction plays separately: pick 3 of its 6 heroes, no mixing.
  const PLAYABLE_FACTIONS = ['order', 'impure', 'ascended'];
  function getHeroDef(heroId) {
    const db = App.db || App.dbBg3;
    return (db && db.heroes || []).find(h => h.id === heroId) || (db && db.heroes || [])[0] || null;
  }

  // v3.5 Ascended: Wildshaper — the portrait shown for a unit follows her
  // current form (Beast-form portrait when _form === 'beast'); every other
  // unit just uses its own portrait.
  function unitPortraitPath(unit) {
    if (!unit) return '';
    if (unit._form === 'beast' && unit.beastPortrait) return unit.beastPortrait;
    return unit.portrait;
  }

  // A party draft is one ready-made hero: { name, heroId, level,
  // learnedAbilities: [starterId], abilityTiers: {} }. The basic attack
  // IS the hero's fixed starting weapon — no equipment selection.
  function makeHeroDraft(heroId, name) {
    const hero = getHeroDef(heroId);
    if (!hero) return null;
    return {
      name: name || hero.name,
      heroId: hero.id,
      level: 1,
      learnedAbilities: [hero.starterAbility].filter(Boolean),
      abilityTiers: {}
    };
  }

  function buildFactionDrafts(factionId) {
    // Drafts are the first 3 heroes of the chosen faction; the party
    // screen lets the player swap any slot for another hero of the SAME
    // faction (no mixing — IMPURE_DESIGN.md §9).
    const heroes = (App.db.heroes || []).filter(h => h.factionId === factionId);
    App.partyDraftBg3 = heroes.slice(0, 3).map(h => makeHeroDraft(h.id)).filter(Boolean);
    App.partyDraft = App.partyDraftBg3;
  }

  function renderFactionScreen() {
    const container = document.getElementById('faction-grid');
    const heroes = App.db.heroes || [];
    const facs = (App.db.factions || []).filter(f => PLAYABLE_FACTIONS.includes(f.id));
    container.innerHTML = facs.map(fac => {
      const facHeroes = heroes.filter(h => h.factionId === fac.id);
      return `
      <button class="faction-card ornate-window ornate-corners" data-faction-id="${fac.id}" style="--faction-color:${fac.color || '#38bdf8'}">
        <div class="faction-card-head">
          ${Icons.getClassIcon(fac.emblemClass || 'warrior', 40)}
          <div>
            <strong>${fac.name}</strong>
            <span>${fac.tagline || ''}</span>
          </div>
        </div>
        <p>${fac.description || ''}</p>
        <div class="faction-races">
          ${facHeroes.map(h => `<span class="faction-race-chip">${h.name}</span>`).join('')}
        </div>
        <div class="faction-card-cta">Choose the ${fac.name} →</div>
      </button>`;
    }).join('');
    const sub = document.getElementById('faction-subtitle');
    if (sub) sub.textContent = 'v3.5 — Order, Impure & Ascended • 6 ready-made heroes each • Pick 3 within one faction • Attacks always hit for fixed damage';
  }

  function chooseFaction(factionId) {
    const id = PLAYABLE_FACTIONS.includes(factionId) ? factionId : 'order';
    App.selectedFactionId = id;
    buildFactionDrafts(id);
    renderPartyScreen();
    showScreen('party-screen');
  }

  function escapeAttr(str) {
    return String(str || '').split('"').join('&quot;');
  }

  function formatSigned(n) {
    const v = Number(n || 0);
    return v >= 0 ? `+${v}` : `${v}`;
  }

  // ==================== ALT UI HELPERS: HERO DATA, FIXED DAMAGE, COSTS ===
  // ALT: no races/classes, no AC/attack bonus/spell DC, no dice. Every
  // number shown comes straight from heroes.json or from the engine's
  // fixed-damage formatter — nothing is computed from a deleted system.

  // One mechanic card for a ready-made hero. Reads hero.mechanic verbatim
  // from data — no paraphrasing, no invented text.
  function mechanicCardHtml(hero) {
    const mechanic = hero && hero.mechanic;
    if (!mechanic || !mechanic.name) return '';
    return `
      <div style="margin-top:4px">
        ⚙️ <strong>Mechanic: ${escapeAttr(mechanic.name)}</strong>
        <span style="color:#fde68a">${escapeAttr(mechanic.description || '')}</span>
      </div>
    `;
  }

  // HP at a level: baseHp + hpPerLevel × (level − 1). Same formula as the
  // engine's computeHeroDerived, shown so the number on screen adds up.
  function heroHpTip(hero, level) {
    const base = hero.baseHp || 0;
    const per = hero.hpPerLevel || 0;
    const lvl = level || 1;
    const total = base + per * (lvl - 1);
    return [
      `Base HP (${escapeAttr(hero.name)}): ${base}`,
      `Level growth (Lv ${lvl}): +${per * (lvl - 1)}`,
      `Total max HP: ${total}`
    ].join('<br>');
  }

  function heroSpeedTip(hero) {
    return `Fixed movement: ${hero.movement || 5} hex (movement is free, then your actions)`;
  }

  // Fixed-damage line for an ability or basic attack, via the engine
  // formatter: numbers only, no damage type (ALT redesign — types are
  // never shown to the player). Heal/shield effects use their own
  // fixed numbers (healFlat / shieldFlat).
  function abilityEffectLine(ab) {
    if (!ab) return 'Tactical effect';
    const eff = ab.effect || {};
    if (eff.type === 'heal') {
      const parts = [];
      if (eff.healFlat) parts.push(`Heals ${eff.healFlat} HP`);
      if (eff.grantTempHp) parts.push(`+${eff.grantTempHp} Temp Shield`);
      return parts.join(' • ') || 'Heals';
    }
    if (eff.type === 'grant_shield' && eff.shieldFlat) return `Grants ${eff.shieldFlat} Temp Shield`;
    if (eff.type === 'summon') return 'Summons an ally that fights on your side';
    if (ab.fixedDamage) {
      const dmg = BG3Combat.formatFixedDamage(ab.fixedDamage, 0, ab.damageType || '');
      const aoe = ab.aoeType === 'burst' ? ` to every enemy in a ${ab.aoeRadius || 1}-hex burst` : '';
      return `Always hits for ${dmg} damage${aoe}`;
    }
    return 'Tactical effect — see description';
  }

  // Every non-basic ability ALWAYS has a cost in ALT: cooldown, charges
  // per arena, own-HP cost, or a use condition. The basic attack is
  // cost-free EXCEPT the Fleshweaver's Blood Lash (2 HP — Blood Magic).
  function abilityCostLine(ab) {
    if (!ab) return '';
    if (ab.isBasicAttack) return ab.hpCost ? `Costs ${ab.hpCost} HP` : 'No cost';
    const parts = [];
    if (ab.cooldown) parts.push(`Cooldown ${ab.cooldown} turn${ab.cooldown > 1 ? 's' : ''}`);
    if (ab.chargesPerArena) parts.push(`${ab.chargesPerArena} charge${ab.chargesPerArena > 1 ? 's' : ''} per arena`);
    if (ab.hpCost) parts.push(`Costs ${ab.hpCost} HP`);
    if (ab.requiresSelfWounded) parts.push(`Only while wounded (≤${Math.round(ab.requiresSelfWounded * 100)}% HP)`);
    if (ab.requiresTargetBloodied) parts.push(`Only vs a bloodied target (≤${Math.round(ab.requiresTargetBloodied * 100)}% HP)`);
    if (ab.requiresTargetDebuffed) parts.push('Only vs a debuffed target');
    return parts.length ? parts.join(' • ') : 'No cost';
  }

  // Cost tag for the party-screen ability chips (short form).
  function abilityCostTag(ab) {
    if (!ab) return '';
    if (ab.isBasicAttack) return '🟢 ●';
    if (ab.costType === 'bonus') return '🟠 ▲';
    if (ab.costType === 'free') return '◇ Free';
    return '🟢 ●';
  }

  // Reaction charges line for the hero panel: "Ready • 1/1" / "Used • 0/1",
  // plus a tooltip listing each reaction and its remaining charges.
  function reactionChargesTip(unit) {
    const charges = unit.reactionChargesThisRound ?? 1;
    const max = unit.reactionMaxPerRound ?? 1;
    const lines = [`Reaction charges this round: ${charges}/${max} (1 use per round + each reaction's own cooldown)`];
    for (const r of unit.reactions || []) {
      const left = unit.charges && unit.charges[r.id] !== undefined ? unit.charges[r.id] : null;
      lines.push(`<br>↺ ${escapeAttr(r.name)}${left !== null ? ` — ${left}× left this arena` : ''}${r.cooldown ? ` (CD ${r.cooldown}t)` : ''}`);
    }
    return lines.join('');
  }

  function updateUnitStyleButtons() {
    const label = App.meta.unitStyle === 'standee'
      ? '♟️ Pieces: 2D Miniatures (Acrylic)'
      : '🪙 Pieces: Classic Tokens';
    const b1 = document.getElementById('btn-toggle-unit-style-party');
    const b2 = document.getElementById('btn-toggle-unit-style-arena');
    if (b1) b1.textContent = label;
    if (b2) b2.textContent = label;

    if (SFX) SFX.setEnabled(App.meta.sfxEnabled !== false);
    const sLabel = App.meta.sfxEnabled !== false ? '🔊 Sound: On' : '🔇 Sound: Muted';
    const s1 = document.getElementById('btn-toggle-sfx-party');
    const s2 = document.getElementById('btn-toggle-sfx-arena');
    if (s1) s1.textContent = sLabel;
    if (s2) s2.textContent = sLabel;

    const sbBtn = document.getElementById('btn-toggle-sandbox');
    if (sbBtn) sbBtn.style.display = 'none';
  }

  function toggleUnitStyle() {
    if (SFX) SFX.playUiClick();
    App.meta.unitStyle = App.meta.unitStyle === 'standee' ? 'token' : 'standee';
    saveMeta();
    updateUnitStyleButtons();
  }

  function toggleSfx() {
    App.meta.sfxEnabled = !(App.meta.sfxEnabled !== false);
    if (SFX) SFX.setEnabled(App.meta.sfxEnabled);
    if (App.meta.sfxEnabled && SFX) SFX.playUiClick();
    saveMeta();
    updateUnitStyleButtons();
  }

  function updateMusicButtons() {
    const on = App.meta.musicEnabled !== false;
    const label = on ? '🎵 Music: On' : '🎵 Music: Off';
    const b1 = document.getElementById('btn-toggle-music-party');
    const b2 = document.getElementById('btn-toggle-music-arena');
    if (b1) b1.textContent = label;
    if (b2) b2.textContent = label;
  }

  // Volume sliders (2026-12-06): one pair on the party screen, one on the
  // arena screen; both pairs stay in sync. Moving a slider applies live
  // (no restart), persists via saveMeta (localStorage), and never touches
  // the mute toggles — mute stops the music and remembers the slider level.
  function updateVolumeSliders() {
    const mv = String(Math.round(clamp01(App.meta.musicVolume ?? 1) * 100));
    const sv = String(Math.round(clamp01(App.meta.sfxVolume ?? 1) * 100));
    for (const id of ['vol-music-party', 'vol-music-arena']) {
      const el = document.getElementById(id);
      if (el) el.value = mv;
    }
    for (const id of ['vol-sfx-party', 'vol-sfx-arena']) {
      const el = document.getElementById(id);
      if (el) el.value = sv;
    }
  }

  function onMusicVolumeInput(e) {
    const v = clamp01((Number(e.target.value) || 0) / 100);
    App.meta.musicVolume = v;
    if (SFX && SFX.setMusicVolume) SFX.setMusicVolume(v);
    saveMeta();
    updateVolumeSliders();
  }

  function onSfxVolumeInput(e) {
    const v = clamp01((Number(e.target.value) || 0) / 100);
    App.meta.sfxVolume = v;
    if (SFX && SFX.setSfxVolume) SFX.setSfxVolume(v);
    saveMeta();
    updateVolumeSliders();
  }

  function onSfxVolumeChange() {
    // Let the player hear the level they just picked.
    if (App.meta.sfxEnabled !== false && SFX) SFX.playUiClick();
  }

  function toggleMusic() {
    App.meta.musicEnabled = !(App.meta.musicEnabled !== false);
    if (SFX && SFX.setMusicEnabled) SFX.setMusicEnabled(App.meta.musicEnabled);
    if (App.meta.musicEnabled && SFX) {
      const arenaActive = document.getElementById('arena-screen')?.classList.contains('active');
      if (arenaActive && SFX.startCombatMusic) SFX.startCombatMusic();
      else if (SFX.startMenuMusic) SFX.startMenuMusic();
    }
    saveMeta();
    updateMusicButtons();
  }

  function createDefaultPartyDrafts() {
    // ALT default party: the first 3 Order heroes.
    App.partyDraftBg3 = (App.dbBg3.heroes || []).slice(0, 3).map(h => makeHeroDraft(h.id)).filter(Boolean);
    App.db = App.dbBg3;
    App.partyDraft = App.partyDraftBg3;
  }

  // ==================== PARTY BUILDING SCREEN — HERO PICKER (ALT) ====================
  function renderPartyScreen() {
    updateUnitStyleButtons();
    const crestEl = document.getElementById('brand-crest');
    if (crestEl) crestEl.innerHTML = Icons.getClassIcon('warrior', 44);

    const hTitle = document.getElementById('party-header-title');
    const hSub = document.getElementById('party-header-subtitle');
    const fHint = document.getElementById('party-footer-hint');
    const startBtn = document.getElementById('btn-start-run');

    const fac = (App.db.factions || []).find(f => f.id === (App.selectedFactionId || 'order'));
    const facName = fac ? fac.name : 'The Order';
    if (hTitle) hTitle.textContent = 'Chronicles of the Arena — ALT Test Version';
    if (hSub) hSub.textContent = `${facName} • 6 ready-made heroes • Pick 3 • Always hits, fixed damage`;
    if (fHint) fHint.innerHTML = `⚔️ <strong>ALT — fixed damage, no dice:</strong> every attack always hits for fixed damage. Pick <strong>3 of the 6 ${facName} heroes</strong> — each hero has a fixed weapon, a mechanic, and learns a new ability or an upgrade after every won arena.`;
    if (startBtn) startBtn.textContent = 'Begin Expedition (Battle 1) ⚔️';
    renderPartyScreenBG3();
  }

  // ALT hero picker: 3 slots, each a full hero card with a hero <select>.
  // Each card shows portrait + standee art, name (editable), race label,
  // tagline, mechanic, basic attack (fixed damage + range), starter
  // ability, HP and movement. No race/class/weapon/offhand selects, no
  // derived AC/attack/DC strip, no equipment, no ability slots.
  function renderPartyScreenBG3() {
    const container = document.getElementById('party-grid');
    const heroes = App.db.heroes || [];
    // No mixing (IMPURE_DESIGN.md §9): the picker only offers heroes of
    // the faction chosen on the faction screen.
    const factionId = App.selectedFactionId || 'order';
    const fac = (App.db.factions || []).find(f => f.id === factionId);
    const facName = fac ? fac.name : 'The Order';
    const factionHeroes = heroes.filter(h => h.factionId === factionId);
    const pickedIds = App.partyDraft.map(h => h.heroId);

    container.innerHTML = App.partyDraft.map((hero, idx) => {
      const def = getHeroDef(hero.heroId) || heroes[0];
      hero.heroId = def.id;
      if (!hero.learnedAbilities || !hero.learnedAbilities.length) {
        hero.learnedAbilities = [def.starterAbility].filter(Boolean);
      }
      hero.abilityTiers = hero.abilityTiers || {};
      const derived = BG3Combat.computeHeroDerived(App.db, hero);
      // ALT art paths come from heroes.json (authoritative): the engine's
      // getHeroVisualPaths(heroId) builds `hero_<id>.jpg`, which is WRONG
      // for the warrior — the real file is hero_forged_warrior.jpg (see
      // VALIDATION.md §ALT-UI). Using the JSON paths keeps all 6 heroes
      // on their real art; the Artificer pair is the fallback.
      const visuals = {
        portrait: def.portrait,
        standee: def.standee,
        portraitFallback: 'assets/portraits/hero_artificer.jpg',
        standeeFallback: 'assets/standees/hero_artificer.png'
      };
      const basic = derived.basicAttack;
      const starter = (def.abilityPool || []).find(a => a.id === def.starterAbility);
      const basicLine = basic ? `${basic.name} — always hits for ${BG3Combat.formatFixedDamage(basic.fixedDamage, 0, basic.damageType || '')} damage (range ${basic.range})` : '';
      const heroReaction = (def.reactions || [])[0];

      return `
        <div class="hero-builder-card ornate-window ornate-corners">
          <div class="builder-portrait-row">
            <img class="builder-portrait" src="${visuals.portrait}" alt="${def.name}"
              data-fallback="${visuals.portraitFallback}"
              data-tip-title="${def.name}"
              data-tip-body="${escapeAttr(def.tagline || '')}">
            <img src="${visuals.standee}" alt="Standee ${def.name}"
              data-fallback="${visuals.standeeFallback}"
              style="width:52px;height:58px;object-fit:contain;filter:drop-shadow(0 3px 6px rgba(0,0,0,0.85))"
              data-tip-title="2D Standee in Combat"
              data-tip-body="Tactical piece of ${def.name} on the board!">
            <div class="builder-identity">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <label style="font-size:0.7rem;color:var(--gold-bright);font-weight:800">HERO ${idx + 1}</label>
                <span style="font-size:0.7rem;color:var(--cyan);font-weight:700">${def.raceLabel || ''} • ${facName}</span>
              </div>
              <input type="text" maxlength="18" value="${hero.name}" data-action="hero-name" data-idx="${idx}">
            </div>
          </div>

          <div class="icon-select-row">
            <div class="field-group" style="flex:1">
              <label>Hero (pick 3 of the 6 ${facName} heroes — no duplicates)</label>
              <select data-action="hero-pick" data-idx="${idx}">
                ${factionHeroes.map(h => {
                  const taken = pickedIds.includes(h.id) && h.id !== def.id;
                  return `<option value="${h.id}" ${h.id === def.id ? 'selected' : ''} ${taken ? 'disabled' : ''}>${h.name} — ${h.raceLabel} (HP ${h.baseHp})</option>`;
                }).join('')}
              </select>
            </div>
          </div>

          <div style="font-size:0.78rem;color:#e2e8f0;line-height:1.4;margin-bottom:6px">${escapeAttr(def.tagline || '')}</div>

          <div class="derived-strip">
            <div class="derived-pill" style="cursor:help" data-tip-title="Max HP" data-tip-body="${heroHpTip(def, hero.level || 1)}"><span>HP</span><strong>${derived.maxHp} HP</strong></div>
            <div class="derived-pill" style="cursor:help" data-tip-title="Free Movement" data-tip-body="${heroSpeedTip(def)}"><span>FREE MOV</span><strong>${derived.baseSpeed} hex</strong></div>
            <div class="derived-pill" style="cursor:help" data-tip-title="Basic Attack (fixed weapon — ${basic.hpCost ? `costs ${basic.hpCost} HP, ` : 'no cost, '}always hits)" data-tip-body="${escapeAttr(basic ? (basic.description || basicLine) : '')}"><span>BASIC</span><strong>${basic ? BG3Combat.formatFixedDamage(basic.fixedDamage, 0, basic.damageType || '') : '-'}</strong></div>
            ${derived.damageReduction ? `<div class="derived-pill" style="cursor:help" data-tip-title="Damage Reduction" data-tip-body="Subtracts ${derived.damageReduction} from every hit taken (minimum 1 damage)."><span>DR</span><strong>${derived.damageReduction}</strong></div>` : ''}
          </div>

          <div style="background:rgba(15,23,42,0.72);border:1px solid rgba(56,189,248,0.35);border-radius:7px;padding:6px 8px;font-size:0.71rem;line-height:1.35;color:#e2e8f0">
            ${(derived.resistTypes || []).length ? `<div>
              🔥 <strong>Resistances (-50%):</strong>
              <span style="color:#bae6fd">${derived.resistTypes.map(r => BG3Combat.RESIST_LABELS?.[r] || r).join(' • ')}</span>
            </div>` : ''}
            ${mechanicCardHtml(def)}
            ${(def.passives || []).map(p => `
              <div style="margin-top:4px">✦ <strong>${escapeAttr(p.name)}:</strong> <span style="color:#e2e8f0">${escapeAttr(p.description || '')}</span></div>
            `).join('')}
            ${heroReaction ? `<div style="margin-top:4px">↺ <strong>Reaction — ${escapeAttr(heroReaction.name)}:</strong> <span style="color:#e2e8f0">${escapeAttr(heroReaction.description || '')}</span></div>` : ''}
          </div>

          <div class="ability-mini-icons">
            ${starter ? `
              <div class="mini-skill-chip"
                data-tip-title="${escapeAttr(starter.name)} (${abilityCostTag(starter)})"
                data-tip-body="${escapeAttr(starter.description || '')} — ${abilityEffectLine(starter)} • Cost: ${abilityCostLine(starter)}">
                ${Icons.getAbilityIcon(starter, 24)}
                <span>${starter.name}</span>
              </div>
            ` : ''}
            ${basic ? `
              <div class="mini-skill-chip"
                data-tip-title="${escapeAttr(basic.name)} (🟢 ●${basic.hpCost ? ` 🩸${basic.hpCost}` : ''})"
                data-tip-body="${escapeAttr(basic.description || basicLine)}${basic.hpCost ? ` — Costs ${basic.hpCost} HP (blood)` : ''}">
                ${Icons.getAbilityIcon(basic, 24)}
                <span>${basic.name}</span>
              </div>
            ` : ''}
          </div>
          <div style="font-size:0.7rem;color:var(--text-muted);margin-top:2px">Starts with the basic attack + 1 starter ability. After every won arena you choose a NEW ability or an UPGRADE from 3 random options.</div>
        </div>
      `;
    }).join('');

    document.getElementById('meta-progress-label').textContent =
      `Best Run: Battle ${App.meta.bestArenaBg3 || 0}/10 • ${facName}: 6 heroes • Fixed damage, always hits`;
  }

  // ==================== ARENA & COMBAT LOOP ====================
  function startNewRun() {
    const heroesCopy = JSON.parse(JSON.stringify(App.partyDraft));
    heroesCopy.forEach(h => {
      // ALT: level 1, basic attack + 1 starter ability. No tree, no slots,
      // no feats, no equipment — progression is the 3-choice level-up.
      const def = getHeroDef(h.heroId);
      h.level = 1;
      h.learnedAbilities = def ? [def.starterAbility].filter(Boolean) : [];
      h.abilityTiers = {};
    });
    App.run = {
      arenaLevel: 1,
      heroes: heroesCopy,
      arenaState: null
    };
    enterArena(1);
  }

  function enterArena(arenaLevel) {
    const Combat = getEngine();
    hideFloatingTooltip();
    updateUnitStyleButtons();
    App.run.arenaLevel = arenaLevel;
    App.run.arenaState = Combat.createArenaState(App.db, App.run.heroes, arenaLevel);
    // ALT art workaround (engine bug — see VALIDATION.md §ALT-UI):
    // instantiateHeroForArena sets unit portrait/standee from
    // getHeroVisualPaths(heroId), which builds `hero_warrior.jpg` for the
    // Forged Warrior — that file does not exist (real file is
    // hero_forged_warrior.jpg). Patch hero units to the heroes.json paths
    // so the board, turn track and side panel show the right hero art.
    for (const u of App.run.arenaState.units || []) {
      if (u.team === 'heroes' && !u.isSummon && u.heroId) {
        const def = getHeroDef(u.heroId);
        if (def && def.portrait) {
          u.portrait = def.portrait;
          u.standee = def.standee;
          // v3.5 Ascended: Wildshaper — carry the Beast-form art onto the
          // unit so the renderer and portrait displays can swap by _form.
          u.beastPortrait = def.beastPortrait || undefined;
          u.beastStandee = def.beastStandee || undefined;
          u.portraitFallback = 'assets/portraits/hero_artificer.jpg';
          u.standeeFallback = 'assets/standees/hero_artificer.png';
        }
      }
    }
    App.ui.selectedAbilityId = null;
    App.ui.aiBusy = false;
    App.ui.animBusy = false;

    showScreen('arena-screen');
    if (SFX && SFX.startCombatMusic) SFX.startCombatMusic();
    App.renderer.resetVisualsForArena(App.run.arenaState);

    setTimeout(async () => {
      App.renderer.resize();
      refreshCombatUI();
      // ALT choice UI: arena-start choices — and the first unit's
      // turn-start choices (Forged Overclock, Sparkbearer <redacted>) —
      // prompt before the first turn begins.
      await drainPendingChoices();
      refreshCombatUI();
      checkIfEnemyTurnNeedsToRun();
    }, 30);
  }

  function getActiveUnit() {
    const st = App.run?.arenaState;
    if (!st) return null;
    return st.turnOrder[st.turnIndex] || null;
  }

  function getSelectedAbility(unit) {
    if (!unit || !App.ui.selectedAbilityId) return null;
    return unit.abilities.find(a => a.id === App.ui.selectedAbilityId) || null;
  }

  function recomputeReachable() {
    const Combat = getEngine();
    const st = App.run?.arenaState;
    const active = getActiveUnit();

    if (isGW2()) {
      if (!st || !active || active.team !== 'heroes' || active.knockedOut || active.movLeft < 1 || App.ui.selectedAbilityId || App.ui.animBusy) {
        App.ui.reachableMap = null;
        return;
      }
      App.ui.reachableMap = Combat.getGw2ReachableHexes
        ? Combat.getGw2ReachableHexes(st, active)
        : Hex.getReachableHexes(st.board, active, active.movLeft, Combat.getOccupiedMap(st), active.team);
      return;
    }

    if (isBG3()) {
      if (!st || !active || active.team !== 'heroes' || active.knockedOut || active.movLeft < 1 || App.ui.selectedAbilityId || App.ui.animBusy) {
        App.ui.reachableMap = null;
        return;
      }
      App.ui.reachableMap = Combat.getBg3ReachableHexes
        ? Combat.getBg3ReachableHexes(st, active)
        : Hex.getReachableHexes(st.board, active, active.movLeft, Combat.getOccupiedMap(st), active.team);
      return;
    }

    if (
      !st ||
      !active ||
      active.team !== 'heroes' ||
      active.actionsLeft < 1 ||
      App.ui.selectedAbilityId ||
      App.ui.animBusy
    ) {
      App.ui.reachableMap = null;
      return;
    }
    const occ = Combat.getOccupiedMap(st);
    const spd = Combat.getEffectiveSpeed(active);
    App.ui.reachableMap = Hex.getReachableHexes(st.board, active, spd, occ, active.team);
  }

  function refreshCombatUI() {
    const Combat = getEngine();
    const st = App.run?.arenaState;
    if (!st) return;

    recomputeReachable();
    const active = getActiveUnit();

    document.getElementById('arena-title').textContent = `Arena ${st.arenaLevel}/10 — ${st.board.theme.name}`;
    if (isGW2()) {
      document.getElementById('arena-subtitle').textContent = `Round ${st.round} • 🐉 ${st.formationTitle || 'Tactical Combat GW2'}`;
    } else if (isBG3() && st.objective) {
      const obj = st.objective;
      const objSummary =
        obj.type === 'survive'
          ? `🛡️ OBJECTIVE: Survive Round ${Math.min(st.round, obj.targetRounds)}/${obj.targetRounds}`
          : obj.type === 'waves'
          ? `🌊 OBJECTIVE: Wave ${obj.currentWave}/${obj.totalWaves} (No rest between waves!)`
          : obj.type === 'capture'
          ? `🚩 OBJECTIVE: Hold Central Point (${obj.progress}/${obj.targetProgress} Rounds)`
          : `⚔️ ${st.formationTitle || 'Eliminate the Enemy Squad'}`;
      document.getElementById('arena-subtitle').textContent = `Round ${st.round} • ${objSummary}`;
    } else {
      document.getElementById('arena-subtitle').textContent = `Round ${st.round} • Turn Order`;
    }

    const queue = Combat.getUpcomingTurnQueue(st, 9);
    const track = document.getElementById('turn-track');
    let prevRound = st.round;
    const queueHtml = [];

    queue.forEach(entry => {
      if (entry.round > prevRound) {
        queueHtml.push(`<div class="turn-round-divider">↻ Round ${entry.round}</div>`);
        prevRound = entry.round;
      }
      const u = entry.unit;
      const hpPct = Math.max(0, Math.min(100, (u.hp / u.maxHp) * 100));
      queueHtml.push(`
        <div class="turn-portrait-card ${u.team} ${entry.isCurrent ? 'current' : ''}"
          data-tip-title="${escapeAttr(u.name)} (${escapeAttr(u.subtitle)})"
          data-tip-body="Initiative: ${u.initiative} • HP: ${u.hp}/${u.maxHp} • Basic: ${u.fixedDamage || 0} (always hits)">
          <div class="turn-portrait-wrap">
            <img src="${unitPortraitPath(u)}" alt="${u.name}" data-fallback="${u.portraitFallback || 'assets/portraits/hero_artificer.jpg'}">
            <span class="turn-step-badge">${entry.isCurrent ? 'NOW' : `${entry.orderNum}`}</span>
          </div>
          <div>
            <div style="font-weight:700;font-size:0.76rem;white-space:nowrap">
              ${u.name} ${u.isBoss ? '👑' : u.isElite ? '★' : ''}
            </div>
            <div style="font-size:0.67rem;color:var(--text-muted)">${u.hp}/${u.maxHp} HP</div>
            <div class="turn-mini-hp"><div class="turn-mini-hp-fill" style="width:${hpPct}%"></div></div>
          </div>
        </div>
      `);
    });
    track.innerHTML = queueHtml.join('');

    const banner = document.getElementById('board-hint-banner');
    if (st.outcome) {
      banner.textContent = st.outcome === 'victory' ? '🏆 Arena Won!' : '💀 All Heroes Have Fallen!';
    } else if (active?.team === 'enemies') {
      const seen = !isBG3() || !Combat.isUnitVisibleToHeroes || Combat.isUnitVisibleToHeroes(st, active);
      banner.textContent = seen
        ? `⏳ Enemy Turn: ${active.name} is acting...`
        : '🌑 Movement hidden in the shadows of the Fog of War...';
    } else if (active) {
      const selAb = getSelectedAbility(active);
      if (selAb) {
        banner.textContent = `🎯 Aiming "${selAb.name}" — Point at visible targets (ESC / Right-click cancels • Mouse wheel zooms)`;
      } else if (isGW2()) {
        banner.textContent = `🐉 ${active.name}'s Turn: 👟 ${active.movLeft} hex Free • ◆ ${active.actionsLeft}/${active.maxActions || 2} Actions • [F] Free Mechanic (Wheel: Zoom)`;
      } else if (isBG3()) {
        banner.textContent = `🔥 ${active.name}'s Turn: 👟 ${active.movLeft} hex • 🟢 ${active.actionsLeft} Action • 🟠 ${active.bonusActionsLeft} Bonus (Wheel: Zoom)`;
      } else {
        banner.textContent = `👣 ${active.name}'s Turn: Click a blue hex to Move (◆) or pick a Skill Icon`;
      }
    }

    renderLeftUnitPanel(active);
    renderRightInspectorAndLog(st, active);
    renderBottomActionBar(st, active);
  }

  function renderConditionBadgeHtml(cond) {
    const Combat = getEngine();
    const meta = Combat.CONDITION_META[cond.id] || { icon: '•', name: cond.id, describe: () => '' };
    const desc = meta.describe ? meta.describe(cond) : '';
    // ALT redesign: stacking conditions show their stack count, and every
    // condition shows its owner hero (e.g. "Burning — Demolisher").
    const stacks = cond.stacks || 0;
    const stackPrefix = stacks > 1 ? `${stacks}× ` : (cond.potency || 1) > 1 ? `${cond.potency}× ` : '';
    const ownerTag = meta.owner ? ` — ${meta.owner}` : '';
    return `
      <span class="cond-badge"
        data-tip-title="${meta.icon} ${stackPrefix}${meta.name}${ownerTag}"
        data-tip-body="${escapeAttr(desc)}">
        ${meta.icon} ${stackPrefix}${meta.name}${ownerTag} ${cond.duration < 50 ? `(${cond.duration}t)` : ''}
      </span>
    `;
  }

  // ALT: hero mechanic, shown in the combat side panel. The mechanic
  // comes VERBATIM from heroes.json (hero.mechanic) — it exists in the
  // engine and fires, and the player must see it. The only live-state
  // line is the Artificer's deployed turret.
  function renderClassMechanicBoxHtml(unit, st) {
    if (!unit || !unit.isBG3 || unit.team !== 'heroes' || unit.isSummon) return '';
    const hero = getHeroDef(unit.heroId);
    const parts = [];
    if (hero && hero.mechanic && hero.mechanic.name) {
      parts.push(`⚙️ <strong>Mechanic — ${escapeAttr(hero.mechanic.name)}:</strong> ${escapeAttr(hero.mechanic.description || '')}`);
    }
    if (unit.heroId === 'artificer') {
      const compAlive = st?.units?.some(x => x.isSummon && x.ownerUid === unit.uid && !x.dead && !x.knockedOut);
      parts.push(`⚙️ <strong>Clockwork Turret:</strong> ${compAlive ? 'Deployed in the field' : 'Deploy Clockwork Turret (▲) to call one'}`);
    }
    if (unit.heroId === 'sparkbearer') {
      parts.push(`🏰 <strong>Siege Mode:</strong> ${unit._siegeMode ? 'ON — cannot move, +2 damage, +1 range' : 'OFF — toggle it on the skill bar to plant yourself'}`);
    }
    if (unit.heroId === 'warrior') {
      const oc = unit.conditions?.find(c => c.id === 'overclocked');
      const oh = unit.conditions?.find(c => c.id === 'overheated');
      if (oc) parts.push(`⚡ <strong>Overclocked:</strong> +1 Bonus Action, +4 damage until end of turn — then Overheated!`);
      else if (oh) parts.push(`🌡️ <strong>Overheated:</strong> cannot use Overclock for ${oh.duration} more turn(s).`);
    }
    if (unit.heroId === 'ghoulkin_stalker') {
      // v3.5 Impure: Ravenous Feast state, like Siege Mode / Overclocked
      // above — show the Grave Might buff while it is active, else the
      // mechanic's short line.
      const gm = unit.conditions?.find(c => c.id === 'grave_might');
      if (gm) parts.push(`🍖 <strong>Grave Might:</strong> +${gm.damageBonus || 1} damage until the end of your next turn!`);
      else parts.push(`🍖 <strong>Ravenous Feast:</strong> feeds on deaths within 4 hexes — heal 3 HP and +1 damage until the end of your next turn.`);
    }
    if (unit.regenPerTurn > 0) {
      parts.push(`🌿 <strong>Regeneration:</strong> +${unit.regenPerTurn} HP at the start of each turn!`);
    }
    if (parts.length === 0) return '';
    return `
      <div style="background:rgba(56,189,248,0.12);border:1px solid rgba(148,163,184,0.45);border-radius:7px;padding:5px 8px;font-size:0.73rem;color:#e2e8f0">
        ${parts.join('<br>')}
      </div>
    `;
  }


  // ALT left panel: HP/shield bars, mechanic, fixed basic damage, DR,
  // movement, reaction charges, resistances, conditions, passives. No AC,
  // no attack bonus, no spell DC, no save advantages, no equipment, no
  // threatened-melee warning (there is no disadvantage in ALT), no
  // GW2 / Dark Fantasy branches (isBG3() is always true — both were dead).
  function renderLeftUnitPanel(unit) {
    const Combat = getEngine();
    const el = document.getElementById('left-unit-panel');
    if (!unit) {
      el.innerHTML = '';
      return;
    }

    const st = App.run?.arenaState;
    const effSpd = Combat.getEffectiveSpeed(unit);
    const pct = Math.max(0, Math.min(100, (unit.hp / unit.maxHp) * 100));
    const basicAb = unit.abilities.find(a => a.isBasicAttack);
    const basicSpec = basicAb ? Combat.getAbilityRollSummarySpec(unit, basicAb, null, st) : null;

    if (unit.team === 'enemies' && st && Combat.isUnitVisibleToHeroes && !Combat.isUnitVisibleToHeroes(st, unit)) {
      el.innerHTML = `
        <div class="rpg-divider">Fog of War</div>
        <div class="lore-hint" style="text-align:center;padding:18px 10px">
          <strong style="color:var(--cyan);font-size:0.9rem">🌑 Hidden Presence</strong>
          <div style="margin-top:6px;color:var(--text-muted);font-size:0.76rem">
            Something moves in the shadows beyond your party's Darkvision...
          </div>
        </div>
      `;
      return;
    }

    const basicTip = basicAb
      ? `${basicAb.description || ''} Always hits for ${basicSpec ? basicSpec.formula : ''} damage.`
      : 'No basic attack.';
    const hero = unit.team === 'heroes' && !unit.isSummon ? getHeroDef(unit.heroId) : null;

    el.innerHTML = `
      <div class="unit-card-header">
        <img src="${unitPortraitPath(unit)}" alt="${unit.name}" data-fallback="${unit.portraitFallback || 'assets/portraits/hero_artificer.jpg'}" style="border-color:${unit.isSummon ? '#4ade80' : unit.team === 'heroes' ? 'var(--cyan)' : 'var(--crimson)'}">
        <div style="flex:1;min-width:0">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:4px">
            <strong style="font-size:0.96rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${unit.name}</strong>
          </div>
          <div style="font-size:0.72rem;color:var(--cyan)">${unit.subtitle} • 👁️ ${unit.sightRange || 7} hex</div>
        </div>
      </div>

      <div class="hp-bar-large">
        <div class="hp-bar-fill ${unit.team === 'enemies' ? 'enemy' : ''}" style="width:${pct}%"></div>
        <div class="hp-bar-text">${unit.hp} / ${unit.maxHp} HP ${unit.shield > 0 ? `(+${unit.shield} Shield)` : ''}</div>
      </div>

      ${renderClassMechanicBoxHtml(unit, st)}

      ${unit.concentration ? `
        <div style="background:rgba(56,189,248,0.14);border:1px solid rgba(56,189,248,0.5);border-radius:7px;padding:5px 8px;font-size:0.73rem;color:#e0f2fe">
          🧠 <strong>Concentrating:</strong> ${unit.concentration.spellName}
        </div>
      ` : ''}

      <div class="derived-strip">
        <div class="derived-pill" style="cursor:help" data-tip-title="Damage Reduction (DR)" data-tip-body="Subtracts ${unit.damageReduction || 0} from every hit taken (minimum 1 damage)."><span>DR</span><strong>${unit.damageReduction || 0}</strong></div>
        <div class="derived-pill" style="cursor:help" data-tip-title="Free Movement" data-tip-body="${hero ? heroSpeedTip(hero) : `Free movement: ${effSpd} hex`}"><span>MOV</span><strong>${unit.movLeft ?? effSpd}/${effSpd}</strong></div>
        <div class="derived-pill" style="cursor:help" data-tip-title="Reaction (↺)" data-tip-body="${unit.team === 'heroes' ? reactionChargesTip(unit) : '1 reaction per round.'}"><span>REACTION ↺</span><strong style="color:${unit.reactionAvailable ? '#4ade80' : '#94a3b8'}">${unit.reactionAvailable ? 'Ready' : 'Used'}${unit.team === 'heroes' ? ` • ${unit.reactionChargesThisRound ?? 1}/${unit.reactionMaxPerRound ?? 1}` : ''}</strong></div>
        <div class="derived-pill" style="cursor:help" data-tip-title="Basic Attack" data-tip-body="${escapeAttr(basicTip)}"><span>BASIC</span><strong>${basicSpec ? basicSpec.formula : '-'}</strong></div>
      </div>

      <div style="background:rgba(15,23,42,0.65);border:1px solid rgba(148,163,184,0.28);border-radius:7px;padding:5px 8px;font-size:0.70rem;line-height:1.32;color:#cbd5e1">
        ${unit.resistTypes?.length ? `<div>🔥 <strong>Resistances (-50%):</strong> <span style="color:#bae6fd">${unit.resistTypes.map(r => BG3Combat.RESIST_LABELS?.[r] || r).join(', ')}</span></div>` : ''}
        ${unit.condImmunities?.length ? `<div>🛡️ <strong>Immune to:</strong> <span style="color:#bae6fd">${unit.condImmunities.map(c => (BG3Combat.CONDITION_META?.[c]?.name || c)).join(', ')}</span></div>` : ''}
        ${unit.regenPerTurn > 0 ? `<div>🌿 <strong>Regeneration:</strong> <span style="color:#4ade80">+${unit.regenPerTurn} HP / turn</span></div>` : ''}
      </div>

      <div class="rpg-divider">Conditions & Concentration</div>
      <div class="cond-list">
        ${unit.conditions.length === 0
          ? '<span style="font-size:0.74rem;color:var(--text-muted)">No active conditions</span>'
          : unit.conditions.map(c => renderConditionBadgeHtml(c)).join('')}
      </div>

      <div class="rpg-divider">Passives</div>
      <div style="display:flex;flex-direction:column;gap:5px">
        ${(unit.passives || []).map(p => `
          <div class="lore-hint" style="font-size:0.72rem">
            <strong>${p.name}:</strong> ${p.description}
          </div>
        `).join('')}
      </div>
    `;
  }

  function renderRightInspectorAndLog(st, active) {
    const Combat = getEngine();
    const inspectorEl = document.getElementById('target-inspector');
    const hHex = App.ui.hoverHex;
    const hexExplored = !isBG3() || !hHex || !Combat.isHexExplored || Combat.isHexExplored(st, hHex.q, hHex.r);
    const hexVisible = !isBG3() || !hHex || !Combat.isHexVisible || Combat.isHexVisible(st, hHex.q, hHex.r);
    const rawUnit = hHex ? Combat.getUnitAt(st, hHex.q, hHex.r, isBG3()) : null;
    const hoveredUnit = rawUnit && (!isBG3() || !Combat.isUnitVisibleToHeroes || Combat.isUnitVisibleToHeroes(st, rawUnit))
      ? rawUnit
      : null;
    const hoveredTile = hHex ? st.board.tiles.get(Hex.hexKey(hHex.q, hHex.r)) : null;

    let abilityToPreview = active && active.team === 'heroes' ? getSelectedAbility(active) : null;
    if (!abilityToPreview && active && active.team === 'heroes' && hoveredUnit && hoveredUnit.team === 'enemies') {
      abilityToPreview = active.abilities.find(a => a.isBasicAttack);
    }

    // ALT: no hit odds — attacks always hit for fixed damage. The preview
    // lists the units the ability would affect and the fixed damage each
    // would take (from the engine's fixed spec), computed from the area
    // preview's hexes.
    const areaTargets = [];
    if (hHex && abilityToPreview) {
      const prev = Combat.getAbilityAreaPreview(st, active, abilityToPreview, hHex);
      if (prev.valid) {
        for (const hx of prev.hexes) {
          const u = Combat.getUnitAt(st, hx.q, hx.r, isBG3());
          if (u && !areaTargets.includes(u)) areaTargets.push(u);
        }
      }
    }

    let html = '';
    if (areaTargets.length > 0) {
      const spec = Combat.getAbilityRollSummarySpec(active, abilityToPreview, areaTargets[0], st);
      const dmgLabel = spec.isHeal
        ? `Heals ${spec.formula}`
        : spec.isOffensive
        ? `Always hits • ${spec.formula} damage`
        : 'Tactical effect';
      html = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
          <strong style="color:var(--gold-bright);font-size:0.82rem">🎯 ${abilityToPreview.name} (${areaTargets.length})</strong>
          <span style="font-size:0.76rem;color:var(--cyan);font-weight:800">${dmgLabel}</span>
        </div>
        ${areaTargets.map(u => {
          const uSpec = Combat.getAbilityRollSummarySpec(active, abilityToPreview, u, st);
          const subText = `${u.hp}/${u.maxHp} HP${(u.damageReduction || 0) > 0 ? ` • DR ${u.damageReduction}` : ''}${u.shield > 0 ? ` • +${u.shield} Shield` : ''}`;
          return `
            <div class="aoe-odds-row">
              <div>
                <div style="font-weight:700">${u.name}</div>
                <div style="font-size:0.69rem;color:var(--text-muted)">${subText}</div>
              </div>
              <div style="text-align:right">
                <div style="font-weight:800;color:#4ade80">${uSpec.isHeal ? `+${uSpec.formula}` : uSpec.isOffensive ? uSpec.formula : '—'}</div>
                <div style="font-size:0.69rem;color:#cbd5e1">Always hits</div>
              </div>
            </div>
          `;
        }).join('')}
        ${hoveredUnit && hoveredUnit.conditions.length > 0 ? `
          <div class="cond-list" style="margin-top:6px">
            ${hoveredUnit.conditions.map(c => renderConditionBadgeHtml(c)).join('')}
          </div>
        ` : ''}
      `;
    } else if (hoveredUnit) {
      const uBasic = hoveredUnit.abilities.find(a => a.isBasicAttack);
      const uSpec = uBasic ? Combat.getAbilityRollSummarySpec(hoveredUnit, uBasic) : null;
      html = `
        <div style="display:flex;justify-content:space-between;align-items:center">
          <strong>${hoveredUnit.name} ${hoveredUnit.knockedOut ? '(💀 Downed)' : ''}</strong>
          <span style="font-size:0.75rem;color:var(--gold)">${hoveredUnit.hp}/${hoveredUnit.maxHp} HP${(hoveredUnit.damageReduction || 0) > 0 ? ` • DR ${hoveredUnit.damageReduction}` : ''}</span>
        </div>
        <div style="font-size:0.73rem;color:var(--text-muted);margin-top:2px">
          ${hoveredUnit.subtitle} ${uSpec ? `• Basic: always hits for ${uSpec.formula}` : ''}
        </div>
        ${hoveredUnit.conditions.length > 0 ? `
          <div class="cond-list" style="margin-top:6px">
            ${hoveredUnit.conditions.map(c => renderConditionBadgeHtml(c)).join('')}
          </div>
        ` : ''}
      `;
    } else if (hoveredTile && !hexExplored) {
      html = `
        <strong>🌑 Hex (${hoveredTile.q}, ${hoveredTile.r}) — Unexplored Fog</strong>
        <div style="font-size:0.76rem;color:var(--text-muted);margin-top:3px">Advance your heroes or Summons (🐺) to reveal this region with Darkvision!</div>
      `;
    } else if (hoveredTile) {
      const surfText = hexVisible && hoveredTile.surface === 'fire'
        ? ' • 🔥 Burning Surface (3 fire damage!)'
        : hexVisible && hoveredTile.surface === 'ice'
        ? ' • ❄️ Icy Surface (always fall Prone!)'
        : '';
      let zoneText = '';
      if (hexVisible && st.concentrationZones?.length) {
        const hk = Hex.hexKey(hoveredTile.q, hoveredTile.r);
        const zs = st.concentrationZones.filter(z => z.hexKeys.has(hk));
        if (zs.length > 0) {
          zoneText = ' • ' + zs.map(z => {
            const zm = Combat.ZONE_META?.[z.type] || { icon: '🧠', name: z.type };
            return `${zm.icon} Zone: ${zm.name} (${z.turnsLeft}t)`;
          }).join(' ');
        }
      }
      const fogTag = !hexVisible ? ' • 🌑 Out of Current Sight (Dim Light)' : '';
      const trapHtml = ''; // Traps were removed in v2.
      const pillarDesc = hoveredTile.subBiome === 'cave'
        ? '🪨 Cave Stalagmite (Blocks movement and sight)'
        : hoveredTile.subBiome === 'hills'
        ? '🪨 Rocky Hills Boulder (Blocks movement and sight)'
        : '🪨 Ancient Column / Rock (Blocks movement and sight)';
      const terrainDesc = {
        floor: `Passable Ground (Cost: 1 mov)${surfText}${zoneText}${fogTag}`,
        pillar: pillarDesc,
        tree: '🌲 Ancient Tree (Blocks movement and sight/shots!)',
        wall: '🧱 Low Wall / Barricade (Blocks walking, but allows shooting over it!)',
        water: '🌊 River / Deep Chasm (Impassable on foot — use bridges/fords; allows shots over it!)',
        bush: `🌿 Bushes & Thorns (Difficult Terrain: costs 2 mov)${surfText}${zoneText}${fogTag}`,
        rubble: `Rubble (Difficult Terrain: costs 2 mov)${surfText}${zoneText}${fogTag}`,
        hazard: `${st.board.hazardName} (Damages you when stepped on!)${surfText}${zoneText}${fogTag}`
      };
      html = `
        <strong>Hex (${hoveredTile.q}, ${hoveredTile.r})</strong>
        <div style="font-size:0.76rem;color:var(--text-muted);margin-top:3px">${terrainDesc[hoveredTile.terrain]}</div>
        ${trapHtml}
      `;
    } else {
      html = `<span style="font-size:0.76rem;color:var(--text-muted)">Hover the icons in the bottom bar, conditions, or units for tactical details!</span>`;
    }
    inspectorEl.innerHTML = html;

    const logEl = document.getElementById('combat-log');
    logEl.innerHTML = st.logs.slice(-40).map(l => `<div class="log-entry">${l}</div>`).join('');
    logEl.scrollTop = logEl.scrollHeight;
  }

  // ==================== BARRA TÁTICA ====================
  // ALT resource badge: only the cost types that exist in ALT — own-HP
  // cost and charges per arena. (Quiver/combo/morale/spell slots were
  // deleted with the d20 system.)
  function getBg3ResourceBadge(unit, ab) {
    if (!unit.isBG3) return '';
    if (ab.hpCost) return `<span class="slot-resource-badge" style="color:#fca5a5">🩸${ab.hpCost}</span>`;
    if (ab.chargesPerArena && ab.chargesPerArena < 50) {
      return `<span class="slot-resource-badge">${unit.charges?.[ab.id] ?? 0}×</span>`;
    }
    // v3.5 Ascended: Psychic Discharge shows the live Aegis Charge on the
    // slot — the charge IS the damage, so the player must see it here.
    if (ab.id === 'skill_psychic_discharge') {
      return `<span class="slot-resource-badge" style="color:#60a5fa">🧠${unit._aegisCharge || 0}</span>`;
    }
    return '';
  }

  function renderBottomActionBar(st, active) {
    const Combat = getEngine();
    const clusterWrap = document.getElementById('resource-cluster-wrap');
    const skillsRow = document.getElementById('skills-row');
    const endTurnBtn = document.getElementById('btn-end-turn');

    if (isGW2()) {
      const ap = active && active.team === 'heroes' ? active.actionsLeft : 0;
      const maxAp = active && active.team === 'heroes' ? Math.max(2, active.maxActions || 2) : 2;
      const movCur = active && active.team === 'heroes' ? active.movLeft : 0;
      const movMax = active && active.team === 'heroes' ? Math.max(1, active.maxMovThisTurn || active.baseSpeed) : 4;
      const movPct = Math.max(0, Math.min(100, (movCur / movMax) * 100));

      clusterWrap.innerHTML = `
        <div class="bg3-resource-dock">
          <div style="display:flex;align-items:center;justify-content:center;gap:6px">
            <span style="font-size:0.62rem;color:#5eead4;font-weight:800;text-transform:uppercase">Ações</span>
            <div class="ap-diamonds" style="gap:4px">
              ${Array.from({ length: maxAp }, (_, i) => `<span class="ap-diamond ${i + 1 <= ap ? 'filled' : ''}" style="font-size:0.95rem">◆</span>`).join('')}
            </div>
          </div>
          <div class="bg3-mov-track" title="Free Movement (Celerity grants +2 hexes!)">
            <div class="bg3-mov-fill" style="width:${movPct}%;background:linear-gradient(90deg,#0d9488,#2dd4bf)"></div>
            <div class="bg3-mov-label">👟 ${movCur}/${movMax} hex</div>
          </div>
        </div>
      `;
    } else if (isBG3()) {
      const hasAct = active && active.team === 'heroes' && active.actionsLeft > 0;
      const hasBon = active && active.team === 'heroes' && active.bonusActionsLeft > 0;
      const hasReact = active && active.team === 'heroes' && active.reactionAvailable;
      const movCur = active && active.team === 'heroes' ? active.movLeft : 0;
      const movMax = active && active.team === 'heroes' ? Math.max(1, active.maxMovThisTurn || active.baseSpeed) : 5;
      const movPct = Math.max(0, Math.min(100, (movCur / movMax) * 100));

      clusterWrap.innerHTML = `
        <div class="bg3-resource-dock">
          <div class="bg3-pips-row">
            <span class="bg3-pip action ${hasAct ? 'ready' : ''}" title="Action (●)">${active?.actionsLeft > 1 ? '●●' : '●'}</span>
            <span class="bg3-pip bonus ${hasBon ? 'ready' : ''}" title="Bonus Action (▲)">▲</span>
            <span class="bg3-pip reaction ${hasReact ? 'ready' : ''}" title="Round Reaction (↺)">↺</span>
          </div>
          <div class="bg3-mov-track" title="Remaining Free Movement">
            <div class="bg3-mov-fill" style="width:${movPct}%"></div>
            <div class="bg3-mov-label">👟 ${movCur}/${movMax} hex</div>
          </div>
        </div>
      `;
    } else {
      const ap = active && active.team === 'heroes' ? active.actionsLeft : 0;
      clusterWrap.innerHTML = `
        <span style="font-size:0.66rem;color:var(--gold-bright);text-transform:uppercase;font-weight:800;letter-spacing:0.6px">Ações</span>
        <div id="ap-diamonds" class="ap-diamonds">
          ${[1, 2, 3].map(i => `<span class="ap-diamond ${i <= ap ? 'filled' : ''}">◆</span>`).join('')}
        </div>
      `;
    }

    skillsRow.classList.toggle('bg3-segmented-row', isBG3() || isGW2());

    if (!active || active.team !== 'heroes' || active.knockedOut || App.ui.aiBusy || App.ui.animBusy || st.outcome) {
      skillsRow.innerHTML = `<div style="color:var(--text-muted);font-size:0.86rem;padding:0 28px">Executing actions in combat...</div>`;
      endTurnBtn.disabled = true;
      return;
    }

    endTurnBtn.disabled = false;

    const moveSelected = !App.ui.selectedAbilityId;
    const canMove = (isBG3() || isGW2()) ? active.movLeft >= 1 : active.actionsLeft >= 1;

    if (isGW2()) {
      const iconSize = 44;
      const moveSlotHtml = `
        <button class="mmo-skill-slot bg3-slot cost-move ${moveSelected ? 'selected' : ''}" data-skill-id="__move__" ${!canMove ? 'disabled' : ''}
          data-mmo-skill="__move__">
          ${Icons.getAbilityIcon({ id: '__move__' }, iconSize)}
          <span class="slot-hotkey">M</span>
          <span class="slot-ap-gems"><span style="color:#5eead4">👟</span></span>
        </button>
      `;

      const renderGw2Slot = (ab, hk) => {
        if (!ab) return '';
        const check = Combat.canUseAbility(active, ab, st);
        const isSel = App.ui.selectedAbilityId === ab.id;
        const cd = active.cooldowns?.[ab.id] || 0;
        const locked5 = !!ab.lockedUntil5 && (active.level || 1) < 5;
        const gemHtml = ab.actionCost === 0
          ? '<span style="color:#fde047">◇</span>'
          : `<span style="color:#5eead4">${'◆'.repeat(ab.actionCost)}</span>`;
        const comboBadge = ab.comboField
          ? `<span class="slot-resource-badge">${Combat.ZONE_META?.[ab.comboField]?.icon || '✨'}</span>`
          : ab.comboFinisher === 'blast'
          ? `<span class="slot-resource-badge">💥</span>`
          : ab.comboFinisher === 'leap'
          ? `<span class="slot-resource-badge">🦘</span>`
          : '';

        return `
          <button class="mmo-skill-slot bg3-slot ${ab.actionCost === 0 ? 'cost-free' : 'cost-action'} ${isSel ? 'selected' : ''}"
            data-skill-id="${ab.id}"
            data-mmo-skill="${ab.id}"
            ${hk ? `data-hotkey-key="${hk}"` : ''}
            ${!check.ok ? 'disabled' : ''}>
            ${Icons.getAbilityIcon(ab, iconSize)}
            ${hk ? `<span class="slot-hotkey">${hk.toUpperCase()}</span>` : ''}
            ${comboBadge}
            <span class="slot-ap-gems">${gemHtml}</span>
            ${locked5 ? `<div class="slot-lock-lvl5"><span>🔒</span><span>Lv 5</span></div>` : cd > 0 ? `<div class="slot-cd-overlay"><span class="slot-cd-num">${cd}</span></div>` : ''}
          </button>
        `;
      };

      const profAb = active.abilities.find(a => a.slotType === 'profession');
      const wpnAbs = active.abilities.filter(a => a.slotType === 'weapon1' || a.slotType === 'weapon2');
      const healAb = active.abilities.find(a => a.slotType === 'heal');
      const utilAbs = active.abilities.filter(a => a.slotType === 'utility');
      const eliteAb = active.abilities.find(a => a.slotType === 'elite');

      skillsRow.innerHTML = `
        <div class="bg3-action-group gw2-prof">
          <div class="bg3-group-header" style="color:#fde047">⚡ Mov & [F]</div>
          <div class="bg3-group-slots">${moveSlotHtml}${renderGw2Slot(profAb, 'f')}</div>
        </div>
        <div class="bg3-action-group gw2-wpn">
          <div class="bg3-group-header" style="color:#fca5a5">⚔️ Weapon [1–2]</div>
          <div class="bg3-group-slots">${wpnAbs.map((a, i) => renderGw2Slot(a, String(i + 1))).join('')}</div>
        </div>
        <div class="bg3-action-group gw2-heal">
          <div class="bg3-group-header" style="color:#86efac">💚 Heal [3]</div>
          <div class="bg3-group-slots">${renderGw2Slot(healAb, '3')}</div>
        </div>
        <div class="bg3-action-group gw2-util">
          <div class="bg3-group-header" style="color:#5eead4">🛠️ Utilidade [4–5]</div>
          <div class="bg3-group-slots">${utilAbs.map((a, i) => renderGw2Slot(a, String(i + 4))).join('')}</div>
        </div>
        <div class="bg3-action-group gw2-elite">
          <div class="bg3-group-header" style="color:#f0abfc">👑 Ultimate [6]</div>
          <div class="bg3-group-slots">${renderGw2Slot(eliteAb, '6')}</div>
        </div>
      `;
      return;
    }

    if (isBG3()) {
      const iconSize = 42;
      const HOTKEY_SEQ = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
      let hkCursor = 0;

      const moveSlotHtml = `
        <button class="mmo-skill-slot bg3-slot cost-move ${moveSelected ? 'selected' : ''}" data-skill-id="__move__" ${!canMove ? 'disabled' : ''}
          data-mmo-skill="__move__">
          ${Icons.getAbilityIcon({ id: '__move__' }, iconSize)}
          <span class="slot-hotkey">M</span>
          <span class="slot-ap-gems"><span style="color:#fde047">👟</span></span>
        </button>
      `;

      const renderBg3Slot = ab => {
        const check = Combat.canUseAbility(active, ab, st);
        const isSel = App.ui.selectedAbilityId === ab.id;
        const resBadge = getBg3ResourceBadge(active, ab);
        const cd = active.cooldowns?.[ab.id] || 0;
        const effCost = Combat.getEffectiveCostType ? Combat.getEffectiveCostType(active, ab) : (ab.costType || 'action');
        const hk = hkCursor < HOTKEY_SEQ.length ? HOTKEY_SEQ[hkCursor++] : '';

        const gemHtml = effCost === 'bonus'
          ? '<span style="color:#fb923c">▲</span>'
          : effCost === 'free'
          ? '<span style="color:#38bdf8">◇</span>'
          : '<span style="color:#4ade80">●</span>';

        return `
          <button class="mmo-skill-slot bg3-slot cost-${effCost} ${isSel ? 'selected' : ''}"
            data-skill-id="${ab.id}"
            data-mmo-skill="${ab.id}"
            ${hk ? `data-hotkey-key="${hk}"` : ''}
            ${!check.ok ? 'disabled' : ''}>
            ${Icons.getAbilityIcon(ab, iconSize)}
            ${hk ? `<span class="slot-hotkey">${hk}</span>` : ''}
            ${resBadge}
            <span class="slot-ap-gems">${gemHtml}</span>
            ${cd > 0 ? `<div class="slot-cd-overlay"><span class="slot-cd-num">${cd}</span></div>` : ''}
          </button>
        `;
      };

      const renderBg3ReactionSlot = r => {
        const isLockedRanged = !!r.disabledByRangedWeapon;
        const isManuallyOff = !!(active.disabledReactions && active.disabledReactions.includes(r.id));
        const rCd = active.cooldowns?.[r.id] || 0;
        const hasCharges = !r.chargesPerArena || (active.charges?.[r.id] ?? 0) > 0;
        const hasSlot = !r.usesSpellSlot || (active.spellSlots || 0) > 0;
        const hasQuiver = !r.quiverCost || (active.quiverArrows ?? 0) >= r.quiverCost;
        const readyNow = active.reactionAvailable && !isLockedRanged && !isManuallyOff && rCd <= 0 && hasCharges && hasSlot && hasQuiver;
        const resBadge = r.quiverCost
          ? `<span class="slot-resource-badge">🏹${active.quiverArrows ?? 0}</span>`
          : r.usesSpellSlot
          ? `<span class="slot-resource-badge">🔮${active.spellSlots}</span>`
          : r.chargesPerArena
          ? `<span class="slot-resource-badge">${active.charges?.[r.id] ?? 0}×</span>`
          : '';
        const stateTag = isLockedRanged
          ? '🔒'
          : isManuallyOff
          ? 'OFF'
          : 'AUTO';

        return `
          <button class="mmo-skill-slot bg3-slot cost-reaction ${readyNow ? 'react-ready' : 'react-dim'} ${isManuallyOff ? 'react-off' : ''}"
            type="button"
            data-reaction-id="${r.id}"
            data-mmo-skill="__react__:${r.id}"
            ${isLockedRanged ? 'disabled' : ''}>
            ${Icons.getAbilityIcon(r, iconSize)}
            <span class="slot-hotkey" style="color:${isLockedRanged ? '#f87171' : isManuallyOff ? '#94a3b8' : '#e9d5ff'}">${stateTag}</span>
            ${resBadge}
            <span class="slot-ap-gems"><span style="color:#c084fc">↺</span></span>
            ${rCd > 0 ? `<div class="slot-cd-overlay"><span class="slot-cd-num">${rCd}</span></div>` : ''}
          </button>
        `;
      };

      // ALT: ONLY hero abilities — basic attack + learned abilities
      // (accumulating, no slots). No Dash/Shove/Disengage/generic basic
      // attack: the engine no longer creates common actions, and the bar
      // must not show them either. Movement is its own slot.
      const mainActions = active.abilities.filter(a => {
        const eff = Combat.getEffectiveCostType ? Combat.getEffectiveCostType(active, a) : (a.costType || 'action');
        return eff !== 'bonus';
      });
      const bonusActions = active.abilities.filter(a => {
        const eff = Combat.getEffectiveCostType ? Combat.getEffectiveCostType(active, a) : (a.costType || 'action');
        return eff === 'bonus';
      });
      const unitReactions = active.reactions || [];

      const hasAct = active.actionsLeft > 0;
      const hasBon = active.bonusActionsLeft > 0;
      const hasReact = active.reactionAvailable;

      const actionSlotsHtml = mainActions.length
        ? mainActions.map(renderBg3Slot).join('')
        : `<span class="bg3-empty-group">—</span>`;
      const bonusSlotsHtml = bonusActions.length
        ? bonusActions.map(renderBg3Slot).join('')
        : `<span class="bg3-empty-group">—</span>`;
      const reactionSlotsHtml = unitReactions.length
        ? unitReactions.map(renderBg3ReactionSlot).join('')
        : `<span class="bg3-empty-group">—</span>`;

      skillsRow.innerHTML = `
        <div class="bg3-action-group group-common">
          <div class="bg3-group-header">👟 Move</div>
          <div class="bg3-group-slots">${moveSlotHtml}</div>
        </div>
        <div class="bg3-action-group group-action ${hasAct ? 'resource-ready' : 'resource-spent'}">
          <div class="bg3-group-header"><span class="pip-dot">●</span> Action</div>
          <div class="bg3-group-slots">${actionSlotsHtml}</div>
        </div>
        <div class="bg3-action-group group-bonus ${hasBon ? 'resource-ready' : 'resource-spent'}">
          <div class="bg3-group-header"><span class="pip-tri">▲</span> Bonus Action</div>
          <div class="bg3-group-slots">${bonusSlotsHtml}</div>
        </div>
        <div class="bg3-action-group group-reaction ${hasReact ? 'resource-ready' : 'resource-spent'}">
          <div class="bg3-group-header"><span class="pip-react">↺</span> Reactions</div>
          <div class="bg3-group-slots">${reactionSlotsHtml}</div>
        </div>
      `;
      return;
    }

    const moveSlotHtml = `
      <button class="mmo-skill-slot ${moveSelected ? 'selected' : ''}" data-skill-id="__move__" ${!canMove ? 'disabled' : ''}
        data-mmo-skill="__move__">
        ${Icons.getAbilityIcon({ id: '__move__' }, 54)}
        <span class="slot-hotkey">M</span>
        <span class="slot-ap-gems">◆</span>
      </button>
    `;

    const abilitySlots = active.abilities.map((ab, idx) => {
      const check = Combat.canUseAbility(active, ab, st);
      const cd = active.cooldowns[ab.id] || 0;
      const isPrepLocked = !!(active.prepLocks && active.prepLocks[ab.id] && cd > 0);
      const isSel = App.ui.selectedAbilityId === ab.id;
      const gemHtml = '◆'.repeat(ab.actionCost);

      return `
        <button class="mmo-skill-slot ${isSel ? 'selected' : ''}"
          data-skill-id="${ab.id}"
          data-mmo-skill="${ab.id}"
          ${!check.ok ? 'disabled' : ''}>
          ${Icons.getAbilityIcon(ab, 54)}
          <span class="slot-hotkey">${idx < 9 ? idx + 1 : ''}</span>
          ${ab.upgradeRank ? `<span class="slot-stars">★${ab.upgradeRank}</span>` : ''}
          <span class="slot-ap-gems">${gemHtml}</span>
          ${cd > 0 ? `
            <div class="slot-cd-overlay">
              <span class="slot-cd-num ${isPrepLocked ? 'prep' : ''}">${isPrepLocked ? `⏳${cd}` : cd}</span>
            </div>
          ` : ''}
        </button>
      `;
    }).join('');

    skillsRow.innerHTML = moveSlotHtml + abilitySlots;
  }

  function showMmoSkillTooltip(slotBtn) {
    const Combat = getEngine();
    const st = App.run?.arenaState;
    const active = getActiveUnit();
    if (!active) return;
    const skillId = slotBtn.dataset.mmoSkill;
    const tip = document.getElementById('equip-compare-tooltip');

    if (skillId && skillId.startsWith('__react__:')) {
      const rId = skillId.slice('__react__:'.length);
      const r = (active.reactions || []).find(x => x.id === rId);
      if (!r) return;
      const isOff = !!(active.disabledReactions && active.disabledReactions.includes(r.id));
      const statusHtml = r.disabledByRangedWeapon
        ? `<div style="margin-top:6px;font-size:0.74rem;color:#f87171;font-weight:700">🔒 Blocked: switch to a Melee Weapon to use Opportunity Attacks!</div>`
        : `<div style="margin-top:6px;font-size:0.74rem;color:${isOff ? '#94a3b8' : '#c084fc'};font-weight:700">${isOff ? '⏸️ Reaction disabled' : (active.reactionArmedIds || []).includes(r.id) ? '🟣 ARMED — fires once on the next trigger (click to disarm)' : active.reactionAvailable ? '🟣 Click to ARM this reaction for the next trigger. Enemy attacks also ask you with a Use/Save prompt.' : '⏳ Reaction (↺) already spent this round (recharges at round start)'}</div>`;

      tip.innerHTML = `
        <div style="display:flex;gap:10px;align-items:center;margin-bottom:6px;border-bottom:1px solid var(--border-subtle);padding-bottom:6px">
          ${Icons.getAbilityIcon(r, 42)}
          <div style="flex:1">
            <div style="font-weight:800;color:#e9d5ff;font-size:0.9rem">${r.name}</div>
            <div style="font-size:0.72rem;color:#c084fc">🟣 Reaction (↺ 1 per round)${r.chargesPerArena ? ` • ${active.charges?.[r.id] ?? 0}× left` : r.usesSpellSlot ? ` • Costs 1 Slot (🔮${active.spellSlots})` : ' • No charge limit'}</div>
          </div>
        </div>
        <div style="font-size:0.76rem;color:#e2e8f0">${r.description}</div>
        ${statusHtml}
      `;
    } else if (skillId === '__move__') {
      const spd = (isBG3() || isGW2()) ? active.movLeft : Combat.getEffectiveSpeed(active);
      tip.innerHTML = `
        <div style="display:flex;gap:10px;align-items:center;margin-bottom:6px">
          ${Icons.getAbilityIcon({ id: '__move__' }, 40)}
          <div>
            <div style="font-weight:800;color:var(--gold-bright);font-size:0.9rem">${isGW2() ? 'Free Movement GW2 [M]' : isBG3() ? 'Free Movement [M]' : 'Move [Shortcut: M]'}</div>
            <div style="font-size:0.74rem;color:var(--cyan)">${isGW2() ? `Remaining this turn: ${spd} hexes (Celerity adds +2 hex!)` : isBG3() ? `Remaining this turn: ${spd} hexes (free movement)` : `Cost: ◆ (1 Action) • Range: ${spd} hexes`}</div>
          </div>
        </div>
        <div style="font-size:0.77rem;color:#cbd5e1">
          ${isGW2()
            ? 'In GW2 mode you move freely before or after using your ◆◆ 2 Actions per turn!'
            : isBG3()
            ? 'Base free movement is 4–5 hexes depending on the hero. Movement is free — spend your actions on abilities instead.'
            : 'Moves the hero across the blue-highlighted hexes on the map.'}
        </div>
      `;
    } else {
      const ab = active.abilities.find(a => a.id === skillId);
      if (!ab) return;
      const spec = Combat.getAbilityRollSummarySpec(active, ab, null, st);
      const effMaxCd = Combat.getEffectiveCooldown(active, ab);
      const cd = active.cooldowns[ab.id] || 0;
      const isPrep = !!(active.prepLocks && active.prepLocks[ab.id] && cd > 0);
      const range = Combat.getAbilityRange(active, ab);
      const hpCost = Combat.getAbilityHpCost(active, ab);
      const check = Combat.canUseAbility(active, ab, st);

      let costDesc = '';
      if (isGW2()) {
        const slotNames = {
          profession: '⚡ Mecânica [F1]',
          weapon1: '⚔️ Weapon [1]',
          weapon2: '⚔️ Weapon [2]',
          heal: '💚 Heal [3]',
          utility: '🛠️ Utilidade [4/5]',
          elite: '👑 Ultimate [6]'
        };
        const comboInfo = ab.comboField
          ? ` • Cria ${Combat.ZONE_META?.[ab.comboField]?.icon || '✨'} Campo`
          : ab.comboFinisher === 'blast'
          ? ' • 💥 Finalizador Explosão'
          : ab.comboFinisher === 'leap'
          ? ' • 🦘 Finalizador Salto'
          : '';
        const bbInfo = ab.breakbarDamage ? ` • 💎 -${ab.breakbarDamage} Breakbar` : '';
        costDesc = `${slotNames[ab.slotType] || 'Skill'} • ${ab.actionCost === 0 ? '◇ Free Action' : `${'◆'.repeat(ab.actionCost)} (${ab.actionCost} Action)`}${comboInfo}${bbInfo}`;
      } else if (isBG3()) {
        const effCost = Combat.getEffectiveCostType ? Combat.getEffectiveCostType(active, ab) : (ab.costType || 'action');
        const concSuffix = ab.isConcentration ? ' • 🧠 Concentration' : ab.effect?.type === 'summon' ? ' • 🐺 Summon' : '';
        costDesc = effCost === 'bonus'
          ? `🟠 Bonus Action (▲)${concSuffix}`
          : effCost === 'free'
          ? `◇ Free Action${concSuffix}`
          : `🟢 Action / Main (●)${concSuffix}`;
      } else {
        costDesc = `${'◆'.repeat(ab.actionCost)} (${ab.actionCost} Action)`;
      }

      // ALT redesign: tooltips show the condition owner tag
      // (e.g. "Burning — Demolisher") for every condition the ability applies.
      const condOwnerIds = [];
      if (ab.onHitCondition) condOwnerIds.push(ab.onHitCondition.id);
      if (ab.applyCondition) condOwnerIds.push(ab.applyCondition.id);
      if (ab.secondaryOnHitCondition) condOwnerIds.push(ab.secondaryOnHitCondition.id);
      if (ab.secondaryApplyCondition) condOwnerIds.push(ab.secondaryApplyCondition.id);
      if (ab.overclockedApplyCondition) condOwnerIds.push(ab.overclockedApplyCondition.id);
      if (ab.overloadStacks) condOwnerIds.push('overloaded');
      const condOwnerLine = [...new Set(condOwnerIds)].map(id => {
        const m = Combat.CONDITION_META?.[id];
        return m ? `${m.icon} ${m.name}${m.owner ? ` — ${m.owner}` : ''}` : id;
      }).join(' • ');
      const skillBarTag = ab.isSkillBar ? ' • ⚙️ Mechanic Skill' : '';

      // ALT: fixed damage, always hits — no roll, no save, no crit line.
      let rollLine = 'Tactical Skill';
      if (isGW2()) {
        if (spec.isOffensive && spec.isHeal) {
          rollLine = `Base Damage: <strong>${spec.formula}</strong> • Heals Allies!`;
        } else if (spec.isOffensive) {
          rollLine = `Direct Damage: <strong>${spec.formula}</strong> (reduced by the target's Armor)`;
        } else if (spec.isHeal) {
          rollLine = `Direct Healing: <strong>${spec.formula}</strong>`;
        } else {
          rollLine = 'Boons, Combo Field or Tactical Mobility';
        }
      } else if (ab.id === 'skill_psychic_discharge') {
        // v3.5 Ascended: the damage IS the stored Aegis Charge (fixedDamage
        // is 0), so show the live charge instead of "Damage: 0".
        rollLine = `Always hits • Damage: <strong>${active._aegisCharge || 0}</strong> (stored Aegis Charge)`;
      } else if (spec.isOffensive) {
        rollLine = `Always hits • Damage: <strong>${spec.formula}</strong>`;
      } else if (spec.isHeal) {
        rollLine = `Restoration: <strong>${spec.formula} HP</strong>`;
      }

      tip.innerHTML = `
        <div style="display:flex;gap:10px;align-items:center;margin-bottom:6px;border-bottom:1px solid var(--border-subtle);padding-bottom:6px">
          ${Icons.getAbilityIcon(ab, 42)}
          <div style="flex:1">
            <div style="font-weight:800;color:var(--gold-bright);font-size:0.9rem">${ab.name}</div>
            <div style="font-size:0.72rem;color:var(--cyan)">
              ${costDesc} • Alcance ${range}${ab.aoeRadius ? ` • Área ${ab.aoeRadius}` : ''}
              ${effMaxCd > 0 ? ` • CD ${effMaxCd}t` : ''}
              ${hpCost > 0 ? ` • <span style="color:#fb7185">Cost ${hpCost} HP</span>` : ''}
            </div>
          </div>
        </div>
        <div style="font-size:0.78rem;color:#38bdf8;margin-bottom:4px">${rollLine}${skillBarTag}</div>
        <div style="font-size:0.76rem;color:#e2e8f0">${ab.description}</div>
        ${ab.id === 'skill_psychic_discharge' ? `<div style="margin-top:4px;font-size:0.76rem;color:#60a5fa;font-weight:700">🧠 Aegis Charge: ${active._aegisCharge || 0} / 12</div>` : ''}
        ${condOwnerLine ? `<div style="margin-top:4px;font-size:0.74rem;color:#fde047">Conditions: ${condOwnerLine}</div>` : ''}
        ${cd > 0 ? `<div style="margin-top:5px;font-size:0.74rem;color:${isPrep ? '#fde047' : '#f87171'};font-weight:700">
          ${isPrep ? `⏳ In initial Preparation (${cd} turn left)` : `⏳ On Cooldown (${cd} turn left)`}
        </div>` : !check.ok ? `<div style="margin-top:5px;font-size:0.74rem;color:#f87171;font-weight:700">⚠️ ${check.reason}</div>` : ''}
      `;
    }

    tip.style.display = 'block';
    const rect = slotBtn.getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();
    let left = rect.left + rect.width / 2 - tipRect.width / 2;
    left = Math.max(12, Math.min(window.innerWidth - tipRect.width - 12, left));
    const top = Math.max(12, rect.top - tipRect.height - 12);
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  }

  // ==================== EXECUTION WITH ANIMATION ====================
  async function onBoardClickHex(hex) {
    const Combat = getEngine();
    const st = App.run?.arenaState;
    if (!st || st.outcome || App.ui.aiBusy || App.ui.animBusy) return;
    const active = getActiveUnit();
    if (!active || active.team !== 'heroes' || active.knockedOut) return;

    const selectedAb = getSelectedAbility(active);
    if (selectedAb) {
      const res = Combat.executeAbility(st, active, selectedAb, hex);
      if (res.ok) {
        App.ui.selectedAbilityId = null;
        let anim = res.anim;
        // ALT choice UI: a paused ability finishes only after the player
        // answers the pending choice — drain first, play its anim.
        if (!anim || (Combat.getPendingChoices && Combat.getPendingChoices(st).length)) {
          const settled = await drainPendingChoices();
          if (!anim) anim = settled.anim;
        }
        await playAndSettlePlayerAction(anim);
      } else if (res.reason) {
        // v3.5 Impure: surface engine refusals the pre-check cannot see
        // (e.g. Blood Tithe's 1-HP floor — canUseAbility has no target
        // hex, so the button looks usable until the click is refused).
        st.logs.push(`⚠️ ${res.reason}`);
        refreshCombatUI();
      }
      return;
    }

    const clickedUnit = Combat.getUnitAt(st, hex.q, hex.r);
    if (clickedUnit && clickedUnit.team === 'enemies') {
      const basic = active.abilities.find(a => a.isBasicAttack);
      if (basic && Combat.canUseAbility(active, basic, st).ok) {
        const prev = Combat.getAbilityAreaPreview(st, active, basic, hex);
        if (prev.valid) {
          const res = Combat.executeAbility(st, active, basic, hex);
          if (res.ok) {
            let anim = res.anim;
            // ALT choice UI: a paused basic attack finishes only after
            // the player answers the pending choice — drain first.
            if (!anim || (Combat.getPendingChoices && Combat.getPendingChoices(st).length)) {
              const settled = await drainPendingChoices();
              if (!anim) anim = settled.anim;
            }
            await playAndSettlePlayerAction(anim);
          }
          return;
        }
      }
    }

    const moveRes = Combat.executeMove(st, active, hex);
    if (moveRes.ok) {
      await playAndSettlePlayerAction(moveRes.anim);
    }
  }

  async function playAndSettlePlayerAction(anim) {
    const Combat = getEngine();
    hideFloatingTooltip();
    App.ui.animBusy = true;
    refreshCombatUI();
    if (anim) {
      if (SFX) SFX.playForActionAnim(anim);
      await App.renderer.playActionSequence(anim);
    }
    App.ui.animBusy = false;

    const st = App.run?.arenaState;
    if (!st) return;

    // ALT choice UI: choices triggered by the action prompt after the
    // animation (e.g. a mechanic choice on a kill).
    await drainPendingChoices();

    if (st.outcome) {
      refreshCombatUI();
      setTimeout(() => handleArenaOutcome(), 450);
      return;
    }

    const active = getActiveUnit();
    const exhausted = (isBG3() || isGW2())
      ? !Combat.hasAnyActionOrMoveLeft(active)
      : (!active || active.knockedOut || active.actionsLeft <= 0);

    if (exhausted) {
      advanceTurn();
    } else {
      refreshCombatUI();
    }
  }

  async function advanceTurn() {
    const Combat = getEngine();
    hideFloatingTooltip();
    const st = App.run?.arenaState;
    if (!st || st.outcome) return;
    App.ui.selectedAbilityId = null;
    const startEvents = Combat.endUnitTurn(st);
    App.renderer.spawnFloatingEvents(startEvents);
    refreshCombatUI();

    if (st.outcome) {
      setTimeout(() => handleArenaOutcome(), 550);
      return;
    }
    // ALT choice UI: any pending choice (e.g. Master Brewer tonic) prompts
    // before the next unit acts.
    await drainPendingChoices();
    refreshCombatUI();
    checkIfEnemyTurnNeedsToRun();
  }

  function checkIfEnemyTurnNeedsToRun() {
    const st = App.run?.arenaState;
    if (!st || st.outcome) return;
    const active = getActiveUnit();
    if (!active) return;

    if (active.knockedOut) {
      advanceTurn();
      return;
    }

    if (active.team === 'enemies') {
      App.ui.aiBusy = true;
      refreshCombatUI();
      runEnemyStepLoop(active);
    } else {
      App.ui.aiBusy = false;
      refreshCombatUI();
    }
  }

  function runEnemyStepLoop(enemy, stepCount = 0) {
    const Combat = getEngine();
    setTimeout(async () => {
      try {
        const st = App.run?.arenaState;
        if (!st || st.outcome) {
          App.ui.aiBusy = false;
          refreshCombatUI();
          if (st?.outcome) handleArenaOutcome();
          return;
        }

        if (stepCount >= 12) {
          App.ui.aiBusy = false;
          advanceTurn();
          return;
        }

        const stepRes = Combat.performEnemySingleStep(st, enemy);
        // v3: the enemy is about to trigger a hero reaction — ask the player
        // ("Use <Reaction>? [Use] [Save]") instead of auto-firing, then retry.
        if (stepRes.needsReactionPrompt) {
          const prompt = stepRes.needsReactionPrompt;
          const useIt = await showReactionPrompt(prompt);
          if (Combat.resolveReactionPrompt) Combat.resolveReactionPrompt(st, prompt.unitUid, prompt.reactionId, useIt, prompt.key);
          refreshCombatUI();
          runEnemyStepLoop(enemy, stepCount);
          return;
        }
        // ALT choice UI: the step may have paused for a hero choice —
        // answer it, then play the animation the resolution produced. The
        // step itself is complete (the ability finished during the
        // resolve), so the loop continues with the enemy's next step
        // instead of retrying this one.
        let stepAnim = stepRes.anim;
        if (Combat.getPendingChoices && Combat.getPendingChoices(st).length) {
          const settled = await drainPendingChoices();
          if (!stepAnim) stepAnim = settled.anim;
          refreshCombatUI();
        }
        if (stepAnim && !stepAnim.hiddenInFog) {
          if (SFX) SFX.playForActionAnim(stepAnim);
          await App.renderer.playActionSequence(stepAnim);
        } else if (!stepAnim?.hiddenInFog) {
          App.renderer.spawnFloatingEvents(stepRes.vfxEvents);
        }
        refreshCombatUI();

        if (st.outcome) {
          App.ui.aiBusy = false;
          setTimeout(() => handleArenaOutcome(), 550);
          return;
        }

        if (stepRes.done || enemy.knockedOut) {
          App.ui.aiBusy = false;
          advanceTurn();
        } else {
          runEnemyStepLoop(enemy, stepCount + 1);
        }
      } catch (err) {
        console.error('Error during enemy turn (recovering turn):', err);
        App.ui.aiBusy = false;
        refreshCombatUI();
        advanceTurn();
      }
    }, 260);
  }

  // ==================== REWARDS AT EACH LEVEL (NO GOLD / NO SHOP) ====================
  // ==================== REWARDS AT EACH LEVEL (ALT 3-CHOICE LEVEL-UP) ====================
  // ALT level-up (replaces the v3 talent tree + ability loadout): after
  // every won arena each hero levels up and draws 3 RANDOM options from
  // its ability pool — a NEW ability or an UPGRADE (+1 tier, max +2) of a
  // learned ability. The player must pick exactly 1 option per hero
  // before advancing: no silent auto-pick, ever (Renato's standing rule:
  // a choice must be real). The pick is applied immediately via the
  // engine's applyLevelUpChoice, so the modal shows the real result.
  function handleArenaOutcome() {
    const Combat = getEngine();
    const st = App.run.arenaState;
    if (!st) return;

    if (st.outcome === 'victory') {
      // Stop the combat music BEFORE the victory stinger: otherwise the
      // battle loop keeps playing under the fanfare and on the reward
      // screen (same as the defeat path below).
      if (SFX) { SFX.stopMusic(); SFX.playVictoryFanfare(); }
      const wonArena = st.arenaLevel;
      const newUnlocks = [];

      if (wonArena > (App.meta.bestArenaBg3 || 0)) App.meta.bestArenaBg3 = wonArena;
      saveMeta();

      if (wonArena >= 10) {
        showEndOfRunModal(true, newUnlocks);
        return;
      }

      const nextLevel = wonArena + 1;
      App.run.heroes.forEach(h => { h.level = nextLevel; });
      // Draw the 3 random options per hero NOW (before the modal opens),
      // so the modal shows the same options even if re-rendered.
      const choicesByHero = App.run.heroes.map(h => Combat.drawLevelUpChoices(App.db, h));

      App.ui.rewardState = {
        wonArena,
        newUnlocks,
        choicesByHero,
        // choiceId picked per hero (null = not yet chosen). A hero with no
        // valid options at all is marked 'none' so it never blocks advance.
        chosenByHero: choicesByHero.map(opts => (opts.length ? null : 'none')),
      };

      renderRewardModal();
      document.getElementById('reward-modal').classList.add('active');
    } else {
      if (SFX) { SFX.stopMusic(); SFX.playDefeatStinger(); }
      showEndOfRunModal(false, []);
    }
  }

  // One level-up option card. NEW shows the ability's fixed damage/effects,
  // range and cost; UPGRADE shows the tier step and what improves (the
  // upgraded values are computed with the engine's applyAbilityTier).
  function renderLevelUpOptionHtml(hero, hIdx, option) {
    const Combat = getEngine();
    const ab = option.ability || {};
    const isUpgrade = option.kind === 'upgrade';
    const upgraded = isUpgrade ? Combat.applyAbilityTier(ab, option.tier || 1) : ab;
    const effLine = abilityEffectLine(upgraded);
    const costLine = abilityCostLine(ab);
    const rangeLine = ab.range ? `Range ${ab.range}${isUpgrade && upgraded.range !== ab.range ? ` → ${upgraded.range}` : ''}` : '';
    const tierLine = isUpgrade
      ? `Tier ${(option.tier || 1) - 1} → Tier ${option.tier || 1} • ${option.upgrade ? option.upgrade.effect : 'Improved'}`
      : 'NEW ability';
    let deltaText = '';
    if (isUpgrade && option.upgrade) {
      if (option.upgrade.field === 'fixedDamage') deltaText = ` (${ab.fixedDamage || 0} → ${upgraded.fixedDamage || 0})`;
      else if (option.upgrade.field === 'cooldown') deltaText = ` (CD ${ab.cooldown || 0} → ${upgraded.cooldown || 0})`;
      else if (option.upgrade.field === 'range') deltaText = ` (Range ${ab.range || 0} → ${upgraded.range || 0})`;
    }
    const picked = App.ui.rewardState?.chosenByHero?.[hIdx] === option.choiceId;
    const anyPicked = !!App.ui.rewardState?.chosenByHero?.[hIdx];
    return `
      <button class="levelup-option ${isUpgrade ? 'upgrade' : 'new'} ${picked ? 'picked' : ''}" ${anyPicked && !picked ? 'disabled' : ''}
        data-levelup-choice="${option.choiceId}" data-hero-idx="${hIdx}">
        <span class="levelup-option-tag">${isUpgrade ? '⬆️ UPGRADE' : '✨ NEW'}</span>
        <span class="levelup-option-name">${ab.name || option.name}</span>
        <span class="levelup-option-tier">${tierLine}</span>
        <span class="levelup-option-effect">${effLine}${deltaText}</span>
        <span class="levelup-option-meta">${rangeLine}${rangeLine && costLine ? ' • ' : ''}${costLine}</span>
        <span class="levelup-option-desc">${ab.description || option.description || ''}</span>
        ${picked ? '<span class="levelup-option-chosen">✅ Chosen</span>' : ''}
      </button>
    `;
  }

  function renderRewardModal() {
    const rw = App.ui.rewardState;
    if (!rw) return;
    const modalContent = document.getElementById('reward-modal-body');
    const newLvl = rw.wonArena + 1;
    const allChosen = rw.chosenByHero.every(c => c !== null);

    modalContent.innerHTML = `
      <div>
        <h2 style="color:var(--gold-bright);font-size:1.4rem">🏆 Arena ${rw.wonArena} Won! Party leveled up to Level ${newLvl}!</h2>
        <p style="color:var(--text-muted);font-size:0.84rem;margin-top:3px">
          Each hero chooses <strong>1 of 3 random options</strong> — a NEW ability from their pool or an UPGRADE (+1 tier, max +2) of an ability they already know. Abilities accumulate with no limit. You must pick for every hero before advancing.
        </p>
      </div>

      ${rw.newUnlocks.map(u => `<div class="unlock-banner">${u}</div>`).join('')}

      ${App.run.heroes.map((h, hIdx) => {
        const opts = rw.choicesByHero[hIdx] || [];
        const chosen = rw.chosenByHero[hIdx];
        const hero = getHeroDef(h.heroId);
        return `
          <div style="margin-bottom:14px">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
              <strong style="color:var(--gold-bright)">${hero ? hero.name : h.name} (Lv ${h.level})</strong>
              <span style="font-size:0.74rem;color:${chosen ? '#4ade80' : '#fbbf24'};font-weight:700">${chosen && chosen !== 'none' ? '✅ Choice made' : chosen === 'none' ? 'No new options — everything mastered' : '⏳ Pick 1 option'}</span>
            </div>
            ${opts.length ? `
              <div class="levelup-options">
                ${opts.map(o => renderLevelUpOptionHtml(h, hIdx, o)).join('')}
              </div>
            ` : `<div style="font-size:0.78rem;color:var(--text-muted)">No valid options left for this hero — every pool ability is learned at max tier.</div>`}
          </div>
        `;
      }).join('')}

      <div style="display:flex;justify-content:flex-end;gap:12px">
        <button class="btn btn-primary" id="btn-next-arena" ${allChosen ? '' : 'disabled'}>
          Advance to Arena ${rw.wonArena + 1} ${rw.wonArena + 1 === 5 ? '(MINI-BOSS 💀)' : rw.wonArena + 1 === 10 ? '(FINAL BOSS 👑)' : '⚔️'}
        </button>
      </div>
    `;
  }



  // ==================== v3 REACTION PROMPT ====================
  // Shows "Use <Reaction name>? [Use] [Save]" with the reaction's description
  // and remaining charges. Resolves true (Use) or false (Save); Save consumes
  // nothing — the reaction stays available for a later trigger this round.
  function showReactionPrompt(prompt) {
    return new Promise(resolve => {
      const modal = document.getElementById('reaction-modal');
      const body = document.getElementById('reaction-modal-body');
      if (!modal || !body) { resolve(false); return; }
      const st = App.run?.arenaState;
      const unit = st?.units?.find(u => u.uid === prompt.unitUid);
      const charges = unit ? (unit.reactionChargesThisRound ?? 1) : 1;
      const maxCharges = unit ? (unit.reactionMaxPerRound ?? 1) : 1;
      body.innerHTML = `
        <div>
          <h2 style="color:#c084fc;font-size:1.25rem">🟣 Reaction Triggered!</h2>
          <p style="color:var(--text-muted);font-size:0.84rem;margin-top:4px">
            ${prompt.attackerName ? `<strong>${prompt.attackerName}</strong> triggered a reaction on ` : ''}<strong>${prompt.unitName}</strong>
            ${prompt.trigger ? `<span style="color:#94a3b8">(${prompt.trigger.replace(/_/g, ' ')})</span>` : ''}
          </p>
        </div>
        <div style="background:rgba(15,23,42,0.72);border:1px solid rgba(192,132,252,0.5);border-radius:8px;padding:12px;margin:12px 0">
          <div style="font-weight:800;font-size:1rem;color:#e9d5ff">${prompt.reactionName}</div>
          <div style="font-size:0.82rem;color:#cbd5e1;margin-top:4px;line-height:1.4">${prompt.description || 'A reaction your hero can use right now.'}</div>
          <div style="font-size:0.76rem;color:#c084fc;margin-top:8px;font-weight:700">Reaction charges this round: ${charges}/${maxCharges} • 1 use per round + the reaction's own cooldown</div>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:12px">
          <button class="btn" id="btn-reaction-save" style="padding:10px 18px">💾 Save (keep it for later)</button>
          <button class="btn btn-primary" id="btn-reaction-use" style="padding:10px 18px">🟣 Use Reaction</button>
        </div>
      `;
      modal.classList.add('active');
      App.ui.reactionPromptResolve = resolve;
      const finish = (val) => {
        modal.classList.remove('active');
        App.ui.reactionPromptResolve = null;
        resolve(val);
      };
      document.getElementById('btn-reaction-use').addEventListener('click', () => { if (SFX) SFX.playUiClick(); finish(true); }, { once: true });
      document.getElementById('btn-reaction-save').addEventListener('click', () => { if (SFX) SFX.playUiClick(); finish(false); }, { once: true });
    });
  }

  // ALT player-choice prompts: choice mechanics (Sparkbearer Polarity,
  // Forged Overclock) never auto-pick — the engine records a pending
  // choice and the game asks the player with this modal, mirroring the
  // reaction prompt. Resolves to the selected option id.
  function showChoicePrompt(choice) {
    return new Promise(resolve => {
      const modal = document.getElementById('choice-modal');
      const body = document.getElementById('choice-modal-body');
      if (!modal || !body) { resolve(choice.options?.[0]?.id || null); return; }
      const opts = choice.options || [];
      body.innerHTML = `
        <div>
          <h2 style="color:#fbbf24;font-size:1.25rem">✨ ${choice.title || 'Choose!'}</h2>
          <p style="color:var(--text-muted);font-size:0.84rem;margin-top:4px">
            <strong>${choice.unitName || ''}</strong>
          </p>
        </div>
        <div style="background:rgba(15,23,42,0.72);border:1px solid rgba(251,191,36,0.5);border-radius:8px;padding:12px;margin:12px 0">
          <div style="font-size:0.82rem;color:#cbd5e1;line-height:1.4">${choice.description || 'Choose one.'}</div>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px">
          ${opts.map((o, i) => `
            <button class="btn ${i === 0 ? 'btn-primary' : ''}" data-choice-option="${o.id}" style="padding:10px 14px;text-align:left">
              <strong>${o.name}</strong>${o.description ? `<span style="display:block;font-size:0.78rem;opacity:0.85;font-weight:400;margin-top:2px">${o.description}</span>` : ''}
            </button>`).join('')}
        </div>
      `;
      modal.classList.add('active');
      const finish = (val) => {
        modal.classList.remove('active');
        resolve(val);
      };
      body.querySelectorAll('[data-choice-option]').forEach(btn => {
        btn.addEventListener('click', () => { if (SFX) SFX.playUiClick(); finish(btn.dataset.choiceOption); }, { once: true });
      });
    });
  }

  // Drains the engine's pending-choice queue, one modal at a time, and
  // returns the first animation a resolution produced. Call after every
  // engine interaction that can prompt (arena start, turn start, moves,
  // abilities, enemy steps). A choice that pauses again is drained by the
  // same loop, so chained prompts just work.
  async function drainPendingChoices() {
    const Combat = getEngine();
    const st = App.run?.arenaState;
    if (!st || !Combat.getPendingChoices || !Combat.resolveChoicePrompt) return { anim: null };
    let anim = null;
    let guard = 0;
    while (guard++ < 20) {
      const pending = Combat.getPendingChoices(st);
      if (!pending.length) break;
      const choice = pending[0];
      const selection = await showChoicePrompt(choice);
      const res = Combat.resolveChoicePrompt(st, choice.key, selection);
      if (res && res.anim && !anim) anim = res.anim;
      if (res && res.vfxEvents && res.vfxEvents.length) App.renderer.spawnFloatingEvents(res.vfxEvents);
      refreshCombatUI();
    }
    return { anim };
  }


  // ==================== TOOLTIPS FLUTUANTES ====================
  function showGenericTooltip(title, body, clientX, clientY) {
    const tip = document.getElementById('equip-compare-tooltip');
    tip.innerHTML = `
      <div style="font-weight:800;color:var(--gold-bright);font-size:0.84rem;margin-bottom:4px">${title}</div>
      <div style="font-size:0.76rem;color:#e2e8f0">${body}</div>
    `;
    tip.style.display = 'block';
    positionFloatingTooltip(clientX, clientY);
  }

  function positionFloatingTooltip(clientX, clientY) {
    const tip = document.getElementById('equip-compare-tooltip');
    if (tip.style.display !== 'block') return;
    tip.style.left = '0px';
    tip.style.top = '0px';
    const pad = 14;
    const rect = tip.getBoundingClientRect();
    let left = clientX + pad;
    let top = clientY - rect.height - 10;
    if (left + rect.width > window.innerWidth - 12) left = Math.max(12, window.innerWidth - rect.width - 12);
    if (top < 12) top = clientY + 18;
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  }

  function hideFloatingTooltip() {
    const tip = document.getElementById('equip-compare-tooltip');
    if (tip) tip.style.display = 'none';
  }

  function showEndOfRunModal(isVictory, newUnlocks) {
    hideFloatingTooltip();
    const modalContent = document.getElementById('reward-modal-body');
    const lvl = App.run.arenaLevel;

    modalContent.innerHTML = `
      <div style="text-align:center;padding:12px 0">
        <h2 style="font-size:1.8rem;color:${isVictory ? 'var(--gold-bright)' : 'var(--crimson)'}">
          ${isVictory ? '👑 SUPREME VICTORY ACROSS ALL 10 ARENAS!' : `💀 Fall in Arena ${lvl}/10`}
        </h2>
        <p style="color:#cbd5e1;margin-top:8px;font-size:0.95rem">
          ${isVictory
            ? 'Your company triumphed in all 10 Tactical Battles of the Ancient Earth and broke the Fallen Star!'
            : 'All companions fell in combat. Your progress remains saved!'}
        </p>
      </div>

      ${newUnlocks.map(u => `<div class="unlock-banner">${u}</div>`).join('')}

      <div style="display:flex;justify-content:center;gap:12px;margin-top:8px">
        <button class="btn" id="btn-end-main-menu">Main Menu</button>
        <button class="btn btn-primary" id="btn-return-party">Back to Party Building</button>
      </div>
    `;
    document.getElementById('reward-modal').classList.add('active');
  }

  // ==================== EVENTOS DOM E TECLADO ====================
  function bindDOMEvents() {
    const btnNormal = document.getElementById('btn-menu-normal');
    if (btnNormal) {
      btnNormal.addEventListener('click', () => {
        if (SFX) SFX.playUiClick();
        selectGameMode('normal');
      });
    }

    const btnArena = document.getElementById('btn-menu-arena');
    if (btnArena) {
      btnArena.addEventListener('click', e => {
        e.preventDefault();
      });
    }

    document.getElementById('btn-menu-quit').addEventListener('click', () => {
      if (SFX) SFX.playUiClick();
      try { window.close(); } catch (_) {}
      showScreen('quit-screen');
    });

    document.getElementById('btn-reopen-menu').addEventListener('click', () => {
      if (SFX) SFX.playUiClick();
      showScreen('main-menu-screen');
    });

    document.getElementById('btn-back-main-menu').addEventListener('click', () => {
      if (SFX) SFX.playUiClick();
      showScreen('main-menu-screen');
    });

    document.body.addEventListener('mouseover', e => {
      const mmoSlot = e.target.closest('[data-mmo-skill]');
      if (mmoSlot) {
        showMmoSkillTooltip(mmoSlot);
        return;
      }
      const tipEl = e.target.closest('[data-tip-title]');
      if (tipEl) {
        showGenericTooltip(tipEl.dataset.tipTitle, tipEl.dataset.tipBody, e.clientX, e.clientY);
      }
    });

    document.body.addEventListener('mousemove', e => {
      if (e.target.closest('[data-mmo-skill]')) return;
      const tipEl = e.target.closest('[data-tip-title]');
      if (tipEl) {
        positionFloatingTooltip(e.clientX, e.clientY);
      } else {
        hideFloatingTooltip();
      }
    });

    document.getElementById('btn-toggle-unit-style-party').addEventListener('click', toggleUnitStyle);
    document.getElementById('btn-toggle-unit-style-arena').addEventListener('click', toggleUnitStyle);
    document.getElementById('btn-toggle-sfx-party').addEventListener('click', toggleSfx);
    document.getElementById('btn-toggle-sfx-arena').addEventListener('click', toggleSfx);
    const musicBtnParty = document.getElementById('btn-toggle-music-party');
    if (musicBtnParty) musicBtnParty.addEventListener('click', toggleMusic);
    const musicBtnArena = document.getElementById('btn-toggle-music-arena');
    if (musicBtnArena) musicBtnArena.addEventListener('click', toggleMusic);
    for (const id of ['vol-music-party', 'vol-music-arena']) {
      const el = document.getElementById(id);
      if (el) el.addEventListener('input', onMusicVolumeInput);
    }
    for (const id of ['vol-sfx-party', 'vol-sfx-arena']) {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('input', onSfxVolumeInput);
        el.addEventListener('change', onSfxVolumeChange);
      }
    }

    // Attribute point-buy was removed in v2: modifiers are fixed per race + class.

    document.getElementById('party-grid').addEventListener('input', e => {
      const t = e.target;
      const idx = Number(t.dataset.idx);
      if (t.dataset.action === 'hero-name') {
        App.partyDraft[idx].name = t.value || `Hero ${idx + 1}`;
      }
    });

    // ALT hero picker: one <select> per slot, 6 Order heroes, no
    // duplicates (already-picked heroes are disabled options). Picking a
    // hero resets the slot to that hero's Lv1 state (basic + starter).
    document.getElementById('party-grid').addEventListener('change', e => {
      const t = e.target;
      const idx = Number(t.dataset.idx);
      const hero = App.partyDraft[idx];
      if (!hero) return;

      if (t.dataset.action === 'hero-pick') {
        const def = getHeroDef(t.value);
        if (!def) return;
        if (App.partyDraft.some((h, i) => i !== idx && h.heroId === def.id)) return;
        hero.heroId = def.id;
        hero.name = def.name;
        hero.level = 1;
        hero.learnedAbilities = [def.starterAbility].filter(Boolean);
        hero.abilityTiers = {};
        renderPartyScreen();
      }
    });

    document.getElementById('btn-start-run').addEventListener('click', () => {
      if (SFX) SFX.playUiClick();
      startNewRun();
    });

    const factionGrid = document.getElementById('faction-grid');
    if (factionGrid) {
      factionGrid.addEventListener('click', e => {
        const card = e.target.closest('[data-faction-id]');
        if (!card) return;
        if (SFX) SFX.playUiClick();
        chooseFaction(card.dataset.factionId);
      });
    }

    const btnBackToMenu = document.getElementById('btn-back-to-menu');
    if (btnBackToMenu) {
      btnBackToMenu.addEventListener('click', () => {
        if (SFX) SFX.playUiClick();
        showScreen('main-menu-screen');
      });
    }

    const btnBackFaction = document.getElementById('btn-back-to-faction');
    if (btnBackFaction) {
      btnBackFaction.addEventListener('click', () => {
        if (SFX) SFX.playUiClick();
        renderFactionScreen();
        showScreen('faction-screen');
      });
    }

    document.getElementById('btn-toggle-sandbox').addEventListener('click', () => {
      if (SFX) SFX.playUiClick();
      App.meta.unlockAllSandbox = !App.meta.unlockAllSandbox;
      renderPartyScreen();
    });

    document.getElementById('skills-row').addEventListener('click', async e => {
      const Combat = getEngine();
      if (App.ui.animBusy || App.ui.aiBusy) return;
      const btn = e.target.closest('.mmo-skill-slot');
      if (!btn || btn.disabled) return;
      if (SFX) SFX.playUiClick();

      // Click a BG3 Reaction (🟣 ↺): v3 — ARMS it for the next trigger (fires
      // once, then disarms). Reactions never fire automatically; enemy attacks
      // also ask via the Use/Save prompt modal. Click again to disarm.
      if (btn.dataset.reactionId && isBG3() && Combat.armReaction) {
        const active = getActiveUnit();
        if (active) {
          Combat.armReaction(active, btn.dataset.reactionId);
          if (SFX) SFX.playUiClick();
          refreshCombatUI();
          showMmoSkillTooltip(btn);
        }
        return;
      }

      const skillId = btn.dataset.skillId;

      if (skillId === '__move__') {
        App.ui.selectedAbilityId = null;
      } else {
        const active = getActiveUnit();
        const ab = active?.abilities.find(a => a.id === skillId);
        if (ab && ab.targetType === 'self' && (isBG3() || isGW2() || App.ui.selectedAbilityId === skillId)) {
          const res = Combat.executeAbility(App.run.arenaState, active, ab, { q: active.q, r: active.r });
          if (res.ok) {
            App.ui.selectedAbilityId = null;
            let anim = res.anim;
            // v3 choice UI: a paused self ability finishes after the prompt.
            if (!anim || (Combat.getPendingChoices && Combat.getPendingChoices(App.run.arenaState).length)) {
              const settled = await drainPendingChoices();
              if (!anim) anim = settled.anim;
            }
            await playAndSettlePlayerAction(anim);
            return;
          }
        }
        App.ui.selectedAbilityId = App.ui.selectedAbilityId === skillId ? null : skillId;
      }
      refreshCombatUI();
    });

    document.getElementById('btn-end-turn').addEventListener('click', () => {
      const active = getActiveUnit();
      if (active && active.team === 'heroes' && !App.ui.aiBusy && !App.ui.animBusy) {
        if (SFX) SFX.playUiClick();
        advanceTurn();
      }
    });

    document.getElementById('btn-retreat-run').addEventListener('click', () => {
      if (SFX) SFX.playUiClick();
      showScreen('party-screen');
      renderPartyScreen();
    });

    const rewardBody = document.getElementById('reward-modal-body');

    // ALT level-up modal: no selects, no tree — option cards are buttons.
    // A click applies the choice immediately (engine applyLevelUpChoice)
    // and re-renders; a hero that already picked ignores further clicks
    // (re-applying an upgrade would silently bump another tier).
    rewardBody.addEventListener('click', e => {
      const Combat = getEngine();
      const optBtn = e.target.closest('[data-levelup-choice]');
      if (optBtn && !optBtn.disabled) {
        const hIdx = Number(optBtn.dataset.heroIdx);
        const rw = App.ui.rewardState;
        const hero = App.run && App.run.heroes ? App.run.heroes[hIdx] : null;
        if (rw && hero && !rw.chosenByHero[hIdx]) {
          const res = Combat.applyLevelUpChoice(App.db, hero, optBtn.dataset.levelupChoice);
          if (res && res.ok) {
            rw.chosenByHero[hIdx] = optBtn.dataset.levelupChoice;
            if (SFX) SFX.playUiClick();
          }
        }
        renderRewardModal();
        return;
      }

      if (e.target.closest('#btn-next-arena')) {
        const rw = App.ui.rewardState;
        // Guard: never advance with an unanswered hero (the button is
        // disabled until all 3 picked, but a stray event must not slip
        // through either — no silent auto-pick, ever).
        if (!rw || !rw.chosenByHero.every(c => c !== null)) return;
        if (SFX) SFX.playUiClick();
        hideFloatingTooltip();
        enterArena(rw.wonArena + 1);
        return;
      }

      if (e.target.closest('#btn-return-party')) {
        if (SFX) SFX.playUiClick();
        showScreen('party-screen');
        renderPartyScreen();
        return;
      }

      if (e.target.closest('#btn-end-main-menu')) {
        if (SFX) SFX.playUiClick();
        showScreen('main-menu-screen');
      }
    });

    window.addEventListener('keydown', e => {
      const Combat = getEngine();
      if (!document.getElementById('arena-screen').classList.contains('active')) return;
      if (document.getElementById('reward-modal').classList.contains('active')) return;
      const active = getActiveUnit();
      if (!active || active.team !== 'heroes' || active.knockedOut || App.ui.aiBusy || App.ui.animBusy) return;

      if (e.key === 'Escape' || e.key.toLowerCase() === 'm') {
        App.ui.selectedAbilityId = null;
        refreshCombatUI();
      } else if (e.code === 'Space') {
        e.preventDefault();
        advanceTurn();
      } else if (isGW2() && (e.key.toLowerCase() === 'f' || (e.key >= '1' && e.key <= '6'))) {
        const hkKey = e.key.toLowerCase();
        const hkBtn = document.querySelector(`#skills-row .mmo-skill-slot[data-hotkey-key="${hkKey}"]`);
        if (hkBtn && !hkBtn.disabled) {
          hkBtn.click();
        }
      } else if (e.key >= '0' && e.key <= '9') {
        if (isBG3()) {
          const hkBtn = document.querySelector(`#skills-row .mmo-skill-slot[data-hotkey-key="${e.key}"]`);
          if (hkBtn && !hkBtn.disabled) {
            const skillId = hkBtn.dataset.skillId;
            App.ui.selectedAbilityId = App.ui.selectedAbilityId === skillId ? null : skillId;
            refreshCombatUI();
          }
        } else if (e.key >= '1' && e.key <= '9') {
          const idx = Number(e.key) - 1;
          const ab = active.abilities[idx];
          if (ab && Combat.canUseAbility(active, ab, App.run.arenaState).ok) {
            App.ui.selectedAbilityId = App.ui.selectedAbilityId === ab.id ? null : ab.id;
            refreshCombatUI();
          }
        }
      }
    });
  }

  async function init() {
    const dbBg3 = await loadSingleDb('./data/bg3', 'TacticsEmbeddedDataBG3');
    App.dbBg3 = dbBg3;

    loadMeta();
    createDefaultPartyDrafts();

    const menuCrest = document.getElementById('menu-crest');
    if (menuCrest) menuCrest.innerHTML = Icons.getClassIcon('warrior', 64);

    const canvas = document.getElementById('board-canvas');
    App.renderer = new BoardRenderer(canvas, {
      getState: () => App.run?.arenaState || null,
      getUIState: () => ({
        reachableMap: App.ui.reachableMap,
        selectedAbility: getSelectedAbility(getActiveUnit()),
        unitStyle: App.meta.unitStyle
      }),
      onHoverHex: h => {
        App.ui.hoverHex = h;
        if (App.run?.arenaState) {
          renderRightInspectorAndLog(App.run.arenaState, getActiveUnit());
        }
      },
      onClickHex: h => onBoardClickHex(h),
      onRightClick: () => {
        if (!App.ui.animBusy) {
          App.ui.selectedAbilityId = null;
          refreshCombatUI();
        }
      }
    });

    bindDOMEvents();
    if (SFX) {
      if (SFX.setMusicVolume) SFX.setMusicVolume(App.meta.musicVolume ?? 1);
      if (SFX.setSfxVolume) SFX.setSfxVolume(App.meta.sfxVolume ?? 1);
      if (SFX.startMenuMusic) SFX.startMenuMusic();
      if (SFX.setMusicEnabled) SFX.setMusicEnabled(App.meta.musicEnabled !== false);
      updateMusicButtons();
    }
    updateVolumeSliders();
    // v3: engine asks the UI for reaction decisions through this handler.
    if (BG3Combat.setReactionPromptHandler) {
      BG3Combat.setReactionPromptHandler((unit, reaction, ctx) => showReactionPrompt({
        unitUid: unit.uid, unitName: unit.name, reactionId: reaction.id,
        reactionName: reaction.name, description: reaction.description || '',
        trigger: reaction.trigger || '', attackerName: ctx?.attacker?.name || ''
      }));
    }
    showScreen('main-menu-screen');
  }

  window.addEventListener('DOMContentLoaded', init);
})(window);





