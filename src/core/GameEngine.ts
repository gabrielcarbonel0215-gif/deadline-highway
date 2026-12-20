import * as THREE from 'three';
import { SoundEngine } from '../audio/SoundEngine';
import {
  BIOMES,
  COMBO_DURATION,
  FIXED_DT,
  MAX_ZOMBIES_HOOD,
  MAX_ZOMBIES_PER_SIDE,
  VEHICLES,
  WEAPON_ORDER,
  ZOMBIES,
} from './Constants';
import { EventBus } from './EventBus';
import type {
  BiomeConfig,
  ClingSide,
  FireSector,
  GameOverReason,
  GameState,
  PlayerState,
  VehicleId,
  WeaponId,
  ZombieArchetype,
  ZombieData,
} from './Types';
import { ParticleSystem } from '../entities/ParticleSystem';
import { buildVehicle, type VehicleRig } from '../entities/VehicleBuilder';
import { animateZombieRig, buildZombieRig, prewarmZombieCache, type ZombieRig } from '../entities/ZombieBuilder';
import { getCachedZombieGLB, loadVehicleGLB, preloadOptionalGLBAssets } from '../graphics/AssetLoader';
import { EnvironmentLighting } from '../graphics/EnvironmentLighting';
import { PostFX } from '../graphics/PostFX';
import { createProceduralTextures, type ProceduralTextureLibrary } from '../graphics/ProceduralTextures';
import { AIDirector } from '../systems/AIDirector';
import {
  createCompanionState,
  notifyCompanionDamage,
  notifyCompanionManualRepair,
  stepCompanionSystem,
} from '../systems/CompanionSystem';
import { InputManager } from '../systems/InputManager';
import { NativeBridge } from '../systems/NativeBridge';
import {
  deriveVehicleStats,
  evaluateObstacleCollisions,
  stepPlayerPhysics,
  type DerivedVehicleStats,
} from '../systems/PhysicsSystem';
import { ProgressionSystem } from '../systems/ProgressionSystem';
import { WeaponSystem } from '../systems/WeaponSystem';
import {
  createLogicalZombieSpawn,
  getLocalClingAnchor,
  stepZombieLogic,
} from '../systems/ZombieLogic';
import { HighwayManager } from '../world/HighwayManager';
import { ObstacleManager } from '../world/ObstacleManager';

interface ZombieEntry {
  data: ZombieData;
  rig: ZombieRig;
}

export interface HudSnapshot {
  state: GameState;
  distance: number;
  speedKmh: number;
  score: number;
  scrapEarned: number;
  kills: number;
  combo: number;
  armor: number;
  maxArmor: number;
  repairKits: number;
  repairCooldown: number;
  nitro: number;
  nitroCap: number;
  nitroActive: boolean;
  stability: number;
  damageFlash: number;
  magAmmo: number;
  magSize: number;
  reserveAmmo: number;
  reloading: boolean;
  reloadRatio: number;
  weaponId: WeaponId;
  biomeIndex: number;
  biomeNameEs: string;
  biomeNameEn: string;
  leftClingers: number;
  rightClingers: number;
  hoodClingers: number;
  introRatio: number;
  fps: number;
}

const INTRO_DURATION = 2.0;

export class GameEngine {
  readonly bus = new EventBus();
  readonly progression = new ProgressionSystem();
  readonly audio = new SoundEngine();
  readonly native = new NativeBridge();
  readonly input: InputManager;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureLibrary;
  private env: EnvironmentLighting;
  private postFX: PostFX;
  private highway: HighwayManager;
  private obstacles: ObstacleManager;
  private particles: ParticleSystem;
  private vehicleRig: VehicleRig;
  private currentVehicleId: VehicleId;

  private director = new AIDirector();
  private weapons = new WeaponSystem();
  private companionState = createCompanionState();
  private zombies: ZombieEntry[] = [];
  private nextZombieId = 1;

  private state: GameState = 'MENU';
  private player: PlayerState;
  private derivedStats: DerivedVehicleStats;
  private activeWeaponId: WeaponId;
  private debugBiomeOverride: number | null = null;
  private currentBiomeIdx = 0;
  private currentBiome: BiomeConfig = BIOMES[0];

  private zombieSpawnTimer = 1.6;
  private obstacleSpawnTimer = 1.4;
  private introTimer = 0;
  private bootFrames = 0;
  private bootStartMs = performance.now();
  private bootReady = false;
  private onBootReadyCb?: () => void;
  private muzzleTimerLeft = 0;
  private muzzleTimerRight = 0;
  private muzzleTimerTop = 0;
  private shakeIntensity = 0;
  private time = 0;
  private runStartTime = 0;
  private slowMoTimer = 0;
  private accumulator = 0;
  private lastFrameTime = 0;
  private rafId = 0;
  private fps = 60;
  private fpsFrames = 0;
  private fpsAccum = 0;
  private lowFpsWindows = 0;
  private garageOrbitAngle = 2.45;
  private wasNitroActive = false;
  private lastBrake = false;
  private lastSteer = 0;
  private tmpVec = new THREE.Vector3();
  private camPosTarget = new THREE.Vector3();
  private camLookTarget = new THREE.Vector3();
  private camX = 0;
  private camVx = 0;
  private camLookX = 0;
  private camY = 3.55;
  private camZ = 8.4;
  private onHudUpdate?: (snap: HudSnapshot) => void;
  private onStateChange?: (state: GameState) => void;
  private hudEmitAccum = 0;

  onBootReady(cb: () => void): void {
    this.onBootReadyCb = cb;
    if (this.bootReady) cb();
  }

