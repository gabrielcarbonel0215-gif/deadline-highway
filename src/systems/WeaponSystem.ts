import { ZOMBIES } from '../core/Constants';
import type {
  FireSector,
  ObstacleData,
  PlayerState,
  WeaponConfig,
  ZombieData,
} from '../core/Types';

export interface WeaponShotOutcome {
  fired: boolean;
  origin: [number, number, number];
  target: [number, number, number];
  hitZombie: ZombieData | null;
  killedZombies: { zombie: ZombieData; method: 'gun' | 'emp' }[];
  hitBarrel: ObstacleData | null;
  damageDealt: number;
  empTriggered: boolean;
}

export class WeaponSystem {
  updateReload(player: PlayerState, _weapon: WeaponConfig, dt: number): boolean {
    if (!player.reloading) return false;
    player.reloadTimer -= dt;
    if (player.reloadTimer <= 0) {
      player.reloading = false;
      const needed = player.magSize - player.magAmmo;
      const take = Math.min(needed, player.ammo);
      player.magAmmo += take;
      player.ammo -= take;
      return true;
    }
    return false;
  }

  tryReload(player: PlayerState, weapon: WeaponConfig): boolean {
    if (player.reloading) return false;
    if (player.magAmmo >= player.magSize || player.ammo <= 0) return false;
    player.reloading = true;
    player.reloadTimer = weapon.reloadTime;
    return true;
  }

  fireSector(
    sector: FireSector,
    player: PlayerState,
    weapon: WeaponConfig,
    zombies: ZombieData[],
    obstacles: ObstacleData[]
  ): WeaponShotOutcome {
    const originX =
      sector === 'left' ? player.x - 0.85 : sector === 'right' ? player.x + 0.85 : player.x;
    const originY = sector === 'forward' ? 1.55 : 1.18;
    const originZ = sector === 'forward' ? -0.9 : 0.0;

    const defaultTarget: [number, number, number] =
      sector === 'left'
        ? [player.x - 9.5, 1.0, -0.5]
        : sector === 'right'
          ? [player.x + 9.5, 1.0, -0.5]
          : [player.x, 1.1, -38];

    const empty: WeaponShotOutcome = {
      fired: false,
      origin: [originX, originY, originZ],
      target: defaultTarget,
      hitZombie: null,
      killedZombies: [],
      hitBarrel: null,
      damageDealt: 0,
      empTriggered: false,
    };

    if (player.fireCooldown > 0 || player.reloading) return empty;
    if (player.magAmmo <= 0) {
      this.tryReload(player, weapon);
      return empty;
    }

    player.magAmmo -= 1;
    player.fireCooldown = 1 / weapon.fireRate;
    if (player.magAmmo === 0 && player.ammo > 0) {
      this.tryReload(player, weapon);
    }

    // 1. Prioritize clinging zombies on the requested side
    let targetZombie: ZombieData | null = null;
    let bestScore = -Infinity;

    for (const z of zombies) {
      if (!z.active || z.state === 'RAGDOLL_LAUNCHED' || z.state === 'DEAD') continue;

      if (sector === 'left' || sector === 'right') {
        if (z.state === 'CLINGING' && z.side === sector) {
          // Prioritize heaviest/volatile or longest-clinging
          const score = 1000 + z.weight * 30 + z.clingTime * 10 + (z.archetype === 'volatile' ? 40 : 0);
          if (score > bestScore) {
            bestScore = score;
            targetZombie = z;
          }
        } else if (z.state === 'SPRINTING' || z.state === 'LEAPING') {
          const dx = z.x - player.x;
          if ((sector === 'left' && dx < -0.5) || (sector === 'right' && dx > 0.5)) {
            const dist = Math.hypot(dx, z.z);
            if (dist < 28) {
              const score = 200 - dist * 4;
              if (score > bestScore) {
                bestScore = score;
                targetZombie = z;
              }
            }
          }
        }
      } else {
        // forward sector: hood zombies first, then sprinting zombies ahead
        if (z.state === 'CLINGING' && z.side === 'hood') {
          const score = 1500 + z.clingTime * 15;
          if (score > bestScore) {
            bestScore = score;
            targetZombie = z;
          }
        } else if (z.z < 1 && z.z > -52 && Math.abs(z.x - player.x) < 4.5) {
          const score = 400 - Math.abs(z.z) * 5;
          if (score > bestScore) {
            bestScore = score;
            targetZombie = z;
          }
        }
      }
    }

    // 2. Check explosive barrels ahead in forward sector
    let hitBarrel: ObstacleData | null = null;
    if (sector === 'forward' && (!targetZombie || targetZombie.side !== 'hood')) {
      let bestBarrelDist = Infinity;
      for (const obs of obstacles) {
        if (!obs.active || !obs.explosive) continue;
        if (obs.z > -1 || obs.z < -68) continue;
        if (Math.abs(obs.x - player.x) < 3.6 && Math.abs(obs.z) < bestBarrelDist) {
          bestBarrelDist = Math.abs(obs.z);
          hitBarrel = obs;
        }
      }
    }

    const killedZombies: { zombie: ZombieData; method: 'gun' | 'emp' }[] = [];
    let damageDealt = 0;
    let targetPos: [number, number, number] = defaultTarget;
    let empTriggered = false;

    if (hitBarrel) {
      targetPos = [hitBarrel.x, 0.8, hitBarrel.z];
      hitBarrel.hit = true;
      hitBarrel.active = false;
      damageDealt = weapon.damage;
    } else if (targetZombie) {
      targetPos = [targetZombie.x, targetZombie.y + 0.9, targetZombie.z];

      // Compute effective damage across pellets with riot armor mitigation
      const zConf = ZOMBIES[targetZombie.archetype];
      const armorMult = zConf.armorFactor + (1 - zConf.armorFactor) * weapon.armorPen;
      let hitPellets = weapon.pellets;
      if (weapon.pellets > 1 && targetZombie.state !== 'CLINGING') {
        hitPellets = Math.max(2, Math.round(weapon.pellets * 0.72));
      }
      damageDealt = Math.round(weapon.damage * hitPellets * armorMult);
      targetZombie.hp -= damageDealt;
      targetZombie.hitFlash = 1.0;

      // Knockback stun
      if (targetZombie.hp > 0 && weapon.knockback > 0.4 && Math.random() < weapon.knockback * 0.4) {
        targetZombie.stunTimer = Math.max(targetZombie.stunTimer, 0.35);
      }

      if (targetZombie.hp <= 0) {
        killedZombies.push({ zombie: targetZombie, method: 'gun' });
      }

      // Railgun EMP pulse detaches/damages nearby zombies
      if (weapon.empRadius > 0) {
        empTriggered = true;
        for (const other of zombies) {
          if (!other.active || other.id === targetZombie.id) continue;
          if (other.state === 'RAGDOLL_LAUNCHED' || other.state === 'DEAD') continue;
          const dist = Math.hypot(other.x - targetZombie.x, other.z - targetZombie.z);
          if (dist <= weapon.empRadius) {
            other.hp -= Math.round(weapon.damage * 0.55);
            other.stunTimer = 0.8;
            other.hitFlash = 1.0;
            if (other.hp <= 0) {
              killedZombies.push({ zombie: other, method: 'emp' });
            }
          }
        }
      }
    }

    return {
      fired: true,
      origin: [originX, originY, originZ],
      target: targetPos,
      hitZombie: targetZombie,
      killedZombies,
      hitBarrel,
      damageDealt,
      empTriggered,
    };
  }
}
