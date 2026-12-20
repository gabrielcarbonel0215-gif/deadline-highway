export type GameState =
  | 'MENU'
  | 'PLAYING'
  | 'PAUSED'
  | 'GAME_OVER';

export type ScreenName =
  | 'home'
  | 'garage'
  | 'arsenal'
  | 'missions'
  | 'settings';

export type VehicleId = 'interceptor' | 'nomad' | 'viper' | 'titan';
export type VehicleStatKey = 'armor' | 'engine' | 'handling' | 'nitro';

export type WeaponId = 'pistol' | 'shotgun' | 'smg' | 'magnum' | 'railgun';
export type WeaponStatKey = 'damage' | 'ammo' | 'fireRate';

export type ZombieArchetype = 'runner' | 'brute' | 'leaper' | 'volatile' | 'riot';
export type ZombieState = 'SPRINTING' | 'CROUCHING' | 'LEAPING' | 'CLINGING' | 'RAGDOLL_LAUNCHED' | 'DEAD';
export type ClingSide = 'left' | 'right' | 'hood';
export type FireSector = 'left' | 'right' | 'forward';

export type ObstacleType =
  | 'sedan'
  | 'police'
  | 'bus'
  | 'barricade'
  | 'burning_car'
  | 'barrel'
  | 'supply'
  | 'repair_kit';

export type BiomeId = 'sunset' | 'storm' | 'quarantine' | 'blood_dawn';
export type QualityPreset = 'ULTRA' | 'HIGH' | 'PERFORMANCE';
export type ControlMode = 'touch' | 'tilt';
export type Language = 'es' | 'en';
export type DirectorPhase = 'BUILDUP' | 'PEAK' | 'BREATHER';

export type GameOverReason = 'rollover' | 'wrecked' | 'crash';

export interface VehicleConfig {
  id: VehicleId;
  name: string;
  subtitleEs: string;
  subtitleEn: string;
  cost: number;
  width: number;
  length: number;
  height: number;
  bodyColor: string;
  accentColor: string;
  baseArmor: number;
  baseMaxSpeed: number;     // m/s
  baseHandling: number;     // lateral agility factor
  baseStability: number;    // resistance to zombie rollover torque
  baseNitroCap: number;     // seconds of full boost
  baseAmmoBonus: number;    // extra ammo %
  ramPower: number;         // can smash light barricades cleanly
  upgradeCostBase: number;
}

export interface WeaponConfig {
  id: WeaponId;
  name: string;
  subtitleEs: string;
  subtitleEn: string;
  cost: number;
  damage: number;
  fireRate: number;         // shots per second
  pellets: number;
  spread: number;
  magSize: number;
  totalAmmo: number;
  reloadTime: number;
  knockback: number;
  armorPen: number;         // 0..1 bypasses riot armor
  empRadius: number;        // railgun EMP stun/detach radius
  tracerColor: number;
  upgradeCostBase: number;
}

export interface ZombieConfig {
  archetype: ZombieArchetype;
  nameEs: string;
  nameEn: string;
  hp: number;
  weight: number;           // lateral rollover torque weight
  damagePerSec: number;     // chassis damage while clinging
  scrapReward: number;
  scoreReward: number;
  scale: number;
  skinColor: number;
  clothColor: number;
  eyeColor: number;
  armorFactor: number;      // damage multiplier before armorPen
  explodes: boolean;
}

export interface BiomeConfig {
  id: BiomeId;
  nameEs: string;
  nameEn: string;
  startDistance: number;
  skyTop: string;
  skyHorizon: string;
  skyBottom: string;
  sunColor: string;
  sunIntensity: number;
  sunDir: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  fogColor: string;
  fogDensity: number;
  ambientBoost: number;
  rainIntensity: number;    // 0..1
  ashIntensity: number;     // 0..1
  roadWetness: number;      // 0..1
  hasLightning: boolean;
  streetLightIntensity: number;
  speedMultiplier: number;
}

export interface ObstacleData {
  id: number;
  type: ObstacleType;
  x: number;
  z: number;
  width: number;
  length: number;
  height: number;
  destructible: boolean;
  explosive: boolean;
  scrapable: boolean;
  isSupply: boolean;
  isRepair?: boolean;
  color: string;
  active: boolean;
  scrapedIds: Set<number>;
  nearMissed: boolean;
  hit: boolean;
  // Physical knock-away / tumbling state after collision
  knocked?: boolean;
  y?: number;
  vx?: number;
  vy?: number;
  vz?: number;
  rotX?: number;
  rotY?: number;
  rotZ?: number;
  spinVel?: number;
  tumbleVel?: number;
}

export interface ZombieData {
  id: number;
  archetype: ZombieArchetype;
  state: ZombieState;
  side: ClingSide;
  slot: number;             // 0..2 front-to-back slot on vehicle side
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  hp: number;
  maxHp: number;
  weight: number;
  stunTimer: number;
  hitFlash: number;
  animPhase: number;
  clingTime: number;
  active: boolean;
  // Logical parabolic jump & orientation state
  facingYaw: number;
  crouchTimer: number;
  leapStartX: number;
  leapStartY: number;
  leapStartZ: number;
  leapTargetX: number;
  leapElapsed: number;
  leapDuration: number;
  leapPeakY: number;
  missed: boolean;
}

export interface MissionDef {
  id: string;
  type: 'distance' | 'kills' | 'scrape_kills' | 'near_miss' | 'supplies' | 'biome';
  target: number;
  reward: number;
  labelEs: string;
  labelEn: string;
}

export interface ActiveMission {
  def: MissionDef;
  progress: number;
  completed: boolean;
  claimed: boolean;
}

