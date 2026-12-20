import { Capacitor } from '@capacitor/core';
import {
  MAX_UPGRADE_LEVEL,
  VEHICLES,
  VEHICLE_ORDER,
  WEAPONS,
  WEAPON_ORDER,
} from '../core/Constants';
import type { GameEngine, HudSnapshot } from '../core/GameEngine';
import type {
  GameState,
  QualityPreset,
  RunStats,
  ScreenName,
  VehicleId,
  VehicleStatKey,
  WeaponId,
  WeaponStatKey,
} from '../core/Types';
import { getTranslations } from './i18n';

export class UIManager {
  private root: HTMLElement;
  private screen: ScreenName = 'home';
  private gameState: GameState = 'MENU';
  private lastStats: RunStats | null = null;
  private toastTimer = 0;

  // Cached HUD element references for zero-allocation 20Hz updates
  private hudEls: Partial<{
    dist: HTMLElement;
    speed: HTMLElement;
    biome: HTMLElement;
    scrap: HTMLElement;
    combo: HTMLElement;
    armorFill: HTMLElement;
    armorVal: HTMLElement;
    repairBtn: HTMLElement;
    nitroFill: HTMLElement;
    balancePin: HTMLElement;
    ammo: HTMLElement;
    ammoSub: HTMLElement;
    weaponName: HTMLElement;
    warnL: HTMLElement;
    warnR: HTMLElement;
    warnF: HTMLElement;
    fps: HTMLElement;
    toast: HTMLElement;
    fxOverlay: HTMLElement;
    touchWrap: HTMLElement;
    tiltHint: HTMLElement;
    barTop: HTMLElement;
    barBottom: HTMLElement;
    launchBanner: HTMLElement;
  }> = {};

  constructor(private engine: GameEngine, container: HTMLElement) {
    this.root = container;
    this.engine.bindCallbacks(
      (snap) => this.updateHud(snap),
      (state) => this.onStateChange(state)
    );

    this.engine.bus.on('SCRAPE_KILL', (e) => {
      const t = getTranslations(this.engine.progression.getSettings().language);
      this.showToast(`${t.scrapeKill} x${e.count} · +${e.scrap}`, 'amber');
    });
    this.engine.bus.on('NEAR_MISS', (e) => {
      const t = getTranslations(this.engine.progression.getSettings().language);
      this.showToast(`${t.nearMiss} · ${e.combo}x`, 'bone');
    });
    this.bus.onSupply();
    this.engine.bus.on('BIOME_CHANGE', (e) => {
      const lang = this.engine.progression.getSettings().language;
      const name =
        lang === 'en'
          ? ['WASTELAND HIGHWAY', 'COASTAL STORM', 'QUARANTINE ZONE', 'BLOOD DAWN'][e.index]
          : ['AUTOPISTA DEL YERMO', 'TORMENTA COSTERA', 'ZONA DE CUARENTENA', 'AMANECER DE SANGRE'][e.index];
      this.showToast(`SECTOR 0${e.index + 1} · ${name}`, 'amber');
    });
    this.engine.bus.on('ZOMBIE_DODGED', () => {
      const lang = this.engine.progression.getSettings().language;
      this.showToast(lang === 'en' ? 'DODGED!' : 'EVASIÓN!', 'bone');
    });
    this.engine.bus.on('ROADKILL', (e) => {
      const lang = this.engine.progression.getSettings().language;
      this.showToast(`${lang === 'en' ? 'ROADKILL' : 'ATROPELLO'} · +${e.scrap}`, 'amber');
    });
    this.engine.bus.on('VEHICLE_REPAIRED', (e) => {
      const t = getTranslations(this.engine.progression.getSettings().language);
      this.showToast(
        e.amount > 0 ? `${t.repaired} · +${e.amount} HP` : t.repairKitSaved,
        'green'
      );
    });
    this.engine.bus.on('COMPANION_HARPOON', (e) => {
      const t = getTranslations(this.engine.progression.getSettings().language);
      this.showToast(e.killed ? t.mechanicKill : t.mechanicHarpoon, 'amber');
    });
    this.engine.bus.on('GAME_OVER', (e) => {
      this.lastStats = e.stats;
      this.render();
    });

    this.render();
  }

  private get bus() {
    return {
      onSupply: () => {
        this.engine.bus.on('SUPPLY_COLLECTED', (e) => {
          const t = getTranslations(this.engine.progression.getSettings().language);
          this.showToast(`${t.supply} · +${e.armorRestored} HP`, 'green');
        });
      },
    };
  }

  private onStateChange(state: GameState): void {
    this.gameState = state;
    if (state === 'MENU') {
      this.screen = 'home';
    }
    this.render();
  }

