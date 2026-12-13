#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { acceptCyTubeScriptPermission, validateTargetUrl } = require("./capture-runner.cjs");

const ROOT = path.resolve(__dirname, "../..");
const OUT = path.join(ROOT, "artifacts", "cytube-deploy");
const RELEASE = "0.6.191";
const RELEASE_URL = "https://cdn.jsdelivr.net/gh/komfypools/KPR_Frontier@main/v-0-6-XXX/KEPLER-REACH_v0.6.191.js";
const targetUrl = validateTargetUrl(process.env.CYTUBE_TARGET_URL || "https://cytu.be/r/Kepler-Frontier");
const username = process.env.CYTUBE_USERNAME;
const password = process.env.CYTUBE_PASSWORD;

function visible(locator) {
  return locator.first().isVisible().catch(() => false);
}
async function clickExactText(page, text) {
  const candidates = [
    page.getByRole("link", { name: text, exact: true }),
    page.getByRole("button", { name: text, exact: true }),
    page.getByText(text, { exact: true })
  ];
  for (const candidate of candidates) {
    if (await visible(candidate)) {
      await candidate.first().click();
      await page.waitForTimeout(700);
      return true;
    }
  }
  return false;
}
async function findCredentialInputs(page) {
  const users = [
    page.locator('input[name="username"]'),
    page.locator('input[name="login"]'),
    page.locator("input#login"),
    page.locator("input#username"),
    page.locator('input[autocomplete="username"]'),
    page.locator('input[type="text"]')
  ];
  const passwords = [
    page.locator('input[name="password"]'),
    page.locator("input#password"),
    page.locator('input[autocomplete="current-password"]'),
    page.locator('input[type="password"]')
  ];
  let user = null, pass = null;
  for (const item of users) if (await visible(item)) { user = item.first(); break; }
  for (const item of passwords) if (await visible(item)) { pass = item.first(); break; }
  return { user, pass };
}

