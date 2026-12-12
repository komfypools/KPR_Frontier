"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createAdapter } = require("../tools/spacetool/playwright-bridge-adapter.cjs");

test("Playwright bridge applies the configured screenshot timeout", async () => {
  const previousTimeout = process.env.SPACETOOL_SCREENSHOT_TIMEOUT_MS;
  const previousHosts = process.env.SPACETOOL_ALLOWED_HOSTS;
  process.env.SPACETOOL_SCREENSHOT_TIMEOUT_MS = "120000";
  process.env.SPACETOOL_ALLOWED_HOSTS = "cytu.be";

  let screenshotOptions;
  const page = {
    on: () => {},
    goto: async () => ({ status: () => 200 }),
    waitForFunction: async () => true,
    evaluate: async () => ({ promptDetected: false, remembered: false, clickedAllow: false }),
    url: () => "https://cytu.be/r/Kepler-Frontier",
    viewportSize: () => ({ width: 1440, height: 1000 }),
    screenshot: async options => {
      screenshotOptions = options;
      return Buffer.from("png");
    }
  };
  const browser = {
    newContext: async () => ({ newPage: async () => page, close: async () => {} }),
    close: async () => {}
  };
  const playwright = { chromium: { launch: async () => browser } };
  const adapter = createAdapter({ playwright, requireCalibration: false });

  try {
    const session = await adapter.connect({
      targetUrl: "https://cytu.be/r/Kepler-Frontier",
      campaignId: "screenshot-timeout-test",
      plan: { schema: "spacetool-guided-viewpoints/2", viewpoints: [] }
    });
    const image = await adapter.screenshot({ session, viewpoint: { id: "test" } });

    assert.equal(image.toString(), "png");
    assert.equal(screenshotOptions.timeout, 120000);
    assert.equal(screenshotOptions.type, "png");
    assert.equal(screenshotOptions.animations, "disabled");
    await adapter.close({ session });
  } finally {
    if (previousTimeout === undefined) delete process.env.SPACETOOL_SCREENSHOT_TIMEOUT_MS;
    else process.env.SPACETOOL_SCREENSHOT_TIMEOUT_MS = previousTimeout;
    if (previousHosts === undefined) delete process.env.SPACETOOL_ALLOWED_HOSTS;
    else process.env.SPACETOOL_ALLOWED_HOSTS = previousHosts;
  }
});
