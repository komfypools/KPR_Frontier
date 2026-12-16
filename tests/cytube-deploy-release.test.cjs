"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const SCRIPT = path.resolve(__dirname, "../tools/spacetool/cytube-deploy-release.cjs");

function runWith(env) {
  return spawnSync(process.execPath, [SCRIPT], {
    encoding: "utf8",
    env: {
      ...process.env,
      CYTUBE_RELEASE_VERSION: "",
      CYTUBE_DEPLOY_CONFIRMATION: "",
      CYTUBE_USERNAME: "",
      CYTUBE_PASSWORD: "",
      ...env
    },
    timeout: 10000
  });
}

test("CyTube deploy rejects a missing release version before starting", () => {
  const result = runWith({});
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /CYTUBE_RELEASE_VERSION must be an exact v0\.6\.xxx version/);
});

test("CyTube deploy rejects an invalid release version before starting", () => {
  const result = runWith({ CYTUBE_RELEASE_VERSION: "latest" });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /CYTUBE_RELEASE_VERSION must be an exact v0\.6\.xxx version/);
});

test("CyTube deploy refuses to proceed without explicit DEPLOY confirmation", () => {
  const result = runWith({ CYTUBE_RELEASE_VERSION: "0.6.194" });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /manual confirmation DEPLOY is required/);
});

test("CyTube deploy checks for credentials before any release or browser work", () => {
  const result = runWith({
    CYTUBE_RELEASE_VERSION: "0.6.194",
    CYTUBE_DEPLOY_CONFIRMATION: "DEPLOY"
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Set CYTUBE_USERNAME and CYTUBE_PASSWORD as GitHub Actions secrets/);
});
