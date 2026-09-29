import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const { startPackagedRendererServer } = require("../electron/renderer-server.cjs");

test("packaged renderer serves root, nested routes, assets, and public images", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "zeroclient-renderer-"));
  await mkdir(path.join(root, "_next", "static"), { recursive: true });
  await mkdir(path.join(root, "pera"), { recursive: true });
  await mkdir(path.join(root, "settings"), { recursive: true });
  await writeFile(path.join(root, "index.html"), '<link href="/_next/static/app.css"><img src="/pera/logo.png">');
  await writeFile(path.join(root, "settings.html"), "settings");
  await writeFile(path.join(root, "settings", "account.html"), "account");
  await writeFile(path.join(root, "profiles.html"), "profiles html");
  await writeFile(path.join(root, "profiles.txt"), "profiles rsc");
  await writeFile(path.join(root, "_next", "static", "app.css"), "body{background:#000}");
  await writeFile(path.join(root, "pera", "logo.png"), "png");

  const { server, origin } = await startPackagedRendererServer(root);
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await rm(root, { recursive: true, force: true });
  });

  const privateOrigin = new URL("/", origin);
  const unauthorized = await fetch(privateOrigin);
  assert.equal(unauthorized.status, 403);

  const bootstrap = await fetch(origin);
  assert.equal(bootstrap.status, 200);
  const cookie = bootstrap.headers.get("set-cookie")?.split(";")[0];
  assert.ok(cookie);

  const checks = [
    ["", 200, "text/html", "<link"],
    ["settings", 200, "text/html", "settings"],
    ["settings/account", 200, "text/html", "account"],
    ["_next/static/app.css", 200, "text/css", "background"],
    ["pera/logo.png", 200, "image/png", "png"],
    ["missing", 404, "text/plain", "Not found"],
    ["%E0%A4%A", 404, "text/plain", "Not found"],
  ];

  for (const [url, status, contentType, body] of checks) {
    const response = await fetch(new URL(url || "/", privateOrigin), {
      headers: { Cookie: cookie },
    });
    assert.equal(response.status, status, url);
    assert.match(response.headers.get("content-type") || "", new RegExp(contentType), url);
    assert.match(await response.text(), new RegExp(body), url);
  }

  for (const headers of [{ RSC: "1" }, { "Next-Router-Prefetch": "1" }]) {
    const response = await fetch(new URL("profiles?_rsc=test", privateOrigin), {
      headers: { ...headers, Cookie: cookie },
    });
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type") || "", /text\/x-component/);
    assert.equal(await response.text(), "profiles rsc");
  }
});

test("packaging contains only Electron runtime production dependencies", async () => {
  const packageJson = require("../package.json");
  assert.deepEqual(Object.keys(packageJson.dependencies).sort(), ["adm-zip", "discord-rpc"]);
  assert.equal(packageJson.build.npmRebuild, false);
  assert.equal(packageJson.build.files.includes("node_modules/**/*"), false);
  assert.equal(packageJson.build.files.includes("public/**/*"), false);
  assert.equal(packageJson.build.files.includes("out/**/*"), true);
  assert.equal(packageJson.build.files.includes("!node_modules/register-scheme/**/*"), true);
});
