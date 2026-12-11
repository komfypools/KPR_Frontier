"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const repoRoot = path.resolve(__dirname, "..");
const releaseDirectory = path.join(repoRoot, "v-0-6-XXX");
const expectedVersion = "0.6.150";
const expectedFilename = `KEPLER-REACH_v${expectedVersion}.js`;
const escapedVersion = expectedVersion.replaceAll(".", "[.]");
const releasePath = path.join(releaseDirectory, expectedFilename);

test("current release exists at the canonical versioned path", () => {
  assert.ok(fs.existsSync(releasePath), `Missing ${path.relative(repoRoot, releasePath)}`);
  assert.ok(fs.statSync(releasePath).isFile());
});

test("current release filename, header and runtime metadata agree", () => {
  const source = fs.readFileSync(releasePath, "utf8");
  assert.match(source, new RegExp(`KEPLER REACH ${escapedVersion}`),
    "release header must declare the filename version");
  assert.ok(source.includes('version: "' + expectedVersion + '"'), "runtime CONFIG.version must match the release filename");
    "runtime CONFIG.version must match the release filename");
});

test("current release parses as JavaScript without executing browser code", () => {
  const source = fs.readFileSync(releasePath, "utf8");
  assert.doesNotThrow(() => new vm.Script(source, { filename: expectedFilename }));
});

test("previous release is preserved", () => {
  const previous = path.join(releaseDirectory, "KEPLER-REACH_v0.6.149.js");
  assert.ok(fs.existsSync(previous), "v0.6.149 must remain available as a historical release");
});

test("versioned JavaScript files use the canonical filename convention", () => {
  const entries = fs.readdirSync(releaseDirectory, { withFileTypes: true });
  const malformed = entries
    .filter(entry => entry.isFile() && /^KEPLER-REACH_v0[._-]6[._-]/i.test(entry.name))
    .filter(entry => !/^KEPLER-REACH_v0\.6\.\d+\.js$/.test(entry.name))
    .map(entry => entry.name)
    // Preserve the pre-existing v0.6.136 legacy filename; new releases must use dotted semver.
    .filter(name => name !== "KEPLER-REACH_v0_6_136.js");
  assert.deepEqual(malformed, [], "new release filenames must not contain descriptive suffixes or alternate separators");
});
