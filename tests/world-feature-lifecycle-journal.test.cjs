"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createWorldFeatureLifecycleJournal, JOURNAL_SCHEMA } = require("../tools/world-feature/lifecycle-journal.cjs");

function memoryStorage() {
  const values = new Map();
  return {
    failWrite: false,
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) {
      if (this.failWrite) throw new Error("injected storage quota/write failure");
      values.set(key, String(value));
    },
    raw(key) { return values.get(key) || null; }
  };
}
function entry(id, state, extra) {
  return {
    id, state, revision: 1,
    definition: { schema: "kepler-world-feature/1", id, kind: "building", bodyId: "haven" },
    metadata: { authoredBy: "test" },
    resourceNames: ["render", "collision", "support"],
    ...(extra || {})
  };
}

test("journal persists ordered lifecycle manifests and reloads from the same storage", () => {
  const storage = memoryStorage();
  const journal = createWorldFeatureLifecycleJournal({ storage, storageKey: "m4-test-journal" });
  const first = journal.write(entry("haven.building.persist", "constructing"));
  const second = journal.write(entry("haven.building.persist", "active", { revision: 2, metadata: { rebuilt: true } }));
  assert.equal(first.sequence, 1);
  assert.equal(second.sequence, 2);
  assert.equal(journal.sequence, 2);
  const reloaded = createWorldFeatureLifecycleJournal({ storage, storageKey: "m4-test-journal" });
  assert.deepEqual(reloaded.get("haven.building.persist"), second);
  assert.equal(reloaded.list().length, 1);
  assert.equal(JSON.parse(storage.raw("m4-test-journal")).schema, JOURNAL_SCHEMA);
});

test("journal rejects malformed schemas, duplicate IDs and invalid state transitions", () => {
  const storage = memoryStorage();
  const journal = createWorldFeatureLifecycleJournal({ storage });
  assert.throws(() => journal.write(entry("haven.building.bad", "invented-state")), /Unsupported lifecycle journal state/);
  assert.throws(() => journal.write(entry("haven.building.bad", "active", { resourceNames: ["render", "render"] })), /unique non-empty strings/);
  storage.setItem("kepler-world-feature-lifecycle-journal-v1", JSON.stringify({
    schema: "wrong-schema", sequence: 0, records: []
  }));
  assert.throws(() => journal.list(), /unsupported schema or shape/);
});

test("storage write failure leaves the prior durable manifest unchanged", () => {
  const storage = memoryStorage();
  const journal = createWorldFeatureLifecycleJournal({ storage, storageKey: "m4-atomic-write" });
  const original = journal.write(entry("haven.building.atomic", "active"));
  const originalRaw = storage.raw("m4-atomic-write");
  storage.failWrite = true;
  assert.throws(() => journal.write(entry("haven.building.atomic", "retiring", { revision: 2 })), /storage quota/);
  assert.equal(storage.raw("m4-atomic-write"), originalRaw);
  storage.failWrite = false;
  assert.deepEqual(journal.get("haven.building.atomic"), original);
});

test("remove and clear are durable and preserve the prior manifest when storage fails", () => {
  const storage = memoryStorage();
  const journal = createWorldFeatureLifecycleJournal({ storage, storageKey: "m4-remove" });
  journal.write(entry("haven.building.one", "active"));
  journal.write(entry("haven.building.two", "cleanup-required"));
  const before = storage.raw("m4-remove");
  storage.failWrite = true;
  assert.throws(() => journal.remove("haven.building.one"), /storage quota/);
  assert.throws(() => journal.clear(), /storage quota/);
  assert.equal(storage.raw("m4-remove"), before);
  storage.failWrite = false;
  assert.equal(journal.remove("haven.building.one"), true);
  assert.equal(journal.remove("haven.building.one"), false);
  assert.deepEqual(journal.list().map(item => item.id), ["haven.building.two"]);
  journal.clear();
  assert.equal(journal.list().length, 0);
});
