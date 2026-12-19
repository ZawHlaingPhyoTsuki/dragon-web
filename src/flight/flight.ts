import { Axes, M, V } from "../core/geometry.ts";
import { Journey, Pose, FlightCamera } from "./journey.ts";
import type { Land } from "../world/land.ts";
import { Bound } from "../world/sites.ts";
import { Passage } from "../world/passage.ts";
import { Wyrm } from "../world/wyrm.ts";

export interface Input {
  bank: number;
  climb: number;
  drive: number;
  brake: number;
  beat: number;
  lookX: number;
  lookY: number;
}

export function emptyInput(): Input {
  return { bank: 0, climb: 0, drive: 0, brake: 0, beat: 0, lookX: 0, lookY: 0 };
}

export function inputActive(i: Input): boolean {
  return M.abs(i.bank) + M.abs(i.climb) + i.drive + i.brake + i.beat > 0.12;
}

export interface GateLike { p: V; ax: Axes; size: number; }
export interface ArchLike { p: V; ax: Axes; thick: number; radius: number; high: number; }

export enum FlightState { Perched, Leap, Guided, Free, Landing }

export class Flight {
  mode: FlightState = FlightState.Perched;
  pose: Pose = new Pose();
  camera: FlightCamera = new FlightCamera();
  cinematic = 0;
  elapsed = 0;
  zoom = 0;
  paused = false;
  help = false;
  /** Guided-ride time (s) to hold the frame at, like the original's capture stills; < 0 = off. */
  still = -1;

  readonly ground: Land;
  readonly obstacles: Bound[] = [];
  readonly spans: ArchLike[] = [];
  readonly gates: GateLike[] = [];

  private time = 0;
  private camYaw = 0;
  private camPitch = 0;
  private camBank = 0;
  private orbit = 0;
  private tilt = 0;
  private turnRate = 0;
  private pitchRate = 0;
  private wingForce = 0;
  private flapTime = 0;
  private airTime = 0;
  private blocked = 0;
  private skyFov = 54;
  private camBack = 21;
  private camRise = 4.82;
  private gameMix = 0;
  private extension = 1;
  private boomElevation = 0;
  private priorRoot: V = V.Zero;
  private priorRay: V = V.Zero;
  private departureGaze: V = V.Zero;
  private landmarks = 0;
  private firstRock = 0;
  private rockPitch = 0;
  private from: FlightCamera = new FlightCamera();
  private onLedge: Pose = new Pose();
  private steering = false;

  // Steering/assist state
  assist = false;
  comfort = false;
  invert = false;
  ultra = false;
  visited = 0;
  bell = -1;
  bellTime = 20;
  veil = 0;
  noticeTime = 30;
  notice = "";
  private throttle = 0;
  private brakes = 0;
  private wingPress = 0;
  private releasePitch = 0;
  private calm = 0;
  private linePitch = 0;
  private lineRate = 0;
  private lineRoll = 0;
  private lineSpeed = 0;
  private guideMix = 0;
  private leftGuard = 0;
  private rightGuard = 0;

  // Framing state
  private framePoints: V[] = Array.from({ length: 20 }, () => V.Zero);
  private extraView = 0;
  private frameLift = 0;
  private viewReserve = 0;
  private lastField = 54;
  private retreat = 0;
  private priorView: V = V.Zero;
  private probe: Wyrm;

  constructor(
    terrain: Land,
    town?: { gates?: GateLike[]; solids?: Bound[] } | null,
    gorge?: { arches?: ArchLike[]; solids?: Bound[] } | null,
    trees?: { trees?: { p: V; size: number }[] } | null,
  ) {
    this.ground = terrain;
    this.probe = new Wyrm(terrain, {} as any);
    this.gates = town?.gates ? [...town.gates] : [];
    if (town?.solids) this.obstacles.push(...town.solids);
    this.spans = gorge?.arches ? [...gorge.arches] : [];
    this.firstRock = this.obstacles.length;
    if (gorge?.solids) this.obstacles.push(...gorge.solids);
    this.landmarks = this.obstacles.length;
    if (trees?.trees) {
      for (const plant of trees.trees) this.obstacles.push(new Bound(plant.p, 0.643 * plant.size, plant.size * 11.58));
    }
    this.reset();
  }

  get Skimming(): number { return M.s(21, 4, this.pose.p.y - this.ground.floor(this.pose.p)); }
  get Found(): number {
    let n = 0;
    for (let b = 0; b < 6; b++) if ((this.visited & (1 << b)) !== 0) n++;
    return n;
  }
  tell(info: string): void { this.notice = info; this.noticeTime = 0; }

  reset(): void {
    this.mode = FlightState.Perched;
    this.time = this.elapsed = 0;
    this.steering = false;
    this.visited = 0; this.bell = -1; this.bellTime = 20; this.veil = 0; this.guideMix = this.releasePitch = 0;
    this.throttle = this.brakes = 0; this.wingPress = 0; this.leftGuard = this.rightGuard = 0;
    this.calm = this.comfort ? 1 : 0; this.frameLift = 0; this.extraView = 0; this.viewReserve = 0; this.retreat = 0; this.lastField = 54;
    this.cinematic = 0; this.pose = Journey.at(0); this.camera = Journey.shot(this.pose);
    this.camYaw = this.camPitch = this.camBank = this.orbit = this.tilt = this.turnRate = this.pitchRate = this.wingForce = this.flapTime = this.airTime = this.blocked = 0;
    this.skyFov = 54; this.camBack = 21; this.camRise = 4.82; this.gameMix = 0; this.paused = this.help = false; this.extension = 1; this.boomElevation = this.zoom = 0;
  }

  takeOff(): void {
    if (this.mode === FlightState.Landing) { this.reset(); }
    if (this.mode !== FlightState.Perched) return;
    this.help = this.paused = false; this.mode = FlightState.Leap; this.cinematic = 2.41;
    this.from = this.copyCamera(this.camera); this.onLedge = this.copyPose(this.pose); this.elapsed = 0;
  }

  tour(): void {
    if (this.mode === FlightState.Guided) { this.release(); return; }
    this.reset(); this.mode = FlightState.Guided;
  }

