import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const id = "19a47f34-997f-4402-a08d-10bfd8959ac4";
class ApiError extends Error { status = 404; }

function catalog(customerFetch: (...args: any[]) => Promise<any>) {
  const source = readFileSync(new URL("../../app/(webclient)/lib/catalog.ts", import.meta.url), "utf8");
  const exports: any = {};
  vm.runInNewContext(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, {
    exports,
    require(name: string) {
      if (name === "./api") return { customerFetch, CustomerApiError: ApiError };
      if (name === "react") return { cache: (fn: Function) => fn };
      if (name === "next/cache") return { unstable_cache: (fn: Function) => fn };
      throw new Error(name);
    },
  });
  return exports.fetchBrandDetail;
}

test("signed-out brand links use only the public profile and primary location", async () => {
  const load = catalog(async (...args) => {
    assert.deepEqual(args, ["/v1/catalog/brands/" + id]);
    return { id, name: "Public", vendorId: "omit", products: ["private"],
      locations: [{ city: "Other" }, { city: "Primary", isPrimary: true }] };
  });
  for (const session of [null, undefined, { accessToken: "" }]) {
    const { brand } = await load(id, session);
    assert.equal(brand.name, "Public");
    assert.equal(brand.city, "Primary");
    assert.ok(!("products" in brand) && !("vendorId" in brand));
  }
});

test("invalid and unpublished brand links reach the existing not-found path", async () => {
  const load = catalog(async () => { throw new ApiError(); });
  assert.equal((await load(id, null)).brand, undefined);
  assert.equal((await catalog(async () => assert.fail())("../account", null)).brand, undefined);
  assert.equal((await catalog(async () => ({ id, name: "No location" }))(id)).brand.name, "No location");
});

test("authenticated brands still use the original personalized endpoint", async () => {
  const session = { accessToken: "test", accountId: "a", personId: "p" };
  const result = { brand: { id, products: [{ id: "personal" }] } };
  const load = catalog(async (path, options) => {
    assert.equal(path, "/v1/catalog/brand-details");
    assert.equal(options.accessToken, session.accessToken);
    assert.equal(options.personId, session.personId);
    assert.equal(options.query.brandId, id);
    assert.equal(options.query.accountId, session.accountId);
    return result;
  });
  assert.equal(await load(id, session), result);
});

test("mismatched public profiles are never rendered", async () => {
  const load = catalog(async () => ({ id: "another-brand", name: "Wrong" }));
  assert.equal((await load(id, null)).brand, undefined);
});

test("personalized access failures never retry as anonymous", async () => {
  let calls = 0;
  const error = Object.assign(new ApiError(), { status: 401 });
  const load = catalog(async (path) => {
    calls++;
    assert.equal(path, "/v1/catalog/brand-details");
    throw error;
  });
  await assert.rejects(load(id, { accessToken: "test" }), error);
  assert.equal(calls, 1);
});
