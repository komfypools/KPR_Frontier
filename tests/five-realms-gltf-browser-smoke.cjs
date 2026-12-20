"use strict";

const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const assets = {
  palm: "https://cdn.3dassets.dev/assets/6797/v1/model.glb",
  fir: "https://cdn.3dassets.dev/assets/19789/v1/model.glb",
  chalet: "https://cdn.3dassets.dev/assets/19780/v1/model.glb",
  guesthouse: "https://cdn.3dassets.dev/assets/19785/v1/model.glb",
  chapel: "https://cdn.3dassets.dev/assets/19782/v1/model.glb",
  pavilion: "https://cdn.3dassets.dev/assets/19784/v1/model.glb"
};

(async () => {
  const browser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"]
  });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(90000);
    const pageErrors = [];
    page.on("pageerror", error => pageErrors.push(String(error)));
    await page.setContent("<!doctype html><html><head></head><body><div id='status'>loading</div></body></html>");
    await page.addScriptTag({ url: "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js" });
    const result = await page.evaluate(async (assetUrls) => {
      const { GLTFLoader } = await import("https://esm.sh/three@0.160.0/examples/jsm/loaders/GLTFLoader.js?bundle");
      const loader = new GLTFLoader();
      const scene = new window.THREE.Scene();
      const loaded = [];
      for (const [key, url] of Object.entries(assetUrls)) {
        const gltf = await loader.loadAsync(url);
        scene.add(gltf.scene);
        let meshCount = 0;
        gltf.scene.traverse(object => { if (object.isMesh) meshCount++; });
        const bounds = new window.THREE.Box3().setFromObject(gltf.scene);
        const size = bounds.getSize(new window.THREE.Vector3());
        loaded.push({ key, meshCount, size: size.toArray() });
      }
      return {
        threeVersion: window.THREE.REVISION,
        loaded,
        sceneChildren: scene.children.length
      };
    }, assets);
    assert.equal(result.threeVersion, "160");
    assert.equal(result.loaded.length, 6);
    for (const asset of result.loaded) {
      assert.ok(asset.meshCount > 0, asset.key + " has no meshes");
      assert.ok(asset.size.every(Number.isFinite), asset.key + " has invalid bounds");
      assert.ok(asset.size.every(value => value > 0), asset.key + " has empty bounds");
    }
    assert.deepEqual(pageErrors, []);
    process.stdout.write(JSON.stringify({ status: "PASS", ...result }, null, 2) + "\n");
  } finally {
    await browser.close();
  }
})().catch(error => {
  process.stderr.write((error && error.stack) || String(error));
  process.exitCode = 1;
});
