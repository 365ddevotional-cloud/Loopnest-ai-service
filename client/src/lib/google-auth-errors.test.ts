import test from "node:test";
import assert from "node:assert/strict";
import { googleAuthError } from "./google-auth-errors";

test("Google account conflict preserves the original account and saved content", () => {
  for (const code of ["auth/account-exists-with-different-credential", "auth/credential-already-in-use", "auth/email-already-in-use"]) {
    assert.match(googleAuthError(code), /original devotional account method/);
    assert.match(googleAuthError(code), /saved content/);
  }
});

test("Safari popup blocked explains a usable fallback", () => {
  const error = googleAuthError("auth/popup-blocked");
  assert.match(error, /Allow pop-ups/);
  assert.match(error, /devotional account email and password/);
});

test("cancelled Google login does not ask for an app password", () => {
  assert.match(googleAuthError("auth/popup-closed-by-user"), /cancelled/);
  assert.doesNotMatch(googleAuthError("auth/popup-closed-by-user"), /password/);
});

test("unavailable provider or domain retains existing login", () => {
  for (const code of ["auth/operation-not-allowed", "auth/unauthorized-domain", "auth/operation-not-supported-in-this-environment"]) {
    assert.match(googleAuthError(code), /not available/);
    assert.match(googleAuthError(code), /devotional account email and password/);
  }
});

test("unrecognized provider errors never expose raw metadata", () => {
  const sensitive = "unrecognized-token-or-private-details";
  assert.doesNotMatch(googleAuthError(sensitive), /unrecognized-token-or-private-details/);
});