async function main() {
  if (!username || !password) throw new Error("Set CYTUBE_USERNAME and CYTUBE_PASSWORD as GitHub Actions secrets.");
  fs.mkdirSync(OUT, { recursive: true });
  const playwright = require("playwright");
  const browser = await playwright.chromium.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const report = {
    schema: "kepler-cytube-release-deployment/1",
    startedAt: new Date().toISOString(),
    targetOrigin: new URL(targetUrl).origin,
    release: RELEASE,
    releaseUrl: RELEASE_URL,
    authentication: { attempted: false, authenticated: false },
    settings: { opened: false, fieldFound: false, updated: false, persistedAfterReload: false },
    permission: null,
    runtime: { loaded: false, version: null },
    pageErrors: []
  };
  let context;
  try {
    context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage();
    page.on("pageerror", error => report.pageErrors.push(String(error?.message || error).slice(0, 300)));
    let response = await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
    if (response && response.status() >= 400) throw new Error("CyTube returned HTTP " + response.status() + ".");
    await page.waitForTimeout(2500);

    const accountOpened = await clickExactText(page, "Account");
    const loginOpened = accountOpened && await clickExactText(page, "Login");
    const credentials = await findCredentialInputs(page);
    if (credentials.user && credentials.pass) {
      report.authentication.attempted = true;
      await credentials.user.fill(username);
      await credentials.pass.fill(password);
      const form = credentials.pass.locator("xpath=ancestor::form[1]");
      let submit = form.getByRole("button", { name: /^log ?in$/i }).first();
      if (!(await visible(submit))) submit = form.locator('button[type="submit"], input[type="submit"]').first();
      if (!(await visible(submit))) submit = page.getByRole("button", { name: /^log ?in$/i }).first();
      if (!(await visible(submit))) throw new Error("Login submit control not found.");
      await submit.click();
      await page.waitForTimeout(3000);
      await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
      await page.waitForTimeout(6000);
    }
    const authenticated = await page.getByText(username, { exact: false }).first().isVisible().catch(() => false)
      || await page.getByRole("button", { name: /log ?out/i }).isVisible().catch(() => false)
      || await page.locator("#logout").isVisible().catch(() => false);
    report.authentication.authenticated = authenticated;
    if (!authenticated) throw new Error("CyTube authentication could not be confirmed.");

    const channelOpened = await clickExactText(page, "Channel Settings");
    const adminOpened = channelOpened && await clickExactText(page, "Admin Settings");
    const externalOpened = adminOpened && await clickExactText(page, "External Javascript");
    report.settings.opened = !!(channelOpened && adminOpened && externalOpened);
    if (!report.settings.opened) throw new Error("Could not navigate Channel Settings -> Admin Settings -> External Javascript.");

    const field = page.locator("#cs-externaljs");
    if (!(await field.isVisible().catch(() => false))) throw new Error("External Javascript URL field #cs-externaljs is not visible.");
    report.settings.fieldFound = true;
    // CyTube's settings UI uses keyboard-driven autosave behavior. Type the
    // URL as a user would rather than relying only on programmatic fill events.
    await field.fill("");
    await field.pressSequentially(RELEASE_URL, { delay: 8 });
    await field.press("Tab");
    await page.waitForTimeout(7000);
    const savedValue = await field.inputValue();
    report.settings.updated = savedValue === RELEASE_URL;
    if (!report.settings.updated) throw new Error("External Javascript field did not retain the canonical v0.6.191 URL.");
    await page.screenshot({ path: path.join(OUT, "external-javascript-updated.png"), fullPage: false, animations: "disabled" });

    // CyTube auto-saves this field. Reload settings once to verify persistence,
    // then return to the room so the configured external script is actually loaded.
    await page.reload({ waitUntil: "domcontentloaded", timeout: 120000 });
    await page.waitForTimeout(3500);
    const reopenedChannelSettings = await clickExactText(page, "Channel Settings");
    const reopenedAdminSettings = reopenedChannelSettings && await clickExactText(page, "Admin Settings");
    const persistedField = page.locator("#cs-externaljs");
    const persistedVisible = await persistedField.isVisible().catch(() => false);
    const persistedValue = persistedVisible ? await persistedField.inputValue().catch(() => "") : "";
    report.settings.persistenceReopen = {
      channelSettingsOpened: reopenedChannelSettings,
      adminSettingsOpened: reopenedAdminSettings,
      fieldVisible: persistedVisible,
      urlMatches: persistedValue === RELEASE_URL
    };
    await page.screenshot({ path: path.join(OUT, "external-javascript-after-reload.png"), fullPage: false, animations: "disabled" });
    report.settings.persistedAfterReload = persistedValue === RELEASE_URL;
    if (!report.settings.persistedAfterReload) throw new Error("The configured External Javascript URL did not persist after reload.");
    await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
    await page.waitForTimeout(9000);

    report.permission = await acceptCyTubeScriptPermission(page);
    await page.waitForFunction(expected => !!(window.KeplerReach && window.KeplerReach.version === expected), RELEASE, { timeout: 180000 });
    report.runtime.version = await page.evaluate(() => window.KeplerReach && window.KeplerReach.version || null);
    report.runtime.loaded = report.runtime.version === RELEASE;
    if (!report.runtime.loaded) throw new Error("CyTube did not load the expected Kepler Reach runtime version.");
    report.runtime.scriptSources = await page.evaluate(() => Array.from(document.scripts).map(s => s.src).filter(src => src.includes("KEPLER-REACH") || src.includes("jsdelivr")));
    await page.screenshot({ path: path.join(OUT, "runtime-v0.6.191.png"), fullPage: false, animations: "disabled" });

    report.finishedAt = new Date().toISOString();
    report.status = "PASS";
    fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 2) + "\n");
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  } catch (error) {
    report.status = "FAIL";
    report.error = String(error?.message || error).slice(0, 1200);
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 2) + "\n");
    throw error;
  } finally {
    if (context) await context.close().catch(() => {});
    await browser.close();
  }
}
main().catch(error => {
  process.stderr.write("CyTube deployment failed: " + String(error?.message || error) + "\n");
  process.exitCode = 1;
});
