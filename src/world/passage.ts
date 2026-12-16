import { Journey } from "../flight/journey.ts";
import { V } from "../core/geometry.ts";

export class Passage {
  static readonly Names = [
    "Sunweave Meadow",
    "The Vermilion Wood",
    "The Last Orchard",
    "Veil of Rain",
    "The Hanging Path",
    "Sea of Clouds",
  ] as const;

  static readonly Z = [574, 738, 895, 1127, 1352, 1708] as const;
  static readonly Radius = [12.3, 12.7, 14.2, 23, 25, 68] as const;
  static readonly Times: number[] = [];
  static readonly Center: V[] = [];

  static {
    for (let j = 0; j < Passage.Z.length; j++) {
      Passage.Times[j] = Passage.timeAt(Passage.Z[j]);
      Passage.Center[j] = Journey.point(Passage.Times[j]);
    }
  }

  static timeAt(z: number): number {
    let low = 2.55;
    let high = 43;
    for (let j = 0; j < 16; j++) {
      const t = (low + high) * 0.5;
      if (Journey.point(t).z < z) low = t;
      else high = t;
    }
    return (low + high) * 0.5;
  }
}
