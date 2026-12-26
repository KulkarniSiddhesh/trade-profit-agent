import test from "node:test";
import assert from "node:assert/strict";
import { verifyGoogleCredential } from "../src/auth.js";

const originalFetch = globalThis.fetch;
const now = Math.floor(Date.now() / 1000);
const claims = {
  aud: "test-client.apps.googleusercontent.com",
  iss: "https://accounts.google.com",
  sub: "google-subject-123",
  email: "verified@example.com",
  email_verified: "true",
  iat: now,
  exp: now + 3600,
  name: "Test User"
};

function mockTokenInfo(payload, status = 200, reject = false) {
  globalThis.fetch = async (url) => {
    assert.match(String(url), /^https:\/\/oauth2\.googleapis\.com\/tokeninfo\?id_token=/);
    if (reject) throw new Error("network unavailable");
    return new Response(JSON.stringify(payload), { status, headers: { "content-type": "application/json" } });
  };
}

test("accepts a valid Google identity token", async () => {
  mockTokenInfo(claims);
  const result = await verifyGoogleCredential("signed-token", claims.aud);
  assert.equal(result.sub, claims.sub);
  assert.equal(result.email, claims.email);
});

test("rejects a token issued for another OAuth client", async () => {
  mockTokenInfo({ ...claims, aud: "another-client" });
  await assert.rejects(() => verifyGoogleCredential("signed-token", claims.aud), /could not be verified/);
});

test("rejects expired tokens", async () => {
  mockTokenInfo({ ...claims, exp: now - 1 });
  await assert.rejects(() => verifyGoogleCredential("signed-token", claims.aud), /could not be verified/);
});

test("rejects unverified email identities", async () => {
  mockTokenInfo({ ...claims, email_verified: false });
  await assert.rejects(() => verifyGoogleCredential("signed-token", claims.aud), /could not be verified/);
});

test("rejects a token with an untrusted issuer", async () => {
  mockTokenInfo({ ...claims, iss: "attacker.example.com" });
  await assert.rejects(() => verifyGoogleCredential("signed-token", claims.aud), /could not be verified/);
});

test("returns a temporary failure when Google's verification endpoint is unreachable", async () => {
  mockTokenInfo(null, 200, true);
  await assert.rejects(() => verifyGoogleCredential("signed-token", claims.aud), /temporarily unavailable/);
});

test("rejects missing credentials and missing client configuration", async () => {
  await assert.rejects(() => verifyGoogleCredential("", claims.aud), /not configured/);
  await assert.rejects(() => verifyGoogleCredential("signed-token", ""), /not configured/);
});

test.after(() => {
  globalThis.fetch = originalFetch;
});
