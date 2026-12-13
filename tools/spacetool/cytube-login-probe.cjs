#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { validateTargetUrl } = require("./capture-runner.cjs");

const ROOT = path.resolve(__dirname, "../..");
const OUT = path.join(ROOT, "artifacts", "cytube-login");
const targetUrl = validateTargetUrl(
  process.env.CYTUBE_TARGET_URL || "https://cytu.be/r/Kepler-Frontier"
);
const username = process.env.CYTUBE_USERNAME;
const password = process.env.CYTUBE_PASSWORD;

function visible(locator) {
  return locator.first().isVisible().catch(() => false);
}

async function findLoginTrigger(page) {
  const candidates = [
    page.getByRole("button", { name: /^log ?in$/i }),
    page.getByRole("link", { name: /^log ?in$/i }),
    page.locator('[data-toggle="modal"][href*="login"], [data-target*="login"]'),
    page.locator("#login-button, #login_btn, .login-button")
  ];
  for (const candidate of candidates) {
    if (await visible(candidate)) return candidate.first();
  }
  return null;
}

async function findCredentialInputs(page) {
  const userCandidates = [
    page.locator('input[name="username"]'),
    page.locator('input[name="login"]'),
    page.locator('input#login'),
    page.locator('input#username'),
    page.locator('input[autocomplete="username"]'),
    page.locator('input[type="text"]')
  ];
  const passCandidates = [
    page.locator('input[name="password"]'),
    page.locator('input#password'),
    page.locator('input[autocomplete="current-password"]'),
    page.locator('input[type="password"]')
  ];
  let user = null, pass = null;
  for (const candidate of userCandidates) {
    if (await visible(candidate)) { user = candidate.first(); break; }
  }
  for (const candidate of passCandidates) {
    if (await visible(candidate)) { pass = candidate.first(); break; }
  }
  return { user, pass };
}

