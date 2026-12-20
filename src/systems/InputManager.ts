import type { ControlMode, GameSettings, InputSnapshot } from '../core/Types';

export class InputManager {
  private keys = new Set<string>();
  private touchSteer = 0;
  private touchFireLeft = false;
  private touchFireRight = false;
  private touchFireForward = false;
  private touchNitro = false;
  private touchBrake = false;
  private pointerFireLeft = false;
  private pointerFireRight = false;
  private tiltRaw = 0;
  private tiltAvailable = false;
  private currentSteer = 0;

  private mode: ControlMode = 'touch';
  private sensitivity = 1.15;
  private deadzone = 0.06;
  private centerAngle = 0;
  private lastRawAngle = 0;

  private onPause?: () => void;
  private onWeaponHotkey?: (slot: number) => void;
  private onRepair?: () => void;
  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundOrientation: (e: DeviceOrientationEvent) => void;

  constructor(callbacks: {
    onPause?: () => void;
    onWeaponHotkey?: (slot: number) => void;
    onRepair?: () => void;
  }) {
    this.onPause = callbacks.onPause;
    this.onWeaponHotkey = callbacks.onWeaponHotkey;
    this.onRepair = callbacks.onRepair;

    this.boundKeyDown = (e) => {
      this.keys.add(e.code);
      if (e.code === 'Escape' || e.code === 'KeyP') {
        this.onPause?.();
      } else if (e.code === 'KeyR' && !e.repeat) {
        this.onRepair?.();
      } else if (e.code.startsWith('Digit')) {
        const n = Number(e.code.replace('Digit', ''));
        if (n >= 1 && n <= 5) this.onWeaponHotkey?.(n - 1);
      }
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
    };
    this.boundKeyUp = (e) => {
      this.keys.delete(e.code);
    };
    this.boundOrientation = (e) => {
      // Handle landscape vs portrait orientation seamlessly
      const angle =
        typeof screen !== 'undefined' && screen.orientation
          ? screen.orientation.angle
          : (window.orientation as number | undefined) || 0;
      const beta = e.beta ?? 0;
      const gamma = e.gamma ?? 0;
      let raw = 0;
      if (angle === 90) raw = beta;
      else if (angle === -90 || angle === 270) raw = -beta;
      else raw = gamma;

      this.lastRawAngle = raw;
      this.tiltAvailable = true;
      const centered = raw - this.centerAngle;
      // Map +-20 degrees to -1..+1 for effortless mobile tilt response
      this.tiltRaw = Math.max(-1, Math.min(1, centered / 20));
    };

    window.addEventListener('keydown', this.boundKeyDown, { passive: false });
    window.addEventListener('keyup', this.boundKeyUp);
    window.addEventListener('deviceorientation', this.boundOrientation);
  }

  applySettings(settings: GameSettings): void {
    this.mode = settings.controlMode;
    this.sensitivity = settings.tiltSensitivity;
    this.deadzone = settings.tiltDeadzone;
    this.centerAngle = settings.tiltCenterBeta;
  }

  calibrateTilt(): number {
    this.centerAngle = this.lastRawAngle;
    return this.centerAngle;
  }

  resetTransientInputs(): void {
    this.touchSteer = 0;
    this.touchFireLeft = false;
    this.touchFireRight = false;
    this.touchFireForward = false;
    this.touchNitro = false;
    this.touchBrake = false;
    this.pointerFireLeft = false;
    this.pointerFireRight = false;
    this.currentSteer = 0;
  }

  isTiltAvailable(): boolean {
    return this.tiltAvailable;
  }

  async requestTiltPermission(): Promise<boolean> {
    const dev = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof dev.requestPermission === 'function') {
      try {
        const res = await dev.requestPermission();
        return res === 'granted';
      } catch {
        return false;
      }
    }
    return true;
  }

  setTouchSteer(val: number): void {
    this.touchSteer = Math.max(-1, Math.min(1, val));
  }

  setTouchFire(sector: 'left' | 'right' | 'forward', active: boolean): void {
    if (sector === 'left') this.touchFireLeft = active;
    else if (sector === 'right') this.touchFireRight = active;
    else this.touchFireForward = active;
  }

  setTouchNitro(active: boolean): void {
    this.touchNitro = active;
  }

  setTouchBrake(active: boolean): void {
    this.touchBrake = active;
  }

  setPointerFire(side: 'left' | 'right' | 'none'): void {
    this.pointerFireLeft = side === 'left';
    this.pointerFireRight = side === 'right';
  }

  sample(): InputSnapshot {
    let kbSteer = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kbSteer -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kbSteer += 1;

    let steerTarget = 0;
    if (kbSteer !== 0) {
      steerTarget = kbSteer;
    } else if (this.mode === 'tilt' && this.tiltAvailable && Math.abs(this.touchSteer) < 0.05) {
      const mag = Math.abs(this.tiltRaw);
      if (mag > this.deadzone) {
        const norm = (mag - this.deadzone) / (1 - this.deadzone);
        steerTarget = Math.sign(this.tiltRaw) * Math.min(1, norm * this.sensitivity);
      }
    } else {
      steerTarget = this.touchSteer;
    }

    // Crisp, agile steering response with instant counter-steer snap
    const reversing =
      steerTarget !== 0 &&
      this.currentSteer !== 0 &&
      Math.sign(steerTarget) !== Math.sign(this.currentSteer);
    const rate = reversing ? 0.72 : steerTarget === 0 ? 0.55 : 0.52;
    this.currentSteer += (steerTarget - this.currentSteer) * rate;
    if (Math.abs(this.currentSteer) < 0.008) this.currentSteer = 0;

    return {
      steer: this.currentSteer,
      fireLeft: this.keys.has('KeyQ') || this.touchFireLeft || this.pointerFireLeft,
      fireRight: this.keys.has('KeyE') || this.touchFireRight || this.pointerFireRight,
      fireForward: this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.keys.has('KeyF') || this.touchFireForward,
      nitro: this.keys.has('Space') || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchNitro,
      brake: this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touchBrake,
    };
  }

  dispose(): void {
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('deviceorientation', this.boundOrientation);
  }
}