  private release(): void {
    if (this.cinematic < 3.98) { this.takeFromPerch(); return; }
    const ray = this.pose.p.sub(this.camera.p);
    this.from = this.copyCamera(this.camera); this.departureGaze = this.camera.axis.f.scale(ray.len).sub(ray);
    this.priorRoot = this.pose.p; this.priorRay = this.camera.p.sub(this.pose.p);
    this.boomElevation = M.atan(this.priorRay.y, this.priorRay.flat.len);
    this.releasePitch = this.mode === FlightState.Leap && !this.assist ? 1 : 0;
    this.mode = FlightState.Free; this.elapsed = 0; this.skyFov = this.lastField = this.camera.fov; this.turnRate = this.pose.turn;
    this.throttle = this.brakes = 0; this.wingPress = 0;
    this.camRise = 4.68; this.camBack = M.root(M.max(1, ray.len2 - this.camRise * this.camRise));
    this.camYaw = M.atan(ray.x, ray.z);
    this.camPitch = M.atan(ray.y, ray.flat.len) + M.atan(this.camRise, this.camBack);
    this.camBank = this.pose.bank * 0.29;
    this.wingForce = this.pose.flap; this.flapTime = this.pose.phase; this.gameMix = 0;
  }

  private takeFromPerch(): void {
    if (this.cinematic < 2.41) { this.mode = FlightState.Perched; this.takeOff(); } else { this.mode = FlightState.Leap; this.elapsed = 1; }
  }

  orbitBy(yaw: number, pitch: number): void {
    if (this.mode !== FlightState.Free || this.paused) return;
    this.orbit = M.wrap(this.orbit + yaw); this.tilt = M.limit(this.tilt - pitch, -0.977, 1.12); this.steering = true;
  }
  center(): void { this.steering = false; }

  static blend(a: FlightCamera, b: FlightCamera, k: number): FlightCamera {
    const c = new FlightCamera();
    c.p = V.lerp(a.p, b.p, k);
    c.fov = M.lerp(a.fov, b.fov, k);
    c.axis = Axes.fromBasis(V.lerp(a.axis.f, b.axis.f, k), V.lerp(a.axis.u, b.axis.u, k));
    return c;
  }

  private copyCamera(c: FlightCamera): FlightCamera {
    const n = new FlightCamera();
    n.p = c.p; n.axis = c.axis; n.fov = c.fov;
    return n;
  }
  private copyPose(p: Pose): Pose {
    const n = new Pose();
    Object.assign(n, p);
    n.p = p.p;
    return n;
  }

  step(input: Input, dt: number): void {
    if (this.paused) return;
    this.time += dt; this.elapsed += dt; this.bellTime += dt; this.noticeTime += dt;
    this.calm = M.damp(this.calm, this.comfort ? 1 : 0, 7.2, dt);
    if (this.mode === FlightState.Landing) { this.landing(dt); return; }
    if (this.mode === FlightState.Perched) {
      const sway = 0.5 - 0.5 * M.cos(this.elapsed * 0.31);
      this.pose = Journey.at(0.081 + 1.68 * sway);
      this.camera = Journey.shot(this.pose);
      this.pose.time = this.time; this.pose.phase = 1.12 + this.time * 2.1;
      this.camera = this.checkCamera(this.camera);
      this.stabilize();
      return;
    }
    if (this.mode === FlightState.Leap || this.mode === FlightState.Guided) {
      const holding = this.mode === FlightState.Guided && this.still >= 0;
      this.cinematic = holding ? this.still : this.cinematic + dt;
      this.pose = Journey.at(this.cinematic);
      this.camera = Journey.shot(this.pose);
      if (this.mode === FlightState.Leap) {
        const progress = M.s(0, 0.53, this.elapsed);
        this.pose.time = this.time;
        this.pose.pitch = M.lerp(this.onLedge.pitch, this.pose.pitch, progress);
        this.pose.p = V.lerp(this.onLedge.p, this.pose.p, progress);
        this.pose.squat *= progress;
        this.pose.flap *= progress; this.pose.spread *= progress;
        this.camera = Flight.blend(this.from, this.camera, M.s(0, 0.86, this.elapsed));
        if ((this.cinematic >= 4.3 && inputActive(input)) || this.cinematic >= 6.25) this.release();
      } else if (!holding && (inputActive(input) || this.cinematic >= Journey.Seconds)) this.release();
      this.visit();
      this.stabilize();
      return;
    }
    this.guardWings(dt);
    this.rockPitch = this.readOutcrops();
    this.guide(input, dt);
    this.throttle = M.damp(this.throttle, input.drive, 5.7, dt); this.brakes = M.damp(this.brakes, input.brake, 7.8, dt);
    this.wingPress = M.max(0, this.wingPress - dt);
    if (input.beat > 0.42) this.wingPress = 0.7;
    input.beat = M.max(input.beat, M.s(0.022, 0.27, this.wingPress));
    input.drive = this.throttle; input.brake = this.brakes;
    let dtStep = dt;
    while (dtStep > 0.00001) {
      const step = M.min(1 / 120, dtStep);
      this.updateAir(input, step); dtStep -= step;
    }
    this.follow(input, dt);
    this.visit();
  }

  private visit(): void {
    if (this.pose.p.z < 544 || this.pose.p.z > 1807) return;
    for (let j = 0; j < 6; j++) {
      if ((this.visited & (1 << j)) !== 0) continue;
      const q = this.pose.p.sub(Passage.Center[j]);
      const r = Passage.Radius[j];
      if (M.abs(q.z) > M.max(3.5, r * 0.194) || q.x * q.x + q.y * q.y > r * r) continue;
      this.bellTime = 0; this.bell = j; this.visited |= 1 << j;
    }
  }

