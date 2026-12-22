// node --test _tests/run.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
const src = readFileSync(new URL("../run/track.js", import.meta.url), "utf8");
const T = new Function(src + "; return { MILE, newTrack, addFix, breakTrack, pace, clock, paceText, miles };")();

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const gauss = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
// Fixes once a second at `speed` m/s. GPS error drifts slowly, as a phone's does.
function jog(track, { speed, seconds, from = 0, x = 0, noise = 0, acc = 5, circle = 0 }) {
  let ex = 0, ey = 0, east = x, north = 0;
  for (let i = 0; i <= seconds; i++) {
    ex = ex * 0.95 + gauss() * noise * 0.31; ey = ey * 0.95 + gauss() * noise * 0.31;
    if (circle) { const a = i * speed / circle; east = circle * Math.sin(a); north = circle * (1 - Math.cos(a)); } else east = x + i * speed;
    T.addFix(track, { lat: 20.9 + (north + ey) / 111195, lon: -156.5 + (east + ex) / (111195 * Math.cos(20.9 * Math.PI / 180)), acc, t: from + i * 1000 });
  }
}
const near = (got, want, share) => assert.ok(Math.abs(got - want) <= want * share, `got ${got}, wanted about ${want}`);

test("a clean mile", () => { const t = T.newTrack(); jog(t, { speed: 3, seconds: 536 }); near(t.dist, 1608, 0.01); near(T.pace(t, 536000), 536, 0.02); });
test("three miles with ordinary GPS error stays within 3%", () => { const t = T.newTrack(); jog(t, { speed: 2.8, seconds: 1724, noise: 3 }); near(t.dist, 4827, 0.03); });
test("laps of a running track stay within 3%", () => { const t = T.newTrack(); jog(t, { speed: 3, seconds: 1200, circle: 60, noise: 2 }); near(t.dist, 3600, 0.03); });
test("standing still for five minutes adds under 60 metres and shows no pace", () => {
  const t = T.newTrack(); jog(t, { speed: 0, seconds: 300, noise: 3 }); assert.ok(t.dist < 60, `added ${t.dist}`); assert.equal(T.pace(t, 330000), null);
});
test("a wild jump and weak fixes are ignored", () => {
  const t = T.newTrack(); jog(t, { speed: 3, seconds: 60 }); const before = t.dist;
  assert.equal(T.addFix(t, { lat: 21.2, lon: -156.5, acc: 5, t: 61000 }), false);
  assert.equal(T.addFix(t, { lat: 20.9, lon: -156.49, acc: 80, t: 62000 }), false);
  assert.equal(t.dist, before);
});
test("moving while paused isn't counted", () => {
  const t = T.newTrack(); jog(t, { speed: 3, seconds: 100 }); T.breakTrack(t); jog(t, { speed: 3, seconds: 100, from: 400000, x: 900 }); near(t.dist, 600, 0.03);
});
test("a locked screen is noticed and the straight line is counted", () => {
  const t = T.newTrack(); jog(t, { speed: 3, seconds: 100 }); jog(t, { speed: 3, seconds: 100, from: 300000, x: 900 }); near(t.dist, 1200, 0.03); assert.equal(t.gap, 200000);
});
test("formatting", () => {
  assert.deepEqual([T.clock(3725), T.clock(59.9), T.paceText(null), T.paceText(539.6), T.paceText(Infinity), T.miles(1609)], ["1:02:05", "0:59", "–:––", "9:00", "–:––", "0.99"]);
});