async function main() {
  if (!username || !password) throw new Error("Set CYTUBE_USERNAME and CYTUBE_PASSWORD as GitHub Actions secrets.");
  fs.mkdirSync(OUT, { recursive: true });
  const playwright = require("playwright");
  const browser = await playwright.chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"]
  });
  const report = {
    schema: "kepler-cytube-login-probe/1",
    startedAt: new Date().toISOString(),
    targetOrigin: new URL(targetUrl).origin,
    authentication: { attempted: false, authenticated: false },
    roomAccess: { loaded: false, adminSettingsVisible: false, externalJavascriptVisible: false },
    diagnostics: {},
    pageErrors: []
  };
  let context;
  try {
    context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage();
    page.on("pageerror", error => report.pageErrors.push(String(error?.message || error).slice(0, 300)));
    const response = await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
    if (response && response.status() >= 400) throw new Error("CyTube returned HTTP " + response.status() + ".");
    await page.waitForTimeout(2500);

    const loginTrigger = await findLoginTrigger(page);
    if (loginTrigger) {
      await loginTrigger.click();
      await page.waitForTimeout(500);
    }

    const fields = await findCredentialInputs(page);
    if (fields.user && fields.pass) {
      report.authentication.attempted = true;
      await fields.user.fill(username);
      await fields.pass.fill(password);

      const form = fields.pass.locator("xpath=ancestor::form[1]");
      let submit = form.getByRole("button", { name: /^log ?in$/i }).first();
      if (!(await visible(submit))) submit = form.locator('button[type="submit"], input[type="submit"]').first();
      if (!(await visible(submit))) {
        const candidates = [
          page.getByRole("button", { name: /^log ?in$/i }),
          page.locator("#login_submit, #login-submit, button.login")
        ];
        for (const candidate of candidates) {
          if (await visible(candidate)) { submit = candidate.first(); break; }
        }
      }
      if (!(await visible(submit))) throw new Error("Login fields were found, but no visible login submit control was identified.");
      await submit.click();
      await page.waitForTimeout(3000);
      // Login can return to the site home page; explicitly reopen the room.
      await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
      await page.waitForTimeout(7000);
    }

    const state = await page.evaluate(({ expectedUsername, expectedPath }) => {
      const visible = el => !!(el && (el.offsetWidth || el.offsetHeight || el.getClientRects().length));
      const text = document.body?.innerText || "";
      const inputs = Array.from(document.querySelectorAll("input")).filter(visible).map(el => ({
        type: el.type || null,
        name: el.name || null,
        id: el.id || null,
        autocomplete: el.autocomplete || null,
        placeholder: el.placeholder || null
      }));
      const controls = Array.from(document.querySelectorAll("button,a,[role=button]")).filter(visible).map(el =>
        (el.innerText || el.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 100)
      ).filter(Boolean);
      const admin = /admin settings/i.test(text);
      const external = /external javascript/i.test(text);
      const roomSelectors = ["#videowrap", "#chatwrap", "#userlist", "#playlistrow", "#queue", "#chatline"];
      const roomMarkers = roomSelectors.filter(selector => visible(document.querySelector(selector)));
      const currentPath = window.location.pathname;
      const roomLoaded = currentPath === expectedPath && roomMarkers.length > 0;
      const loginVisible = /\blog ?in\b/i.test(text) && inputs.some(x => x.type === "password");
      const logoutVisible = /\blog ?out\b/i.test(text);
      return {
        title: document.title,
        currentPath,
        expectedPath,
        roomMarkers,
        roomLoaded,
        bodyTextExcerpt: text.slice(0, 2500),
        inputs,
        controls: controls.slice(0, 100),
        loginFormStillVisible: loginVisible,
        logoutControlVisible: logoutVisible,
        usernameVisible: text.toLowerCase().includes(expectedUsername.toLowerCase()),
        adminSettingsTextVisible: admin,
        externalJavascriptTextVisible: external
      };
    }, { expectedUsername: username, expectedPath: new URL(targetUrl).pathname });

    report.diagnostics = state;
    report.authentication.authenticated = state.logoutControlVisible || state.usernameVisible;
    report.roomAccess.loaded = state.roomLoaded;
    report.roomAccess.adminSettingsVisible = state.adminSettingsTextVisible;
    report.roomAccess.externalJavascriptVisible = state.externalJavascriptTextVisible;
    await page.screenshot({ path: path.join(OUT, "room-after-login.png"), fullPage: false, animations: "disabled" });
    report.finishedAt = new Date().toISOString();
    report.status = report.authentication.authenticated ? "PASS" : "FAIL";
    fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 2) + "\n");
    process.stdout.write(JSON.stringify({
      status: report.status,
      authentication: report.authentication,
      roomAccess: report.roomAccess,
      diagnostics: {
        title: state.title,
        currentPath: state.currentPath,
        expectedPath: state.expectedPath,
        roomMarkers: state.roomMarkers,
        roomLoaded: state.roomLoaded,
        inputs: state.inputs,
        controls: state.controls,
        loginFormStillVisible: state.loginFormStillVisible,
        logoutControlVisible: state.logoutControlVisible,
        usernameVisible: state.usernameVisible
      },
      pageErrors: report.pageErrors
    }, null, 2) + "\n");
    if (!report.authentication.authenticated) throw new Error("CyTube login could not be confirmed. Inspect the sanitized diagnostics and screenshot artifact.");
    if (!report.roomAccess.loaded) throw new Error("CyTube authentication succeeded, but the requested room did not render. Inspect the sanitized diagnostics and screenshot artifact.");
  } catch (error) {
    report.status = "FAIL";
    report.error = String(error?.message || error).slice(0, 1000);
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 2) + "\n");
    throw error;
  } finally {
    if (context) await context.close().catch(() => {});
    await browser.close();
  }
}

main().catch(error => {
  process.stderr.write("CyTube login probe failed: " + String(error?.message || error) + "\n");
  process.exitCode = 1;
});
