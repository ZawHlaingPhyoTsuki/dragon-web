/**
 * Guided 43-second flight trajectory, dragon pose, and directed camera.
 * Ported from original-source/src/Journey.cs.
 */

import { Axes, M, V } from "../core/geometry.ts";

export class Pose {
  p: V = V.Zero;
  yaw = 0;
  pitch = 0;
  bank = 0;
  time = 0;
  speed = 0;
  flap = 0;
  phase = 0;
  fold = 0;
  perch = 0;
  squat = 0;
  wind = 0;
  launch = 0;
  spread = 0;
  turn = 0;
  tailTurn = 0;
  nod = 0;
  look = 0;
  load = 0;
  foldL = 0;
  foldR = 0;
  flaring = 0;

  get axis(): Axes {
    return Axes.fromAngles(this.yaw, this.pitch, this.bank);
  }
}

export class FlightCamera {
  p: V = V.Zero;
  axis: Axes = Axes.fromAngles(0, 0, 0);
  fov = 54;

  get tan(): number {
    return Math.tan(0.5 * this.fov * M.Deg);
  }

  sees(center: V, radius: number): boolean {
    const diff = center.sub(this.p);
    const z = diff.dot(this.axis.f);
    if (z < -radius) return false;
    const h = this.tan;
    return (
      M.abs(diff.dot(this.axis.u)) <= z * h + radius * 1.45 &&
      M.abs(diff.dot(this.axis.r)) <= z * h * 1.778 + radius * 1.75
    );
  }
}

export class Journey {
  static readonly Seconds = 43;
  static readonly Count = Journey.Seconds * 60;

  /** Hand-authored horizontal course with a continuous slope at every junction. */
  private static readonly course: readonly [number, number, number][] = [
    [-800, -80, 0],
    [0, 0, 0],
    [96, 0, 0],
    [275, -29, -0.13],
    [437, -21, 0.24],
    [602, 34, 0.26],
    [679, 37, -0.25],
    [784, -19, -0.39],
    [832, -25, 0.18],
    [957, 34, 0.21],
    [1030, 28, -0.34],
    [1135, -28, -0.23],
    [1195, -28, 0.24],
    [1300, 18, 0.29],
    [1363, 22, -0.18],
    [1476, -30, -0.45],
    [1590, -60, 0],
    [1840, 57, 0.66],
    [2120, 208, 0.32],
    [2610, 221, -0.36],
    [3820, -250, 0],
    [5500, -46, 0.15],
    [9000, 600, 0],
  ];

  /** Time, northing, speed along the course, altitude of the sternum, climb rate. */
  private static readonly flight: readonly [
    number,
    number,
    number,
    number,
    number,
  ][] = [
    [0, -3, 0, 199.25, 0],
    [2.55, -3, 0, 199.25, 0],
    [3, -2, 7, 198.72, -1],
    [3.72, 10, 24, 206.3, 8.5],
    [4.38, 29, 33, 208, 0],
    [5.4, 70, 45, 185, -37],
    [6.8, 140, 55, 116, -59],
    [8, 212, 64, 47, -48],
    [8.95, 277, 72, 15, -16],
    [9.65, 328, 73, 10.4, -0.32],
    [11.55, 463, 69, 9.4, -0.41],
    [13.48, 593, 65, 9.2, 1.2],
    [14.6, 665, 63, 12.2, 1.1],
    [16.34, 764, 55, 10.7, -0.84],
    [17.64, 838, 60, 12.2, 1.2],
    [19.7, 962, 61, 10, -3.2],
    [21.6, 1076, 59, 8, 2.5],
    [23.25, 1170, 59, 16, 1],
    [24.86, 1267, 61, 10, -0.7],
    [26.6, 1371, 58, 19, 12],
    [27.9, 1445, 55, 47, 33],
    [29.65, 1535, 48, 131, 59],
    [31.7, 1626, 41, 275, 76],
    [33.65, 1708, 46, 417, 67],
    [35.6, 1808, 55, 533, 52],
    [37.8, 1934, 60, 619, 25],
    [40.4, 2099, 65, 655, 6.4],
    [43.4, 2303, 68, 665, 0],
  ];

  private static curve(
    data: readonly number[][],
    x: number,
    col: number,
  ): number {
    let i = 0;
    const n = data.length - 1;
    while (i < n - 1 && x > data[i + 1][0]) i++;
    const h = data[i + 1][0] - data[i][0];
    const s = M.sat((x - data[i][0]) / h);
    return M.herm(
      data[i][col],
      data[i + 1][col],
      h * data[i][col + 1],
      h * data[i + 1][col + 1],
      s,
    );
  }

  static route(z: number): number {
    return Journey.curve(Journey.course, z, 1);
  }

  static slope(z: number): number {
    return (Journey.route(z + 1) - Journey.route(z - 1)) * 0.5;
  }

  static point(t: number): V {
    const z = Journey.curve(Journey.flight, t, 1);
    return new V(Journey.route(z), Journey.curve(Journey.flight, t, 3), z);
  }

  private static heading(t: number): number {
    return M.atan(Journey.slope(Journey.point(t).z), 1);
  }

