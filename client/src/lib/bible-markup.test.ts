import assert from "node:assert/strict";
import { test } from "node:test";
import { formatVerseCopy, highlightAppearance, loadVerseBold, saveVerseBold, toggleBoldRange } from "./bible-markup";

test("clipboard text includes a range and the translation actually displayed", () => {
  assert.equal(formatVerseCopy("John", 1, "KJV", [{ verse: 11, text: "First verse" }, { verse: 12, text: "Second verse" }]),
    "11 First verse\n12 Second verse\n\n— John 1:11–12 (KJV)");
  assert.equal(formatVerseCopy("John", 1, "WEB", [{ verse: 12, text: "chosen words" }]), "chosen words\n\n— John 1:12 (WEB)");
});

test("whole and partial bold selections merge, split, and reload without spilling across translations", () => {
  const data = new Map<string, string>();
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  } });
  try {
    const word = "first second last";
    let ranges = toggleBoldRange([], { start: 0, end: word.length });
    ranges = toggleBoldRange(ranges, { start: 6, end: 12 });
    assert.deepEqual(ranges, [{ start: 0, end: 6 }, { start: 12, end: word.length }]);
    saveVerseBold("john:1:KJV:12", word, ranges);
    assert.deepEqual(loadVerseBold("john:1:KJV:12", word), ranges);
    assert.deepEqual(loadVerseBold("john:1:WEB:12", word), []);
    assert.deepEqual(loadVerseBold("john:1:KJV:12", "changed wording"), []);
    assert.deepEqual(toggleBoldRange(ranges, { start: 0, end: word.length }), [{ start: 0, end: word.length }]);
  } finally {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});

test("custom backgrounds allow strong colors and gradients without accepting invalid CSS", () => {
  assert.deepEqual(highlightAppearance({ color: "#000000", strength: 100 }), { background: "rgb(0,0,0)", color: "#ffffff" });
  assert.match(highlightAppearance({ color: "#ffffff", endColor: "#000000", strength: 100 })?.background ?? "", /^linear-gradient\(/);
  assert.equal(highlightAppearance({ color: "url(https://example.com)", strength: 100 }), undefined);
  assert.equal(highlightAppearance(undefined), undefined);
});
