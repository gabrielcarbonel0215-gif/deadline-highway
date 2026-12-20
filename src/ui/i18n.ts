import type { Language } from '../core/Types';

export interface Translations {
  title: string;
  tagline: string;
  play: string;
  garage: string;
  arsenal: string;
  missions: string;
  settings: string;
  back: string;
  resume: string;
  restart: string;
  menu: string;
  paused: string;
  scrap: string;
  best: string;
  distance: string;
  speed: string;
  combo: string;
  armor: string;
  nitro: string;
  ammo: string;
  reloading: string;
  repair: string;
  repaired: string;
  repairKitSaved: string;
  balance: string;
  scrapeKill: string;
  nearMiss: string;
  supply: string;
  selected: string;
  select: string;
  buy: string;
  maxed: string;
  claim: string;
  claimed: string;
  completed: string;
  statArmor: string;
  statEngine: string;
  statHandling: string;
  statNitro: string;
  statDamage: string;
  statAmmo: string;
  statFireRate: string;
  controls: string;
  controlTouch: string;
  controlTilt: string;
  calibrateTilt: string;
  tiltCalibrated: string;
  sensitivity: string;
  quality: string;
  audio: string;
  muted: string;
  haptics: string;
  language: string;
  gameOverRollover: string;
  gameOverWrecked: string;
  gameOverCrash: string;
  newRecord: string;
  kills: string;
  scrapes: string;
  maxCombo: string;
  earned: string;
  biomeReached: string;
  hintPc: string;
  fireL: string;
  fireR: string;
  fireF: string;
  boost: string;
  tiltBadge: string;
  mechanicHarpoon: string;
  mechanicKill: string;
  launchWarmup: string;
  launchReady: string;
}

const ES: Translations = {
  title: 'DEADLINE HIGHWAY',
  tagline: 'EDICIÓN 2026 · SUPERVIVENCIA EN AUTOPISTA',
  play: 'CONDUCIR',
  garage: 'GARAJE',
  arsenal: 'ARSENAL',
  missions: 'MISIONES',
  settings: 'AJUSTES',
  back: 'VOLVER',
  resume: 'CONTINUAR',
  restart: 'REINTENTAR',
  menu: 'MENÚ PRINCIPAL',
  paused: 'PAUSA',
  scrap: 'CHATARRA',
  best: 'RÉCORD',
  distance: 'DISTANCIA',
  speed: 'KM/H',
  combo: 'COMBO',
  armor: 'ARMADURA',
  nitro: 'NITRO',
  ammo: 'MUN.',
  reloading: 'RECARGANDO',
  repair: 'REPARAR',
  repaired: 'REPARADO',
  repairKitSaved: 'BOTIQUÍN +1',
  balance: 'BALANCE',
  scrapeKill: 'RASPADO',
  nearMiss: 'ROCE',
  supply: 'SUMINISTROS',
  selected: 'EQUIPADO',
  select: 'EQUIPAR',
  buy: 'COMPRAR',
  maxed: 'MÁX',
  claim: 'COBRAR',
  claimed: 'COBRADA',
  completed: 'COMPLETADA',
  statArmor: 'Armadura',
  statEngine: 'Motor',
  statHandling: 'Manejo',
  statNitro: 'Nitro',
  statDamage: 'Daño',
  statAmmo: 'Munición',
  statFireRate: 'Cadencia',
  controls: 'Controles móviles',
  controlTouch: 'Táctil',
  controlTilt: 'Giroscopio',
  calibrateTilt: 'Calibrar centro',
  tiltCalibrated: 'Centro calibrado',
  sensitivity: 'Sensibilidad',
  quality: 'Calidad gráfica',
  audio: 'Volumen',
  muted: 'Silenciado',
  haptics: 'Vibración háptica',
  language: 'Idioma',
  gameOverRollover: 'VEHÍCULO VOLCADO',
  gameOverWrecked: 'CHASIS DESTRUIDO',
  gameOverCrash: 'IMPACTO FATAL',
  newRecord: 'NUEVO RÉCORD',
  kills: 'BAJAS',
  scrapes: 'RASPADOS',
  maxCombo: 'MÁX COMBO',
  earned: 'CHATARRA',
  biomeReached: 'SECTOR',
  hintPc: 'A/D Conducir · Q/E/W Disparar · R Reparar · Espacio Nitro · 1-5 Armas',
  fireL: 'IZQ',
  fireR: 'DER',
  fireF: 'CAPÓ',
  boost: 'NITRO',
  tiltBadge: 'INCLINA PARA GIRAR',
  mechanicHarpoon: 'MECÁNICO · ARPÓN!',
  mechanicKill: 'MECÁNICO · BAJA!',
  launchWarmup: 'ARRANQUE V8',
  launchReady: '¡V8 EN MARCHA!',
};