  constructor(private container: HTMLElement) {
    const settings = this.progression.getSettings();

    const isMobile =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;
    this.renderer = new THREE.WebGLRenderer({
      antialias: !isMobile,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = settings.quality !== 'PERFORMANCE';
    this.renderer.shadowMap.type = isMobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      60,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.2,
      360
    );
    this.camera.position.set(4.5, 2.5, 6.2);

    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.env = new EnvironmentLighting(this.scene, this.renderer, settings.quality);
    this.postFX = new PostFX(this.renderer, this.scene, this.camera, settings.quality);
    this.highway = new HighwayManager(this.scene, this.textures);
    this.obstacles = new ObstacleManager(this.scene, this.textures);
    this.particles = new ParticleSystem(this.scene, this.textures);

    this.currentVehicleId = this.progression.getData().selectedVehicle;
    this.activeWeaponId = this.progression.getData().selectedWeapon;
    this.derivedStats = this.computeCurrentVehicleStats();
    this.vehicleRig = buildVehicle(this.currentVehicleId, this.textures);
    this.scene.add(this.vehicleRig.root);
    this.attachVehicleGLB(this.currentVehicleId);
    void preloadOptionalGLBAssets(this.currentVehicleId);

    // Prewarm sculpted zombie caches & compile ALL obstacle/zombie shaders upfront (zero boot/spawn lag!)
    prewarmZombieCache(this.textures);
    const warmupGroup = this.obstacles.createWarmupGroup();
    const warmupZombie = buildZombieRig('runner', this.textures);
    warmupGroup.add(warmupZombie.root);
    warmupGroup.position.set(0, 0, 25);
    this.scene.add(warmupGroup);
    this.renderer.compile(this.scene, this.camera);
    this.scene.remove(warmupGroup);
    warmupZombie.dispose();
    warmupGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.parent !== warmupZombie.root) {
        if (obj.material instanceof THREE.MeshBasicMaterial) {
          // Only beacon bulbs/glows use cloned per-instance basic materials except sharedFireMat/sharedPoliceBlueMat
          const mat = obj.material;
          if (mat.color.getHex() === 0xcc8822 || mat.color.getHex() === 0x22c55e || mat.color.getHex() === 0x34d399 || mat.color.getHex() === 0xcc2233) {
            mat.dispose();
          }
        }
      }
    });

    this.player = this.createFreshPlayerState();

    this.input = new InputManager({
      onPause: () => {
        if (this.state === 'PLAYING') this.pause();
        else if (this.state === 'PAUSED') this.resume();
      },
      onWeaponHotkey: (slot) => {
        const id = WEAPON_ORDER[slot];
        if (id && this.progression.getData().unlockedWeapons.includes(id)) {
          this.equipWeapon(id);
        }
      },
      onRepair: () => {
        this.useFieldRepair();
      },
    });
    this.input.applySettings(settings);
    this.audio.setVolume(settings.masterVolume, settings.sfxVolume, settings.muted);
    this.native.setHapticsEnabled(settings.haptics);
    void this.native.init();

    // Optional URL biome selector for QA/visual inspection (e.g. ?debugBiome=storm)
    if (typeof window !== 'undefined') {
      const dbg = new URLSearchParams(window.location.search).get('debugBiome');
      if (dbg) {
        const idx = BIOMES.findIndex((b) => b.id === dbg);
        if (idx >= 0) {
          this.debugBiomeOverride = idx;
          this.currentBiomeIdx = idx;
          this.currentBiome = BIOMES[idx];
          this.vehicleRig.setHeadlightsEnabled(idx >= 1, idx === 2 ? 1.2 : 0.95);
        }
      }
    }

    // Wire EventBus to Audio + Haptics + FX
    this.bus.on('SCRAPE_KILL', (e) => {
      this.audio.playScrapeKill();
      void this.native.haptic('heavy');
      this.particles.emitSparks(e.x, 1.0, e.z, 26, e.side === 'left' ? -1 : 1, 0xffaa22);
      this.particles.emitBloodBurst(e.x, 1.1, e.z, 14);
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.42);
    });
    this.bus.on('NEAR_MISS', () => {
      this.audio.playNearMiss();
      void this.native.haptic('light');
    });
    this.bus.on('ZOMBIE_CLING', (e) => {
      this.audio.playZombieCling(e.side);
      void this.native.haptic('medium');
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.16);
    });
    this.bus.on('EXPLOSION', (e) => {
      this.audio.playExplosion();
      void this.native.haptic('heavy');
      this.particles.emitExplosion(e.x, 0.6, e.z, e.kind === 'volatile' ? 0x84cc16 : 0xff6a1a);
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.68);
    });
    this.bus.on('SUPPLY_COLLECTED', () => {
      this.audio.playSupply();
      void this.native.haptic('medium');
    });
    this.bus.on('VEHICLE_REPAIRED', () => {
      this.audio.playRepair();
      void this.native.haptic('medium');
      this.particles.emitRepairBurst(this.player.x, 0.95, 0);
    });
    this.bus.on('DAMAGE_TAKEN', (e) => {
      if (e.source === 'crash') {
        this.audio.playCrash();
        void this.native.haptic('heavy');
        this.particles.emitSparks(e.x, 0.9, e.z, 22, 0, 0xff8833);
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.58);
      }
    });
    this.bus.on('LIGHTNING_STRIKE', () => {
      this.audio.playThunder();
    });
    this.bus.on('UI_CLICK', (e) => {
      this.audio.unlock();
      this.audio.playClick(e.subtle);
    });

    window.addEventListener('resize', this.handleResize);
    this.lastFrameTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  bindCallbacks(
    onHudUpdate: (snap: HudSnapshot) => void,
    onStateChange: (state: GameState) => void
  ): void {
    this.onHudUpdate = onHudUpdate;
    this.onStateChange = onStateChange;
  }

  private computeCurrentVehicleStats(): DerivedVehicleStats {
    const save = this.progression.getData();
    const id = save.selectedVehicle;
    return deriveVehicleStats(VEHICLES[id], save.vehicleUpgrades[id]);
  }

  private createFreshPlayerState(): PlayerState {
    const wStats = this.progression.getDerivedWeaponStats(this.activeWeaponId);
    const totalBonus = Math.round(wStats.totalAmmo * (1 + this.derivedStats.ammoBonus));
    return {
      x: 0,
      vx: 0,
      speed: Math.round(this.derivedStats.maxSpeed * 0.94),
      targetSpeed: this.derivedStats.maxSpeed,
      roll: 0,
      rollVel: 0,
      pitch: 0,
      pitchVel: 0,
      heading: 0,
      rearSlip: 0,
      yaw: 0,
      yawVel: 0,
      driftAngle: 0,
      suspY: 0,
      suspVel: 0,
      steerAngle: 0,
      stability: 0,
      rolloverTimer: 0,
      armor: this.derivedStats.maxArmor,
      maxArmor: this.derivedStats.maxArmor,
      repairKits: 1,
      repairCooldown: 0,
      nitro: this.derivedStats.nitroCap,
      nitroCap: this.derivedStats.nitroCap,
      nitroActive: false,
      ammo: totalBonus,
      magAmmo: wStats.magSize,
      magSize: wStats.magSize,
      reloading: false,
      reloadTimer: 0,
      fireCooldown: 0,
      invulnTimer: 0,
      hitstopTimer: 0,
      damageFlash: 0,
      combo: 0,
      comboTimer: 0,
      distance: 0,
      score: 0,
      scrapEarned: 0,
      kills: 0,
      scrapeKills: 0,
      nearMisses: 0,
      suppliesCollected: 0,
      maxCombo: 0,
      maxSpeedKmh: 0,
      leftWeight: 0,
      rightWeight: 0,
      hoodWeight: 0,
      clingingCount: 0,
    };
  }

  /**
   * Active field repair: consumes 1 repairKit charge (or 40 run scrap as emergency repair).
   */
  useFieldRepair(): boolean {
    if (this.state !== 'PLAYING') return false;
    if (this.player.repairCooldown > 0) return false;
    if (this.player.armor >= this.player.maxArmor) return false;

    if (this.player.repairKits > 0) {
      this.player.repairKits -= 1;
    } else if (this.player.scrapEarned >= 40) {
      this.player.scrapEarned -= 40;
    } else {
      return false;
    }

    const amount = Math.round(this.player.maxArmor * 0.38);
    this.player.armor = Math.min(this.player.maxArmor, this.player.armor + amount);
    this.player.repairCooldown = 4.0;
    notifyCompanionManualRepair(this.companionState);
    this.bus.emit('VEHICLE_REPAIRED', {
      amount,
      source: 'field_kit',
      armor: Math.round(this.player.armor),
      maxArmor: this.player.maxArmor,
    });
    this.emitHudSnapshot();
    return true;
  }

  private attachVehicleGLB(id: VehicleId): void {
    const targetRig = this.vehicleRig;
    void loadVehicleGLB(id, this.derivedStats.length).then((asset) => {
      if (!asset || this.vehicleRig !== targetRig || this.currentVehicleId !== id) return;
      const clone = asset.scene.clone(true);
      clone.name = 'external_vehicle_glb';
      // Ground model cleanly beneath chassisPivot roll-center so tires sit flush on asphalt
      clone.position.y -= targetRig.rollCenterY;

      // Hide ALL procedural chassis/wheel/axle/strut meshes so nothing pokes out of the GLB car
      for (const child of targetRig.root.children) {
        if (child === targetRig.chassisPivot || child === targetRig.headlightMain || child === targetRig.headlightTarget) {
          continue;
        }
        child.visible = false;
      }
      for (const child of targetRig.chassisPivot.children) {
        if (child === targetRig.bodyGroup) continue;
        child.visible = false;
      }
      for (const child of targetRig.bodyGroup.children) {
        if (child === targetRig.companion.root) continue;
        child.visible = false;
      }
      for (const wh of targetRig.wheels) {
        wh.visible = false;
      }
      targetRig.chassisPivot.add(clone);
    });
  }

  refreshVehicleVisual(): void {
    const nextId = this.progression.getData().selectedVehicle;
    this.derivedStats = this.computeCurrentVehicleStats();
    if (nextId !== this.currentVehicleId) {
      this.scene.remove(this.vehicleRig.root);
      this.vehicleRig.dispose();
      this.currentVehicleId = nextId;
      this.vehicleRig = buildVehicle(nextId, this.textures);
      this.scene.add(this.vehicleRig.root);
      this.attachVehicleGLB(nextId);
    }
  }

  equipWeapon(id: WeaponId): void {
    if (!this.progression.getData().unlockedWeapons.includes(id)) return;
    this.progression.selectWeapon(id);
    this.activeWeaponId = id;
    if (this.state === 'PLAYING') {
      const wStats = this.progression.getDerivedWeaponStats(id);
      this.player.magSize = wStats.magSize;
      this.player.magAmmo = Math.min(this.player.magAmmo, wStats.magSize) || Math.min(wStats.magSize, this.player.ammo);
      this.player.reloading = false;
      this.bus.emit('UI_CLICK', { subtle: true });
    }
  }

  applySettings(): void {
    const s = this.progression.getSettings();
    this.input.applySettings(s);
    this.audio.setVolume(s.masterVolume, s.sfxVolume, s.muted);
    this.native.setHapticsEnabled(s.haptics);
    this.env.setQuality(s.quality);
    this.postFX.setQuality(s.quality);
    this.renderer.shadowMap.enabled = s.quality !== 'PERFORMANCE';
  }

  startRun(): void {
    this.audio.unlock();
    this.refreshVehicleVisual();
    this.activeWeaponId = this.progression.getData().selectedWeapon;
    this.clearZombies();
    this.obstacles.clear();
    this.particles.clearTracks();
    this.director.reset();
    this.input.resetTransientInputs();
    this.companionState = createCompanionState();
    this.lastSteer = 0;

    this.player = this.createFreshPlayerState();
    this.introTimer = INTRO_DURATION;
    this.player.speed = Math.round(this.derivedStats.maxSpeed * 0.48);
    const startIdx = this.debugBiomeOverride ?? 0;
    this.currentBiomeIdx = startIdx;
    this.currentBiome = BIOMES[startIdx];
    this.zombieSpawnTimer = 2.3;
    this.obstacleSpawnTimer = 2.1;
    this.shakeIntensity = 0;
    this.slowMoTimer = 0;
    this.runStartTime = this.time;
    this.lastFrameTime = performance.now();
    this.wasNitroActive = false;
    this.lastBrake = false;
    this.camX = 0;
    this.camVx = 0;
    this.camLookX = 0;
    this.camY = 3.55;
    this.camZ = 8.4;

    this.vehicleRig.root.position.set(0, 0, 0);
    this.vehicleRig.root.rotation.set(0, 0, 0);
    this.vehicleRig.chassisPivot.position.set(0, this.vehicleRig.rollCenterY, 0);
    this.vehicleRig.chassisPivot.rotation.set(0, 0, 0);
    this.vehicleRig.setHeadlightsEnabled(startIdx >= 1, startIdx === 2 ? 1.2 : 0.95);
    this.vehicleRig.setArmorVisual(1, false);
    this.vehicleRig.setSuspensionVisual(0, 0, 0);

    // Opening traffic row placed ahead so the 2.0s launch cinematic corridor is dramatic & clean
    this.obstacles.spawnRow(this.director.generateObstacleRow(120, 'BUILDUP', 1.0), -175);

    this.setState('PLAYING');
    this.emitHudSnapshot();
  }

  pause(): void {
    if (this.state !== 'PLAYING') return;
    this.setState('PAUSED');
  }

  resume(): void {
    if (this.state !== 'PAUSED') return;
    this.lastFrameTime = performance.now();
    this.setState('PLAYING');
  }

  returnToMenu(): void {
    this.clearZombies();
    this.obstacles.clear();
    this.particles.clearTracks();
    this.introTimer = 0;
    const startIdx = this.debugBiomeOverride ?? 0;
    this.currentBiomeIdx = startIdx;
    this.currentBiome = BIOMES[startIdx];
    this.player = this.createFreshPlayerState();
    this.input.resetTransientInputs();
    this.companionState = createCompanionState();
    this.lastSteer = 0;
    this.camX = 0;
    this.camVx = 0;
    this.camLookX = 0;
    this.camY = 3.55;
    this.camZ = 8.4;
    this.vehicleRig.root.position.set(0, 0, 0);
    this.vehicleRig.root.rotation.set(0, 0, 0);
    this.vehicleRig.chassisPivot.position.set(0, this.vehicleRig.rollCenterY, 0);
    this.vehicleRig.chassisPivot.rotation.set(0, 0, 0);
    this.vehicleRig.setHeadlightsEnabled(startIdx >= 1, startIdx === 2 ? 1.2 : 0.95);
    this.vehicleRig.setArmorVisual(1, false);
    this.vehicleRig.setSuspensionVisual(0, 0, 0);
    this.setState('MENU');
  }

  private setState(next: GameState): void {
    this.state = next;
    this.onStateChange?.(next);
  }

  private triggerGameOver(reason: GameOverReason): void {
    if (this.state === 'GAME_OVER') return;
    this.slowMoTimer = 0.85;
    this.shakeIntensity = 0.9;
    this.audio.playCrash();
    void this.native.haptic('heavy');
    this.particles.emitExplosion(this.player.x, 1.0, 0, 0xff5514);

    const finalized = this.progression.recordRunEnd({
      distance: Math.round(this.player.distance),
      score: Math.round(this.player.score),
      scrapEarned: this.player.scrapEarned,
      kills: this.player.kills,
      scrapeKills: this.player.scrapeKills,
      nearMisses: this.player.nearMisses,
      suppliesCollected: this.player.suppliesCollected,
      maxCombo: this.player.maxCombo,
      maxSpeedKmh: Math.round(this.player.maxSpeedKmh),
      biomeReached: this.currentBiome.id,
      reason,
      durationSec: Math.round(this.time - this.runStartTime),
    });

    for (const m of finalized.completedMissions) {
      this.bus.emit('MISSION_COMPLETED', { mission: m });
    }
    this.setState('GAME_OVER');
    this.bus.emit('GAME_OVER', { stats: finalized });
  }

  private findFreeSlot(side: ClingSide): number | null {
    const cap = side === 'hood' ? MAX_ZOMBIES_HOOD : MAX_ZOMBIES_PER_SIDE;
    const used = new Set<number>();
    for (const e of this.zombies) {
      if (e.data.active && e.data.state === 'CLINGING' && e.data.side === side) {
        used.add(e.data.slot);
      }
    }
    for (let s = 0; s < cap; s++) {
      if (!used.has(s)) return s;
    }
    return null;
  }

  private spawnZombie(archetype: ZombieArchetype): void {
    // Cap total active zombies for tight mobile FPS
    if (this.zombies.length >= 14) return;

    const data = createLogicalZombieSpawn({
      id: this.nextZombieId++,
      archetype,
      playerX: this.player.x,
      obstacles: this.obstacles.getActiveData(),
    });
    const rig = buildZombieRig(archetype, this.textures);
    const glbZombie =
      getCachedZombieGLB(archetype) ??
      (archetype === 'brute' || archetype === 'riot'
        ? getCachedZombieGLB('brute') ?? getCachedZombieGLB('runner')
        : getCachedZombieGLB('runner') ?? getCachedZombieGLB('brute'));
    if (glbZombie) {
      rig.pelvis.visible = false;
      const clone = glbZombie.scene.clone(true);
      clone.name = 'external_zombie_glb';
      rig.root.add(clone);
    }
    rig.root.position.set(data.x, data.y, data.z);
    this.scene.add(rig.root);
    this.zombies.push({ data, rig });
  }

  private detachZombieToScene(entry: ZombieEntry): void {
    if (entry.rig.root.parent === this.vehicleRig.bodyGroup) {
      const wp = new THREE.Vector3();
      entry.rig.root.getWorldPosition(wp);
      this.vehicleRig.bodyGroup.remove(entry.rig.root);
      this.scene.add(entry.rig.root);
      entry.data.x = wp.x;
      entry.data.y = wp.y;
      entry.data.z = wp.z;
      entry.rig.root.position.copy(wp);
    }
  }

  private clearZombies(): void {
    for (const z of this.zombies) {
      if (z.rig.root.parent) z.rig.root.parent.remove(z.rig.root);
      z.rig.dispose();
    }
    this.zombies = [];
  }

  private launchZombieRagdoll(z: ZombieData, dirX: number, speedZ: number): void {
    const entry = this.zombies.find((e) => e.data.id === z.id);
    if (entry) this.detachZombieToScene(entry);
    z.state = 'RAGDOLL_LAUNCHED';
    z.vx = dirX * (7.5 + Math.random() * 5.0);
    z.vy = 5.0 + Math.random() * 4.5;
    z.vz = speedZ;
  }

  private awardKill(z: ZombieData, method: 'gun' | 'scrape' | 'explosion' | 'emp'): void {
    const cfg = ZOMBIES[z.archetype];
    this.player.kills += 1;
    this.player.combo += 1;
    this.player.comboTimer = COMBO_DURATION;
    if (this.player.combo > this.player.maxCombo) this.player.maxCombo = this.player.combo;
    const mult = method === 'scrape' ? 2 : 1;
    const scrap = cfg.scrapReward * mult;
    this.player.scrapEarned += scrap;
    this.player.score += cfg.scoreReward * mult * (1 + this.player.combo * 0.12);
    if (method === 'scrape') {
      this.player.scrapeKills += 1;
      this.player.nitro = Math.min(this.player.nitroCap, this.player.nitro + this.player.nitroCap * 0.18);
    }

    const dirX = z.side === 'left' ? -1 : z.side === 'right' ? 1 : (Math.random() < 0.5 ? -1 : 1);
    this.launchZombieRagdoll(z, dirX, method === 'scrape' ? 24 : 14);
    this.particles.emitBloodBurst(z.x, z.y + 1.0, z.z, 10);

    this.bus.emit('ZOMBIE_KILLED', {
      archetype: z.archetype,
      side: z.side,
      method,
      x: z.x,
      y: z.y,
      z: z.z,
      scrap,
    });

    // Volatile zombies explode on death and blast nearby clingers off!
    if (cfg.explodes) {
      this.triggerChainExplosion(z.x, z.z, 4.8, 'volatile');
    }
  }

  private triggerChainExplosion(x: number, z: number, radius: number, kind: 'barrel' | 'volatile' | 'car'): void {
    this.bus.emit('EXPLOSION', { x, z, radius, kind });
    for (const entry of this.zombies) {
      const zd = entry.data;
      if (!zd.active || zd.state === 'RAGDOLL_LAUNCHED' || zd.state === 'DEAD') continue;
      if (Math.hypot(zd.x - x, zd.z - z) <= radius) {
        zd.hp = 0;
        this.player.kills += 1;
        this.player.scrapEarned += ZOMBIES[zd.archetype].scrapReward;
        this.player.score += 120;
        this.launchZombieRagdoll(zd, zd.x >= x ? 1 : -1, 18);
      }
    }
  }

  private stepSimulation(dt: number): void {
    // Hit-stop freeze frame for visceral scrape impact
    if (this.player.hitstopTimer > 0) {
      this.player.hitstopTimer -= dt;
      return;
    }

    const input = this.input.sample();
    const inIntro = this.introTimer > 0;
    if (inIntro) {
      this.introTimer = Math.max(0, this.introTimer - dt);
    }
    const lockControls = inIntro && this.introTimer > 0.35;
    const effSteer = lockControls ? 0 : input.steer;
    const effBrake = lockControls ? false : input.brake;
    const effNitro = lockControls ? false : input.nitro;
    if (inIntro) {
      this.player.invulnTimer = Math.max(this.player.invulnTimer, 0.2);
    }
    this.lastBrake = effBrake;
    this.lastSteer = effSteer;
    const dir = this.director.update(dt, this.player.distance, this.player.armor / Math.max(1, this.player.maxArmor));

    const effectiveBiomeIdx = this.debugBiomeOverride ?? dir.biomeIndex;
    const effectiveBiome = BIOMES[effectiveBiomeIdx];
    if (effectiveBiomeIdx !== this.currentBiomeIdx) {
      this.currentBiomeIdx = effectiveBiomeIdx;
      this.currentBiome = effectiveBiome;
      this.vehicleRig.setHeadlightsEnabled(effectiveBiomeIdx >= 1, effectiveBiomeIdx === 2 ? 1.2 : 0.95);
      this.bus.emit('BIOME_CHANGE', { biome: effectiveBiome.id, index: effectiveBiomeIdx });
    }

    // Step player vehicle physics
    const rolloverFatal = stepPlayerPhysics(
      this.player,
      this.zombies.map((e) => e.data),
      {
        steer: effSteer,
        nitro: effNitro,
        brake: effBrake,
        biomeSpeedMult: effectiveBiome.speedMultiplier,
        roadWetness: effectiveBiome.roadWetness,
        stats: this.derivedStats,
      },
      dt
    );

    if (this.player.nitroActive !== this.wasNitroActive) {
      this.wasNitroActive = this.player.nitroActive;
      this.bus.emit('NITRO_TOGGLE', { active: this.player.nitroActive });
    }

    if (rolloverFatal) {
      this.triggerGameOver('rollover');
      return;
    }

    // Weapon cooldown, reload & firing
    const wStats = this.progression.getDerivedWeaponStats(this.activeWeaponId);
    if (this.player.fireCooldown > 0) {
      this.player.fireCooldown = Math.max(0, this.player.fireCooldown - dt);
    }
    if (this.weapons.updateReload(this.player, wStats, dt)) {
      this.bus.emit('WEAPON_RELOAD', { weaponId: this.activeWeaponId, done: true });
    }

    let sector: FireSector | null = null;
    if (input.fireLeft) sector = 'left';
    else if (input.fireRight) sector = 'right';
    else if (input.fireForward) sector = 'forward';

    if (sector) {
      const outcome = this.weapons.fireSector(
        sector,
        this.player,
        wStats,
        this.zombies.map((e) => e.data),
        this.obstacles.getActiveData()
      );
      if (outcome.fired) {
        this.audio.playShot(this.activeWeaponId);
        void this.native.haptic('light');
        this.particles.emitTracer(outcome.origin, outcome.target, wStats.tracerColor);
        if (sector === 'left') this.muzzleTimerLeft = 0.08;
        else if (sector === 'right') this.muzzleTimerRight = 0.08;
        else this.muzzleTimerTop = 0.08;
        this.shakeIntensity = Math.max(this.shakeIntensity, this.activeWeaponId === 'shotgun' || this.activeWeaponId === 'magnum' ? 0.14 : 0.05);

        if (outcome.hitBarrel) {
          this.triggerChainExplosion(outcome.hitBarrel.x, outcome.hitBarrel.z, 7.2, 'barrel');
        }
        if (outcome.hitZombie && !outcome.killedZombies.some((k) => k.zombie.id === outcome.hitZombie!.id)) {
          this.particles.emitBloodBurst(outcome.target[0], outcome.target[1], outcome.target[2], 6);
        }
        for (const k of outcome.killedZombies) {
          this.awardKill(k.zombie, k.method);
        }
        this.bus.emit('WEAPON_FIRED', {
          weaponId: this.activeWeaponId,
          sector,
          origin: outcome.origin,
          target: outcome.target,
          hit: Boolean(outcome.hitZombie || outcome.hitBarrel),
          emp: outcome.empTriggered,
        });
      }
    }

    // Spawning
    this.zombieSpawnTimer -= dt;
    if (this.zombieSpawnTimer <= 0) {
      this.zombieSpawnTimer = dir.zombieInterval;
      for (let i = 0; i < dir.zombieBatchSize; i++) {
        this.spawnZombie(this.director.pickZombieArchetype(this.player.distance, dir.phase));
      }
    }

    this.obstacleSpawnTimer -= dt;
    if (this.obstacleSpawnTimer <= 0) {
      this.obstacleSpawnTimer = dir.obstacleInterval;
      const row = this.director.generateObstacleRow(
        this.player.distance,
        dir.phase,
        this.player.armor / Math.max(1, this.player.maxArmor)
      );
      this.obstacles.spawnRow(row);
    }

    // Update road & obstacles
    this.highway.update(dt, this.player.speed, effectiveBiome.roadWetness, effectiveBiome.streetLightIntensity, this.time);
    this.obstacles.update(dt, this.player.speed, this.time, (fx, fy, fz) => {
      this.particles.emitSmoke(fx, fy, fz, 1, true);
    });

    // Update zombies using logical parabolic jump physics & vehicle-local clinging
    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const entry = this.zombies[i];
      const z = entry.data;

      if (z.state === 'CLINGING') {
        if (z.hitFlash > 0) z.hitFlash = Math.max(0, z.hitFlash - dt * 5);
        if (z.stunTimer > 0) z.stunTimer = Math.max(0, z.stunTimer - dt);
        const local = getLocalClingAnchor(z.side, z.slot, this.derivedStats.width, this.derivedStats.length);
        entry.rig.root.position.set(local.x, local.y, local.z);
        // Keep world data approx synced for weapon tracers & radius checks
        z.x = this.player.x + local.x;
        z.y = local.y;
        z.z = local.z;
        z.clingTime += dt;

        const dps = ZOMBIES[z.archetype].damagePerSec * (z.stunTimer > 0 ? 0.2 : 1.0);
        this.player.armor -= dps * dt;
        if (this.player.armor <= 0) {
          this.player.armor = 0;
          this.triggerGameOver('wrecked');
          return;
        }
        animateZombieRig(entry.rig, z, this.time, true);
        continue;
      }

      const ev = stepZombieLogic(z, {
        dt,
        playerX: this.player.x,
        playerSpeed: this.player.speed,
        vehicleWidth: this.derivedStats.width,
        vehicleLength: this.derivedStats.length,
        nitroActive: this.player.nitroActive,
        ramPower: this.derivedStats.ramPower,
        findFreeSlot: (side) => this.findFreeSlot(side),
      });

      if (ev) {
        if (ev.kind === 'despawn') {
          this.removeZombieAt(i);
          continue;
        } else if (ev.kind === 'cling') {
          // Parent directly onto vehicleRig.bodyGroup so it rolls/pitches with the car!
          this.scene.remove(entry.rig.root);
          this.vehicleRig.bodyGroup.add(entry.rig.root);
          const local = getLocalClingAnchor(z.side, z.slot, this.derivedStats.width, this.derivedStats.length);
          entry.rig.root.position.set(local.x, local.y, local.z);
          this.player.suspVel -= 1.2;
          this.player.rollVel += (z.side === 'left' ? 1 : z.side === 'right' ? -1 : 0) * 1.0;
          this.player.pitchVel += z.side === 'hood' ? -1.1 : -0.3;
          this.bus.emit('ZOMBIE_CLING', { archetype: z.archetype, side: z.side, slot: z.slot });
          animateZombieRig(entry.rig, z, this.time, true);
          continue;
        } else if (ev.kind === 'dodged') {
          this.player.score += 75;
          this.bus.emit('ZOMBIE_DODGED', { side: z.side, x: z.x, z: z.z });
        } else if (ev.kind === 'roadkill') {
          const cfg = ZOMBIES[z.archetype];
          this.player.kills += 1;
          this.player.scrapEarned += cfg.scrapReward;
          this.player.score += cfg.scoreReward;
          this.player.combo += 1;
          this.player.comboTimer = COMBO_DURATION;
          if (this.player.combo > this.player.maxCombo) this.player.maxCombo = this.player.combo;
          this.player.suspVel -= 0.85;
          this.player.pitchVel += 0.55;
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.24);
          this.audio.playCrash();
          void this.native.haptic('medium');
          this.launchZombieRagdoll(z, z.x >= this.player.x ? 1 : -1, 22);
          this.particles.emitBloodBurst(z.x, 0.9, z.z, 12);
          this.bus.emit('ROADKILL', { archetype: z.archetype, x: z.x, z: z.z, scrap: cfg.scrapReward });
          if (cfg.explodes) this.triggerChainExplosion(z.x, z.z, 4.8, 'volatile');
        }
      }

      animateZombieRig(entry.rig, z, this.time, false);
    }

    // Evaluate Crash / Scrape / Near-Miss / Supply collisions
    const col = evaluateObstacleCollisions(
      this.player,
      this.derivedStats,
      this.obstacles.getActiveData(),
      this.zombies.map((e) => e.data)
    );

    for (const s of col.scrapes) {
      let totalScrap = 0;
      for (const z of s.zombiesScraped) {
        this.awardKill(z, 'scrape');
        totalScrap += ZOMBIES[z.archetype].scrapReward * 2;
      }
      this.player.suspVel -= 1.3;
      this.player.rollVel += (s.side === 'left' ? -1 : 1) * 1.1;
      this.player.pitchVel -= 0.55;
      this.player.hitstopTimer = 0.045;
      this.bus.emit('SCRAPE_KILL', {
        count: s.zombiesScraped.length,
        side: s.side,
        x: s.obstacle.x,
        z: s.obstacle.z,
        combo: this.player.combo,
        scrap: totalScrap,
      });
    }

    for (const nm of col.nearMisses) {
      this.player.nearMisses += 1;
      this.player.combo += 1;
      this.player.comboTimer = COMBO_DURATION;
      if (this.player.combo > this.player.maxCombo) this.player.maxCombo = this.player.combo;
      this.player.score += 120 * (1 + this.player.combo * 0.1);
      this.player.nitro = Math.min(this.player.nitroCap, this.player.nitro + 0.35);
      this.bus.emit('NEAR_MISS', {
        x: nm.x,
        z: nm.z,
        combo: this.player.combo,
        speedKmh: Math.round(this.player.speed * 3.6),
      });
    }

    for (const rep of col.repairs) {
      const armorRatio = this.player.armor / Math.max(1, this.player.maxArmor);
      let armorGain = 0;
      if (armorRatio > 0.85 && this.player.repairKits < 2) {
        this.player.repairKits += 1;
      } else {
        armorGain = Math.round(this.player.maxArmor * 0.4);
        this.player.armor = Math.min(this.player.maxArmor, this.player.armor + armorGain);
        if (this.player.repairKits < 1) this.player.repairKits = 1;
      }
      this.particles.emitRepairBurst(rep.x, 0.9, rep.z);
      this.bus.emit('VEHICLE_REPAIRED', {
        amount: armorGain,
        source: 'pickup',
        armor: Math.round(this.player.armor),
        maxArmor: this.player.maxArmor,
      });
    }

    for (const sup of col.supplies) {
      const armorGain = Math.round(this.player.maxArmor * 0.32);
      const ammoGain = Math.round(wStats.magSize * 2.2);
      const nitroGain = this.player.nitroCap * 0.45;
      this.player.armor = Math.min(this.player.maxArmor, this.player.armor + armorGain);
      this.player.ammo += ammoGain;
      this.player.nitro = Math.min(this.player.nitroCap, this.player.nitro + nitroGain);
      this.player.scrapEarned += 45;
      this.player.suppliesCollected += 1;
      this.particles.emitSparks(sup.x, 0.9, sup.z, 18, 0, 0x34d399);
      this.bus.emit('SUPPLY_COLLECTED', {
        armorRestored: armorGain,
        ammoRestored: ammoGain,
        nitroRestored: nitroGain,
        scrap: 45,
      });
    }

    for (const cr of col.crashes) {
      if (cr.obstacle.explosive) {
        this.triggerChainExplosion(cr.obstacle.x, cr.obstacle.z, 6.2, 'barrel');
      }
      // Visceral impact feedback on EVERY physical crash (never silent/ghosted!)
      this.particles.emitSparks(cr.contactX, 0.85, cr.contactZ, cr.isGlancing ? 18 : 30, 0, 0xffaa33);
      this.particles.emitSmoke(cr.contactX, 1.0, cr.contactZ, cr.isGlancing ? 2 : 4, true);
      this.shakeIntensity = Math.max(
        this.shakeIntensity,
        cr.smashed ? 0.36 : cr.isGlancing ? 0.26 : 0.48
      );
      this.player.hitstopTimer = Math.max(
        this.player.hitstopTimer,
        cr.smashed ? 0.025 : cr.isGlancing ? 0.022 : 0.045
      );
      this.audio.playCrash();
      void this.native.haptic(cr.isGlancing ? 'medium' : 'heavy');

      if (cr.damage > 0) {
        if (!cr.smashed) notifyCompanionDamage(this.companionState);
        this.player.armor = Math.max(0, this.player.armor - cr.damage);
        this.player.damageFlash = cr.isGlancing ? 0.65 : 1.0;
        this.player.invulnTimer = cr.smashed ? 0.3 : 0.55;
        this.player.speed *= cr.smashed ? 0.9 : cr.isGlancing ? 0.8 : 0.56;
        this.bus.emit('DAMAGE_TAKEN', {
          amount: cr.damage,
          source: 'crash',
          x: this.player.x,
          z: 0,
        });
        if (this.player.armor <= 0) {
          this.triggerGameOver('crash');
          return;
        }
      }
    }

    for (const sg of col.sideGrinds) {
      this.particles.emitSparks(sg.contactX, 0.8, sg.contactZ, 4, sg.pushDir, 0xffbb44);
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.14);
    }

    // Mad Max mechanic companion: field welding auto-repair + scrap harpoon assist
    const compRes = stepCompanionSystem(
      this.companionState,
      this.player,
      this.zombies.map((e) => e.data),
      dt
    );
    if (compRes.emitWeldSpark) {
      this.vehicleRig.companion.wrenchSparkAnchor.getWorldPosition(this.tmpVec);
      this.particles.emitSparks(this.tmpVec.x, this.tmpVec.y, this.tmpVec.z, 5, 0, 0x7dd3fc);
      this.particles.emitSparks(this.tmpVec.x, this.tmpVec.y, this.tmpVec.z, 4, 0, 0xffc04d);
    }
    if (compRes.harpoonShot) {
      const z = compRes.harpoonShot.zombie;
      this.vehicleRig.companion.muzzleAnchor.getWorldPosition(this.tmpVec);
      this.particles.emitTracer(
        [this.tmpVec.x, this.tmpVec.y, this.tmpVec.z],
        [z.x, z.y + 0.9, z.z],
        0xff9f1c
      );
      this.audio.playShot('magnum');
      void this.native.haptic('light');
      if (compRes.harpoonShot.killed) {
        this.awardKill(z, 'gun');
      } else {
        this.particles.emitBloodBurst(z.x, z.y + 0.9, z.z, 7);
      }
      this.bus.emit('COMPANION_HARPOON', {
        archetype: z.archetype,
        side: compRes.harpoonShot.side,
        killed: compRes.harpoonShot.killed,
        damage: compRes.harpoonShot.damage,
      });
    }

    // Progressive engine damage smoke under 45% armor
    if (this.player.armor / this.player.maxArmor < 0.45 && Math.random() < dt * 14) {
      this.particles.emitSmoke(this.player.x, 1.15, -this.derivedStats.length * 0.38, 1, true);
    }
  }

  private removeZombieAt(idx: number): void {
    const e = this.zombies[idx];
    if (e.rig.root.parent) e.rig.root.parent.remove(e.rig.root);
    e.rig.dispose();
    this.zombies.splice(idx, 1);
  }

  private updateVehicleVisuals(dt: number): void {
    this.vehicleRig.root.position.x = this.player.x;
    this.vehicleRig.root.rotation.y = this.player.yaw;
    // Whole-vehicle tip ONLY when zombie rollover is genuinely imminent (|stability| > 0.65)
    const absStab = Math.abs(this.player.stability);
    const tipT = absStab > 0.65 ? Math.min(1, (absStab - 0.65) / 0.35) : 0;
    this.vehicleRig.root.rotation.z = -Math.sign(this.player.stability) * tipT * 0.22;
    this.vehicleRig.root.position.y = tipT * 0.14;

    this.vehicleRig.chassisPivot.position.y = this.vehicleRig.rollCenterY + this.player.suspY;
    this.vehicleRig.chassisPivot.rotation.z = this.player.roll;
    this.vehicleRig.chassisPivot.rotation.x = this.player.pitch;

    // Spin wheels proportionally to speed (YXZ order lets front wheels steer around Y and spin around X)
    const wheelSpin = this.player.speed * dt * 2.4;
    for (const wh of this.vehicleRig.wheels) {
      wh.rotation.order = 'YXZ';
      wh.rotation.x -= wheelSpin;
    }
    for (const fw of this.vehicleRig.frontWheels) {
      fw.rotation.y = -this.player.steerAngle * 0.95 - this.player.rearSlip * 0.55;
    }

    // Subtle Mad Max V8 supercharger engine rev vibration & nitro throttle kick
    if (this.vehicleRig.supercharger) {
      const vibFreq = this.player.nitroActive ? 68 : 34;
      const vibAmp = this.player.nitroActive ? 0.014 : 0.005;
      this.vehicleRig.supercharger.position.y = 1.04 + Math.sin(this.time * vibFreq) * vibAmp;
      this.vehicleRig.supercharger.rotation.x = this.player.nitroActive ? -0.04 : 0;
    }

    // Nitro exhaust flames (rear + side zoomies + titan smokestacks)
    const introKick = this.introTimer > 0 && this.introTimer <= 0.35;
    for (const flame of this.vehicleRig.nitroFlames) {
      flame.visible = (this.player.nitroActive || introKick) && this.state === 'PLAYING';
      if (flame.visible) {
        flame.scale.set(1 + Math.random() * 0.25, 1 + Math.random() * 0.25, 0.85 + Math.random() * 0.55);
      }
    }

    // Muzzle flashes (additive meshes only — zero PointLights)
    this.muzzleTimerLeft = Math.max(0, this.muzzleTimerLeft - dt);
    this.muzzleTimerRight = Math.max(0, this.muzzleTimerRight - dt);
    this.muzzleTimerTop = Math.max(0, this.muzzleTimerTop - dt);

    this.vehicleRig.muzzleMeshLeft.visible = this.muzzleTimerLeft > 0;
    this.vehicleRig.muzzleMeshRight.visible = this.muzzleTimerRight > 0;
    this.vehicleRig.muzzleMeshTop.visible = this.muzzleTimerTop > 0;

    // Dead Space-style diegetic rear armor bar & brake lights + articulating suspension/axles
    this.vehicleRig.setArmorVisual(
      this.player.armor / Math.max(1, this.player.maxArmor),
      this.lastBrake && this.state === 'PLAYING'
    );
    this.vehicleRig.setSuspensionVisual(this.player.suspY, this.player.roll, this.player.pitch);
    this.vehicleRig.companion.update({
      time: this.time,
      dt,
      mode: this.state === 'PLAYING' ? this.companionState.mode : 'idle',
      steer: this.state === 'PLAYING' ? this.lastSteer : 0,
      speed: this.state === 'PLAYING' ? this.player.speed : 0,
      suspY: this.player.suspY,
      aimYaw: this.state === 'PLAYING' ? this.companionState.aimYaw : 0,
    });
  }

  private updateCamera(dt: number): void {
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.2);
    const sx = (Math.random() - 0.5) * this.shakeIntensity * 0.65;
    const sy = (Math.random() - 0.5) * this.shakeIntensity * 0.45;

    if (this.state === 'MENU') {
      // Dramatic live 3D garage orbit showcasing the Mad Max Pursuit Special
      this.garageOrbitAngle += dt * 0.22;
      const dist = 6.9;
      this.camPosTarget.set(
        Math.sin(this.garageOrbitAngle) * dist,
        2.5,
        Math.cos(this.garageOrbitAngle) * dist * 0.92
      );
      this.camera.position.lerp(this.camPosTarget, Math.min(1, dt * 3.5));
      this.camLookTarget.set(0, 1.05, -0.4);
      this.camera.lookAt(this.camLookTarget);
      this.camera.fov += (52 - this.camera.fov) * Math.min(1, dt * 4);
      this.camera.updateProjectionMatrix();
      return;
    }

    // Rolling-start V8 launch cinematic sweep (low rear-3/4 -> standard chase view)
    if (this.introTimer > 0) {
      const progress = Math.max(0, Math.min(1, 1 - this.introTimer / INTRO_DURATION));
      const e = 1 - Math.pow(1 - progress, 3);
      const startX = 2.9;
      const startY = 1.55;
      const startZ = 5.1;
      const endX = this.player.x * 0.8;
      const endY = 3.55;
      const endZ = 8.4;

      this.camX = startX + (endX - startX) * e;
      this.camY = startY + (endY - startY) * e;
      this.camZ = startZ + (endZ - startZ) * e;
      this.camVx = 0;
      this.camLookX = this.player.x * 0.56 * e;

      this.camera.position.set(this.camX + sx, this.camY + sy, this.camZ);
      this.camLookTarget.set(
        this.camLookX,
        1.15 + (1.25 - 1.15) * e,
        -2.5 + (-14 - -2.5) * e
      );
      this.camera.lookAt(this.camLookTarget);
      this.camera.rotation.z = (1 - e) * -0.04;

      const introFov = 52 + (58 - 52) * e;
      this.camera.fov += (introFov - this.camera.fov) * Math.min(1, dt * 8);
      this.camera.updateProjectionMatrix();
      return;
    }

    // Independent spring-damped chase camera tracking the car's lane so the road visibly shifts
    const targetCamX = this.player.x * 0.94;
    const camAx = (targetCamX - this.camX) * 16.5 - this.camVx * 6.8;
    this.camVx += camAx * dt;
    this.camX += this.camVx * dt;

    this.camLookX += (this.player.x * 0.78 - this.camLookX) * Math.min(1, dt * 5.2);

    const targetCamY = 3.55 + (this.player.nitroActive ? -0.24 : 0) + this.player.suspY * 0.25;
    const targetCamZ = 8.4 + (this.player.nitroActive ? 1.25 : 0);
    this.camY += (targetCamY - this.camY) * Math.min(1, dt * 5.0);
    this.camZ += (targetCamZ - this.camZ) * Math.min(1, dt * 5.0);

    this.camera.position.set(this.camX + sx, this.camY + sy, this.camZ);
    this.camLookTarget.set(this.camLookX, 1.25, -14);
    this.camera.lookAt(this.camLookTarget);
    // Subtle cornering bank + rollover lean
    this.camera.rotation.z = -this.camVx * 0.0052 - this.player.stability * 0.036;

    const targetFov = this.player.nitroActive ? 70 : 58 + Math.min(6, Math.max(0, this.player.speed - 32) * 0.3);
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
    this.camera.updateProjectionMatrix();
  }

  private emitHudSnapshot(): void {
    if (!this.onHudUpdate) return;
    let leftClingers = 0;
    let rightClingers = 0;
    let hoodClingers = 0;
    for (const e of this.zombies) {
      if (!e.data.active || e.data.state !== 'CLINGING') continue;
      if (e.data.side === 'left') leftClingers++;
      else if (e.data.side === 'right') rightClingers++;
      else hoodClingers++;
    }
    const wStats = this.progression.getDerivedWeaponStats(this.activeWeaponId);
    this.onHudUpdate({
      state: this.state,
      distance: Math.round(this.player.distance),
      speedKmh: Math.round(this.player.speed * 3.6),
      score: Math.round(this.player.score),
      scrapEarned: this.player.scrapEarned,
      kills: this.player.kills,
      combo: this.player.combo,
      armor: Math.round(this.player.armor),
      maxArmor: this.player.maxArmor,
      repairKits: this.player.repairKits,
      repairCooldown: this.player.repairCooldown,
      nitro: this.player.nitro,
      nitroCap: this.player.nitroCap,
      nitroActive: this.player.nitroActive,
      stability: this.player.stability,
      damageFlash: this.player.damageFlash,
      magAmmo: this.player.magAmmo,
      magSize: this.player.magSize,
      reserveAmmo: this.player.ammo,
      reloading: this.player.reloading,
      reloadRatio: this.player.reloading ? 1 - Math.max(0, this.player.reloadTimer / wStats.reloadTime) : 1,
      weaponId: this.activeWeaponId,
      biomeIndex: this.currentBiomeIdx,
      biomeNameEs: this.currentBiome.nameEs,
      biomeNameEn: this.currentBiome.nameEn,
      leftClingers,
      rightClingers,
      hoodClingers,
      fps: this.fps,
      introRatio: this.state === 'PLAYING' ? this.introTimer / INTRO_DURATION : 0,
    });
  }

  private loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;
    this.time += rawDt;

    if (!this.bootReady) {
      this.bootFrames++;
      if (this.bootFrames >= 20 && performance.now() - this.bootStartMs >= 1100) {
        this.bootReady = true;
        this.onBootReadyCb?.();
      }
    }

    this.fpsFrames++;
    this.fpsAccum += rawDt;
    if (this.fpsAccum >= 0.5) {
      this.fps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsFrames = 0;
      this.fpsAccum = 0;
      if ((this.state === 'PLAYING' || this.state === 'MENU') && this.fps < 36) {
        this.lowFpsWindows++;
        if (this.lowFpsWindows >= 2) {
          this.lowFpsWindows = 0;
          const stepped = this.postFX.stepDownResolution(this.fps < 28);
          if (!stepped && this.renderer.shadowMap.enabled && this.fps < 30) {
            this.renderer.shadowMap.enabled = false;
            this.env.sunLight.castShadow = false;
          }
        }
      } else {
        this.lowFpsWindows = 0;
      }
    }

    if (this.state === 'PLAYING') {
      this.accumulator += rawDt;
      while (this.accumulator >= FIXED_DT) {
        this.stepSimulation(FIXED_DT);
        this.accumulator -= FIXED_DT;
        if (this.state !== 'PLAYING') break;
      }
      this.updateVehicleVisuals(rawDt);
      const wheelHalfSpread = this.derivedStats.width * 0.49;
      const rearZ = this.derivedStats.length * 0.31;
      this.particles.emitTireTracks(
        this.player.x,
        this.player.yaw,
        wheelHalfSpread,
        rearZ,
        this.player.driftAngle,
        this.currentBiome.roadWetness,
        this.lastBrake,
        this.player.nitroActive,
        this.player.speed,
        rawDt
      );
      this.particles.emitWheelSpray(
        this.player.x,
        wheelHalfSpread,
        rearZ,
        this.currentBiome.roadWetness,
        this.player.yaw,
        this.player.steerAngle
      );
      this.particles.emitDriftDust(
        this.player.x,
        wheelHalfSpread,
        rearZ,
        this.player.driftAngle,
        this.currentBiome.roadWetness,
        this.player.yaw,
        this.player.steerAngle
      );
      this.particles.update(
        rawDt,
        this.player.speed,
        this.currentBiome.rainIntensity,
        this.currentBiome.ashIntensity
      );
      this.audio.updateAmbient(
        Math.min(1, this.player.speed / 50),
        this.player.nitroActive,
        this.currentBiome.rainIntensity,
        true
      );
    } else if (this.state === 'MENU') {
      // Showcase backdrop using active biome (wasteland daylight by default, or ?debugBiome override)
      this.highway.update(
        rawDt,
        6.5,
        this.debugBiomeOverride !== null ? this.currentBiome.roadWetness : 0.08,
        this.debugBiomeOverride !== null ? this.currentBiome.streetLightIntensity : 0.0,
        this.time
      );
      this.particles.update(
        rawDt,
        6.5,
        this.debugBiomeOverride !== null ? this.currentBiome.rainIntensity : 0.0,
        0.28
      );
      this.updateVehicleVisuals(rawDt);
      this.audio.updateAmbient(0.08, false, 0.0, false);
    } else if (this.state === 'GAME_OVER' && this.slowMoTimer > 0) {
      this.slowMoTimer = Math.max(0, this.slowMoTimer - rawDt);
      this.particles.update(rawDt * 0.28, this.player.speed * 0.2, this.currentBiome.rainIntensity, 0.5);
      this.audio.updateAmbient(0, false, this.currentBiome.rainIntensity, false);
    }

    this.env.update(rawDt, this.currentBiome, this.currentBiomeIdx, (intensity) => {
      this.bus.emit('LIGHTNING_STRIKE', { intensity });
    });
    this.updateCamera(rawDt);

    this.postFX.render(
      this.time,
      this.player.nitroActive && this.state === 'PLAYING' ? 1.0 : 0.0,
      this.player.damageFlash,
      this.state === 'PLAYING' ? this.player.stability : 0.0,
      this.currentBiome.rainIntensity
    );

    this.hudEmitAccum += rawDt;
    if (this.hudEmitAccum >= 0.05 && this.state === 'PLAYING') {
      this.hudEmitAccum = 0;
      this.emitHudSnapshot();
    }
  };

  private handleResize = (): void => {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.postFX.resize(w, h);
  };

  dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.input.dispose();
    this.clearZombies();
    this.obstacles.dispose();
    this.highway.dispose();
    this.particles.dispose();
    this.vehicleRig.dispose();
    this.env.dispose();
    this.postFX.dispose();
    this.textures.dispose();
    this.renderer.dispose();
  }
}