  static at(t: number): Pose {
    const a = new Pose();
    a.time = t;
    const baseP = Journey.point(t);
    const vel = Journey.point(t + 0.075)
      .sub(Journey.point(t - 0.075))
      .div(0.15);
    a.speed = vel.len;
    a.yaw = Journey.heading(t);
    const arc = Journey.point(t + 0.306).sub(Journey.point(t - 0.306));
    const angle = M.atan(arc.y, M.max(2, arc.flat.len));
    a.pitch =
      angle * M.s(2.94, 3.82, t) * 0.92 +
      0.065 +
      0.045 * M.sin(t * 2.1) * M.s(4, 2, t);
    a.bank =
      M.limit(
        (Journey.heading(t + 0.57) - Journey.heading(t - 0.57)) * 1.17,
        -0.87,
        0.87,
      ) -
      0.12 * M.sin((t - 36) * 1.1) * M.window(34, 36, 41, 44, t);
    a.bank += 0.075 * M.sin(2 * t) * M.window(4, 6, 8, 9, t);
    a.perch = M.s(3.75, 3.05, t);
    a.squat = M.window(2.2, 3.01, 3.04, 3.52, t);
    a.fold = M.window(4.26, 5.84, 7.62, 9.22, t) * 0.83;
    a.flap = M.max(
      M.window(2.34, 3.15, 4.04, 4.83, t),
      M.max(
        M.window(12.1, 12.64, 13.4, 14.03, t),
        M.window(26.42, 27.65, 35.72, 37.89, t),
      ),
    );
    a.flap +=
      M.window(21.15, 21.84, 22.4, 23.36, t) * 0.68 +
      M.window(38.1, 38.8, 40.13, 41, t) * 0.38;
    a.phase =
      (t - 3.05) * 4.67 +
      1.49 +
      0.22 * M.sin(t * 1.59) +
      0.199 * M.sin((t - 3) * 0.861) +
      0.47 * M.sin(t * 0.43) * a.flap +
      0.74 * M.s(27.1, 31, t) -
      0.32 * M.s(32, 35, t);
    a.turn = (Journey.heading(t + 0.32) - Journey.heading(t - 0.32)) / 0.64;
    a.tailTurn =
      (Journey.heading(t - 0.03) - Journey.heading(t - 0.9)) / 0.87;
    a.look = (Journey.heading(t + 0.73) - Journey.heading(t + 0.067)) / 0.663;
    a.nod =
      (Journey.point(t + 0.51).y +
        Journey.point(t - 0.51).y -
        2 * baseP.y) *
      0.038 *
      M.s(3, 4.9, t);
    a.load = M.limit(0.58 * a.nod + 0.54 * M.abs(a.bank), -0.64, 1.16);
    a.spread = M.window(2.19, 2.97, 3.12, 3.48, t) * M.s(0, 0.25, a.flap);
    a.wind = M.sat(a.speed / 75);
    a.launch = M.window(2.95, 3.22, 3.65, 4.6, t);
    a.p = baseP.up(
      0.13 * M.sin(2.42 * t) * a.perch +
        0.294 * a.flap * M.cos(a.phase - 0.27),
    );
    return a;
  }

  static shot(a: Pose): FlightCamera {
    const t = a.time;
    const dive = M.window(4, 5.65, 7.6, 9.25, t);
    const fast = M.window(4.6, 7, 12.2, 15, t);
    const high = M.window(26.6, 30.7, 34, 37.9, t);
    const reveal = M.s(35.4, 42.9, t);
    const orbit = M.s(3.62, -0.65, t);
    const yaw =
      M.lerp(Journey.heading(t - 0.21), a.yaw, 0.32) +
      orbit * 0.139 +
      0.594 * reveal;
    let pitch = M.lerp(a.pitch - 0.064, -0.16, orbit);
    const crest = M.s(2.51, 3.7, t);
    const sweep = M.s(3.75, 5.76, t);
    const departure = M.lerp(M.lerp(-0.114, 0.256, crest), -0.739, sweep);
    pitch = M.lerp(pitch, departure, M.window(1.67, 2.76, 4.55, 6.41, t));
    pitch = M.lerp(pitch, 0.095, reveal);
    let distance =
      20.4 +
      fast * 2.1 +
      3.2 * dive -
      1.55 * orbit +
      high * 1.6 +
      reveal * 19.1;
    const field = M.window(7.87, 9.66, 11.45, 12.91, t);
    distance += field * 0.86;
    const rise =
      4.57 +
      fast * 0.1 +
      0.43 * orbit +
      high * 2.3 +
      reveal * 4.81 +
      field * 0.92;
    const boom = Axes.fromAngles(yaw, pitch, 0);
    const c = new FlightCamera();
    let camPos = a.p.sub(boom.f.scale(distance)).add(boom.u.scale(rise));
    camPos = camPos.add(
      boom.r.scale(0.08 * M.sin(5 * t) + 0.14 * M.sin(t * 2.35)),
    );
    camPos = camPos.up(
      0.105 * M.sin(3.43 * t) - 0.15 * a.flap * M.cos(a.phase),
    );
    c.p = camPos;
    const bank = a.bank * 0.29;
    const gaze = a.p
      .add(
        boom.u.scale(
          1.74 + 0.81 * orbit + 0.73 * high + 1.52 * reveal,
        ),
      )
      .add(boom.r.scale(a.bank * 1.6 + 2.31 * orbit))
      .add(a.axis.f.scale(1.28));
    const dir = gaze.sub(c.p).unit;
    c.axis = Axes.fromAngles(
      M.atan(dir.x, dir.z),
      M.atan(dir.y, dir.flat.len),
      bank,
    );
    c.fov =
      53.5 +
      fast * 6.9 +
      dive * 2.5 -
      orbit * 3.5 -
      3 * high +
      12.5 * reveal;
    return c;
  }
}
