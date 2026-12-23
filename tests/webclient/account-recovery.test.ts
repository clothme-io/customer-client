import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

function handler(status = 204) {
  const calls: unknown[] = [];
  const source = readFileSync("app/api/webclient/password/route.ts", "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  class CustomerApiError extends Error {
    status = status;
  }
  const api = {
    NextResponse: Response,
    CustomerApiError,
    async customerFetch(path: string, opts: unknown) {
      calls.push([path, opts]);
      if (status >= 400) throw new CustomerApiError();
    },
    async clearSession() {
      calls.push("clear");
    },
  };
  const route = {} as { POST(req: Request): Promise<Response> };
  new Function("exports", "require", js)(route, () => api);
  return {
    calls,
    post: (data: unknown) =>
      route.POST(
        new Request("https://dv-app.clothme.io/api/webclient/password", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(data),
        }),
      ),
  };
}
const token = "a".repeat(43);
const newPassword = "a-sample-password";
test("forgot forwards only the trimmed email and never discloses account existence", async () => {
  for (const status of [204, 404]) {
    const { post, calls } = handler(status);
    assert.equal(
      (await post({ email: " qa@clothme.io ", extra: 1 })).status,
      204,
    );
    assert.deepEqual(calls, [
      [
        "/v1/auth/password/forgot",
        { method: "POST", body: { email: "qa@clothme.io" } },
      ],
    ]);
  }
});
test("reset rejects invalid input before sending and clears cookies only after success", async () => {
  const { post, calls } = handler();
  for (const data of [
    { token: "bad", newPassword },
    { token, newPassword: "short" },
    { email: "broken" },
    null,
  ])
    assert.equal((await post(data)).status, 400);
  assert.deepEqual(calls, []);
  assert.equal((await post({ token, newPassword })).status, 204);
  assert.deepEqual(calls, [
    [
      "/v1/auth/password/reset",
      { method: "POST", body: { token, newPassword } },
    ],
    "clear",
  ]);
});
test("expired tokens and throttling leave the session intact", async () => {
  for (const status of [401, 429]) {
    const { post, calls } = handler(status);
    assert.equal(
      (await post({ token, newPassword })).status,
      status === 401 ? 400 : 429,
    );
    assert.equal(calls.length, 1);
  }
});
