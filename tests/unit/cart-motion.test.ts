import { describe, expect, it } from "vitest";
import { cloneBox, coalesceToast, flightDuration, flightFrames, pickTarget } from "../../src/components/store/cart-motion";
const head = { left: 1200, top: 20, width: 90, height: 44 }, dock = { left: 320, top: 760, width: 60, height: 64 }, gone = { left: 1200, top: -300, width: 90, height: 44 };
describe("fly-to-cart target", () => {
  it("uses the header cart on a computer", () => expect(pickTarget([head, dock], 1440, 900)).toBe(0));
  it("uses the dock cart on a phone", () => expect(pickTarget([{ ...head, left: 300 }, dock], 390, 844)).toBe(1));
  it("falls back to the chip when the header is scrolled away", () => expect(pickTarget([gone], 1440, 900)).toBe(-1));
  it("ignores hidden targets", () => expect(pickTarget([{ left: 0, top: 0, width: 0, height: 0 }], 390, 844)).toBe(-1));
});
describe("added toast", () => {
  it("adds rapid adds together", () => expect(coalesceToast({ count: 2, at: 1000 }, 3, 2000).count).toBe(5));
  it("starts again after the toast has gone", () => expect(coalesceToast({ count: 2, at: 1000 }, 1, 9000).count).toBe(1));
  it("starts from nothing", () => expect(coalesceToast(null, 4, 0).count).toBe(4));
});
describe("flight", () => {
  it("is a touch quicker on a phone than on a computer", () => {
    expect(flightDuration(390)).toBeLessThan(flightDuration(1440));
    expect(flightDuration(1440)).toBeGreaterThanOrEqual(800);
    expect(flightDuration(1440)).toBeLessThanOrEqual(900);
  });
  it("starts exactly on the source and lands exactly on the cart, level and faded out", () => {
    const f = flightFrames(600, -500, 1.3, 0.17, 1);
    expect(f[0]).toMatchObject({ offset: 0, x: 0, y: 0, rotate: 0, opacity: 1 });
    expect(f[0].scale).toBeCloseTo(1.3);
    expect(f.at(-1)).toMatchObject({ offset: 1, x: 600, y: -500, rotate: 0, opacity: 0 });
    expect(f.at(-1)!.scale).toBeCloseTo(0.17);
  });
  it("arcs above the straight line instead of travelling in a straight line", () => {
    const f = flightFrames(600, 0, 1, 0.2, 2);
    expect(Math.min(...f.map((k) => k.y))).toBeLessThan(-40);
  });
  it("holds its size early, shrinks late, and stays solid until the last stretch", () => {
    const f = flightFrames(600, -500, 1, 0.2, 1);
    const at = (o: number) => f.find((k) => k.offset === o)!;
    expect(at(0.28).scale).toBeGreaterThan(0.8);
    expect(at(0.7).scale).toBeLessThan(0.45);
    expect(at(0.82).opacity).toBe(1);
    expect(at(0.92).opacity).toBeLessThan(1);
    expect(at(0.92).opacity).toBeGreaterThan(0);
  });
  it("moves monotonically towards the target with no backwards step", () => {
    const f = flightFrames(600, -500, 1, 0.2, 3);
    for (let i = 1; i < f.length; i++) { expect(f[i].x).toBeGreaterThan(f[i - 1].x); expect(f[i].scale).toBeLessThan(f[i - 1].scale); }
  });
  it("varies rapid adds so repeats do not trace the identical line", () => {
    const a = flightFrames(300, 400, 1, 0.2, 1), b = flightFrames(300, 400, 1, 0.2, 2);
    expect(a[3].x).not.toBeCloseTo(b[3].x);
    expect(Math.sign(a[3].rotate)).not.toBe(Math.sign(b[3].rotate));
  });
});
describe("clone box", () => {
  it("keeps a card image at its on-screen size for the first frame", () => {
    const b = cloneBox({ left: 0, top: 0, width: 160, height: 160 });
    expect(b.width * b.startScale).toBeCloseTo(160);
    expect(b.width * b.endScale).toBeCloseTo(30);
  });
  it("caps a big gallery photo instead of flying it full-size, keeping its shape", () => {
    const b = cloneBox({ left: 0, top: 0, width: 700, height: 336 });
    expect(b.width).toBeLessThanOrEqual(176);
    expect(b.width * b.startScale).toBeLessThanOrEqual(240);
    expect(b.height / b.width).toBeCloseTo(336 / 700, 1);
  });
});