  private showToast(text: string, tone: 'amber' | 'green' | 'bone'): void {
    const el = this.hudEls.toast;
    if (!el) return;
    el.textContent = text;
    el.className = `hud-toast show tone-${tone}`;
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      el.classList.remove('show');
    }, 1500);
  }

  private click(subtle = false): void {
    this.engine.bus.emit('UI_CLICK', { subtle });
  }

  private render(): void {
    this.hudEls = {};
    if (this.gameState === 'PLAYING') {
      this.renderHud();
    } else if (this.gameState === 'PAUSED') {
      this.renderPause();
    } else if (this.gameState === 'GAME_OVER') {
      this.renderGameOver();
    } else {
      this.renderMenu();
    }
  }

  private renderMenu(): void {
    const save = this.engine.progression.getData();
    const t = getTranslations(save.settings.language);
    const activeVeh = VEHICLES[save.selectedVehicle];
    const activeWep = WEAPONS[save.selectedWeapon];

    if (this.screen === 'home') {
      this.root.innerHTML = `
        <div class="menu-shell">
          <header class="top-bar">
            <div class="brand-compact">
              <span class="brand-mark"></span>
              <span class="brand-tag">${t.tagline}</span>
            </div>
            <div class="top-stats">
              <div class="stat-chip">
                <span class="chip-label">${t.best}</span>
                <span class="chip-val mono">${save.bestDistance} m</span>
              </div>
              <div class="stat-chip accent">
                <span class="chip-label">${t.scrap}</span>
                <span class="chip-val mono">${save.scrap}</span>
              </div>
            </div>
          </header>

          <main class="hero-overlay">
            <div class="hero-left">
              <h1 class="hero-title">${t.title}</h1>
              <div class="hero-meta mono">
                <span>${activeVeh.name}</span>
                <span class="sep">/</span>
                <span>${activeWep.name}</span>
              </div>
              <div class="hero-actions">
                <button id="btn-play" class="btn-primary">${t.play}</button>
              </div>
              <p class="pc-hint">${t.hintPc}</p>
            </div>
          </main>

          <nav class="bottom-nav">
            <button id="nav-garage" class="nav-btn">${t.garage}</button>
            <button id="nav-arsenal" class="nav-btn">${t.arsenal}</button>
            <button id="nav-missions" class="nav-btn">${t.missions}${save.missions.some((m) => m.completed && !m.claimed) ? ' ●' : ''}</button>
            <button id="nav-settings" class="nav-btn">${t.settings}</button>
          </nav>
        </div>
      `;

      this.root.querySelector('#btn-play')?.addEventListener('click', () => {
        this.click();
        this.engine.startRun();
      });
      this.root.querySelector('#nav-garage')?.addEventListener('click', () => {
        this.click(true);
        this.screen = 'garage';
        this.render();
      });
      this.root.querySelector('#nav-arsenal')?.addEventListener('click', () => {
        this.click(true);
        this.screen = 'arsenal';
        this.render();
      });
      this.root.querySelector('#nav-missions')?.addEventListener('click', () => {
        this.click(true);
        this.screen = 'missions';
        this.render();
      });
      this.root.querySelector('#nav-settings')?.addEventListener('click', () => {
        this.click(true);
        this.screen = 'settings';
        this.render();
      });
      return;
    }

    if (this.screen === 'garage') {
      this.renderGarage();
    } else if (this.screen === 'arsenal') {
      this.renderArsenal();
    } else if (this.screen === 'missions') {
      this.renderMissions();
    } else if (this.screen === 'settings') {
      this.renderSettings();
    }
  }

  private renderGarage(): void {
    const save = this.engine.progression.getData();
    const t = getTranslations(save.settings.language);
    const lang = save.settings.language;

    const cards = VEHICLE_ORDER.map((id) => {
      const cfg = VEHICLES[id];
      const unlocked = save.unlockedVehicles.includes(id);
      const selected = save.selectedVehicle === id;
      const lvl = save.vehicleUpgrades[id];

      const statsRows: [VehicleStatKey, string][] = [
        ['armor', t.statArmor],
        ['engine', t.statEngine],
        ['handling', t.statHandling],
        ['nitro', t.statNitro],
      ];

      const upgHtml = unlocked
        ? statsRows
            .map(([key, label]) => {
              const cur = lvl[key];
              const price = this.engine.progression.getVehicleUpgradePrice(id, key);
              const bars = Array.from({ length: MAX_UPGRADE_LEVEL }, (_, i) =>
                `<span class="pip ${i < cur ? 'on' : ''}"></span>`
              ).join('');
              return `
                <div class="upg-row">
                  <span class="upg-label">${label}</span>
                  <div class="pip-row">${bars}</div>
                  ${
                    price === null
                      ? `<span class="upg-max mono">${t.maxed}</span>`
                      : `<button class="upg-btn mono ${save.scrap < price ? 'locked' : ''}" data-veh-upg="${id}:${key}">${price}</button>`
                  }
                </div>
              `;
            })
            .join('')
        : `<div class="base-preview">
            <div class="upg-row"><span class="upg-label">${t.statArmor}</span><div class="pip-row"><span class="bar-mini" style="width:${Math.min(100, Math.round((cfg.baseArmor / 380) * 100))}%"></span></div></div>
            <div class="upg-row"><span class="upg-label">${t.statEngine}</span><div class="pip-row"><span class="bar-mini" style="width:${Math.min(100, Math.round((cfg.baseMaxSpeed / 48) * 100))}%"></span></div></div>
            <div class="upg-row"><span class="upg-label">${t.statHandling}</span><div class="pip-row"><span class="bar-mini" style="width:${Math.min(100, Math.round((cfg.baseHandling / 1.4) * 100))}%"></span></div></div>
            <div class="upg-row"><span class="upg-label">${t.statNitro}</span><div class="pip-row"><span class="bar-mini" style="width:${Math.min(100, Math.round((cfg.baseNitroCap / 6.2) * 100))}%"></span></div></div>
          </div>`;

      return `
        <div class="item-card ${selected ? 'active' : ''}">
          <div class="item-head">
            <div>
              <h3>${cfg.name}</h3>
              <span class="item-sub">${lang === 'en' ? cfg.subtitleEn : cfg.subtitleEs}</span>
            </div>
            <span class="swatch" style="background:${cfg.bodyColor}; box-shadow: inset 0 -4px 0 ${cfg.accentColor};"></span>
          </div>
          <div class="upg-list">${upgHtml}</div>
          <button class="item-cta ${selected ? 'equipped' : unlocked ? '' : save.scrap < cfg.cost ? 'locked' : 'buy'}" data-veh-pick="${id}">
            ${selected ? t.selected : unlocked ? t.select : `${t.buy} · ${cfg.cost}`}
          </button>
        </div>
      `;
    }).join('');

    this.root.innerHTML = `
      <div class="panel-shell">
        <header class="panel-header">
          <button id="btn-back" class="btn-ghost">← ${t.back}</button>
          <h2>${t.garage}</h2>
          <div class="stat-chip accent">
            <span class="chip-label">${t.scrap}</span>
            <span class="chip-val mono">${save.scrap}</span>
          </div>
        </header>
        <div class="card-grid">${cards}</div>
      </div>
    `;

    this.root.querySelector('#btn-back')?.addEventListener('click', () => {
      this.click(true);
      this.screen = 'home';
      this.render();
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-veh-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.vehPick as VehicleId;
        const ok = this.engine.progression.buyVehicle(id);
        if (ok) {
          this.click();
          this.engine.refreshVehicleVisual();
          this.render();
        }
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-veh-upg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [id, stat] = (btn.dataset.vehUpg || '').split(':') as [VehicleId, VehicleStatKey];
        if (this.engine.progression.upgradeVehicle(id, stat)) {
          this.click();
          this.engine.refreshVehicleVisual();
          this.render();
        }
      });
    });
  }

  private renderArsenal(): void {
    const save = this.engine.progression.getData();
    const t = getTranslations(save.settings.language);
    const lang = save.settings.language;

    const cards = WEAPON_ORDER.map((id) => {
      const cfg = WEAPONS[id];
      const unlocked = save.unlockedWeapons.includes(id);
      const selected = save.selectedWeapon === id;
      const lvl = save.weaponUpgrades[id];

      const statsRows: [WeaponStatKey, string][] = [
        ['damage', t.statDamage],
        ['ammo', t.statAmmo],
        ['fireRate', t.statFireRate],
      ];

      const upgHtml = unlocked
        ? statsRows
            .map(([key, label]) => {
              const cur = lvl[key];
              const price = this.engine.progression.getWeaponUpgradePrice(id, key);
              const bars = Array.from({ length: MAX_UPGRADE_LEVEL }, (_, i) =>
                `<span class="pip ${i < cur ? 'on' : ''}"></span>`
              ).join('');
              return `
                <div class="upg-row">
                  <span class="upg-label">${label}</span>
                  <div class="pip-row">${bars}</div>
                  ${
                    price === null
                      ? `<span class="upg-max mono">${t.maxed}</span>`
                      : `<button class="upg-btn mono ${save.scrap < price ? 'locked' : ''}" data-wep-upg="${id}:${key}">${price}</button>`
                  }
                </div>
              `;
            })
            .join('')
        : `<p class="card-sub mono">DMG ${cfg.damage * cfg.pellets} · RPM ${Math.round(cfg.fireRate * 60)} · MAG ${cfg.magSize}</p>`;

      return `
        <div class="item-card ${selected ? 'active' : ''}">
          <div class="item-head">
            <div>
              <h3>${cfg.name}</h3>
              <span class="item-sub">${lang === 'en' ? cfg.subtitleEn : cfg.subtitleEs}</span>
            </div>
          </div>
          <div class="upg-list">${upgHtml}</div>
          <button class="item-cta ${selected ? 'equipped' : unlocked ? '' : save.scrap < cfg.cost ? 'locked' : 'buy'}" data-wep-pick="${id}">
            ${selected ? t.selected : unlocked ? t.select : `${t.buy} · ${cfg.cost}`}
          </button>
        </div>
      `;
    }).join('');

    this.root.innerHTML = `
      <div class="panel-shell">
        <header class="panel-header">
          <button id="btn-back" class="btn-ghost">← ${t.back}</button>
          <h2>${t.arsenal}</h2>
          <div class="stat-chip accent">
            <span class="chip-label">${t.scrap}</span>
            <span class="chip-val mono">${save.scrap}</span>
          </div>
        </header>
        <div class="card-grid">${cards}</div>
      </div>
    `;

    this.root.querySelector('#btn-back')?.addEventListener('click', () => {
      this.click(true);
      this.screen = 'home';
      this.render();
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-wep-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.wepPick as WeaponId;
        if (this.engine.progression.buyWeapon(id)) {
          this.click();
          this.engine.equipWeapon(id);
          this.render();
        }
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-wep-upg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [id, stat] = (btn.dataset.wepUpg || '').split(':') as [WeaponId, WeaponStatKey];
        if (this.engine.progression.upgradeWeapon(id, stat)) {
          this.click();
          this.render();
        }
      });
    });
  }

  private renderMissions(): void {
    const save = this.engine.progression.getData();
    const t = getTranslations(save.settings.language);
    const lang = save.settings.language;

    const list = save.missions
      .map((m) => {
        const pct = Math.min(100, Math.round((m.progress / m.def.target) * 100));
        return `
          <div class="mission-row ${m.completed ? 'done' : ''}">
            <div class="mission-info">
              <div class="mission-title">${lang === 'en' ? m.def.labelEn : m.def.labelEs}</div>
              <div class="mission-bar"><div class="mission-fill" style="width:${pct}%"></div></div>
              <span class="mission-meta mono">${m.progress} / ${m.def.target}</span>
            </div>
            <button class="mission-cta mono ${m.completed && !m.claimed ? 'ready' : ''}" data-claim="${m.def.id}" ${m.completed && !m.claimed ? '' : 'disabled'}>
              ${m.completed ? `${t.claim} +${m.def.reward}` : `+${m.def.reward}`}
            </button>
          </div>
        `;
      })
      .join('');

    this.root.innerHTML = `
      <div class="panel-shell">
        <header class="panel-header">
          <button id="btn-back" class="btn-ghost">← ${t.back}</button>
          <h2>${t.missions}</h2>
          <div class="stat-chip accent">
            <span class="chip-label">${t.scrap}</span>
            <span class="chip-val mono">${save.scrap}</span>
          </div>
        </header>
        <div class="mission-list">${list}</div>
      </div>
    `;

    this.root.querySelector('#btn-back')?.addEventListener('click', () => {
      this.click(true);
      this.screen = 'home';
      this.render();
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-claim]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.claim || '';
        if (this.engine.progression.claimMission(id) > 0) {
          this.click();
          this.render();
        }
      });
    });
  }

  private renderSettings(): void {
    const s = this.engine.progression.getSettings();
    const t = getTranslations(s.language);

    this.root.innerHTML = `
      <div class="panel-shell">
        <header class="panel-header">
          <button id="btn-back" class="btn-ghost">← ${t.back}</button>
          <h2>${t.settings}</h2>
          <div style="width:72px"></div>
        </header>
        <div class="settings-list">
          <div class="setting-row">
            <span>${t.controls}</span>
            <div class="seg-group">
              <button class="seg-btn ${s.controlMode === 'touch' ? 'active' : ''}" data-ctrl="touch">${t.controlTouch}</button>
              <button class="seg-btn ${s.controlMode === 'tilt' ? 'active' : ''}" data-ctrl="tilt">${t.controlTilt}</button>
            </div>
          </div>

          <div class="setting-row">
            <span>${t.sensitivity} (${s.tiltSensitivity.toFixed(2)})</span>
            <input id="rng-sens" type="range" min="0.5" max="2.0" step="0.05" value="${s.tiltSensitivity}" />
          </div>

          <div class="setting-row">
            <span>${t.controlTilt}</span>
            <button id="btn-cal" class="btn-ghost">${t.calibrateTilt}</button>
          </div>

          <div class="setting-row">
            <span>${t.quality}</span>
            <div class="seg-group">
              ${(['PERFORMANCE', 'HIGH', 'ULTRA'] as QualityPreset[])
                .map((q) => `<button class="seg-btn ${s.quality === q ? 'active' : ''}" data-q="${q}">${q}</button>`)
                .join('')}
            </div>
          </div>

          <div class="setting-row">
            <span>${t.audio} (${s.muted ? t.muted : `${Math.round(s.masterVolume * 100)}%`})</span>
            <div class="inline-ctrl">
              <input id="rng-vol" type="range" min="0" max="1" step="0.05" value="${s.masterVolume}" />
              <button id="btn-mute" class="seg-btn ${!s.muted ? 'active' : ''}">${s.muted ? 'OFF' : 'ON'}</button>
            </div>
          </div>

          <div class="setting-row">
            <span>${t.haptics}</span>
            <button id="btn-hap" class="seg-btn ${s.haptics ? 'active' : ''}">${s.haptics ? 'ON' : 'OFF'}</button>
          </div>

          <div class="setting-row">
            <span>${t.language}</span>
            <div class="seg-group">
              <button class="seg-btn ${s.language === 'es' ? 'active' : ''}" data-lang="es">ES</button>
              <button class="seg-btn ${s.language === 'en' ? 'active' : ''}" data-lang="en">EN</button>
            </div>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-back')?.addEventListener('click', () => {
      this.click(true);
      this.screen = 'home';
      this.render();
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-ctrl]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const mode = btn.dataset.ctrl as 'touch' | 'tilt';
        if (mode === 'tilt') {
          await this.engine.input.requestTiltPermission();
        }
        this.engine.progression.updateSettings({ controlMode: mode });
        this.engine.applySettings();
        this.click(true);
        this.render();
      });
    });

    this.root.querySelector('#rng-sens')?.addEventListener('input', (ev) => {
      const val = Number((ev.target as HTMLInputElement).value);
      this.engine.progression.updateSettings({ tiltSensitivity: val });
      this.engine.applySettings();
    });

    this.root.querySelector('#btn-cal')?.addEventListener('click', () => {
      const center = this.engine.input.calibrateTilt();
      this.engine.progression.updateSettings({ tiltCenterBeta: center });
      this.engine.applySettings();
      const btn = this.root.querySelector('#btn-cal');
      if (btn) btn.textContent = t.tiltCalibrated;
      this.click();
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-q]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const q = btn.dataset.q as QualityPreset;
        this.engine.progression.updateSettings({ quality: q });
        this.engine.applySettings();
        this.click(true);
        this.render();
      });
    });

    this.root.querySelector('#rng-vol')?.addEventListener('input', (ev) => {
      const val = Number((ev.target as HTMLInputElement).value);
      this.engine.progression.updateSettings({ masterVolume: val, muted: val === 0 });
      this.engine.applySettings();
    });

    this.root.querySelector('#btn-mute')?.addEventListener('click', () => {
      this.engine.progression.updateSettings({ muted: !s.muted });
      this.engine.applySettings();
      this.click(true);
      this.render();
    });

    this.root.querySelector('#btn-hap')?.addEventListener('click', () => {
      this.engine.progression.updateSettings({ haptics: !s.haptics });
      this.engine.applySettings();
      this.click(true);
      this.render();
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-lang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lang = btn.dataset.lang as 'es' | 'en';
        this.engine.progression.updateSettings({ language: lang });
        this.click(true);
        this.render();
      });
    });
  }

  private renderHud(): void {
    const s = this.engine.progression.getSettings();
    const t = getTranslations(s.language);
    const isTilt = s.controlMode === 'tilt';

    const showTouch =
      Capacitor.isNativePlatform() ||
      (typeof window !== 'undefined' &&
        (window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0));

    this.root.innerHTML = `
      <div class="hud-layer">
        <div class="hud-fx-overlay" id="hud-fx-overlay"></div>
        <div class="cinematic-bar top" id="cin-bar-top"></div>
        <div class="cinematic-bar bottom" id="cin-bar-bottom"></div>
        <div class="launch-banner" id="hud-launch-banner">${t.launchWarmup}</div>
        <div class="hud-top">
          <div class="hud-cluster">
            <div class="hud-metric">
              <span class="hud-val mono" id="hud-dist">0 m</span>
              <span class="hud-lbl" id="hud-biome">SECTOR 01</span>
            </div>
            <div class="hud-metric subtle">
              <span class="hud-val mono" id="hud-speed">0</span>
              <span class="hud-lbl">${t.speed}</span>
            </div>
          </div>

          <div class="balance-wrap">
            <span class="hud-lbl">${t.balance}</span>
            <div class="balance-track">
              <div class="balance-center"></div>
              <div class="balance-pin" id="hud-balance-pin"></div>
            </div>
          </div>

          <div class="hud-cluster right">
            <div class="hud-metric accent" id="hud-combo-wrap" style="opacity:0">
              <span class="hud-val mono" id="hud-combo">0x</span>
              <span class="hud-lbl">${t.combo}</span>
            </div>
            <div class="hud-metric">
              <span class="hud-val mono" id="hud-scrap">0</span>
              <span class="hud-lbl">${t.scrap}</span>
            </div>
            <button id="btn-pause" class="hud-pause" aria-label="Pause">❚❚</button>
          </div>
        </div>

        <div class="hud-toast" id="hud-toast"></div>

        <div class="cling-warn left" id="warn-l"></div>
        <div class="cling-warn right" id="warn-r"></div>
        <div class="cling-warn hood" id="warn-f"></div>

        <div class="hud-bottom">
          <div class="hud-bars">
            <div class="bar-row">
              <span class="bar-lbl">${t.armor}</span>
              <div class="bar-track"><div class="bar-fill armor" id="hud-armor-fill"></div></div>
              <span class="bar-num mono" id="hud-armor-val">100</span>
            </div>
            <div class="bar-row">
              <span class="bar-lbl">${t.nitro}</span>
              <div class="bar-track"><div class="bar-fill nitro" id="hud-nitro-fill"></div></div>
              <span class="bar-num mono" id="hud-fps">60</span>
            </div>
          </div>

          <button id="btn-repair" class="hud-repair" type="button">+ ${t.repair} (1)</button>

          <div class="ammo-box">
            <span class="ammo-wep" id="hud-wep-name">M9</span>
            <span class="ammo-val mono" id="hud-ammo">15 / 140</span>
            <span class="ammo-sub" id="hud-ammo-sub">${t.ammo}</span>
          </div>
        </div>

        <div class="touch-controls ${isTilt ? 'tilt-mode' : ''} ${showTouch ? 'touch-ui' : 'desktop-hide'}" id="touch-wrap">
          <div class="touch-left">
            ${
              isTilt
                ? `<div class="tilt-badge">${t.tiltBadge}</div>`
                : `<div class="steer-pad" id="steer-pad">
                    <button class="pad-btn" id="btn-steer-l" type="button">◀</button>
                    <button class="pad-btn" id="btn-steer-r" type="button">▶</button>
                  </div>`
            }
          </div>
          <div class="touch-right">
            <button class="act-btn hood" id="btn-fire-f">${t.fireF}</button>
            <div class="fire-pair">
              <button class="act-btn fire" id="btn-fire-l">${t.fireL}</button>
              <button class="act-btn fire" id="btn-fire-r">${t.fireR}</button>
            </div>
            <button class="act-btn nitro" id="btn-nitro">${t.boost}</button>
          </div>
        </div>
      </div>
    `;

    this.hudEls = {
      dist: this.root.querySelector<HTMLElement>('#hud-dist')!,
      speed: this.root.querySelector<HTMLElement>('#hud-speed')!,
      biome: this.root.querySelector<HTMLElement>('#hud-biome')!,
      scrap: this.root.querySelector<HTMLElement>('#hud-scrap')!,
      combo: this.root.querySelector<HTMLElement>('#hud-combo')!,
      armorFill: this.root.querySelector<HTMLElement>('#hud-armor-fill')!,
      armorVal: this.root.querySelector<HTMLElement>('#hud-armor-val')!,
      repairBtn: this.root.querySelector<HTMLElement>('#btn-repair')!,
      nitroFill: this.root.querySelector<HTMLElement>('#hud-nitro-fill')!,
      balancePin: this.root.querySelector<HTMLElement>('#hud-balance-pin')!,
      ammo: this.root.querySelector<HTMLElement>('#hud-ammo')!,
      ammoSub: this.root.querySelector<HTMLElement>('#hud-ammo-sub')!,
      weaponName: this.root.querySelector<HTMLElement>('#hud-wep-name')!,
      warnL: this.root.querySelector<HTMLElement>('#warn-l')!,
      warnR: this.root.querySelector<HTMLElement>('#warn-r')!,
      warnF: this.root.querySelector<HTMLElement>('#warn-f')!,
      fps: this.root.querySelector<HTMLElement>('#hud-fps')!,
      toast: this.root.querySelector<HTMLElement>('#hud-toast')!,
      fxOverlay: this.root.querySelector<HTMLElement>('#hud-fx-overlay')!,
      touchWrap: this.root.querySelector<HTMLElement>('#touch-wrap')!,
      barTop: this.root.querySelector<HTMLElement>('#cin-bar-top')!,
      barBottom: this.root.querySelector<HTMLElement>('#cin-bar-bottom')!,
      launchBanner: this.root.querySelector<HTMLElement>('#hud-launch-banner')!,
    };

    this.root.querySelector('#btn-repair')?.addEventListener('click', () => {
      this.engine.useFieldRepair();
    });

    this.root.querySelector('#btn-pause')?.addEventListener('click', () => {
      this.click(true);
      this.engine.pause();
    });

    // Unified thumb-slide + tap steering pad (zero dead gap, never drops input while sliding)
    const steerPad = this.root.querySelector<HTMLElement>('#steer-pad');
    const btnSteerL = this.root.querySelector<HTMLElement>('#btn-steer-l');
    const btnSteerR = this.root.querySelector<HTMLElement>('#btn-steer-r');
    if (steerPad) {
      let activeSteerPointerId: number | null = null;
      const applySteerFromClientX = (clientX: number) => {
        const rect = steerPad.getBoundingClientRect();
        const rel = Math.max(-1, Math.min(1, ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1));
        const val = Math.abs(rel) < 0.04 ? 0 : Math.sign(rel) * Math.min(1, Math.abs(rel) * 1.45 + 0.25);
        this.engine.input.setTouchSteer(val);
        btnSteerL?.classList.toggle('pressed', val < -0.1);
        btnSteerR?.classList.toggle('pressed', val > 0.1);
      };
      const releaseSteer = (pointerId: number) => {
        if (activeSteerPointerId !== pointerId) return;
        activeSteerPointerId = null;
        this.engine.input.setTouchSteer(0);
        btnSteerL?.classList.remove('pressed');
        btnSteerR?.classList.remove('pressed');
      };
      steerPad.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        activeSteerPointerId = e.pointerId;
        try { steerPad.setPointerCapture(e.pointerId); } catch { /* noop */ }
        applySteerFromClientX(e.clientX);
      });
      steerPad.addEventListener('pointermove', (e) => {
        if (activeSteerPointerId !== e.pointerId) return;
        e.preventDefault();
        applySteerFromClientX(e.clientX);
      });
      steerPad.addEventListener('pointerup', (e) => releaseSteer(e.pointerId));
      steerPad.addEventListener('pointercancel', (e) => releaseSteer(e.pointerId));
    }

    const bindHold = (sel: string, onDown: () => void, onUp: () => void) => {
      const el = this.root.querySelector<HTMLElement>(sel);
      if (!el) return;
      let activeId: number | null = null;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        activeId = e.pointerId;
        try { el.setPointerCapture(e.pointerId); } catch { /* noop */ }
        el.classList.add('pressed');
        onDown();
      });
      const release = (e: PointerEvent) => {
        if (activeId !== null && e.pointerId !== activeId) return;
        activeId = null;
        el.classList.remove('pressed');
        onUp();
      };
      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
    };

    bindHold('#btn-fire-l', () => this.engine.input.setTouchFire('left', true), () => this.engine.input.setTouchFire('left', false));
    bindHold('#btn-fire-r', () => this.engine.input.setTouchFire('right', true), () => this.engine.input.setTouchFire('right', false));
    bindHold('#btn-fire-f', () => this.engine.input.setTouchFire('forward', true), () => this.engine.input.setTouchFire('forward', false));
    bindHold('#btn-nitro', () => this.engine.input.setTouchNitro(true), () => this.engine.input.setTouchNitro(false));
  }

  private updateHud(snap: HudSnapshot): void {
    if (!this.hudEls.dist) return;
    const lang = this.engine.progression.getSettings().language;
    const t = getTranslations(lang);

    this.hudEls.dist.textContent = `${snap.distance} m`;
    this.hudEls.speed!.textContent = `${snap.speedKmh}`;
    this.hudEls.biome!.textContent = lang === 'en' ? snap.biomeNameEn : snap.biomeNameEs;
    this.hudEls.scrap!.textContent = `${snap.scrapEarned}`;

    const comboWrap = this.root.querySelector('#hud-combo-wrap') as HTMLElement | null;
    if (comboWrap) {
      comboWrap.style.opacity = snap.combo >= 2 ? '1' : '0';
      this.hudEls.combo!.textContent = `${snap.combo}x`;
    }

    const armorPct = Math.max(0, Math.min(100, (snap.armor / Math.max(1, snap.maxArmor)) * 100));
    this.hudEls.armorFill!.style.width = `${armorPct}%`;
    this.hudEls.armorFill!.classList.toggle('low', armorPct < 30);
    this.hudEls.armorVal!.textContent = `${snap.armor}`;

    const repairBtn = this.hudEls.repairBtn as HTMLButtonElement | undefined;
    if (repairBtn) {
      const canKit = snap.repairKits > 0;
      const canScrap = !canKit && snap.scrapEarned >= 40;
      const needsHeal = snap.armor < snap.maxArmor;
      const ready = (canKit || canScrap) && needsHeal && snap.repairCooldown <= 0;
      repairBtn.disabled = !ready;
      repairBtn.classList.toggle('disabled', !ready);
      repairBtn.classList.toggle('pulse', ready && armorPct < 55);
      if (snap.repairCooldown > 0) {
        repairBtn.textContent = `${t.repair} (${Math.ceil(snap.repairCooldown)}s)`;
      } else if (canKit) {
        repairBtn.textContent = `+ ${t.repair} (${snap.repairKits})`;
      } else {
        repairBtn.textContent = `+ ${t.repair} (40)`;
      }
    }

    const nitroPct = Math.max(0, Math.min(100, (snap.nitro / Math.max(0.1, snap.nitroCap)) * 100));
    this.hudEls.nitroFill!.style.width = `${nitroPct}%`;
    this.hudEls.fps!.textContent = `${snap.fps}`;

    if (this.hudEls.fxOverlay) {
      const dmg = Math.max(0, Math.min(1, snap.damageFlash));
      const rollWarn = Math.max(0, Math.abs(snap.stability) - 0.58) * 1.4;
      const shadows: string[] = [];
      if (dmg > 0.02) {
        shadows.push(`inset 0 0 90px rgba(239, 51, 64, ${(dmg * 0.65).toFixed(2)})`);
      }
      if (snap.nitroActive) {
        shadows.push('inset 0 0 70px rgba(255, 138, 42, 0.28)');
      }
      if (rollWarn > 0.05) {
        const xOff = snap.stability < 0 ? '48px' : '-48px';
        shadows.push(`inset ${xOff} 0 80px -24px rgba(245, 158, 11, ${Math.min(0.65, rollWarn * 0.6).toFixed(2)})`);
      }
      this.hudEls.fxOverlay.style.boxShadow = shadows.join(', ');
    }

    const balPct = Math.max(4, Math.min(96, 50 + snap.stability * 46));
    this.hudEls.balancePin!.style.left = `${balPct}%`;
    this.hudEls.balancePin!.classList.toggle('danger', Math.abs(snap.stability) > 0.65);

    this.hudEls.weaponName!.textContent = WEAPONS[snap.weaponId].name;
    this.hudEls.ammo!.textContent = snap.reloading
      ? `${Math.round(snap.reloadRatio * 100)}%`
      : `${snap.magAmmo} / ${snap.reserveAmmo}`;
    this.hudEls.ammoSub!.textContent = snap.reloading ? t.reloading : t.ammo;

    this.hudEls.warnL!.textContent = snap.leftClingers > 0 ? `◀ ${snap.leftClingers}` : '';
    this.hudEls.warnL!.classList.toggle('on', snap.leftClingers > 0);
    this.hudEls.warnR!.textContent = snap.rightClingers > 0 ? `${snap.rightClingers} ▶` : '';
    this.hudEls.warnR!.classList.toggle('on', snap.rightClingers > 0);
    this.hudEls.warnF!.textContent = snap.hoodClingers > 0 ? `▲ ${snap.hoodClingers}` : '';
    this.hudEls.warnF!.classList.toggle('on', snap.hoodClingers > 0);

    const inIntro = snap.introRatio > 0;
    this.hudEls.barTop?.classList.toggle('active', inIntro && snap.introRatio > 0.12);
    this.hudEls.barBottom?.classList.toggle('active', inIntro && snap.introRatio > 0.12);
    if (this.hudEls.launchBanner) {
      this.hudEls.launchBanner.classList.toggle('show', inIntro);
      this.hudEls.launchBanner.textContent =
        snap.introRatio > 0.3 ? t.launchWarmup : t.launchReady;
    }
    this.hudEls.touchWrap?.classList.toggle('intro-dim', inIntro && snap.introRatio > 0.2);
  }

  private renderPause(): void {
    const t = getTranslations(this.engine.progression.getSettings().language);
    this.root.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <h2>${t.paused}</h2>
          <div class="modal-actions">
            <button id="btn-resume" class="btn-primary">${t.resume}</button>
            <button id="btn-restart" class="btn-ghost">${t.restart}</button>
            <button id="btn-menu" class="btn-ghost">${t.menu}</button>
          </div>
        </div>
      </div>
    `;
    this.root.querySelector('#btn-resume')?.addEventListener('click', () => {
      this.click();
      this.engine.resume();
    });
    this.root.querySelector('#btn-restart')?.addEventListener('click', () => {
      this.click();
      this.engine.startRun();
    });
    this.root.querySelector('#btn-menu')?.addEventListener('click', () => {
      this.click(true);
      this.engine.returnToMenu();
    });
  }

  private renderGameOver(): void {
    const t = getTranslations(this.engine.progression.getSettings().language);
    const st = this.lastStats;
    const reasonText =
      st?.reason === 'rollover'
        ? t.gameOverRollover
        : st?.reason === 'wrecked'
          ? t.gameOverWrecked
          : t.gameOverCrash;

    this.root.innerHTML = `
      <div class="modal-backdrop gameover">
        <div class="modal-card wide">
          <div class="go-reason">${reasonText}</div>
          <div class="go-hero mono">${st?.distance ?? 0} m</div>
          ${st?.newBestDistance ? `<div class="go-record">${t.newRecord}</div>` : ''}

          <div class="go-grid">
            <div><span>${t.kills}</span><strong class="mono">${st?.kills ?? 0}</strong></div>
            <div><span>${t.scrapes}</span><strong class="mono">${st?.scrapeKills ?? 0}</strong></div>
            <div><span>${t.maxCombo}</span><strong class="mono">${st?.maxCombo ?? 0}x</strong></div>
            <div class="accent"><span>${t.earned}</span><strong class="mono">+${st?.scrapEarned ?? 0}</strong></div>
          </div>

          <div class="modal-actions row">
            <button id="btn-retry" class="btn-primary">${t.restart}</button>
            <button id="btn-menu" class="btn-ghost">${t.menu}</button>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-retry')?.addEventListener('click', () => {
      this.click();
      this.engine.startRun();
    });
    this.root.querySelector('#btn-menu')?.addEventListener('click', () => {
      this.click(true);
      this.engine.returnToMenu();
    });
  }
}
