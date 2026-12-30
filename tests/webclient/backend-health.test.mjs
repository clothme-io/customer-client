import { test } from "node:test";
import assert from "node:assert/strict";
import { probeBackend } from "../../src/lib/backendApi.js";

test("health uses bounded read-only uncached JSON pings", async (t) => {
  const original = process.env.BACKEND_API_URL;
  t.after(() => {
    if (original === undefined) delete process.env.BACKEND_API_URL;
    else process.env.BACKEND_API_URL = original;
  });
  let response = () => Response.json({ ok: true });
  t.mock.method(globalThis, "fetch", (url, options) => {
    assert.equal(url, "https://example.invalid/v1/ping");
    assert.equal(options.method, "GET");
    assert.equal(options.body, undefined);
    assert.equal(options.cache, "no-store");
    assert.equal(options.redirect, "error");
    return response(options.signal);
  });
  for (const suffix of ["", "/v1/"]) {
    process.env.BACKEND_API_URL = "https://example.invalid" + suffix;
    assert.equal((await probeBackend()).reachable, true);
  }
  response = () => Response.json({}, { status: 503 });
  assert.equal((await probeBackend()).error, "http_error");
  response = () => new Response("<html>");
  assert.equal((await probeBackend()).error, "unexpected_content");
  response = (signal) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(Response.json({})), 2500);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(signal.reason);
    });
  });
  assert.equal((await probeBackend()).error, "timeout");
});
