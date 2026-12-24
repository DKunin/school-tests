import { randomUUID } from "node:crypto";
import { test } from "node:test";
import assert from "node:assert/strict";
import { openStats } from "../scripts/stats.mjs";

test("counts distinct browsers across days and updates the same view cumulatively", t => {
  const stats = openStats(":memory:");
  t.after(() => stats.close());
  const first = { view: randomUUID(), visitor: randomUUID(), page: "/", device: "phone", ms: 0 };
  const second = { ...first, view: randomUUID(), page: "/subjects/math/", ms: 5_000 };
  const third = { ...second, view: randomUUID(), visitor: randomUUID(), device: "desktop", ms: 10_000 };

  const beforeMidnight = new Date("2026-12-23T20:59:59Z");
  const afterMidnight = new Date("2026-12-23T21:00:00Z");
  stats.record(first, beforeMidnight);
  stats.record({ ...first, ms: 15_000 }, afterMidnight);
  stats.record({ ...first, ms: 12_000 }, afterMidnight);
  stats.record({ ...first, visitor: third.visitor, ms: 24_000 }, afterMidnight);
  stats.record(second, afterMidnight);
  stats.record(third, afterMidnight);

  const report = stats.report(7, afterMidnight);
  assert.deepEqual({ ...report.total }, { visitors: 2, views: 3, averageMs: 10_000 });
  assert.deepEqual(report.days.map(({ visitors }) => visitors), [0, 0, 0, 0, 0, 1, 2]);
  assert.equal(report.days.at(-1).day, "2026-12-24");
  assert.deepEqual(report.devices, [
    { device: "phone", views: 2 }, { device: "tablet", views: 0 }, { device: "desktop", views: 1 }
  ]);
  assert.deepEqual({ ...report.pages[0] }, { page: "/subjects/math/", views: 2, averageMs: 7_500 });
});

test("limits history to 30 Moscow calendar days and purges older visits", t => {
  const stats = openStats(":memory:");
  t.after(() => stats.close());
  const visit = { view: randomUUID(), visitor: randomUUID(), page: "/", device: "tablet", ms: 1_000 };
  const expired = new Date("2026-11-24T20:59:59Z");
  const retained = new Date("2026-11-24T21:00:00Z");
  const today = new Date("2026-12-24T16:00:00Z");
  stats.record(visit, expired);
  stats.record({ ...visit, view: randomUUID() }, retained);

  assert.equal(stats.report(7, today).total.views, 0);
  assert.equal(stats.report(30, today).total.views, 1);
  stats.prune(today);
  assert.equal(stats.report(7, expired).total.views, 0);
  assert.equal(stats.report(30, today).total.views, 1);
});
