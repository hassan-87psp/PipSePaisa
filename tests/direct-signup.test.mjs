import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { stripTypeScriptTypes } from "node:module";

const filename = new URL("../supabase/functions/direct-signup/index.ts", import.meta.url);
const source = readFileSync(filename, "utf8").replace(/^import .*;\r?$/gm, "");
const script = new vm.Script(stripTypeScriptTypes(source), { filename: "index.ts" });

function fixture({ authError = null, userId = "mock-user-id", reserve = "ok", reserveError = null } = {}) {
  let handler, authCalls = 0, reserveCalls = 0, submitted;
  const context = {
    Deno: { env: { get: name => ({ SUPABASE_URL: "https://example.invalid", SUPABASE_SERVICE_ROLE_KEY: "mock-key" }[name]) }, serve(fn) { handler = fn; } },
    createClient() {
      return {
        rpc: async (name) => { assert.equal(name, "psp_direct_signup_reserve_v6"); reserveCalls++; return { data: reserve, error: reserveError }; },
        from: () => ({ delete: () => ({ lt: async () => ({ error: null }) }) }),
        auth: { admin: { createUser: async input => { submitted = input; authCalls++; return { data: { user: userId ? { id: userId } : null }, error: authError }; } } },
      };
    },
    Request, Response, TextEncoder, crypto, console: { error() {}, warn() {} },
  };
  script.runInNewContext(context);
  return {
    async post(input = { email: "test@example.invalid", password: "mock-password", metadata: { role: "admin", portal: "admin" } }) {
      const response = await handler(new Request("https://example.invalid/direct-signup", { method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify(input) }));
      return { status: response.status, body: await response.json() };
    },
    async request(method) { return handler(new Request("https://example.invalid/direct-signup", { method })); },
    counts() { return { authCalls, reserveCalls, submitted }; },
  };
}
test("GoTrue validation failures are client 400s, with no raw rejected email", async () => {
  const f = fixture({ authError: { status: 400, code: "validation_failed", message: "Unable to validate email address: hidden@example.invalid" } });
  const r = await f.post();
  assert.equal(r.status, 400); assert.equal(r.body.code, "validation_failed");
  assert.equal(r.body.ok, false); assert.doesNotMatch(r.body.error, /hidden@/);
  assert.equal(f.counts().authCalls, 1);
});
test("duplicate email remains 409", async () => {
  const f = fixture({ authError: { status: 422, code: "email_exists", message: "User already registered" } });
  const r = await f.post(); assert.equal(r.status, 409); assert.equal(r.body.code, "already_registered");
});
test("upstream unexpected 500 remains 500", async () => {
  const f = fixture({ authError: { status: 500, code: "validation_failed", message: "unexpected failure" } });
  assert.equal((await f.post()).status, 500);
});
test("other auth errors are not silently swallowed", async () => {
  const f = fixture({ authError: { status: 503, code: "unexpected_failure", message: "service unavailable" } });
  assert.equal((await f.post()).status, 500);
});
test("healthy signup still returns success and user role is forced", async () => {
  const f = fixture(); const r = await f.post();
  assert.equal(r.status, 200); assert.deepEqual(r.body, { ok: true, user_id: "mock-user-id", email_confirmed: true });
  assert.equal(f.counts().submitted.user_metadata.role, "user"); assert.equal(f.counts().submitted.user_metadata.portal, "user");
  assert.equal(f.counts().reserveCalls, 1);
});
test("invalid email rejected before rate reservation", async () => {
  const f = fixture(); assert.equal((await f.post({ email: "not-an-email", password: "mock-password" })).status, 400);
  assert.equal(f.counts().authCalls, 0); assert.equal(f.counts().reserveCalls, 0);
});
test("short password rejected before rate reservation", async () => {
  const f = fixture(); assert.equal((await f.post({ email: "test@example.invalid", password: "short" })).status, 400);
  assert.equal(f.counts().authCalls, 0); assert.equal(f.counts().reserveCalls, 0);
});
for (const reserve of ["email_limit","ip_limit"]) test("rate limit "+reserve+" remains 429", async () => {
  const f = fixture({ reserve }); assert.equal((await f.post()).status, 429); assert.equal(f.counts().authCalls, 0);
});
test("reservation failure stays fail-closed, 503", async () => {
  const f = fixture({ reserveError: { message: "unavailable" } }); assert.equal((await f.post()).status, 503); assert.equal(f.counts().authCalls, 0);
});
test("missing created user remains 500", async () => {
  const f = fixture({ userId: null }); assert.equal((await f.post()).status, 500);
});
test("CORS and method guard unchanged", async () => {
  const f=fixture(); assert.equal((await f.request("OPTIONS")).status, 200); assert.equal((await f.request("GET")).status, 405);
  assert.equal(f.counts().authCalls, 0); assert.equal(f.counts().reserveCalls, 0);
});