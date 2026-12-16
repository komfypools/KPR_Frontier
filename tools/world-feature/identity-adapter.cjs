"use strict";

const crypto = require("node:crypto");
const { validateFeature } = require("./semantic-validator.cjs");
const ID_PATTERN = /^[a-z0-9][a-z0-9._:-]{1,159}$/;
const BODY_ALIASES = Object.freeze({ haven: "haven", planet: "haven", luna: "luna", moon: "luna" });
const STORE_SCHEMA = "kepler-world-identity-reservations/1";

function normalizeBodyId(value) {
  const key = String(value || "").trim().toLowerCase();
  const bodyId = BODY_ALIASES[key];
  if (!bodyId) throw new RangeError("bodyId must resolve to canonical 'haven' or 'luna'.");
  return bodyId;
}
function requiredText(value, label) {
  const text = String(value === undefined || value === null ? "" : value).trim();
  if (!text) throw new TypeError(label + " is required.");
  return text;
}
function identityKey(spec) {
  const bodyId = normalizeBodyId(spec.bodyId);
  const kind = requiredText(spec.kind, "kind").toLowerCase();
  const authoredKey = requiredText(spec.authoredKey, "authoredKey");
  const template = requiredText(spec.template || "default", "template");
  if (!/^[a-z][a-z0-9-]*$/.test(kind)) throw new TypeError("kind must be a lowercase stable token.");
  if (authoredKey.length > 240 || template.length > 120) throw new RangeError("Stable identity keys exceed their supported length.");
  return { bodyId, kind, authoredKey, template, key: JSON.stringify([bodyId, kind, template, authoredKey]) };
}
function deterministicFeatureId(spec) {
  const normalized = identityKey(spec);
  const digest = crypto.createHash("sha256").update(normalized.key, "utf8").digest("hex").slice(0, 32);
  return normalized.bodyId + "." + normalized.kind + "." + digest;
}
function validateReservationCatalog(records) {
  const errors = [];
  if (!Array.isArray(records)) return ["Reservation records must be an array."];
  const byId = new Map();
  const byKey = new Map();
  const roots = new Map();
  for (let i = 0; i < records.length; i++) {
    const record = records[i];
    const at = "records[" + i + "]";
    if (!record || typeof record !== "object" || Array.isArray(record)) { errors.push(at + " must be an object."); continue; }
    if (typeof record.id !== "string" || !ID_PATTERN.test(record.id)) errors.push(at + ".id is invalid.");
    if (typeof record.key !== "string" || !record.key) errors.push(at + ".key is required.");
    if (byId.has(record.id)) errors.push(at + ".id duplicates " + byId.get(record.id) + ".");
    else byId.set(record.id, at);
    if (byKey.has(record.key)) errors.push(at + ".key duplicates " + byKey.get(record.key) + ".");
    else byKey.set(record.key, at);
    try {
      if (normalizeBodyId(record.bodyId) !== record.bodyId) errors.push(at + ".bodyId is not canonical.");
    } catch (_) { errors.push(at + ".bodyId is invalid."); }
    if (!["body","region","district","parcel","building","room","road","railway","station","bridge","port","dock","platform","vehicle","facility","terrain-feature","resource","flora","fauna","prop","interactable","other"].includes(record.kind)) errors.push(at + ".kind is unsupported.");
    if (!["reserved","registered","retired"].includes(record.status)) errors.push(at + ".status is invalid.");
    if (record.parentId === null) {
      if (record.kind !== "body") errors.push(at + " only body roots may have null parentId.");
      if (roots.has(record.bodyId)) errors.push(at + " duplicates the body root " + roots.get(record.bodyId) + ".");
      else roots.set(record.bodyId, record.id);
    } else if (typeof record.parentId !== "string" || !record.parentId) errors.push(at + ".parentId must be a feature ID or null.");
  }
  for (let i = 0; i < records.length; i++) {
    const record = records[i];
    if (!record || typeof record !== "object" || record.parentId === null) continue;
    const parent = records.find(item => item && item.id === record.parentId);
    if (!parent) errors.push("records[" + i + "].parentId references a missing reservation.");
    else if (parent.bodyId !== record.bodyId) errors.push("records[" + i + "].parentId crosses body boundaries.");
    else if (parent.status === "retired" && record.status !== "retired") errors.push("records[" + i + "] has an active descendant of a retired parent.");
  }
  const edges = new Map(records.filter(r => r && typeof r.id === "string" && typeof r.parentId === "string").map(r => [r.id, r.parentId]));
  const complete = new Set();
  for (const start of edges.keys()) {
    const path = [];
    const positions = new Map();
    let current = start;
    while (edges.has(current)) {
      if (positions.has(current)) {
        errors.push("Parent cycle detected: " + path.slice(positions.get(current)).concat(current).join(" -> ") + ".");
        break;
      }
      if (complete.has(current)) break;
      positions.set(current, path.length);
      path.push(current);
      current = edges.get(current);
    }
    path.forEach(id => complete.add(id));
  }
  return errors;
}
function createWorldFeatureIdentityAdapter(options) {
  const config = options || {};
  const storage = config.storage;
  const world = config.world;
  const storageKey = config.storageKey || "kepler-reach-world-feature-identities-v1";
  if (!storage || storage.persistent !== true || typeof storage.getItem !== "function" || typeof storage.setItem !== "function") throw new TypeError("A synchronous durable storage adapter with persistent=true and getItem/setItem is required.");
  if (!world || typeof world.get !== "function" || typeof world.register !== "function") throw new TypeError("The authoritative One World API with get/register is required.");
  let records = [];
  let loaded = false;

  function persist(next) {
    const errors = validateReservationCatalog(next);
    if (errors.length) throw new Error("Identity reservation catalog is invalid: " + errors.join(" "));
    const payload = JSON.stringify({ schema: STORE_SCHEMA, records: next });
    storage.setItem(storageKey, payload);
    records = next;
  }
  function load() {
    const raw = storage.getItem(storageKey);
    if (!raw) { records = []; loaded = true; return { ok: true, count: 0 }; }
    let parsed;
    try { parsed = JSON.parse(raw); } catch (error) { throw new Error("Identity reservation storage contains malformed JSON: " + error.message); }
    if (!parsed || parsed.schema !== STORE_SCHEMA || !Array.isArray(parsed.records)) throw new Error("Identity reservation storage has an unsupported schema or shape.");
    const errors = validateReservationCatalog(parsed.records);
    if (errors.length) throw new Error("Identity reservation storage failed integrity checks: " + errors.join(" "));
    records = parsed.records.map(record => ({ ...record }));
    loaded = true;
    return { ok: true, count: records.length };
  }
  function ensureLoaded() { if (!loaded) load(); }
  function getReservation(id) {
    ensureLoaded();
    const record = records.find(item => item.id === String(id));
    return record ? { ...record } : null;
  }
  function reserve(spec, definition) {
    ensureLoaded();
    const normalized = identityKey(spec);
    const id = deterministicFeatureId(spec);
    const existing = records.find(item => item.key === normalized.key);
    if (existing) {
      if (existing.id !== id || existing.bodyId !== normalized.bodyId || existing.kind !== normalized.kind || existing.parentId !== (spec.parentId === undefined ? null : spec.parentId)) throw new Error("Stable identity key was previously reserved with different immutable identity or parentage.");
      if (existing.status === "retired") throw new Error("Retired feature IDs are tombstoned and may never be reused.");
      if (definition && !existing.definition) {
        const next = records.map(item => item.id === existing.id ? { ...item, definition: JSON.parse(JSON.stringify(definition)) } : item);
        persist(next);
        return { ...records.find(item => item.id === existing.id), reused: true };
      }
      return { ...existing, reused: true };
    }
    if (records.some(item => item.id === id && item.key !== normalized.key)) throw new Error("Deterministic feature ID collision detected.");
    const parentId = spec.parentId === undefined ? null : spec.parentId;
    if (parentId !== null) {
      const parent = records.find(item => item.id === parentId);
      if (!parent) throw new Error("Parent identity must be reserved before a child identity.");
      if (parent.bodyId !== normalized.bodyId) throw new Error("Parent and child must use the same canonical body ID.");
      if (parent.status === "retired") throw new Error("Cannot reserve a child under a retired parent.");
    } else if (normalized.kind !== "body") {
      throw new Error("Only body features may be reserved as roots.");
    }
    if (normalized.kind === "body" && records.some(item => item.bodyId === normalized.bodyId && item.kind === "body" && item.parentId === null)) throw new Error("A body root is already reserved.");
    const record = {
      id, key: normalized.key, bodyId: normalized.bodyId, kind: normalized.kind,
      template: normalized.template, authoredKey: normalized.authoredKey,
      parentId, status: "reserved", createdAt: typeof config.now === "function" ? config.now() : Date.now(),
      ...(definition ? { definition: JSON.parse(JSON.stringify(definition)) } : {})
    };
    persist(records.concat(record));
    return { ...record, reused: false };
  }
  function normalizeWorldSnapshot(snapshot) {
    if (!snapshot) return null;
    const metadata = snapshot.metadata || {};
    const hasLogicalParent = Object.prototype.hasOwnProperty.call(metadata, "logicalParentId");
    const logicalParentId = hasLogicalParent ? metadata.logicalParentId : snapshot.parentId;
    const renderParentId = snapshot.renderParentId !== undefined ? snapshot.renderParentId : snapshot.parentId;
    return { ...snapshot, renderParentId, parentId: logicalParentId, parentageConsistent: snapshot.parentId === logicalParentId, renderParentMatchesLogical: renderParentId === logicalParentId };
  }
  function registerFeature(input) {
    ensureLoaded();
    const definition = input && input.definition;
    const object = input && input.object;
    if (!definition || typeof definition !== "object" || !object || typeof object !== "object") throw new TypeError("registerFeature requires definition and render/data object.");
    const definitionErrors = validateFeature(definition);
    if (definitionErrors.length) throw new Error("World Feature definition is invalid: " + definitionErrors.map(item => item.path + " [" + item.ruleId + "] " + item.message).join(" | "));
    if (definition.coordinateFrame === "local-enu") {
      if (!config.surveyOriginStore || config.surveyOriginStore.persistent !== true || typeof config.surveyOriginStore.get !== "function") throw new Error("local-enu registration requires a persistent surveyOriginStore.");
      const origin = config.surveyOriginStore.get(definition.surveyOrigin.originId, definition.surveyOrigin.version);
      if (!origin) throw new Error("Referenced survey origin does not exist.");
      if (origin.bodyId !== normalizeBodyId(definition.bodyId)) throw new Error("Survey origin and feature must belong to the same canonical body.");
    }
    const identitySpec = {
      bodyId: definition.bodyId, kind: definition.kind, authoredKey: input.authoredKey,
      template: input.template || definition.template || "default", parentId: definition.parentId
    };
    const expectedId = deterministicFeatureId(identitySpec);
    if (definition.id !== expectedId) throw new Error("Definition ID does not match the deterministic reservation for its stable authored key.");
    if (definition.parentId !== null && !world.get(definition.parentId)) throw new Error("Parent must be registered in One World before its child.");
    const reservation = reserve(identitySpec);
    const existing = world.get(reservation.id);
    if (existing) {
      const metadata = existing.metadata || {};
      if (metadata.worldFeatureIdentityKey !== reservation.key) throw new Error("One World already contains this ID with a different identity key.");
      if (object.uuid && existing.objectUuid && object.uuid !== existing.objectUuid) throw new Error("One World identity is already bound to a different render object.");
      if (reservation.status !== "registered") persist(records.map(item => item.id === reservation.id ? { ...item, status: "registered", definition: JSON.parse(JSON.stringify(definition)) } : item));
      return { entity: normalizeWorldSnapshot(existing), reservation: getReservation(reservation.id), reused: true };
    }
    const entity = world.register(object, {
      id: reservation.id, name: String(definition.name), kind: definition.kind,
      parentId: definition.parentId, persistence: "persistent",
      metadata: { worldFeatureIdentityKey: reservation.key, bodyId: reservation.bodyId, featureVersion: definition.version, logicalParentId: definition.parentId, worldFeatureDefinition: JSON.parse(JSON.stringify(definition)) }
    });
    const confirmed = world.get(reservation.id);
    if (!entity || !confirmed || confirmed.id !== reservation.id) throw new Error("One World registration did not satisfy the identity postcondition.");
    const next = records.map(item => item.id === reservation.id ? { ...item, status: "registered", definition: JSON.parse(JSON.stringify(definition)) } : item);
    persist(next);
    return { entity: normalizeWorldSnapshot(confirmed), reservation: getReservation(reservation.id), reused: false };
  }
  function lookup(id) { ensureLoaded(); return normalizeWorldSnapshot(world.get(String(id))); }
  function markReserved(id) {
    ensureLoaded();
    const record=records.find(item=>item.id===String(id));
    if(!record)throw new Error("Cannot restore an unknown feature identity reservation.");
    if(record.status==="retired")throw new Error("A retired feature identity cannot be restored to reserved.");
    if(world.get(String(id)))throw new Error("Cannot mark a feature reserved while its One World entity remains registered.");
    persist(records.map(item=>item.id===record.id?{...item,status:"reserved"}:item));
    return getReservation(id);
  }
  function updateDefinition(id,definition) {
    ensureLoaded();
    const record=records.find(item=>item.id===String(id));
    if(!record)throw new Error("Cannot update an unknown feature identity.");
    if(record.status==="retired")throw new Error("A retired feature definition is immutable.");
    const errors=validateFeature(definition);
    if(errors.length)throw new Error("Rebuilt WorldFeature definition rejected: "+errors.map(item=>item.path+" ["+item.ruleId+"] "+item.message).join(" | "));
    if(definition.id!==record.id||normalizeBodyId(definition.bodyId)!==record.bodyId||definition.kind!==record.kind||
      (definition.parentId===undefined?null:definition.parentId)!==record.parentId)throw new Error("Feature rebuild cannot change immutable identity, body, kind or logical parentage.");
    const next=records.map(item=>item.id===record.id?{...item,definition:JSON.parse(JSON.stringify(definition))}:item);
    persist(next);
    const entity=world.get(record.id);
    if(entity&&entity.object){
      world.register(entity.object,{id:record.id,name:String(definition.name),kind:record.kind,parentId:record.parentId,persistence:"persistent",
        metadata:{worldFeatureIdentityKey:record.key,bodyId:record.bodyId,featureVersion:definition.version,logicalParentId:record.parentId,worldFeatureDefinition:JSON.parse(JSON.stringify(definition))}});
    }
    return getReservation(id);
  }
  function reparent(id,newParentId) {
    ensureLoaded();
    const record=records.find(item=>item.id===String(id));
    const parent=records.find(item=>item.id===String(newParentId));
    if(!record||record.status==="retired")throw new Error("Cannot reparent an unknown or retired feature identity.");
    if(!parent||parent.status==="retired"||parent.bodyId!==record.bodyId)throw new Error("New logical parent must be an active reservation on the same body.");
    if(!world.get(record.id)||!world.get(parent.id))throw new Error("Reparent requires both child and new parent to be registered in One World.");
    const oldParentId=record.parentId;
    if(oldParentId===parent.id)return ()=>{};
    const seen=new Set([record.id]);let cursor=parent;
    while(cursor){if(seen.has(cursor.id))throw new Error("Reparent would create a logical parent cycle.");seen.add(cursor.id);cursor=cursor.parentId?records.find(item=>item.id===cursor.parentId):null;}
    const next=records.map(item=>item.id===record.id?{...item,parentId:parent.id,...(item.definition?{definition:{...item.definition,parentId:parent.id}}:{})}:item);
    const errors=validateReservationCatalog(next);
    if(errors.length)throw new Error("Reparented identity catalog is invalid: "+errors.join(" "));
    persist(next);
    const entity=world.get(record.id);
    if(entity&&entity.object)world.register(entity.object,{id:record.id,name:entity.name,kind:record.kind,parentId:parent.id,persistence:entity.persistence||"persistent",
      metadata:{...(entity.metadata||{}),logicalParentId:parent.id,...(entity.metadata&&entity.metadata.worldFeatureDefinition?{worldFeatureDefinition:{...entity.metadata.worldFeatureDefinition,parentId:parent.id}}:{})}});
    return ()=>reparent(record.id,oldParentId);
  }
  function markRetired(id) {
    ensureLoaded();
    const record = records.find(item => item.id === String(id));
    if (!record) throw new Error("Cannot retire an unknown feature identity.");
    if (record.status === "retired") return { ...record, reused: true };
    if (records.some(item => item.parentId === record.id && item.status !== "retired")) throw new Error("Cannot retire an identity with non-retired logical children.");
    const next = records.map(item => item.id === record.id ? { ...item, status: "retired", retiredAt: Date.now() } : item);
    persist(next);
    return getReservation(id);
  }
  function list() { ensureLoaded(); return records.map(item => ({ ...item })); }
  load();
  return Object.freeze({
    schema: STORE_SCHEMA, normalizeBodyId, deterministicId: deterministicFeatureId,
    reserve, registerFeature, lookup, getReservation, updateDefinition, reparent, markReserved, markRetired, list,
    get persistent() { return true; },
    get world() { return world; }
  });
}
module.exports = {
  STORE_SCHEMA, normalizeBodyId, deterministicFeatureId, validateReservationCatalog,
  createWorldFeatureIdentityAdapter
};