  private guide(control: Input, dt: number): void {
    const z = this.pose.p.z;
    const dist = M.abs(this.pose.p.x - Journey.route(z));
    let target = 0;
    if (this.assist && z > 25 && z < 2271 && dist < 84) {
      const refTime = Passage.timeAt(z);
      const center = Journey.point(refTime);
      const normal = Journey.point(refTime + 0.13).sub(Journey.point(refTime - 0.13));
      const dif = this.pose.p.y - center.y;
      const face = M.wrap(M.atan(normal.x, normal.z) - this.pose.yaw);
      const manual = M.max(M.abs(control.bank), M.max(M.abs(control.climb), control.beat));
      target = M.s(81, 40, dist) * M.s(87, 37, M.abs(dif)) * M.s(1.269, 0.65, M.abs(face)) * M.s(2270, 2220, z) * M.s(0.616, 0.097, manual);
      const look = refTime + 0.236;
      const f0 = Journey.point(look - 0.127).sub(Journey.point(look - 0.391));
      const f1 = Journey.point(look + 0.391).sub(Journey.point(look + 0.127));
      const velocity = normal.len / 0.26;
      const gain = M.limit(this.pose.speed / M.max(26, velocity), 0.53, 1.593);
      const curvature = (M.atan(f1.x, f1.z) - M.atan(f0.x, f0.z)) / 0.518;
      const lateral = (this.pose.p.x - center.x) * M.cos(this.pose.yaw);
      const correction = M.atan(-1.416 * lateral, M.max(21, velocity));
      this.lineRate = M.limit(curvature * gain + 3.86 * (face + correction), -1.182, 1.182);
      this.lineRoll = M.limit(this.lineRate * 0.92, -0.889, 0.889);
      const slope = Journey.point(refTime + 0.471).sub(Journey.point(refTime + 0.112));
      this.linePitch = M.limit(M.atan(slope.y, slope.flat.len) + M.atan(-1.78 * dif, M.max(24, velocity)), -1.02, 1.17);
      this.lineSpeed = M.limit(velocity, 47, 93);
    }
    this.guideMix = M.damp(this.guideMix, target, target > this.guideMix ? 4.8 : 17, dt);
    if (this.guideMix < 0.0004) this.guideMix = 0;
  }

  private guardWings(_dt: number): void {
    this.leftGuard = this.rightGuard = 0;
    const frame = this.pose.axis;
    const forward = frame.f, side = frame.r;
    const ahead = M.limit(this.pose.speed * 0.526, 11, 54);
    for (let i = 0; i < this.obstacles.length; i++) {
      const b = this.obstacles[i];
      const relative = b.c.sub(this.pose.p);
      const r = b.r;
      if (M.abs(relative.x) > r + ahead + 20 || M.abs(relative.z) > r + ahead + 20) continue;
      const t = M.limit(relative.dot(forward) / this.pose.speed, 0, 0.512);
      const travel = t * this.pose.speed;
      const predicted = this.pose.p.add(forward.scale(travel)).add(side.scale(0.494 * this.turnRate * travel * t));
      const diff = b.c.sub(predicted);
      const x = diff.dot(side);
      const gap = M.abs(x) - r;
      if (gap > 17 || b.top < predicted.y - 13 || b.c.y > predicted.y + 13) continue;
      const depth = diff.dot(forward);
      if (depth < -r - 11 || depth > r + 12) continue;
      const y = predicted.y + side.y * M.limit(x, -13, 13);
      const clear = M.max(b.c.y - y, y - b.top);
      let fold = M.s(16.64, 5.89, gap) * M.s(5.7, 1.7, clear) * M.s(-r - 11, -r - 3, depth) * M.s(r + 12, r + 2, depth) * M.s(0.514, 0.314, t);
      if (i >= this.landmarks) fold *= 0.82;
      if (x < 0) this.leftGuard = M.max(this.leftGuard, fold); else this.rightGuard = M.max(this.rightGuard, fold);
    }
    for (let s = -1; s <= 1; s += 2) for (let j = 0; j <= 3; j++) {
      const t = 0.113 * j;
      const travel = this.pose.speed * t;
      const test = this.pose.p.add(forward.scale(travel)).add(side.scale(0.5 * this.turnRate * t * travel + 12.73 * s));
      const gap = test.y - this.ground.floor(test);
      const fold = M.s(1.15, -5.8, gap);
      if (s < 0) this.leftGuard = M.max(this.leftGuard, fold); else this.rightGuard = M.max(this.rightGuard, fold);
    }
  }

  private readOutcrops(): number {
    let lift = -1.48;
    const axis = new V(M.sin(this.pose.yaw), 0, M.cos(this.pose.yaw)), side = V.Y.cross(axis);
    const horizontal = this.pose.speed * M.max(0.52, M.cos(this.pose.pitch - 0.064));
    for (let i = this.firstRock; i < this.landmarks; i++) {
      const rock = this.obstacles[i];
      if (rock.r < 2.69 || rock.top < this.pose.p.y - 6 || rock.c.y > this.pose.p.y + 31) continue;
      const delta = rock.c.sub(this.pose.p);
      if (M.abs(delta.x) > 166 || M.abs(delta.z) > 166) continue;
      const along = delta.dot(axis);
      if (along < 0 || along > rock.r + horizontal * 1.34) continue;
      const near = M.max(1, along - rock.r - 3.4);
      const lateral = M.abs(delta.dot(side) - 0.44 * this.turnRate * along * along / horizontal) - rock.r;
      if (lateral > 6.4) continue;
      const weight = M.s(6.4, 1.7, lateral) * M.s(1.34, 0.67, near / horizontal);
      const climb = M.atan(rock.top + 6.2 - this.pose.p.y, near);
      lift = M.max(lift, M.lerp(-1.48, climb, weight));
    }
    return lift;
  }

