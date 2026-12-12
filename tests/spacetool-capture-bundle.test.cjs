"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { loadPlan } = require("../tools/spacetool/viewpoint-coverage.cjs");
const { RUNTIME_RELEASE } = require("../tools/spacetool/camera-presets.cjs");
const { validateAndExpandBundle } = require("../tools/spacetool/validate-capture-bundle.cjs");
function fixture(root, mutate = () => {}) {
  const plan = loadPlan();
  const captures = plan.viewpoints.slice().sort((a,b)=>a.sequence-b.sequence).map((view, index) => {
    const bytes = Buffer.from([0xff,0xd8,0xff,0xd9,index]);
    return {
      id: view.id, sequence: view.sequence, name: view.name,
      pose: { positionM: [index * 20, 10 + index, 50], targetM: [index * 20, 10 + index, 0], upM: [0,1,0], quaternion: [0,0,0,1] },
      framing: {
        operatorApproved: true, approvalNote: "View framing checked for " + view.id,
        approvedBy: "test operator", approvedAt: "2026-12-11T12:00:00.000Z",
        evidenceChecks: view.evidenceChecks, landmarks: [{ label: "focus", positionM: [index * 20, 10 + index, 0] }]
      },
      evidence: { mimeType: "image/jpeg", dataBase64: bytes.toString("base64"), screenshotBytes: bytes.length, screenshotSha256: crypto.createHash("sha256").update(bytes).digest("hex") }
    };
  });
  const bundle = {
    schema: "spacetool-live-capture-bundle/1", calibrationId: "test-calibration",
    runtimeRelease: RUNTIME_RELEASE, targetUrl: "https://cytu.be/r/Kepler-Frontier",
    createdAt: "2026-12-11T12:00:00.000Z", operator: "test operator",
    coordinateSpace: "world-space metres", viewpointCount: captures.length, viewpoints: captures
  };
  mutate(bundle);
  const inbox = path.join(root, "docs/reports/spatial/inbox");
  fs.mkdirSync(inbox, { recursive: true });
  const file = path.join(inbox, "guided-capture-bundle.json");
  fs.writeFileSync(file, JSON.stringify(bundle));
  return file;
}
test("browser capture bundle expands into immutable validated camera presets and screenshot files", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "spacetool-bundle-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const file = fixture(root);
  const result = validateAndExpandBundle(file, { repositoryRoot: root });
  assert.equal(result.ok, true);
  assert.equal(result.viewpointCount, 6);
  const preset = JSON.parse(fs.readFileSync(path.join(root, result.outputPath), "utf8"));
  assert.equal(preset.runtimeRelease, RUNTIME_RELEASE);
  assert.equal(preset.viewpoints.length, 6);
  for (const item of preset.viewpoints) assert.ok(fs.existsSync(path.join(root, item.evidence.screenshotPath)));
  assert.throws(() => validateAndExpandBundle(file, { repositoryRoot: root }), /already exists/);
});
test("browser capture bundle rejects duplicate measured camera poses", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "spacetool-bundle-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const file = fixture(root, bundle => {
    bundle.viewpoints[1].pose.positionM = bundle.viewpoints[0].pose.positionM.slice();
    bundle.viewpoints[1].pose.targetM = bundle.viewpoints[0].pose.targetM.slice();
  });
  assert.throws(() => validateAndExpandBundle(file, { repositoryRoot: root }), /Duplicate measured camera pose/);
});
test("browser capture bundle rejects tampered screenshot bytes and wrong room", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "spacetool-bundle-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const tampered = fixture(root, bundle => { bundle.viewpoints[0].evidence.dataBase64 = Buffer.from("not jpeg").toString("base64"); });
  assert.throws(() => validateAndExpandBundle(tampered, { repositoryRoot: root }), /size is invalid|bytes do not match|SHA-256/);
  fs.rmSync(path.join(root, "docs/reports/spatial/inbox"), { recursive: true, force: true });
  const wrongRoom = fixture(root, bundle => { bundle.targetUrl = "https://cytu.be/r/Other"; });
  assert.throws(() => validateAndExpandBundle(wrongRoom, { repositoryRoot: root }), /exactly https/);
});
test("browser capture bundle rejects incomplete, unapproved, altered-checklist and stale runtime data", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "spacetool-bundle-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const incomplete = fixture(root, bundle => { bundle.viewpoints.pop(); bundle.viewpointCount--; });
  assert.throws(() => validateAndExpandBundle(incomplete, { repositoryRoot: root }), /exactly 6 viewpoints/);
  fs.rmSync(path.join(root, "docs/reports/spatial/inbox"), { recursive: true, force: true });
  const unapproved = fixture(root, bundle => { bundle.viewpoints[0].framing.operatorApproved = false; });
  assert.throws(() => validateAndExpandBundle(unapproved, { repositoryRoot: root }), /not been explicitly approved/);
  fs.rmSync(path.join(root, "docs/reports/spatial/inbox"), { recursive: true, force: true });
  const alteredChecks = fixture(root, bundle => { bundle.viewpoints[0].framing.evidenceChecks[0] = "operator edited the checklist"; });
  assert.throws(() => validateAndExpandBundle(alteredChecks, { repositoryRoot: root }), /do not exactly match/);
  fs.rmSync(path.join(root, "docs/reports/spatial/inbox"), { recursive: true, force: true });
  const stale = fixture(root, bundle => { bundle.runtimeRelease = "0.6.176"; });
  assert.throws(() => validateAndExpandBundle(stale, { repositoryRoot: root }), /runtimeRelease must be/);
});
