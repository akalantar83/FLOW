import test from "node:test";
import assert from "node:assert/strict";
import {
  computeBoundedStagger,
  computeRtlStageDelta,
  computeCardPointerKinematics,
  progressToScaleX,
  detectTextDir,
} from "./motionChoreography";

test("computeBoundedStagger caps delay within routine responsiveness budget and respects reducedMotion", () => {
  assert.equal(computeBoundedStagger(0), 0);
  assert.equal(computeBoundedStagger(3, 0.02, 8, false), 0.06);
  assert.equal(computeBoundedStagger(50, 0.02, 8, false), 0.16);
  assert.equal(computeBoundedStagger(4, 0.02, 8, true), 0);
});

test("computeRtlStageDelta produces symmetric directional offsets for RTL tab order", () => {
  const forward = computeRtlStageDelta("reader", "visual_flow", 18, false);
  assert.equal(forward.direction, 1);
  assert.equal(forward.enterX, -18);
  assert.equal(forward.exitX, 18);

  const backward = computeRtlStageDelta("graph", "editorial", 18, false);
  assert.equal(backward.direction, -1);
  assert.equal(backward.enterX, 18);
  assert.equal(backward.exitX, -18);

  const same = computeRtlStageDelta("reader", "reader", 18, false);
  assert.equal(same.direction, 0);
  assert.equal(same.enterX, 0);

  const reduced = computeRtlStageDelta("reader", "graph", 18, true);
  assert.equal(reduced.enterX, 0);
  assert.equal(reduced.exitX, 0);
});

test("computeCardPointerKinematics normalizes spotlight and clamps tilt angles", () => {
  const center = computeCardPointerKinematics(150, 100, { left: 50, top: 50, width: 200, height: 100 }, 3);
  assert.equal(center.spotX, 50);
  assert.equal(center.spotY, 50);
  assert.equal(center.rotateX, 0);
  assert.equal(center.rotateY, 0);

  const topRight = computeCardPointerKinematics(250, 50, { left: 50, top: 50, width: 200, height: 100 }, 3);
  assert.equal(topRight.spotX, 100);
  assert.equal(topRight.spotY, 0);
  assert.equal(topRight.rotateY, 3);
  assert.equal(topRight.rotateX, 3);
});

test("progressToScaleX clamps percentage into [0, 1] scale factor", () => {
  assert.equal(progressToScaleX(-15), 0);
  assert.equal(progressToScaleX(42.5), 0.425);
  assert.equal(progressToScaleX(140), 1);
  assert.equal(progressToScaleX(Number.NaN), 0);
});

test("detectTextDir resolves Persian RTL vs English LTR headlines accurately", () => {
  assert.equal(detectTextDir(""), "rtl");
  assert.equal(detectTextDir("جهش هوش مصنوعی در پردازش زبان فارسی"), "rtl");
  assert.equal(detectTextDir("Who is Matan Kahana, Israel's new Knesset speaker?"), "ltr");
  assert.equal(detectTextDir("Digital Borders Exposed: an online launch"), "ltr");
  assert.equal(detectTextDir("تحلیل بازار جهانی AI و نیمه‌هادی‌ها در سال ۲۰۲۶"), "rtl");
});