  private updateAir(input: Input, dt: number): void {
    this.airTime += dt;
    const radius = this.pose.p.flat.len;
    const home = M.s(7560, 9320, radius);
    const aim = M.wrap(M.atan(-this.pose.p.x, -this.pose.p.z) - this.pose.yaw);
    if (home > 0) input.bank = M.lerp(input.bank, M.limit(aim * 1.45, -1, 1), home);
    let pitchCmd = input.climb * (input.climb > 0 ? 1.055 : 1.173);
    if (M.abs(input.climb) > 0.09 || input.beat > 0.057) this.releasePitch = 0;
    const dip = M.s(272, 153, this.pose.p.z) * M.s(21, 81, this.pose.p.y) * this.releasePitch;
    pitchCmd = M.lerp(pitchCmd, -0.721, dip);
    pitchCmd += input.beat * 0.21 - 0.039;
    pitchCmd = M.lerp(pitchCmd, this.linePitch, this.guideMix);
    const speed0 = this.pose.speed;
    let goalBank = input.bank * (1.035 - 0.107 * input.brake) * (this.assist ? 0.893 : 1);
    goalBank = M.lerp(goalBank, this.lineRoll, this.guideMix);
    let pitchNow = this.pose.pitch - 0.064;
    pitchCmd = M.lerp(pitchCmd, -0.37, M.s(2130, 2650, this.pose.p.y));
    let lift = this.rockPitch;
    const baseHeight = this.ground.floor(this.pose.p);
    const ahead = new V(M.sin(this.pose.yaw), 0, M.cos(this.pose.yaw));
    const right = V.Y.cross(ahead);
    for (let i = 1; i <= 8; i++) {
      const t = i * (0.164 - 0.056 * M.s(0.3, 1, M.abs(this.pose.bank)));
      const len = t * speed0 * M.max(0.37, M.cos(pitchNow));
      const probe = this.pose.p.add(ahead.scale(len)).add(right.scale(len * t * this.turnRate * 0.43));
      const y = this.ground.floor(probe) + (this.assist ? 3.54 : 3.14);
      const angle = M.atan(y - this.pose.p.y, len) - 0.083 * t;
      lift = M.max(lift, angle);
    }
    const close = M.s(22, 2.69, this.pose.p.y - baseHeight);
    for (const gate of this.gates) {
      const offset = gate.p.sub(this.pose.p);
      const forward = ahead.dot(gate.ax.f);
      const distance = offset.dot(gate.ax.f) * (forward < 0 ? -1 : 1);
      if (distance > 48 || distance < -27 || offset.y < -18.92 * gate.size) continue;
      const x = M.abs(offset.dot(gate.ax.r));
      const approach = M.window(-25, -10, 24, 46, distance) * M.s(20, 14, x / gate.size) * M.s(0.22, 0.68, M.abs(forward));
      const under = M.limit(M.atan(offset.y + 18.8 * gate.size - 7.33, speed0 * 0.54), -0.29, 0.46);
      pitchCmd = M.min(pitchCmd, M.lerp(1.22, under, approach));
    }
    lift = M.max(lift, M.lerp(-1.39, 1.2, M.s(0.09, 0.78, this.blocked)));
    pitchCmd = M.max(pitchCmd, lift);
    pitchCmd = M.max(pitchCmd, -1.14 + 1.137 * close);
    pitchCmd = M.limit(pitchCmd, -1.197, 1.24);
    const response = lift > pitchNow + 0.21 ? 8.63 : 4.87;
    this.pitchRate = M.damp(this.pitchRate, M.limit((pitchCmd - pitchNow) * response, -1.81, 2.04), 8.65, dt);
    pitchNow = M.limit(pitchNow + this.pitchRate * dt, -1.2, 1.32);
    const roll = M.damp(this.pose.bank, goalBank, 4.29, dt);
    const turn = M.sin(roll) * 1.21 * (1 + 0.43 * input.brake) * (1 - 0.196 * M.s(67, 103, speed0));
    const target = M.lerp(turn, this.lineRate, this.guideMix);
    this.turnRate = M.damp(this.turnRate, target, 7.66, dt);
    this.pose.yaw = M.wrap(this.pose.yaw + this.turnRate * dt);
    let powered = M.max(input.beat, input.drive * (0.93 - 0.47 * M.s(69, 99, speed0)));
    const glide = M.s(0.14, 0.82, -pitchNow) * M.s(33, 78, speed0);
    powered *= 1 - 0.79 * glide;
    powered = M.max(powered, M.s(0.083, 0.67, pitchNow) * 0.93);
    powered = M.max(powered, M.s(33, 15, speed0) * 0.76);
    powered = M.max(powered, M.s(3.62, 2.4, this.pose.p.y - baseHeight) * M.s(17, 3, speed0) * 0.56);
    this.wingForce = M.damp(this.wingForce, powered, powered > this.wingForce ? 5.93 : 3.52, dt);
    this.flapTime += dt * (3.74 + 1.213 * powered + 0.00577 * speed0 + 0.129 * M.sin(this.time * 1.878));
    const load = M.limit(this.pitchRate * 0.783 + 0.457 * M.abs(this.turnRate), -0.718, 1.21);
    this.pose.load = M.damp(this.pose.load, load, 4.01, dt); this.pose.nod = M.damp(this.pose.nod, M.limit(this.pitchRate, -1, 1), 4.714, dt);
    this.pose.look = M.damp(this.pose.look, M.limit(target, -1, 1), 7.96, dt);
    this.pose.tailTurn = M.damp(this.pose.tailTurn, this.pose.turn, 2.69, dt); this.pose.turn = M.damp(this.pose.turn, this.turnRate, 5.21, dt);
    this.pose.flaring = M.damp(this.pose.flaring, 0.54 * this.brakes, 4.19, dt);
    const drive = 14.64 + 22.25 * input.drive + 11.21 * this.wingForce;
    const drag = 0.00561 * speed0 * speed0 + 0.161 * M.abs(roll) * speed0 * 0.31;
    let acceleration = drive - drag - 31.25 * M.sin(pitchNow) - input.brake * 45.33;
    acceleration += 2.76 * this.wingForce * M.s(-0.67, 0.1, -M.cos(this.flapTime - 0.21)) - 1.1 * this.wingForce;
    acceleration = M.lerp(acceleration, (this.lineSpeed - speed0) * 2.57, this.guideMix * (1 - 0.84 * M.max(input.drive, input.brake)));
    const speed = M.limit(speed0 + dt * acceleration, 17.6, 109);
    const velocity = Axes.fromAngles(this.pose.yaw, pitchNow, 0).f.scale(speed);
    let next = this.pose.p.add(velocity.scale(dt));
    next = next.up(dt * (0.187 * M.sin(this.time * 1.78) + 1.238 * this.wingForce * M.cos(this.flapTime - 0.21)));
    let floor = this.ground.floor(next);
    const clearance = 2.84 + M.abs(roll) * 1.04 + 0.43 * M.abs(this.turnRate) + (this.assist ? 0.419 : 0);
    if (next.y < floor + clearance) {
      const advance = next.sub(this.pose.p).flat;
      const budget = dt * speed;
      const dy = floor + clearance - this.pose.p.y;
      if (dy > 0 && dy * dy + advance.len2 > budget * budget * 1.03) {
        let low = 0, high = 1;
        for (let j = 0; j < 7; j++) {
          const q = 0.5 * (low + high);
          const rise = M.max(this.ground.floor(this.pose.p.add(advance.scale(q))) + clearance - this.pose.p.y, 0);
          if (rise * rise + advance.len2 * q * q > budget * budget) high = q; else low = q;
        }
        next = this.pose.p.add(advance.scale(low));
        floor = this.ground.floor(next);
        next = next.up(M.root(M.max(0, budget * budget - advance.len2 * low * low)));
        const slope = M.atan(next.y - this.pose.p.y, advance.len * low);
        pitchNow = M.max(pitchNow, M.min(M.min(1.3, pitchNow + dt * 2.81), slope));
      }
      next = new V(next.x, M.max(next.y, floor + clearance), next.z);
      if (pitchNow < 0) pitchNow = M.min(0, pitchNow + 3.24 * dt);
      this.pitchRate = M.max(this.pitchRate, 0);
    }
    const expected = next.sub(this.pose.p).dot(ahead);
    next = this.separate(next);
    const progress = next.sub(this.pose.p).dot(ahead);
    const caught = expected > dt * speed * 0.17 && progress < expected * 0.51;
    this.blocked = M.sat(this.blocked + dt * (caught ? 6.1 : -2.43));
    this.pose.p = next; this.pose.speed = speed; this.pose.pitch = pitchNow + 0.064;
    this.pose.time += dt; this.pose.bank = roll; this.pose.phase = this.flapTime; this.pose.flap = this.wingForce;
    this.pose.wind = M.sat(speed / 71);
    this.pose.fold = M.damp(this.pose.fold, M.s(-0.13, -1, pitchNow) * 0.81 + M.abs(roll) * 0.077 + 0.06 * input.brake, 3.87, dt);
    this.pose.foldL = M.damp(this.pose.foldL, this.leftGuard, this.leftGuard > this.pose.foldL ? 11.8 : 3.24, dt);
    this.pose.foldR = M.damp(this.pose.foldR, this.rightGuard, this.rightGuard > this.pose.foldR ? 11.8 : 3.24, dt);
    this.pose.perch = 0; this.pose.launch = 0; this.pose.squat = 0;
  }

