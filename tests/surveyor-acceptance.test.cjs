"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const runnerPath = path.join(__dirname, "../tools/spacetool/surveyor-acceptance.cjs");
const workflowPath = path.join(__dirname, "../.github/workflows/surveyor-browser-acceptance.yml");
test("live Surveyor Playwright acceptance runner parses and targets v0.6.194", () => {
  const source = fs.readFileSync(runnerPath, "utf8");
  assert.doesNotThrow(() => new vm.Script(source, { filename: runnerPath }));
  assert.ok(source.includes('const RELEASE = "0.6.194"'));
  assert.ok(source.includes('page.addScriptTag({ path: path.join(ROOT, "v-0-6-XXX", "KEPLER-REACH_v0.6.194.js") })'));
  for (const selector of ["#kr-surveyor-go-to", "#kr-surveyor-identify", "#kr-surveyor-measure", "#kr-surveyor-measure-status", "#kr-surveyor-export", "#kr-surveyor-go-to-status"]) {
    assert.ok(source.includes(selector), "Acceptance runner must exercise " + selector);
  }
});
test("browser acceptance verifies live coordinate fields and treats screenshot capture as supplemental", () => {
  const source = fs.readFileSync(runnerPath, "utf8");
  assert.ok(source.includes('/^(HAVEN|LUNA)\\s/.test(value)'));
  assert.ok(source.includes('value.includes("BODY-LOCAL XYZ")'));
  assert.ok(source.includes('value.includes("100 m BODY-LOCAL CELL")'));
  assert.ok(source.includes("screenshotEvidence = { captured: false, warning:"));
  assert.ok(source.includes("report.status = \"PASS\""));
  assert.ok(source.includes("blankCoordinateRejected"));
  assert.ok(source.includes("accuracyMetadata: true"));
  assert.ok(source.includes("NO PICKABLE OBJECT"));
  assert.ok(source.includes("twoPointMeasurement"));
  assert.ok(source.includes("kepler-haven-survey-record/3"));
  assert.ok(source.includes("exported.measurements.length !== 1"));
  assert.ok(source.includes("exported.measurements[0].distanceM <= 0.01"));
  assert.ok(source.includes("pointA.normalizedScreenPoint"));
  assert.ok(source.includes("pointB.normalizedScreenPoint"));
  assert.ok(source.includes("measurement.pointA.pointerLocked || measurement.pointB.pointerLocked"));
  assert.ok(source.includes("pointerLockReleased"));
  assert.ok(source.includes("document.pointerLockElement === null"));
  assert.ok(source.includes("const dispatchMeasurementPoint = async (x,y)"));
  assert.ok(source.includes("await page.mouse.click(canvasBox.x + canvasBox.width / 2, canvasBox.y + canvasBox.height / 2)"));
  assert.ok(source.includes("new PointerEvent(\"pointerdown\""));
  assert.ok(source.includes("clientX:x,clientY:y"));
  assert.ok(source.includes("for (const offset of [1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6, 8, -8, 10, -10])"));
  assert.ok(source.includes("measurement.pointA.pointerLocked || measurement.pointB.pointerLocked"));
  assert.ok(source.includes("two-point measurement checked"));
  assert.ok(source.includes("notesPersistedAfterPanelToggle"));
  assert.ok(source.includes('value.startsWith("Navigating inspection camera to ")'));
  assert.ok(source.includes('/^(ARRIVED|GO TO FAILED):?/'));
  assert.ok(!source.includes("node.textContent !== recoveryStart"));
  assert.ok(source.includes("exported.inspectionTarget.body !== destination.body"));
  assert.ok(source.includes("api.exportJSON()"));
  assert.ok(source.includes("haven-spatial-inspection.json"));
  assert.ok(source.includes("fs.writeFileSync(spatialInventoryPath, spatialInventoryJson);"));
  assert.ok(source.includes("inventoryReconciliation.accountingComplete !== true"));
  const runtime = fs.readFileSync(path.join(__dirname, "../v-0-6-XXX/KEPLER-REACH_v0.6.194.js"), "utf8");
  assert.ok(!runtime.includes("GuidedCaptureService.ensureInstalled();"), "legacy capture widget must not be auto-displayed");
});

test("GitHub Actions live acceptance workflow installs Chromium and preserves evidence", () => {
  const workflow = fs.readFileSync(workflowPath, "utf8");
  assert.ok(workflow.includes("workflow_dispatch:"));
  assert.ok(workflow.includes("push:"));
  assert.ok(workflow.includes("pull_request:"), "Surveyor browser acceptance must run on pull requests targeting main");
  assert.ok(workflow.includes('v-0-6-XXX/KEPLER-REACH_v0.6.194.js'), "Browser acceptance must track the current candidate release");
  assert.ok(workflow.includes("npx playwright install --with-deps chromium"));
  assert.ok(workflow.includes("SPACETOOL_STORAGE_STATE_B64"));
  assert.ok(workflow.includes("actions/upload-artifact@v4"));
});
