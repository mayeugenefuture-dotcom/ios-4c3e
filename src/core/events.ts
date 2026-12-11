/**
 * 简单的类型化事件总线。
 *
 * 用法：
 *   type AppEvents = { 'scene:change': { name: string; params?: unknown }; 'audio:mute': boolean };
 *   const bus = new EventBus<AppEvents>();
 *   const off = bus.on('audio:mute', (muted) => { ... });
 *   bus.emit('audio:mute', true);
 *   off();
 */
export type Listener<T> = (payload: T) => void;

export class EventBus<Events extends Record<string, unknown>> {
  private listeners = new Map<keyof Events, Set<Listener<never>>>();

  /** 订阅事件，返回取消订阅函数 */
  on<K extends keyof Events>(type: K, fn: Listener<Events[K]>): () => void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(fn as Listener<never>);
    return () => this.off(type, fn);
  }

  /** 订阅一次 */
  once<K extends keyof Events>(type: K, fn: Listener<Events[K]>): () => void {
    const off = this.on(type, (p) => {
      off();
      fn(p);
    });
    return off;
  }

  /** 取消订阅 */
  off<K extends keyof Events>(type: K, fn: Listener<Events[K]>): void {
    this.listeners.get(type)?.delete(fn as Listener<never>);
  }

  /** 派发事件（监听器内部抛错不会影响其他监听器，错误打印到 console） */
  emit<K extends keyof Events>(type: K, payload: Events[K]): void {
    const set = this.listeners.get(type);
    if (!set) return;
    for (const fn of [...set]) {
      try {
        (fn as Listener<Events[K]>)(payload);
      } catch (err) {
        console.error(`[EventBus] listener for "${String(type)}" threw`, err);
      }
    }
  }

  /** 清空某类或全部监听 */
  clear(type?: keyof Events): void {
    if (type === undefined) this.listeners.clear();
    else this.listeners.delete(type);
  }

  /** 某事件当前的监听数量 */
  listenerCount(type: keyof Events): number {
    return this.listeners.get(type)?.size ?? 0;
  }
}

/**
 * 应用级通用事件（场景切换等）。
 * 其他模块可通过声明合并扩展：
 *   declare module '../core/events' { interface AppEvents { 'save:changed': void } }
 */
export interface AppEvents extends Record<string, unknown> {
  /** 请求切换场景 */
  'scene:change': { name: string; params?: unknown };
  /** 静音开关 */
  'audio:mute': boolean;
  /** 应用切到后台/回到前台 */
  'app:visibility': { visible: boolean };
}

/** 全局应用事件总线 */
export const appEvents = new EventBus<AppEvents>();