  private separate(p: V): V {
    let out = p;
    for (let i = 0; i < this.obstacles.length; i++) {
      const b = this.obstacles[i];
      if (out.y > b.top + 1.64 || out.y < b.c.y - 2.91) continue;
      const dx = out.x - b.c.x, dz = out.z - b.c.z, r = b.r + 2.16;
      if (M.abs(dx) > r || M.abs(dz) > r) continue;
      const dist = M.root(dx * dx + dz * dz);
      if (dist >= r) continue;
      const sign = M.sin(this.pose.yaw) * dz - M.cos(this.pose.yaw) * dx > 0 ? -1 : 1;
      const top = b.top + 1.64, bottom = b.c.y - 2.91, depth = r - dist;
      if (top - out.y < depth) { out = new V(out.x, top, out.z); continue; }
      if (out.y - bottom < depth && bottom > this.ground.floor(out) + 2.75) { out = new V(out.x, bottom, out.z); continue; }
      if (dist < 0.001) continue;
      out = new V(out.x + dx * (r - dist) / dist, out.y, out.z + dz * (r - dist) / dist);
      this.pose.yaw += sign * M.min(0.038, (r - dist) * 0.15);
    }
    for (const s of this.spans) {
      const q = out.sub(s.p);
      const depth = q.dot(s.ax.f);
      if (M.abs(depth) > s.thick * 1.62 + 6 || q.y < -2) continue;
      const x = q.dot(s.ax.r);
      const angle = M.atan(x / s.radius, q.y / s.high);
      const center = s.ax.local(s.radius * M.sin(angle), s.high * M.cos(angle), 2.86 * M.sin(angle * 4.1));
      const outwards = q.sub(center);
      const reach = s.thick * (1.23 + 0.16 * M.s(0.53, 1.57, M.abs(angle))) + 2.21;
      if (outwards.len2 < reach * reach) out = out.add(outwards.unit.scale(reach - outwards.len));
    }
    out = new V(out.x, M.max(out.y, this.ground.floor(out) + 2.69), out.z);
    return out;
  }

