import { Axes, M, V } from "../core/geometry.ts";
import { FlightCamera, type Pose } from "./journey.ts";

/**
 * Close orbit camera around the rider (V toggles it, left drag turns it, the wheel zooms).
 * Angles are relative to the dragon, so the view stays on the rider while the dragon flies.
 */
export class RiderView {
  on = false;
  /** Turn around the rider: 0 = from behind, PI = from the front. */
  yaw = 0;
  /** Height of the view: positive looks down at the rider. */
  elevation = 0.3;
  distance = 3.4;
  /** Rider's chest in the dragon's body frame (the saddle is at y 1.02). */
  static readonly Focus = new V(0, 1.72, 0.2);

  toggle(): void { this.on = !this.on; }

  turn(dx: number, dy: number): void {
    this.yaw = M.wrap(this.yaw + dx);
    this.elevation = M.limit(this.elevation + dy, -1.2, 1.45);
  }

  zoom(metres: number): void {
    this.distance = M.limit(this.distance + metres, 1.2, 14);
  }

  camera(pose: Pose): FlightCamera {
    const focus = pose.p.add(pose.axis.localV(RiderView.Focus));
    const look = pose.axis.localV(Axes.fromAngles(this.yaw, -this.elevation, 0).f);
    const c = new FlightCamera();
    c.p = focus.sub(look.scale(this.distance));
    c.axis = Axes.fromBasis(look, pose.axis.u);
    c.fov = 40;
    return c;
  }
}