export interface VehicleUpgradeLevels {
  armor: number;
  engine: number;
  handling: number;
  nitro: number;
}

export interface WeaponUpgradeLevels {
  damage: number;
  ammo: number;
  fireRate: number;
}

export interface GameSettings {
  controlMode: ControlMode;
  tiltSensitivity: number;  // 0.5..2.0
  tiltDeadzone: number;     // 0.03..0.18
  tiltCenterBeta: number;   // calibrated center angle
  quality: QualityPreset;
  masterVolume: number;     // 0..1
  sfxVolume: number;        // 0..1
  muted: boolean;
  haptics: boolean;
  language: Language;
}

export interface SaveData {
  version: number;
  scrap: number;
  bestDistance: number;
  bestScore: number;
  totalKills: number;
  totalScrapeKills: number;
  totalRuns: number;
  selectedVehicle: VehicleId;
  selectedWeapon: WeaponId;
  unlockedVehicles: VehicleId[];
  unlockedWeapons: WeaponId[];
  vehicleUpgrades: Record<VehicleId, VehicleUpgradeLevels>;
  weaponUpgrades: Record<WeaponId, WeaponUpgradeLevels>;
  missions: ActiveMission[];
  missionPoolIndex: number;
  settings: GameSettings;
}

export interface RunStats {
  distance: number;
  score: number;
  scrapEarned: number;
  kills: number;
  scrapeKills: number;
  nearMisses: number;
  suppliesCollected: number;
  maxCombo: number;
  maxSpeedKmh: number;
  biomeReached: BiomeId;
  reason: GameOverReason;
  newBestDistance: boolean;
  newBestScore: boolean;
  durationSec: number;
  completedMissions: ActiveMission[];
}

export interface PlayerState {
  x: number;
  vx: number;
  speed: number;            // forward m/s
  targetSpeed: number;
  roll: number;             // radians
  rollVel: number;
  pitch: number;            // radians (+X = nose UP / rear squat, -X = nose DOWN / brake dive)
  pitchVel: number;
  heading: number;          // front-axle pivot heading angle (radians, leads vx)
  rearSlip: number;         // lag angle between front heading and travel direction
  yaw: number;              // radians (visual oversteer drift heading)
  yawVel: number;
  driftAngle: number;       // 0..1 intensity of lateral slip/drift
  suspY: number;            // suspension heave offset (meters)
  suspVel: number;
  steerAngle: number;       // visual wheel angle
  stability: number;        // -1 (left rollover) to +1 (right rollover)
  rolloverTimer: number;    // seconds spent at |stability| >= 0.98
  armor: number;
  maxArmor: number;
  nitro: number;            // 0..nitroCap
  nitroCap: number;
  nitroActive: boolean;
  ammo: number;
  magAmmo: number;
  magSize: number;
  reloading: boolean;
  reloadTimer: number;
  fireCooldown: number;
  invulnTimer: number;
  hitstopTimer: number;
  damageFlash: number;
  combo: number;
  comboTimer: number;
  distance: number;
  score: number;
  scrapEarned: number;
  kills: number;
  scrapeKills: number;
  nearMisses: number;
  suppliesCollected: number;
  maxCombo: number;
  maxSpeedKmh: number;
  leftWeight: number;
  rightWeight: number;
  hoodWeight: number;
  clingingCount: number;
  repairKits: number;
  repairCooldown: number;
}

export interface GameEventMap {
  SCRAPE_KILL: { count: number; side: ClingSide; x: number; z: number; combo: number; scrap: number };
  NEAR_MISS: { x: number; z: number; combo: number; speedKmh: number };
  ZOMBIE_CLING: { archetype: ZombieArchetype; side: ClingSide; slot: number };
  ZOMBIE_KILLED: { archetype: ZombieArchetype; side: ClingSide; method: 'gun' | 'scrape' | 'explosion' | 'emp'; x: number; y: number; z: number; scrap: number };
  WEAPON_FIRED: { weaponId: WeaponId; sector: FireSector; origin: [number, number, number]; target: [number, number, number]; hit: boolean; emp?: boolean };
  WEAPON_RELOAD: { weaponId: WeaponId; done: boolean };
  NITRO_TOGGLE: { active: boolean };
  BIOME_CHANGE: { biome: BiomeId; index: number };
  DAMAGE_TAKEN: { amount: number; source: 'crash' | 'zombie' | 'explosion'; x: number; z: number };
  SUPPLY_COLLECTED: { armorRestored: number; ammoRestored: number; nitroRestored: number; scrap: number };
  VEHICLE_REPAIRED: { amount: number; source: 'pickup' | 'field_kit' | 'mechanic'; armor: number; maxArmor: number };
  COMPANION_HARPOON: { archetype: ZombieArchetype; side: ClingSide; killed: boolean; damage: number };
  EXPLOSION: { x: number; z: number; radius: number; kind: 'barrel' | 'volatile' | 'car' };
  LIGHTNING_STRIKE: { intensity: number };
  MISSION_COMPLETED: { mission: ActiveMission };
  GAME_OVER: { stats: RunStats };
  ZOMBIE_DODGED: { side: ClingSide; x: number; z: number };
  ROADKILL: { archetype: ZombieArchetype; x: number; z: number; scrap: number };
  UI_CLICK: { subtle?: boolean };
  UI_BUY: { item: string };
}

export interface InputSnapshot {
  steer: number;            // -1..+1
  fireLeft: boolean;
  fireRight: boolean;
  fireForward: boolean;
  nitro: boolean;
  brake: boolean;
}