  private follow(control: Input, dt: number): void {
    const lean = M.s(19, 98, this.pose.speed);
    this.gameMix = M.min(1, this.gameMix + dt * 1.12); const k = M.cub(this.gameMix);
    const anticipation = this.pose.turn * 0.037 + this.pose.look * 0.053;
    const yawStep = M.wrap(this.pose.yaw + anticipation - this.camYaw) * (1 - Math.exp(-dt * M.lerp(6.81, 5.96, this.calm)));
    this.camYaw = M.wrap(this.camYaw + M.limit(yawStep, -1.52 * dt, 1.52 * dt));
    const desiredPitch = (this.pose.pitch - 0.077) * M.lerp(0.948, 0.781, this.calm);
    const pitchStep = M.damp(this.camPitch, desiredPitch, M.lerp(5.84, 4.69, this.calm), dt) - this.camPitch;
    this.camPitch += M.limit(pitchStep, -1.94 * dt, 1.94 * dt);
    this.camBank = M.damp(this.camBank, this.pose.bank * 0.202 * (1 - this.calm), 5.861, dt);
    this.camRise = M.damp(this.camRise, 4.98 + 1.14 * M.abs(this.pose.pitch) + 0.893 * M.abs(this.pose.bank) + 0.763 * this.calm, 3.68, dt);
    const speedLift = M.s(46, 101, this.pose.speed);
    const bent = M.s(0.18, 0.89, M.max(M.abs(this.pose.bank), 0.73 * M.abs(control.bank)));
    const shoulder = M.s(0.08, 0.891, M.abs(this.orbit));
    const boomTarget = M.lerp(19.91 + 3.943 * lean + 2.03 * speedLift + bent * 4.56 + this.brakes * 1.62, 26.13 + bent * 2.721 + this.brakes * 1.282, this.calm);
    this.camBack = M.damp(this.camBack, boomTarget + this.zoom + shoulder * 1.93, 4.28 * k, dt);
    this.skyFov = M.damp(this.skyFov, M.lerp(54.6 + 5.41 * lean + 2.61 * speedLift + 1.913 * control.drive, 60, this.calm), 3.26, dt);
    if (!this.steering && M.abs(control.lookX) + M.abs(control.lookY) < 0.012) {
      this.orbit += M.limit(M.damp(this.orbit, 0, 5.12, dt) - this.orbit, -1.93 * dt, 1.93 * dt);
      this.tilt += M.limit(M.damp(this.tilt, 0, 5.7, dt) - this.tilt, -2.16 * dt, 2.16 * dt);
    }
    if (M.abs(control.lookX) + M.abs(control.lookY) > 0.01) {
      this.orbit = M.wrap(this.orbit + dt * control.lookX * M.lerp(1.867, 1.043, this.calm));
      this.tilt = M.limit(this.tilt + dt * control.lookY * M.lerp(1.48, 0.972, this.calm), -1, 1.19);
    }
    const sideView = M.cos(this.orbit);
    const pitchView = M.limit(this.camPitch * sideView + this.tilt, -1.32, 1.32);
    const boom = Axes.fromAngles(this.camYaw + this.orbit, pitchView, this.camBank * 0.7 * k * sideView);
    const follow = new FlightCamera();
    follow.p = this.pose.p.sub(boom.f.scale(this.camBack)).add(boom.u.scale(this.camRise));
    follow.p = follow.p.add(boom.r.scale(0.051 * M.sin(this.time * 4.11)).add(boom.u.scale(0.065 * M.sin(this.time * 2.61) - 0.093 * this.wingForce * M.cos(this.pose.phase - 0.61))).scale(k * (1 - this.calm)));
    let gaze = this.pose.p.add(boom.u.scale(1.48 + 0.33 * speedLift - 0.88 * bent)).add(this.pose.axis.f.scale(1.279))
      .add(boom.r.scale((this.pose.bank * 1.318 + 0.719 * this.pose.look) * M.lerp(1, 0.63, this.calm)));
    gaze = V.lerp(this.pose.p.add(this.departureGaze), gaze, k);
    follow.axis = Axes.fromBasis(gaze.sub(follow.p), V.lerp(this.from.axis.u, Axes.fromAngles(this.camYaw + this.orbit, pitchView, this.camBank * sideView).u, k));
    follow.fov = this.skyFov;
    this.reserve(follow, dt, k);
    const prev = this.copyCamera(this.camera);
    this.camera = this.checkCamera(follow, dt);
    this.dampenView(prev, dt);
    this.compose(dt, k);
  }

  private reserve(c: FlightCamera, dt: number, mix: number): void {
    this.probe.framePoints(this.pose, this.framePoints);
    let target = 0;
    const tangent = c.tan;
    const frame = this.pose.axis;
    for (let kIdx = 0; kIdx < this.framePoints.length; kIdx++) {
      const local = frame.localV(this.framePoints[kIdx]); this.framePoints[kIdx] = local;
      const v = this.pose.p.add(local).sub(c.p);
      const y = M.abs(v.dot(c.axis.u)) / 0.862;
      const x = M.abs(v.dot(c.axis.r)) * 0.612;
      target = M.max(target, M.max(x, y) * (kIdx === 18 ? 0.86 : 1) / tangent - v.dot(c.axis.f));
    }
    target = M.min(8.4, target);
    const approach = M.damp(this.viewReserve, target, target > this.viewReserve ? 9 : 2.43, dt);
    this.viewReserve = M.limit(approach, this.viewReserve - 7.82 * dt, this.viewReserve + 11.63 * dt);
    c.p = c.p.sub(c.axis.f.scale(this.viewReserve * mix));
  }

  private dampenView(prev: FlightCamera, dt: number): void {
    if (this.elapsed <= dt * 1.02 || this.priorView.len2 < 0.9) this.priorView = prev.axis.f;
    const delta = this.camera.axis.f.sub(this.priorView);
    if (dt < 0.00001 || delta.len2 < 0.000001) return;
    const rate = M.lerp(1.861, 1.419, this.calm);
    const turn = M.min(1, rate * dt / delta.len);
    const dist = this.camera.p.sub(this.pose.p).len;
    const focus = this.camera.p.add(this.camera.axis.f.scale(dist));
    let f = this.priorView.add(delta.scale(turn)).unit;
    let eye = focus.sub(f.scale(dist));
    if (turn < 0.999) {
      let lift = 0;
      for (let i = 1; i <= 24; i++) {
        const a = i / 24;
        const p = V.lerp(this.pose.p, eye, a);
        lift = M.max(lift, (this.landHeight(p) - p.y) / a);
      }
      eye = eye.up(lift);
      f = focus.sub(eye);
      this.camera.p = eye;
    }
    const up = V.lerp(this.camera.axis.u, V.Y, this.calm);
    this.camera.axis = Axes.fromBasis(f, up); this.priorView = this.camera.axis.f;
  }

  private landHeight(p: V): number { return this.ground.floor(p) + 1.682; }

