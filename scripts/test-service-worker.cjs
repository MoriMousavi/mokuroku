/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const source = fs.readFileSync(path.join(__dirname, "../public/sw.js"), "utf8");

function setup(failure) {
  const handlers = {};
  const stored = new Map();
  let fetches = 0;
  let claimed = false;
  const fail = () => {
    throw new Error("Cache Storage unavailable");
  };
  const cache = {
    async match(request) {
      if (failure === "match") fail();
      return stored.get(request.url)?.clone();
    },
    async put(request, response) {
      if (failure === "put") fail();
      stored.set(request.url, response.clone());
    },
    async keys() {
      return [...stored.keys()];
    },
    async delete() {},
  };
  const caches = {
    async open() {
      if (failure === "open") fail();
      return cache;
    },
    async keys() {
      if (failure === "open") fail();
      return [];
    },
    async delete() {},
  };
  class BasicResponse extends Response {
    get type() {
      return "basic";
    }
  }
  const self = {
    location: { origin: "https://mokuroku.test" },
    addEventListener(name, handler) {
      handlers[name] = handler;
    },
    clients: {
      async claim() {
        claimed = true;
      },
    },
  };
  vm.runInNewContext(source, {
    self,
    caches,
    URL,
    Headers,
    Response,
    fetch: async () => {
      fetches++;
      return new BasicResponse("asset", {
        status: 200,
        headers: { "Content-Type": "application/javascript" },
      });
    },
  });
  return {
    stored,
    get fetches() {
      return fetches;
    },
    get claimed() {
      return claimed;
    },
    async request(pathname) {
      let result;
      handlers.fetch({
        request: {
          url: "https://mokuroku.test" + pathname,
          method: "GET",
          mode: "cors",
          headers: new Headers(),
        },
        respondWith(promise) {
          result = promise;
        },
      });
      return result;
    },
    async activate() {
      let result;
      handlers.activate({
        waitUntil(promise) {
          result = promise;
        },
      });
      await result;
    },
  };
}

test("caches public static assets and leaves private requests alone", async () => {
  const sw = setup();
  for (let i = 0; i < 2; i++) {
    const response = await sw.request("/_next/static/chunks/app.js");
    assert.equal(await response.text(), "asset");
  }
  assert.equal(sw.fetches, 1);
  assert.equal(sw.stored.size, 1);
  assert.equal(await sw.request("/api/covers/private.jpg"), undefined);
  assert.equal(await sw.request("/"), undefined);
});

for (const failure of ["open", "match", "put"]) {
  test(`returns network assets when cache ${failure} fails`, async () => {
    const sw = setup(failure);
    for (const pathname of [
      "/_next/static/chunks/app.js",
      "/_next/static/css/app.css",
      "/fonts/example.woff2",
    ]) {
      const response = await sw.request(pathname);
      assert.equal(await response.text(), "asset");
    }
    assert.equal(sw.fetches, 3);
    assert.equal(sw.stored.size, 0);
  });
}

test("activates when Cache Storage is unavailable", async () => {
  const sw = setup("open");
  await sw.activate();
  assert.equal(sw.claimed, true);
});
