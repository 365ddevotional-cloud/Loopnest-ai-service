import assert from "node:assert/strict";
import { test } from "node:test";
import { READING_LANGUAGES } from "../../../shared/reading-languages";
import { CARD_LABELS, CARD_TITLES } from "./cardLanguages";

test("every selectable card language has all titles and both name labels", () => {
  for (const { code } of READING_LANGUAGES) {
    assert.ok(CARD_LABELS[code], `missing card language ${code}`);
    assert.equal(CARD_LABELS[code].length, CARD_TITLES.length + 1);
    assert.ok(CARD_LABELS[code].every(label => label.trim().length > 0));
  }
  assert.equal(CARD_LABELS.pt[CARD_TITLES.indexOf("Happy Birthday") - 1], "Feliz aniversário");
  assert.deepEqual(CARD_LABELS.pt.slice(-2), ["Para", "De"]);
});
