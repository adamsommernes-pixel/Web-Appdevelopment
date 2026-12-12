/*
 * Fjærer og bevegelsesfysikk (2.16, Apples «Designing Fluid Interfaces», WWDC 2018).
 * Alt som beveger seg etter en berøring bruker en fjær: den starter fra der tingen faktisk er på skjermen, tar over
 * fingerens fart, og kan gripes og snus når som helst. Ingen faste varigheter.
 *
 * Springs and motion physics (2.16, after Apple's "Designing Fluid Interfaces"). Everything that moves after a
 * touch uses a spring: it starts from where the thing is on screen, inherits the finger's velocity and can be
 * grabbed and reversed at any moment. No fixed durations.
 *
 * Damping 1 = critically damped (no bounce, the default). Below 1 overshoots: only after a flick or throw.
 * Response = roughly how many seconds the value takes to get there (not a duration).
 */

export interface SpringConfig {
  /** 1 = ingen sprett (standard); 0.8 = litt sprett etter et kast. 1 = no bounce; 0.8 = a little after a flick. */
  damping?: number;
  /** Sekunder, omtrent. Seconds, roughly. */
  response?: number;
}

/** Standardfjærer. Default springs, from Apple's table. */
export const SPRINGS = {
  /** Det meste: flytte noe, åpne et ark uten kast. Most things: moving, presenting without a flick. */
  default: { damping: 1, response: 0.35 },
  /** Raskt og stramt: knappetrykk, små markører. Quick and tight: presses, small indicators. */
  snappy: { damping: 1, response: 0.25 },
  /** Etter et kast: arket eller linsen lander med litt liv. After a flick: lands with a little life. */
  momentum: { damping: 0.8, response: 0.35 },
} satisfies Record<string, Required<SpringConfig>>;

export function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Ett steg av fjæra (masse 1). Stivhet og demping regnes ut fra respons og dempingsgrad, som i SwiftUI.
 * One step of the spring (mass 1). Stiffness and damping come from response and damping ratio, as in SwiftUI.
 */
export function stepSpring(x: number, v: number, target: number, dt: number, cfg: Required<SpringConfig>): [number, number] {
  const k = ((2 * Math.PI) / cfg.response) ** 2;
  const c = (4 * Math.PI * cfg.damping) / cfg.response;
  // Små delsteg holder det stabilt også når en ramme kommer sent. Small sub-steps stay stable on a late frame.
  const steps = Math.max(1, Math.ceil(dt / 0.004));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    const a = -k * (x - target) - c * v;
    v += a * h;
    x += v * h;
  }
  return [x, v];
}

/**
 * En verdi som drives av en fjær. `to()` kan kalles når som helst: den fortsetter fra nåværende posisjon og fart,
 * så bevegelsen aldri hopper. A value driven by a spring; `to()` can be called at any time and carries on from the
 * current position and velocity, so motion never jumps.
 */
export class Spring {
  value: number;
  /** Fart i enheter per sekund. Velocity in units per second. */
  velocity = 0;
  target: number;
  private cfg: Required<SpringConfig> = SPRINGS.default;
  private raf = 0;
  private last = 0;
  private onRest?: () => void;

  constructor(
    value: number,
    private onUpdate: (value: number, velocity: number) => void,
    /** Hvor nær målet regnes som framme. How close counts as arrived. */
    private precision = 0.5,
  ) {
    this.value = value;
    this.target = value;
  }

  get running() {
    return this.raf !== 0;
  }

  /** Hopp rett dit, uten bevegelse (f.eks. mens fingeren drar). Jump there with no motion (e.g. while dragging). */
  set(value: number, velocity = 0) {
    this.stop();
    this.value = value;
    this.target = value;
    this.velocity = velocity;
    this.onUpdate(value, velocity);
  }

  /**
   * Fjær mot `target`. `velocity` overstyrer farten (fingerens fart når den slipper). Med redusert bevegelse hopper
   * den rett til målet. Spring to `target`; `velocity` overrides the current velocity (the finger's at release).
   */
  to(target: number, opts: SpringConfig & { velocity?: number; onRest?: () => void } = {}) {
    this.target = target;
    this.cfg = { ...SPRINGS.default, ...pick(opts) };
    if (opts.velocity !== undefined) this.velocity = opts.velocity;
    this.onRest = opts.onRest;
    if (prefersReducedMotion() || typeof requestAnimationFrame !== 'function') {
      this.set(target);
      return this.rest();
    }
    if (!this.raf) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.tick);
    }
  }

  /** Stopp der den er nå (gripes av fingeren). Stop where it is now (grabbed by the finger). */
  stop() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.onRest = undefined;
  }

  private tick = (now: number) => {
    // Maks 64 ms per ramme: en fane i bakgrunnen skal ikke gi et kjempehopp. Cap a frame at 64 ms.
    const dt = Math.min(0.064, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    [this.value, this.velocity] = stepSpring(this.value, this.velocity, this.target, dt, this.cfg);
    const settled = Math.abs(this.value - this.target) < this.precision && Math.abs(this.velocity) < this.precision * 10;
    if (settled) {
      this.value = this.target;
      this.velocity = 0;
      this.raf = 0;
      this.onUpdate(this.value, 0);
      return this.rest();
    }
    this.onUpdate(this.value, this.velocity);
    this.raf = requestAnimationFrame(this.tick);
  };

  private rest() {
    const cb = this.onRest;
    this.onRest = undefined;
    cb?.();
  }
}

function pick({ damping, response }: SpringConfig): SpringConfig {
  const out: SpringConfig = {};
  if (damping !== undefined) out.damping = damping;
  if (response !== undefined) out.response = response;
  return out;
}

/**
 * Følger fingeren de siste ~100 ms og gir farten når den slipper (enheter per sekund).
 * Tracks the pointer over the last ~100 ms and gives its velocity at release (units per second).
 */
export class VelocityTracker {
  private samples: { t: number; x: number }[] = [];

  add(x: number, t = performance.now()) {
    this.samples.push({ t, x });
    while (this.samples.length > 2 && t - this.samples[0].t > 100) this.samples.shift();
  }

  reset() {
    this.samples = [];
  }

  velocity(now = performance.now()): number {
    const s = this.samples;
    if (s.length < 2) return 0;
    const last = s[s.length - 1];
    // Holdt fingeren stille før den slapp, er farten null. A finger that stopped before release has no velocity.
    if (now - last.t > 80) return 0;
    const first = s[0];
    const dt = (last.t - first.t) / 1000;
    return dt > 0 ? (last.x - first.x) / dt : 0;
  }
}

/**
 * Hvor langt noe ville glidd med farten det har, før det stopper av seg selv (som rulling på iPhone).
 * How far something would coast with its velocity before stopping by itself (like iPhone scrolling).
 */
export function project(velocity: number, decelerationRate = 0.998): number {
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate);
}

/**
 * Gummistrikk forbi kanten: jo lenger du drar, jo mer motstand. Rubber-banding past an edge: progressive resistance.
 */
export function rubberband(overshoot: number, dimension: number, constant = 0.55): number {
  if (dimension <= 0) return 0;
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

export function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}

/** Nærmeste av flere stoppunkter. The nearest of several snap points. */
export function nearest(value: number, points: number[]): number {
  return points.reduce((best, p) => (Math.abs(p - value) < Math.abs(best - value) ? p : best), points[0]);
}
