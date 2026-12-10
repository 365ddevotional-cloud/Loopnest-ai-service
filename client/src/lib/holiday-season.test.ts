import assert from "node:assert/strict";
import { test } from "node:test";
import { getHolidayStage, isChristmasArtworkSeason, type HolidayStage } from "./holiday-season";

test("recurring effects switch at Houston midnight, including across years", () => {
  const cases: Array<[string, HolidayStage, HolidayStage]> = [
    ["12-01", "normal", "christmas"],
    ["12-21", "christmas", "lights"],
    ["01-01", "lights", "fireworks"],
    ["01-08", "fireworks", "christmas"],
    ["01-15", "christmas", "normal"],
  ];

  for (const year of [2026, 2027, 2028]) {
    for (const [day, before, after] of cases) {
      const midnight = Date.parse(`${year}-${day}T06:00:00Z`);
      assert.equal(getHolidayStage(new Date(midnight - 1)), before, `before ${year}-${day}`);
      assert.equal(getHolidayStage(new Date(midnight)), after, `at ${year}-${day}`);
    }
  }
});

test("Christmas artwork is used for the regular and chasing-light phases", () => {
  assert.equal(isChristmasArtworkSeason(new Date("2026-12-12T18:00:00Z")), true);
  assert.equal(isChristmasArtworkSeason(new Date("2026-12-29T18:00:00Z")), true);
  assert.equal(isChristmasArtworkSeason(new Date("2027-01-06T18:00:00Z")), false);
  assert.equal(isChristmasArtworkSeason(new Date("2027-01-09T18:00:00Z")), true);
  assert.equal(isChristmasArtworkSeason(new Date("2027-05-25T18:00:00Z")), false);
});
