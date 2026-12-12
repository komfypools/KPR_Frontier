"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { runCampaign, validateCampaignId, requireAdapter, planFingerprint } = require("../tools/spacetool/campaign-runner.cjs");

test("campaign IDs and adapter contract are validated", () => {
  assert.equal(validateCampaignId("haven-six-2026-12-13"), "haven-six-2026-12-13");
  assert.throws(() => validateCampaignId("../unsafe"), /Campaign ID/);
  assert.throws(() => requireAdapter({ connect() {} }), /navigateToViewpoint/);
});


test("campaign plan fingerprint changes when viewpoint content changes", () => {
  const base = { schema: "plan/1", viewpoints: [{ id: "a", sequence: 1 }] };
  assert.equal(planFingerprint(base), planFingerprint({ schema: "plan/1", viewpoints: [{ id: "a", sequence: 1 }] }));
  assert.notEqual(planFingerprint(base), planFingerprint({ schema: "plan/1", viewpoints: [{ id: "a", sequence: 2 }] }));
});
\nfunction makeAdapter(options = {}) {
  let active = null;
  let failed = false;
  const calls = { connect: 0, navigate: [], inspect: 0, screenshot: 0, close: 0 };
  return {
    calls,
    async connect() { calls.connect++; return { id: "mock-session" }; },
    async navigateToViewpoint(viewpoint) {
      calls.navigate.push(viewpoint.id);
      active = viewpoint;
      if (options.failOnceAt === viewpoint.id && !failed) {
        failed = true;
        throw new Error("simulated navigation interruption");
      }
      return { status: "PASS", framingVerified: true, framing: { checks: ["mock framing verified"] }, viewport: { width: 1440, height: 1000 } };
    },
    async inspect() {
      calls.inspect++;
      const x = (active.sequence || 1) * 20;
      return {
        schema: "kepler-spatial-inspection/2",
        status: "OK",
        viewpoint: { available: true, positionM: [x, 10, 20], quaternion: [0, 0, 0, 1] },
        findings: [],
        counts: { inspected: 1 }
      };
    },
    async screenshot() { calls.screenshot++; return Buffer.from("PNG:" + active.id); },
    async close() { calls.close++; }
  };
}

test("campaign runs all six viewpoints in one session and archives immutable evidence", async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "spacetool-campaign-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  let tick = 0;
  const adapter = makeAdapter();
  const result = await runCampaign({
    adapter, campaignId: "campaign-complete", repositoryRoot: root,
    reportDirectory: path.join(root, "reports"),
    targetUrl: "https://cytu.be/r/Kepler-Frontier",
    now: () => new Date(Date.UTC(2026, 11, 13, 0, 0, tick++)),
    validateReport: () => [],
    auditCoverage: () => ({ status: "PASS", summary: { requiredViewpoints: 6 }, generatedAt: "2026-12-13T00:00:00.000Z" })
  });
  assert.equal(result.ok, true);
  assert.equal(result.manifest.status, "COMPLETE");
  assert.equal(result.manifest.completedCount, 6);
  assert.equal(result.manifest.coverageAudit.status, "PASS");
  assert.equal(adapter.calls.connect, 1);
  assert.equal(adapter.calls.navigate.length, 6);
  assert.equal(adapter.calls.screenshot, 6);
  assert.equal(adapter.calls.close, 1);
  for (const step of result.manifest.viewpoints) {
    assert.equal(step.status, "COMPLETE");
    assert.ok(fs.existsSync(path.join(root, step.reportPath)));
    assert.ok(fs.existsSync(path.join(root, step.screenshotPath)));
  }
});

test("campaign pauses on failure and resumes completed viewpoints without recapturing them", async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "spacetool-campaign-resume-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  let tick = 0;
  const now = () => new Date(Date.UTC(2026, 11, 13, 1, 0, tick++));
  const adapter = makeAdapter({ failOnceAt: "central-settlement" });
  const options = {
    adapter, campaignId: "campaign-resume", repositoryRoot: root,
    reportDirectory: path.join(root, "reports"),
    targetUrl: "https://cytu.be/r/Kepler-Frontier",
    now, validateReport: () => [],
    auditCoverage: () => ({ status: "PASS", summary: { requiredViewpoints: 6 }, generatedAt: "2026-12-13T00:00:00.000Z" })
  };
  await assert.rejects(() => runCampaign(options), /Campaign paused at central-settlement/);
  const manifestPath = path.join(root, "reports", "campaigns", "campaign-resume.json");
  const paused = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  assert.equal(paused.status, "PAUSED");
  assert.equal(paused.completedCount, 2);
  const firstRunScreenshotCount = adapter.calls.screenshot;
  const resumed = await runCampaign(options);
  assert.equal(resumed.ok, true);
  assert.equal(resumed.manifest.status, "COMPLETE");
  assert.equal(adapter.calls.screenshot - firstRunScreenshotCount, 4);
  assert.equal(adapter.calls.connect, 2);
  assert.equal(adapter.calls.close, 2);
});

test("campaign refuses to resume against a different target room URL", async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "spacetool-campaign-origin-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  let tick = 0;
  const adapter = makeAdapter({ failOnceAt: "orbital-overview" });
  const base = {
    adapter, campaignId: "campaign-origin", repositoryRoot: root,
    reportDirectory: path.join(root, "reports"),
    now: () => new Date(Date.UTC(2026, 11, 13, 2, 0, tick++)),
    validateReport: () => []
  };
  await assert.rejects(() => runCampaign({ ...base, targetUrl: "https://cytu.be/r/Kepler-Frontier" }), /Campaign paused/);
  await assert.rejects(() => runCampaign({ ...base, targetUrl: "https://cytu.be/r/OtherRoom" }), /different target room URL/);
});


test("campaign preserves a completed archive but reports final coverage findings", async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "spacetool-campaign-findings-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  let tick = 0;
  const adapter = makeAdapter();
  const options = {
    adapter, campaignId: "campaign-findings", repositoryRoot: root,
    reportDirectory: path.join(root, "reports"),
    targetUrl: "https://cytu.be/r/Kepler-Frontier",
    now: () => new Date(Date.UTC(2026, 11, 13, 3, 0, tick++)),
    validateReport: () => [],
    auditCoverage: () => ({ status: "FAIL", summary: { duplicatePosePairs: 1 }, generatedAt: "2026-12-13T03:00:00.000Z" })
  };
  const first = await runCampaign(options);
  assert.equal(first.ok, false);
  assert.equal(first.manifest.status, "COMPLETE_WITH_FINDINGS");
  const captureCount = adapter.calls.screenshot;
  const resumed = await runCampaign(options);
  assert.equal(resumed.ok, false);
  assert.equal(adapter.calls.screenshot, captureCount);
});