  private compose(dt: number, mix: number): void {
    const boom = this.pose.p.sub(this.camera.p);
    let lo = 0, hi = 0;
    const basis = this.camera.axis;
    const tan = this.camera.tan;
    for (let i = 0; i < this.framePoints.length; i++) {
      const q = boom.add(this.framePoints[i]); const z = M.max(2, q.dot(basis.f));
      const y = q.dot(basis.u) / z * (i === 18 ? 0.768 : 1); lo = M.min(lo, y); hi = M.max(hi, y);
    }
    let yShift = M.limit(hi - 0.844 * tan, 0, 0.162) - M.limit(-lo - 0.844 * tan, 0, 0.162);
    const limit = 0.5 * (lo + hi);
    if (yShift * limit <= 0) yShift = 0; else yShift = M.limit(yShift, -M.abs(limit), M.abs(limit));
    const steady = M.damp(this.frameLift, yShift, 10.16, dt);
    this.frameLift = M.limit(steady, this.frameLift - 0.474 * dt, this.frameLift + 0.474 * dt);
    this.camera.axis = Axes.fromBasis(basis.f.add(basis.u.scale(this.frameLift * mix)), basis.u);
    let span = 0;
    for (let i = 0; i < this.framePoints.length; i++) {
      const q = boom.add(this.framePoints[i]);
      const reach = M.max(M.abs(q.dot(this.camera.axis.u)), 0.5625 * M.abs(q.dot(this.camera.axis.r)));
      span = M.max(span, (i === 18 ? 0.759 : 1) * reach / M.max(2, q.dot(this.camera.axis.f)));
    }
    const minFov = 2 * M.atan(span, 0.934) / M.Deg;
    const spare = M.limit(minFov - this.camera.fov, 0, 24);
    const smooth = M.damp(this.extraView, spare, spare > this.extraView ? 11.4 : 3.21, dt);
    this.extraView = M.limit(smooth, this.extraView - 27 * dt, this.extraView + 39 * dt);
    const desired = this.camera.fov + M.min(8.01, this.extraView) * M.s(0, 0.51, mix) * (1 - 0.76 * this.calm);
    const rate = M.lerp(31.27, 9.37, this.calm);
    this.camera.fov = M.limit(desired, this.lastField - rate * dt, this.lastField + rate * dt);
    this.lastField = this.camera.fov;
    let back = 0;
    for (let m = 0; m < 18; m++) {
      const q = boom.add(this.framePoints[m]);
      const reach = M.max(M.abs(q.dot(this.camera.axis.u)), 0.5625 * M.abs(q.dot(this.camera.axis.r)));
      back = M.max(back, reach / (this.camera.tan * 0.977) - q.dot(this.camera.axis.f));
    }
    const room = M.min(5.8, back);
    this.retreat = M.max(room, M.damp(this.retreat, 0, 2.28, dt));
    if (this.retreat > 0.012) {
      const start = this.camera.p;
      for (let i = 1; i <= 6; i++) {
        const next = start.sub(this.camera.axis.f.scale(this.retreat * i / 6));
        if (next.y < this.ground.floor(next) + 1.55) break;
        this.camera.p = next;
      }
    }
  }

  private checkCamera(c: FlightCamera, dt = 1 / 60): FlightCamera {
    let rise = 0, length = 1;
    const root = this.pose.p, ray = c.p.sub(root);
    const len2 = ray.flat.len2;
    if (this.mode === FlightState.Free && len2 > 1) {
      for (let i = 0; i < this.landmarks; i++) {
        const b = this.obstacles[i];
        const radiusB = b.r + 1.494;
        if (M.max(root.y, c.p.y) < b.c.y - 1 || M.min(root.y, c.p.y) > b.top + 0.9) continue;
        const diff = b.c.sub(root);
        if (M.abs(diff.x) > radiusB + M.abs(ray.x) || M.abs(diff.z) > radiusB + M.abs(ray.z)) continue;
        const projection = (ray.x * diff.x + ray.z * diff.z) / len2;
        const d2 = M.sq(diff.x - ray.x * projection) + M.sq(diff.z - ray.z * projection);
        if (d2 >= radiusB * radiusB) continue;
        const span = M.root((radiusB * radiusB - d2) / len2);
        if (projection + span < 0 || projection - span > 1) continue;
        if (b.c.y > this.ground.floor(b.c) + 7 && b.top - b.c.y < 14) continue;
        const first = M.max(0.05, projection - span), last = M.min(1, projection + span);
        const y = root.y + first * ray.y, h = root.y + last * ray.y;
        if (M.max(y, h) < b.c.y - 1 || M.min(y, h) > b.top + 0.9) continue;
        if (M.max(0.15, first) * ray.len < 10 && b.top - y < 3.25 && first > 0.18) rise = M.max(rise, (b.top + 1.1 - y) / first);
        else length = M.min(length, first - 0.032);
      }
    }
    const gaze = c.p.add(c.axis.f.scale(ray.len));
    const goal = M.max(0.884, length);
    this.extension = M.max(this.extension - dt * 1.284, M.damp(this.extension, goal, goal < this.extension ? 8.3 : 3.93, dt));
    c.p = root.add(ray.scale(this.extension));
    c.p = c.p.up(3.5 * (1 - this.extension));
    const arm = c.p.sub(root);
    const boomLength = arm.len;
    const bearing = arm.flat.unit;
    const desired = M.atan(arm.y + rise, arm.flat.len);
    const minimum = this.clearAngle(root, bearing, boomLength);
    let required = minimum;
    if (this.mode === FlightState.Free && dt > 0.0001) {
      const movement = root.sub(this.priorRoot).div(dt);
      const side = new V(bearing.z, 0, -bearing.x);
      const yaw = M.limit(-side.dot(this.priorRay.flat.unit) / dt, -4, 4);
      for (let k = 1; k <= 10; k++) {
        const t = k * 0.031 + k * k * 0.0031;
        let pos = root.add(movement.scale(t));
        const ceiling = root.y + this.pose.speed * t * 0.86;
        pos = new V(pos.x, M.min(ceiling, M.max(pos.y, this.ground.floor(pos) + 3)), pos.z);
        const heading = bearing.scale(M.cos(yaw * t)).add(side.scale(M.sin(yaw * t)));
        let obstacle = this.clearAngle(pos, heading, boomLength);
        if (k < 8 && M.abs(yaw) > 0.82) {
          const sweep = side.scale(1.45 + 5.2 * t);
          obstacle = M.max(obstacle, this.clearAngle(pos.add(sweep), heading, boomLength));
          obstacle = M.max(obstacle, this.clearAngle(pos.sub(sweep), heading, boomLength));
        }
        const headroom = 0.196 * M.s(-0.08, 0.43, obstacle);
        required = M.max(required, obstacle + headroom - 1.23 * t);
      }
    }
    this.priorRoot = root; this.priorRay = ray;
    const demand = M.max(desired, required);
    if (this.mode !== FlightState.Free) this.boomElevation = demand;
    this.boomElevation += M.limit(demand - this.boomElevation, -dt * 1.88, dt * 2.32);
    this.boomElevation = M.max(minimum, this.boomElevation);
    let safe = M.min(1.54, this.boomElevation);
    if (this.mode === FlightState.Free) {
      for (let j = 0; j < 2; j++) {
        const dx = M.cos(safe) * boomLength;
        let next = safe;
        for (let l = 1; l <= 23; l++) {
          const x = dx * l / 23;
          const h = this.ground.floor(root.add(bearing.scale(x))) + 1.26 - root.y;
          if (h > x * Math.tan(safe)) next = M.max(next, M.atan(h, x));
        }
        if (next <= safe + 0.0004) break;
        safe = M.min(1.54, next + 0.012);
      }
      this.boomElevation = safe;
    }
    if (M.abs(this.boomElevation - desired) > 0.0001 || this.extension < 0.999 || rise > 0 || c.p.y < this.ground.floor(c.p) + 1.5) {
      const elevation = M.min(this.boomElevation, 1.546);
      c.p = root.add(bearing.scale(boomLength * M.cos(elevation))).add(V.Y.scale(boomLength * M.sin(elevation)));
      c.p = new V(c.p.x, M.max(c.p.y, this.ground.floor(c.p) + 1.5), c.p.z);
      const forward = gaze.sub(c.p);
      c.axis = Axes.fromBasis(forward, forward.cross(c.axis.r));
      c.fov += M.s(1, 0.52, this.extension) * M.lerp(8.7, 2.17, this.calm);
    }
    return c;
  }

