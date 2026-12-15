"use strict";

const JOURNAL_SCHEMA = "kepler-world-feature-lifecycle-journal/1";
const STATES = new Set(["constructing", "registered", "active", "replacing", "cleanup-required", "retiring", "retired", "orphaned"]);

function validateRecord(record) {
  if (!record || typeof record !== "object" || Array.isArray(record)) throw new TypeError("Lifecycle journal entries must be objects.");
  if (typeof record.id !== "string" || !record.id.trim()) throw new TypeError("Lifecycle journal entry id is required.");
  if (!STATES.has(record.state)) throw new RangeError("Unsupported lifecycle journal state: " + String(record.state));
  if (!Number.isSafeInteger(record.revision) || record.revision < 1) throw new RangeError("Lifecycle journal revision must be a positive safe integer.");
  if (!Array.isArray(record.resourceNames) || record.resourceNames.some(name => typeof name !== "string" || !name.trim()) ||
      new Set(record.resourceNames).size !== record.resourceNames.length) {
    throw new TypeError("Lifecycle journal resourceNames must be unique non-empty strings.");
  }
  if (record.definition !== undefined && (!record.definition || typeof record.definition !== "object" || Array.isArray(record.definition))) {
    throw new TypeError("Lifecycle journal definition must be a JSON object when supplied.");
  }
  if (record.metadata !== undefined && (!record.metadata || typeof record.metadata !== "object" || Array.isArray(record.metadata))) {
    throw new TypeError("Lifecycle journal metadata must be a JSON object when supplied.");
  }
  return true;
}

function createWorldFeatureLifecycleJournal(options) {
  const config = options || {};
  const storage = config.storage || (typeof window !== "undefined" ? window.localStorage : null);
  const storageKey = String(config.storageKey || "kepler-world-feature-lifecycle-journal-v1");
  if (!storage || typeof storage.getItem !== "function" || typeof storage.setItem !== "function") {
    throw new TypeError("Lifecycle journal requires storage with getItem/setItem.");
  }
  const load = () => {
    const raw = storage.getItem(storageKey);
    if (!raw) return { sequence: 0, records: [] };
    let parsed;
    try { parsed = JSON.parse(raw); }
    catch (error) { throw new Error("Lifecycle journal contains malformed JSON: " + error.message); }
    if (!parsed || parsed.schema !== JOURNAL_SCHEMA || !Number.isSafeInteger(parsed.sequence) ||
        parsed.sequence < 0 || !Array.isArray(parsed.records)) {
      throw new Error("Lifecycle journal has an unsupported schema or shape.");
    }
    const ids = new Set();
    for (const record of parsed.records) {
      validateRecord(record);
      if (ids.has(record.id)) throw new Error("Lifecycle journal contains duplicate feature IDs.");
      ids.add(record.id);
      if (!Number.isSafeInteger(record.sequence) || record.sequence < 1 || record.sequence > parsed.sequence) {
        throw new Error("Lifecycle journal entry sequence is invalid.");
      }
    }
    return { sequence: parsed.sequence, records: parsed.records.map(record => ({ ...record })) };
  };
  const commit = next => {
    const payload = JSON.stringify({ schema: JOURNAL_SCHEMA, sequence: next.sequence, records: next.records });
    storage.setItem(storageKey, payload);
  };
  const write = input => {
    const entry = { ...input };
    validateRecord(entry);
    const current = load();
    const previous = current.records.find(record => record.id === entry.id);
    const nextEntry = {
      ...previous,
      ...entry,
      revision: entry.revision || (previous ? previous.revision : 1),
      resourceNames: entry.resourceNames.slice(),
      sequence: current.sequence + 1,
      updatedAt: new Date().toISOString()
    };
    if (entry.definition !== undefined) nextEntry.definition = JSON.parse(JSON.stringify(entry.definition));
    if (entry.metadata !== undefined) nextEntry.metadata = JSON.parse(JSON.stringify(entry.metadata));
    const next = {
      sequence: current.sequence + 1,
      records: previous
        ? current.records.map(record => record.id === entry.id ? nextEntry : record)
        : current.records.concat(nextEntry)
    };
    commit(next);
    return { ...nextEntry };
  };
  const remove = id => {
    const key = String(id);
    const current = load();
    if (!current.records.some(record => record.id === key)) return false;
    const next = { sequence: current.sequence + 1, records: current.records.filter(record => record.id !== key) };
    commit(next);
    return true;
  };
  return Object.freeze({
    schema: JOURNAL_SCHEMA,
    storageKey,
    write,
    get(id) { const entry = load().records.find(record => record.id === String(id)); return entry ? { ...entry } : null; },
    list() { return load().records.map(record => ({ ...record })); },
    remove,
    clear() { const current = load(); commit({ sequence: current.sequence + 1, records: [] }); return true; },
    get sequence() { return load().sequence; }
  });
}

module.exports = { JOURNAL_SCHEMA, validateRecord, createWorldFeatureLifecycleJournal };
