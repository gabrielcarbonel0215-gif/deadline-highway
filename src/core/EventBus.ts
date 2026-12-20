import type { GameEventMap } from './Types';

type Listener<K extends keyof GameEventMap> = (payload: GameEventMap[K]) => void;

export class EventBus {
  private listeners = new Map<keyof GameEventMap, Set<(payload: unknown) => void>>();

  on<K extends keyof GameEventMap>(event: K, listener: Listener<K>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    const fn = listener as (payload: unknown) => void;
    set.add(fn);
    return () => this.off(event, listener);
  }

  off<K extends keyof GameEventMap>(event: K, listener: Listener<K>): void {
    this.listeners.get(event)?.delete(listener as (payload: unknown) => void);
  }

  emit<K extends keyof GameEventMap>(event: K, payload: GameEventMap[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const listener of set) {
      listener(payload);
    }
  }

  clear(): void {
    this.listeners.clear();
  }
}