const EN: Translations = {
  title: 'DEADLINE HIGHWAY',
  tagline: '2026 EDITION · HIGHWAY SURVIVAL',
  play: 'DRIVE',
  garage: 'GARAGE',
  arsenal: 'ARSENAL',
  missions: 'MISSIONS',
  settings: 'SETTINGS',
  back: 'BACK',
  resume: 'RESUME',
  restart: 'RETRY',
  menu: 'MAIN MENU',
  paused: 'PAUSED',
  scrap: 'SCRAP',
  best: 'BEST',
  distance: 'DISTANCE',
  speed: 'KM/H',
  combo: 'COMBO',
  armor: 'ARMOR',
  nitro: 'NITRO',
  ammo: 'AMMO',
  reloading: 'RELOADING',
  repair: 'REPAIR',
  repaired: 'REPAIRED',
  repairKitSaved: 'REPAIR KIT +1',
  balance: 'BALANCE',
  scrapeKill: 'SCRAPE',
  nearMiss: 'NEAR MISS',
  supply: 'SUPPLIES',
  selected: 'EQUIPPED',
  select: 'EQUIP',
  buy: 'BUY',
  maxed: 'MAX',
  claim: 'CLAIM',
  claimed: 'CLAIMED',
  completed: 'DONE',
  statArmor: 'Armor',
  statEngine: 'Engine',
  statHandling: 'Handling',
  statNitro: 'Nitro',
  statDamage: 'Damage',
  statAmmo: 'Ammo',
  statFireRate: 'Fire Rate',
  controls: 'Mobile controls',
  controlTouch: 'Touch',
  controlTilt: 'Gyro Tilt',
  calibrateTilt: 'Calibrate center',
  tiltCalibrated: 'Center calibrated',
  sensitivity: 'Sensitivity',
  quality: 'Graphics quality',
  audio: 'Volume',
  muted: 'Muted',
  haptics: 'Haptic feedback',
  language: 'Language',
  gameOverRollover: 'VEHICLE ROLLOVER',
  gameOverWrecked: 'CHASSIS WRECKED',
  gameOverCrash: 'FATAL IMPACT',
  newRecord: 'NEW RECORD',
  kills: 'KILLS',
  scrapes: 'SCRAPES',
  maxCombo: 'MAX COMBO',
  earned: 'SCRAP',
  biomeReached: 'SECTOR',
  hintPc: 'A/D Steer · Q/E/W Fire · R Repair · Space Nitro · 1-5 Weapons',
  fireL: 'L',
  fireR: 'R',
  fireF: 'HOOD',
  boost: 'NITRO',
  tiltBadge: 'TILT TO STEER',
  mechanicHarpoon: 'MECHANIC · HARPOON!',
  mechanicKill: 'MECHANIC · KILL!',
  launchWarmup: 'V8 LAUNCH',
  launchReady: 'V8 ENGAGED!',
};

export function getTranslations(lang: Language): Translations {
  return lang === 'en' ? EN : ES;
}
