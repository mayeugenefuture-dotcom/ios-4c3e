/**
 * 场景接口与场景管理器。
 * - SceneManager 负责：requestAnimationFrame 主循环、画布尺寸/DPR 适配（letterbox）、
 *   将 Pointer Events（兼容鼠标与触屏）转换为 1280x720 逻辑坐标并分发给当前场景。
 * - 场景的 render 收到的 ctx 已设置好变换，直接按逻辑像素绘制即可，绘制区域被裁剪到逻辑画面内。
 */
import { appEvents } from './events';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from './types';
import { computeViewport, cssToLogical, inLogicalBounds, type Viewport } from './viewport';

/** 场景约定：x, y 均为逻辑坐标（0~1280, 0~720） */
export interface Scene {
  /** 进入场景（params 由 SceneManager.goto 透传） */
  enter?(params?: unknown): void;
  /** 离开场景 */
  exit?(): void;
  /** 每帧逻辑更新（dt 秒，已截断到 maxDt） */
  update(dt: number): void;
  /** 每帧绘制 */
  render(ctx: CanvasRenderingContext2D): void;
  onPointerDown?(x: number, y: number): void;
  onPointerMove?(x: number, y: number): void;
  onPointerUp?(x: number, y: number): void;
}

/** 场景工厂：每次 goto 时创建新实例 */
export type SceneFactory = () => Scene;

export interface SceneManagerOptions {
  /** 单帧最大 dt（秒），默认 0.1 */
  maxDt?: number;
  /** letterbox 黑边颜色 */
  barColor?: string;
}

export class SceneManager {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  private factories = new Map<string, SceneFactory>();
  private current: Scene | null = null;
  private currentName: string | null = null;
  private vp: Viewport;
  private rafId = 0;
  private lastTime = -1;
  private running = false;
  private activePointer: number | null = null;
  private readonly maxDt: number;
  private readonly barColor: string;
  private readonly cleanup: Array<() => void> = [];

  constructor(canvas: HTMLCanvasElement, opts: SceneManagerOptions = {}) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context not available');
    this.canvas = canvas;
    this.ctx = ctx;
    this.maxDt = opts.maxDt ?? 0.1;
    this.barColor = opts.barColor ?? '#000';
    this.vp = computeViewport(1, 1);
    this.resize();
    this.bindEvents();
  }

  /** 注册场景 */
  register(name: string, factory: SceneFactory): this {
    this.factories.set(name, factory);
    return this;
  }

  /** 切换到已注册的场景，或直接传入场景实例 */
  goto(target: string | Scene, params?: unknown): void {
    let next: Scene;
    let name: string | null = null;
    if (typeof target === 'string') {
      const f = this.factories.get(target);
      if (!f) throw new Error(`Scene "${target}" not registered`);
      next = f();
      name = target;
    } else {
      next = target;
    }
    this.current?.exit?.();
    this.activePointer = null;
    this.current = next;
    this.currentName = name;
    next.enter?.(params);
  }

  /** 当前场景名（直接传实例切换时为 null） */
  get sceneName(): string | null {
    return this.currentName;
  }

  /** 当前视口（只读） */
  get viewport(): Readonly<Viewport> {
    return this.vp;
  }

  /** 开始主循环 */
  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = -1;
    this.rafId = requestAnimationFrame(this.frame);
  }

  /** 停止主循环 */
  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }

  /** 销毁：停止循环并解绑所有监听 */
  destroy(): void {
    this.stop();
    this.current?.exit?.();
    this.current = null;
    for (const fn of this.cleanup.splice(0)) fn();
  }

  /** 根据当前 CSS 尺寸与 DPR 重设画布像素尺寸 */
  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.vp = computeViewport(rect.width || window.innerWidth, rect.height || window.innerHeight, dpr);
    const pw = Math.round(this.vp.cssWidth * dpr);
    const ph = Math.round(this.vp.cssHeight * dpr);
    if (this.canvas.width !== pw) this.canvas.width = pw;
    if (this.canvas.height !== ph) this.canvas.height = ph;
  }

  private frame = (now: number): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.frame);
    const dt = this.lastTime < 0 ? 0 : Math.min((now - this.lastTime) / 1000, this.maxDt);
    this.lastTime = now;
    const scene = this.current;
    if (scene) scene.update(dt);
    this.draw();
  };

  private draw(): void {
    const { ctx, vp } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = this.barColor;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    const s = vp.scale * vp.dpr;
    ctx.setTransform(s, 0, 0, s, vp.offsetX * vp.dpr, vp.offsetY * vp.dpr);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    ctx.clip();
    this.current?.render(ctx);
    ctx.restore();
  }

  private toLogical(e: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return cssToLogical(this.vp, e.clientX - rect.left, e.clientY - rect.top);
  }

  private listen<E extends Event>(
    target: HTMLElement | Window | Document,
    type: string,
    fn: (e: E) => void,
    opts?: AddEventListenerOptions,
  ): void {
    const h = fn as unknown as EventListener;
    target.addEventListener(type, h, opts);
    this.cleanup.push(() => target.removeEventListener(type, h, opts));
  }

  private bindEvents(): void {
    const c = this.canvas;

    this.listen(c, 'pointerdown', (e: PointerEvent) => {
      // 只跟踪一个主指针，忽略多指
      if (this.activePointer !== null && this.activePointer !== e.pointerId) return;
      const p = this.toLogical(e);
      if (!inLogicalBounds(p.x, p.y)) return;
      e.preventDefault();
      this.activePointer = e.pointerId;
      try {
        c.setPointerCapture(e.pointerId);
      } catch {
        /* 某些 WebView 不支持，忽略 */
      }
      this.current?.onPointerDown?.(p.x, p.y);
    });

    this.listen(c, 'pointermove', (e: PointerEvent) => {
      // 鼠标悬停（未按下）也分发 move，便于桌面端 hover 提示；触屏只在按下后分发
      if (this.activePointer === null ? e.pointerType !== 'mouse' : this.activePointer !== e.pointerId) return;
      const p = this.toLogical(e);
      this.current?.onPointerMove?.(p.x, p.y);
    });

    const up = (e: PointerEvent): void => {
      if (this.activePointer !== e.pointerId) return;
      this.activePointer = null;
      const p = this.toLogical(e);
      this.current?.onPointerUp?.(p.x, p.y);
    };
    this.listen(c, 'pointerup', up);
    this.listen(c, 'pointercancel', up);

    this.listen(c, 'contextmenu', (e: Event) => e.preventDefault());
    // 阻止 iOS 双指缩放手势
    this.listen(document, 'gesturestart', (e: Event) => e.preventDefault());

    this.listen(window, 'resize', () => this.resize());
    this.listen(window, 'orientationchange', () => this.resize());

    this.listen(document, 'visibilitychange', () => {
      const visible = document.visibilityState === 'visible';
      this.lastTime = -1; // 回到前台时不产生巨大 dt
      appEvents.emit('app:visibility', { visible });
    });
  }
}
