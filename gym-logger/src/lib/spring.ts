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

/** Stiler per element for én verdi av fjæra. Styles per element for one value of the spring. */
export type SpringRender = (value: number, velocity: number) => Array<[HTMLElement | null | undefined, Record<string, string>]>;

const FPS = 60;

/**
 * Regner ut hele fjærbanen på forhånd (60 punkter i sekundet) fra en posisjon og fart. Samples the whole spring
 * path ahead of time (60 points a second) from a position and velocity.
 */
export function sampleSpring(from: number, velocity: number, target: number, cfg: Required<SpringConfig>, precision = 0.5) {
  const values = [from];
  const velocities = [velocity];
  let x = from;
  let v = velocity;
  for (let i = 0; i < FPS * 3; i++) {
    [x, v] = stepSpring(x, v, target, 1 / FPS, cfg);
    if (Math.abs(x - target) < precision && Math.abs(v) < precision * 10) break;
    values.push(x);
    velocities.push(v);
  }
  values.push(target);
  velocities.push(0);
  return { values, velocities };
}

/**
 * En verdi som drives av en fjær. `to()` kan kalles når som helst: den fortsetter fra nåværende posisjon og fart,
 * så bevegelsen aldri hopper.
 *
 * Ytelse (2.16.1): fjærbanen regnes ut på forhånd og spilles av som nøkkelbilder med Web Animations, slik at
 * telefonens grafikkbrikke (compositor) tegner den, ikke JavaScript. Da går den jevnt i 60/120 bilder i sekundet selv
 * når appen samtidig tegner en ny side. Mens fingeren drar, skrives stilen direkte (1:1).
 *
 * A value driven by a spring; `to()` can be called at any time and carries on from the current position and
 * velocity. Performance (2.16.1): the path is sampled ahead and played as Web Animations keyframes, so the
 * compositor runs it rather than JavaScript, staying smooth while the app renders a new page. While the finger
 * drags, styles are written directly (1:1).
 */
export class Spring {
  private base: number;
  private baseVelocity = 0;
  target: number;
  private path: { values: number[]; velocities: number[] } | null = null;
  private anims: Animation[] = [];
  private started = 0;
  private restTimer: ReturnType<typeof setTimeout> | null = null;
  private onRest?: () => void;

  constructor(
    value: number,
    private render: SpringRender,
    /** Hvor nær målet regnes som framme. How close counts as arrived. */
    private precision = 0.5,
  ) {
    this.base = value;
    this.target = value;
  }

  get running() {
    return this.path !== null;
  }

  /** Posisjonen på skjermen akkurat nå (også midt i en animasjon). The on-screen value right now. */
  get value(): number {
    return this.sample()[0];
  }

  /** Fart i enheter per sekund akkurat nå. Velocity in units per second right now. */
  get velocity(): number {
    return this.sample()[1];
  }

  set velocity(v: number) {
    if (!this.path) this.baseVelocity = v;
  }

  private sample(): [number, number] {
    const p = this.path;
    if (!p) return [this.base, this.baseVelocity];
    const ms = this.anims[0]?.currentTime;
    const t = typeof ms === 'number' ? ms : performance.now() - this.started;
    const f = Math.max(0, (t / 1000) * FPS);
    const i = Math.floor(f);
    if (i >= p.values.length - 1) return [p.values[p.values.length - 1], 0];
    const k = f - i;
    return [p.values[i] + (p.values[i + 1] - p.values[i]) * k, p.velocities[i] + (p.velocities[i + 1] - p.velocities[i]) * k];
  }

  private paint(value: number, velocity: number) {
    for (const [el, style] of this.render(value, velocity)) if (el) Object.assign(el.style, style);
  }

  private clear() {
    for (const a of this.anims) a.cancel();
    this.anims = [];
    this.path = null;
    if (this.restTimer) clearTimeout(this.restTimer);
    this.restTimer = null;
  }

  /** Hopp rett dit, uten bevegelse (f.eks. mens fingeren drar). Jump there with no motion (e.g. while dragging). */
  set(value: number, velocity = 0) {
    this.onRest = undefined;
    // Skriv stilen før animasjonen fjernes, så ingenting blinker. Write the style before removing the animation.
    this.paint(value, velocity);
    this.clear();
    this.base = value;
    this.baseVelocity = velocity;
    this.target = value;
  }

  /**
   * Fjær mot `target`. `velocity` overstyrer farten (fingerens fart når den slipper). Med redusert bevegelse hopper
   * den rett til målet. Spring to `target`; `velocity` overrides the current velocity (the finger's at release).
   */
  to(target: number, opts: SpringConfig & { velocity?: number; onRest?: () => void } = {}) {
    const [from, v0] = this.sample();
    const velocity = opts.velocity ?? v0;
    const cfg = { ...SPRINGS.default, ...pick(opts) };
    this.set(from, velocity);
    this.target = target;
    this.onRest = opts.onRest;
    const path = sampleSpring(from, velocity, target, cfg, this.precision);
    const canAnimate = typeof Element !== 'undefined' && typeof Element.prototype.animate === 'function';
    if (prefersReducedMotion() || !canAnimate || path.values.length <= 2) {
      this.set(target);
      this.onRest = opts.onRest;
      return this.rest();
    }
    const duration = ((path.values.length - 1) * 1000) / FPS;
    const frames = path.values.map((v, i) => this.render(v, path.velocities[i]));
    this.path = path;
    this.started = performance.now();
    this.anims = frames[0].flatMap(([el], j) =>
      el
        ? [
            el.animate(
              frames.map((f) => f[j][1]),
              { duration, easing: 'linear', fill: 'forwards' },
            ),
          ]
        : [],
    );
    // Ferdig: skriv sluttstilen og ta bort animasjonen. Done: commit the end style and drop the animation.
    this.restTimer = setTimeout(() => {
      const cb = this.onRest;
      this.set(target);
      this.onRest = cb;
      this.rest();
    }, duration + 20);
  }

  /** Stopp der den er nå (gripes av fingeren). Stop where it is now (grabbed by the finger). */
  stop() {
    const [v, vel] = this.sample();
    this.set(v, vel);
  }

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