  private clearAngle(root: V, bearing: V, boomLength: number): number {
    let slope = -50;
    for (let i = 1; i <= 16; i++) {
      const d = i * (boomLength / 16);
      const y = this.ground.floor(root.add(bearing.scale(d))) + 1.82 - root.y;
      const near = M.max(0.1, d - boomLength / 16);
      const h = M.root(M.max(0, boomLength * boomLength - near * near));
      slope = M.max(slope, y > 0 ? M.min(y / d, h / near) : y / d);
    }
    return M.atan(slope, 1);
  }

  private stabilize(): void {
    if (this.calm < 0.0001) return;
    const upright = V.lerp(this.camera.axis.u, V.Y, this.calm);
    this.camera.axis = Axes.fromBasis(this.camera.axis.f, upright);
    this.camera.fov = M.lerp(this.camera.fov, 60, this.calm);
  }

  returnToCliff(): void {
    if (this.mode === FlightState.Perched || this.mode === FlightState.Landing) { this.reset(); return; }
    this.paused = this.help = false; this.mode = FlightState.Landing; this.elapsed = 0; this.veil = 0;
    this.steering = false; this.orbit = this.tilt = 0;
  }

  private landing(_dt: number): void {
    this.veil = M.s(0, 0.316, this.elapsed) * M.s(0.971, 0.446, this.elapsed);
    if (this.elapsed < 0.343) return;
    const t = this.elapsed - 0.343;
    if (t > 3.264) {
      this.reset(); this.time = t + 0.4; this.pose = Journey.at(0.081); this.camera = Journey.shot(this.pose);
      this.pose.time = this.time; this.pose.phase = 1.12 + this.time * 2.1; this.stabilize(); return;
    }
    const u = M.sat(t / 2.418);
    const flight = 1 - u;
    const z = -3 - 56 * flight * flight;
    const contact = M.s(1.758, 2.437, t);
    const home = Journey.at(0.081);
    const landing = new Pose();
    Object.assign(landing, home);
    const clear = 29 * Math.pow(flight, 1.537);
    landing.p = new V(0, home.p.y + clear, z);
    landing.p = new V(landing.p.x, M.max(landing.p.y, this.ground.floor(landing.p) + 1.82 + flight * 4.4), landing.p.z);
    const settle = M.window(2.29, 2.48, 2.526, 2.981, t);
    landing.p = landing.p.up(-0.134 * settle);
    landing.flaring = M.window(0.42, 1.576, 2.456, 2.952, t);
    landing.time = t + 0.4;
    landing.pitch = M.lerp(-0.312 + 0.583 * M.s(0.39, 1.776, t), home.pitch, contact) - 0.037 * settle;
    landing.speed = 47 * flight; landing.wind = M.sat(landing.speed / 63);
    landing.perch = M.s(1.941, 3.112, t); landing.squat = 0.91 * settle;
    landing.spread = 0; landing.phase = M.lerp(t * 4.73 - 1.227, 1.12 + landing.time * 2.1, M.s(2.276, 3.171, t)); landing.flap = 0.826 * M.window(0.04, 0.936, 1.479, 2.162, t);
    landing.bank = 0.058 * M.sin(t * 2.58) * (1 - contact);
    this.pose = landing;
    const start = Journey.shot(home);
    const look = M.s(0.678, 3.096, t);
    const focus = landing.p.up(1.72);
    const initial = landing.p.add(new V(-5.61, 9.16, -23.61));
    this.camera.p = V.lerp(initial, start.p.add(landing.p).sub(home.p), look);
    this.camera.p = new V(this.camera.p.x, M.max(this.camera.p.y, this.ground.floor(this.camera.p) + 3.14), this.camera.p.z);
    this.camera.axis = Axes.fromBasis(V.lerp(focus.sub(this.camera.p).unit, start.axis.f, look), V.Y);
    this.camera.fov = M.lerp(56, start.fov, look);
    this.stabilize();
  }
}
