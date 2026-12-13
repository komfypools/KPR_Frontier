"use strict";

const fs = require("node:fs");
const path = require("node:path");

const ID_PATTERN = /^[a-z0-9][a-z0-9._:-]{2,159}$/;
const ROOT_KINDS = new Set(["body"]);
const KINDS = new Set(["body","region","district","parcel","building","room","road","railway","station","bridge","port","dock","platform","vehicle","facility","terrain-feature","resource","flora","fauna","prop","interactable","other"]);
const FRAMES = new Set(["body-local","local-enu","object-local","world"]);
const STATES = new Set(["defined","building","active","failed","retiring","retired"]);
const REMOVAL_POLICIES = new Set(["cascade","reject-if-children","reparent"]);
const PHYSICAL_ROLES = ["collision","support","navigation","interactions"];

function issue(pathname, ruleId, message) {
  return { path: pathname, ruleId, severity: "error", message };
}
function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function finiteVector(value, length) {
  return Array.isArray(value) && value.length === length && value.every(Number.isFinite);
}
function quaternionIsNormalized(value, tolerance = 1e-6) {
  return finiteVector(value, 4) && Math.abs(Math.hypot(...value) - 1) <= tolerance;
}
function validateFeature(feature, index = 0) {
  const errors = [];
  const at = (p) => "features[" + index + "]" + (p ? "." + p : "");
  if (!isRecord(feature)) return [issue(at(""), "FEATURE_OBJECT", "Feature must be a JSON object.")];
  const required = ["schema","id","name","kind","version","parentId","bodyId","coordinateFrame","units","transform","bounds","physical","lifecycle"];
  const allowed = new Set([...required,"template","seed","metadata","surveyOrigin"]);
  for (const key of required) if (!Object.prototype.hasOwnProperty.call(feature, key)) errors.push(issue(at(key), "REQUIRED_FIELD", "Required field is missing."));
  for (const key of Object.keys(feature)) if (!allowed.has(key)) errors.push(issue(at(key), "UNKNOWN_FIELD", "Field is not allowed by the v1 feature contract."));
  if (feature.schema !== "kepler-world-feature/1") errors.push(issue(at("schema"), "SCHEMA_VERSION", "Expected kepler-world-feature/1."));
  if (feature.template !== undefined && (typeof feature.template !== "string" || !feature.template.trim())) errors.push(issue(at("template"), "TEMPLATE_STRING", "template must be a non-empty string."));
  if (feature.seed !== undefined && !Number.isInteger(feature.seed)) errors.push(issue(at("seed"), "SEED_INTEGER", "seed must be an integer."));
  if (feature.metadata !== undefined && !isRecord(feature.metadata)) errors.push(issue(at("metadata"), "METADATA_OBJECT", "metadata must be an object."));
  if (typeof feature.id !== "string" || !ID_PATTERN.test(feature.id)) errors.push(issue(at("id"), "STABLE_ID_FORMAT", "ID must be 3–160 lowercase letters, digits, dots, underscores, colons or hyphens."));
  if (typeof feature.name !== "string" || !feature.name.trim() || feature.name.length > 160) errors.push(issue(at("name"), "NAME_REQUIRED", "Name must be a non-empty string of at most 160 characters."));
  if (!KINDS.has(feature.kind)) errors.push(issue(at("kind"), "KIND_ALLOWED", "Feature kind is not in the canonical kind set."));
  if (!Number.isInteger(feature.version) || feature.version < 1) errors.push(issue(at("version"), "VERSION_POSITIVE_INTEGER", "Version must be a positive integer."));
  if (feature.parentId !== null && (typeof feature.parentId !== "string" || !ID_PATTERN.test(feature.parentId))) errors.push(issue(at("parentId"), "PARENT_ID_FORMAT", "parentId must be null or a valid stable ID."));
  if (!["haven","luna"].includes(feature.bodyId)) errors.push(issue(at("bodyId"), "BODY_ID_ALLOWED", "bodyId must be haven or luna."));
  if (feature.coordinateFrame !== undefined && !FRAMES.has(feature.coordinateFrame)) errors.push(issue(at("coordinateFrame"), "FRAME_ALLOWED", "Unsupported coordinateFrame."));
  if (feature.units !== undefined && feature.units !== "m") errors.push(issue(at("units"), "UNITS_METERS", "Feature units must be meters (m)."));
  if (feature.coordinateFrame === "local-enu") {
    if (!isRecord(feature.surveyOrigin)) errors.push(issue(at("surveyOrigin"), "SURVEY_ORIGIN_REQUIRED", "local-enu features require an immutable surveyOrigin reference."));
    else {
      for (const key of ["originId","version"]) if (!Object.prototype.hasOwnProperty.call(feature.surveyOrigin,key)) errors.push(issue(at("surveyOrigin." + key), "REQUIRED_FIELD", "Required survey-origin field is missing."));
      for (const key of Object.keys(feature.surveyOrigin)) if (!["originId","version"].includes(key)) errors.push(issue(at("surveyOrigin." + key), "UNKNOWN_FIELD", "Unknown survey-origin field."));
      if (typeof feature.surveyOrigin.originId !== "string" || !ID_PATTERN.test(feature.surveyOrigin.originId)) errors.push(issue(at("surveyOrigin.originId"), "SURVEY_ORIGIN_ID", "surveyOrigin.originId must be a valid stable ID."));
      if (!Number.isInteger(feature.surveyOrigin.version) || feature.surveyOrigin.version < 1) errors.push(issue(at("surveyOrigin.version"), "SURVEY_ORIGIN_VERSION", "surveyOrigin.version must be a positive integer."));
    }
  } else if (feature.surveyOrigin !== undefined) errors.push(issue(at("surveyOrigin"), "SURVEY_ORIGIN_FRAME", "surveyOrigin is only valid when coordinateFrame is local-enu."));

  const transform = feature.transform;
  if (!isRecord(transform)) errors.push(issue(at("transform"), "TRANSFORM_OBJECT", "transform must be an object."));
  else {
    for (const key of ["frame","positionM","rotationQuaternion","scale"]) if (!Object.prototype.hasOwnProperty.call(transform,key)) errors.push(issue(at("transform." + key), "REQUIRED_FIELD", "Required transform field is missing."));
    for (const key of Object.keys(transform)) if (!["frame","positionM","rotationQuaternion","scale"].includes(key)) errors.push(issue(at("transform." + key), "UNKNOWN_FIELD", "Unknown transform field."));
    if (!FRAMES.has(transform.frame)) errors.push(issue(at("transform.frame"), "TRANSFORM_FRAME", "Unsupported transform frame."));
    if (feature.coordinateFrame !== undefined && transform.frame !== feature.coordinateFrame) errors.push(issue(at("transform.frame"), "FRAME_MISMATCH", "coordinateFrame and transform.frame must match."));
    if (!finiteVector(transform.positionM, 3)) errors.push(issue(at("transform.positionM"), "FINITE_POSITION", "positionM must contain exactly three finite numbers."));
    if (!quaternionIsNormalized(transform.rotationQuaternion)) errors.push(issue(at("transform.rotationQuaternion"), "NORMALIZED_QUATERNION", "rotationQuaternion must contain four finite values with unit length (tolerance 1e-6)."));
    if (!finiteVector(transform.scale, 3) || transform.scale.some((n) => n <= 0)) errors.push(issue(at("transform.scale"), "POSITIVE_SCALE", "scale must contain exactly three finite positive numbers."));
  }

  const bounds = feature.bounds;
  if (!isRecord(bounds)) errors.push(issue(at("bounds"), "BOUNDS_OBJECT", "bounds must be an object."));
  else {
    for (const key of ["frame","aabb"]) if (!Object.prototype.hasOwnProperty.call(bounds,key)) errors.push(issue(at("bounds." + key), "REQUIRED_FIELD", "Required bounds field is missing."));
    for (const key of Object.keys(bounds)) if (!["frame","aabb","obb"].includes(key)) errors.push(issue(at("bounds." + key), "UNKNOWN_FIELD", "Unknown bounds field."));
    if (!FRAMES.has(bounds.frame)) errors.push(issue(at("bounds.frame"), "BOUNDS_FRAME", "Unsupported bounds frame."));
    if (transform && bounds.frame !== transform.frame) errors.push(issue(at("bounds.frame"), "BOUNDS_FRAME_MISMATCH", "bounds.frame must match transform.frame."));
    const aabb = bounds.aabb;
    if (!isRecord(aabb) || !Object.prototype.hasOwnProperty.call(aabb,"min") || !Object.prototype.hasOwnProperty.call(aabb,"max") || Object.keys(aabb).some((key) => !["min","max"].includes(key)) || !finiteVector(aabb.min, 3) || !finiteVector(aabb.max, 3)) errors.push(issue(at("bounds.aabb"), "FINITE_AABB", "AABB must contain only min and max, each with exactly three finite numbers."));
    else if (aabb.min.some((n, i) => n > aabb.max[i])) errors.push(issue(at("bounds.aabb"), "ORDERED_AABB", "Every AABB minimum must be less than or equal to its maximum."));
    if (bounds.obb !== undefined && bounds.obb !== null) {
      const obb = bounds.obb;
      if (!isRecord(obb) || Object.keys(obb).some((key) => !["centerM","halfExtentsM","rotationQuaternion"].includes(key)) || !["centerM","halfExtentsM","rotationQuaternion"].every((key) => Object.prototype.hasOwnProperty.call(obb,key)) || !finiteVector(obb.centerM, 3) || !finiteVector(obb.halfExtentsM, 3) || obb.halfExtentsM.some((n) => n <= 0) || !quaternionIsNormalized(obb.rotationQuaternion)) errors.push(issue(at("bounds.obb"), "VALID_OBB", "OBB requires finite center, positive finite half-extents and a normalized quaternion."));
    }
  }

  if (!isRecord(feature.physical)) errors.push(issue(at("physical"), "PHYSICAL_OBJECT", "physical must be an object."));
  else {
    for (const key of PHYSICAL_ROLES) if (!Object.prototype.hasOwnProperty.call(feature.physical,key)) errors.push(issue(at("physical." + key), "REQUIRED_FIELD", "Required physical role list is missing."));
    for (const key of Object.keys(feature.physical)) if (!PHYSICAL_ROLES.includes(key)) errors.push(issue(at("physical." + key), "UNKNOWN_FIELD", "Unknown physical role list."));
    for (const roleName of PHYSICAL_ROLES) {
      const list = feature.physical[roleName];
      if (!Array.isArray(list)) { errors.push(issue(at("physical." + roleName), "ROLE_LIST", "Physical role must be an array.")); continue; }
      list.forEach((component, componentIndex) => {
        const p = at("physical." + roleName + "[" + componentIndex + "]");
        if (!isRecord(component)) { errors.push(issue(p, "COMPONENT_OBJECT", "Physical component must be an object.")); return; }
        for (const key of ["id","role","ownerId"]) if (!Object.prototype.hasOwnProperty.call(component,key)) errors.push(issue(p + "." + key, "REQUIRED_FIELD", "Required component field is missing."));
        for (const key of Object.keys(component)) if (!["id","role","ownerId","required"].includes(key)) errors.push(issue(p + "." + key, "UNKNOWN_FIELD", "Unknown component field."));
        if (typeof component.id !== "string" || !ID_PATTERN.test(component.id)) errors.push(issue(p + ".id", "COMPONENT_ID_FORMAT", "Component ID must be a valid stable ID."));
        if (typeof component.role !== "string" || !component.role.trim()) errors.push(issue(p + ".role", "COMPONENT_ROLE", "Component role must be a non-empty string."));
        if (typeof component.ownerId !== "string" || !ID_PATTERN.test(component.ownerId)) errors.push(issue(p + ".ownerId", "COMPONENT_OWNER_ID", "ownerId must be a valid feature ID."));
        if (component.required !== undefined && typeof component.required !== "boolean") errors.push(issue(p + ".required", "COMPONENT_REQUIRED_BOOLEAN", "required must be boolean when supplied."));
      });
    }
  }

  if (!isRecord(feature.lifecycle)) errors.push(issue(at("lifecycle"), "LIFECYCLE_OBJECT", "lifecycle must be an object."));
  else {
    for (const key of ["state","removalPolicy"]) if (!Object.prototype.hasOwnProperty.call(feature.lifecycle,key)) errors.push(issue(at("lifecycle." + key), "REQUIRED_FIELD", "Required lifecycle field is missing."));
    for (const key of Object.keys(feature.lifecycle)) if (!["state","removalPolicy","transactionId"].includes(key)) errors.push(issue(at("lifecycle." + key), "UNKNOWN_FIELD", "Unknown lifecycle field."));
    if (!STATES.has(feature.lifecycle.state)) errors.push(issue(at("lifecycle.state"), "LIFECYCLE_STATE", "Unsupported lifecycle state."));
    if (!REMOVAL_POLICIES.has(feature.lifecycle.removalPolicy)) errors.push(issue(at("lifecycle.removalPolicy"), "REMOVAL_POLICY", "Unsupported removal policy."));
    if (feature.lifecycle.transactionId !== undefined && (typeof feature.lifecycle.transactionId !== "string" || !feature.lifecycle.transactionId.trim())) errors.push(issue(at("lifecycle.transactionId"), "TRANSACTION_ID", "transactionId must be a non-empty string."));
  }
  return errors;
}

function validateCatalog(features) {
  const errors = [];
  if (!Array.isArray(features)) return { valid: false, errors: [issue("features", "CATALOG_ARRAY", "Catalog must be an array of feature definitions.")], featureCount: 0 };
  const byId = new Map();
  const componentIds = new Map();
  features.forEach((feature, index) => {
    errors.push(...validateFeature(feature, index));
    if (!isRecord(feature) || typeof feature.id !== "string" || !ID_PATTERN.test(feature.id)) return;
    if (byId.has(feature.id)) errors.push(issue("features[" + index + "].id", "DUPLICATE_FEATURE_ID", "Feature ID duplicates features[" + byId.get(feature.id) + "]."));
    else byId.set(feature.id, index);
    if (isRecord(feature.physical)) for (const roleName of PHYSICAL_ROLES) {
      if (!Array.isArray(feature.physical[roleName])) continue;
      feature.physical[roleName].forEach((component, componentIndex) => {
        if (!isRecord(component) || typeof component.id !== "string" || !ID_PATTERN.test(component.id)) return;
        const prior = componentIds.get(component.id);
        if (prior) errors.push(issue("features[" + index + "].physical." + roleName + "[" + componentIndex + "].id", "DUPLICATE_COMPONENT_ID", "Component ID is already used at " + prior + "."));
        else componentIds.set(component.id, "features[" + index + "].physical." + roleName + "[" + componentIndex + "]");
      });
    }
  });

  const parentEdges = new Map();
  const rootsByBody = new Map();
  const representedBodies = new Set(features.filter((feature) => isRecord(feature) && ["haven","luna"].includes(feature.bodyId)).map((feature) => feature.bodyId));
  features.forEach((feature, index) => {
    if (!isRecord(feature) || typeof feature.id !== "string" || !ID_PATTERN.test(feature.id)) return;
    const p = "features[" + index + "]";
    if (feature.parentId === null) {
      if (!ROOT_KINDS.has(feature.kind)) errors.push(issue(p + ".parentId", "ROOT_KIND", "Only an approved body root may have a null parentId."));
      if (["haven","luna"].includes(feature.bodyId)) {
        if (rootsByBody.has(feature.bodyId)) errors.push(issue(p + ".parentId", "DUPLICATE_BODY_ROOT", "Body has more than one root feature."));
        else rootsByBody.set(feature.bodyId, feature.id);
      }
    } else {
      if (feature.kind === "body") errors.push(issue(p + ".parentId", "BODY_PARENT", "A body root cannot have a parent."));
      if (feature.parentId === feature.id) errors.push(issue(p + ".parentId", "SELF_PARENT", "A feature cannot be its own parent."));
      const parentIndex = byId.get(feature.parentId);
      if (parentIndex === undefined) errors.push(issue(p + ".parentId", "MISSING_PARENT", "Parent feature does not exist in this catalog."));
      else {
        const parent = features[parentIndex];
        if (isRecord(parent) && parent.bodyId !== feature.bodyId) errors.push(issue(p + ".parentId", "CROSS_BODY_PARENT", "Parent and child must belong to the same body."));
      }
      parentEdges.set(feature.id, feature.parentId);
    }
    if (isRecord(feature.physical)) for (const roleName of PHYSICAL_ROLES) {
      const list = feature.physical[roleName];
      if (!Array.isArray(list)) continue;
      list.forEach((component, componentIndex) => {
        if (!isRecord(component) || typeof component.ownerId !== "string") return;
        if (!byId.has(component.ownerId)) errors.push(issue(p + ".physical." + roleName + "[" + componentIndex + "].ownerId", "MISSING_COMPONENT_OWNER", "Component owner feature does not exist in this catalog."));
      });
    }
  });

  for (const bodyId of representedBodies) if (!rootsByBody.has(bodyId)) errors.push(issue("features", "MISSING_BODY_ROOT", "Catalog contains " + bodyId + " features but no body root."));

  const visited = new Set();
  const reportedCycles = new Set();
  for (const start of parentEdges.keys()) {
    let current = start;
    const trail = [];
    const positions = new Map();
    while (parentEdges.has(current)) {
      if (positions.has(current)) {
        const cycle = trail.slice(positions.get(current)).sort().join("|");
        if (!reportedCycles.has(cycle)) {
          reportedCycles.add(cycle);
          errors.push(issue("features", "PARENT_CYCLE", "Logical parent graph contains a cycle involving: " + cycle + "."));
        }
        break;
      }
      if (visited.has(current)) break;
      positions.set(current, trail.length);
      trail.push(current);
      current = parentEdges.get(current);
    }
    trail.forEach((id) => visited.add(id));
  }
  return { valid: errors.length === 0, errors, featureCount: features.length };
}

function readCatalog(filePath) {
  const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
  if (Array.isArray(parsed)) return parsed;
  if (isRecord(parsed) && Array.isArray(parsed.features)) return parsed.features;
  throw new Error("Input JSON must be a feature array or an object with a features array.");
}
function main(argv) {
  const filePath = argv.find((arg) => !arg.startsWith("-"));
  if (!filePath) {
    process.stderr.write("Usage: node tools/world-feature/semantic-validator.cjs <catalog.json> [--json]\n");
    process.exitCode = 2;
    return;
  }
  const absolute = path.resolve(process.cwd(), filePath);
  try {
    const result = validateCatalog(readCatalog(absolute));
    const output = argv.includes("--json") ? JSON.stringify(result, null, 2) : (result.valid ? "PASS" : "FAIL") + " — " + result.featureCount + " feature(s), " + result.errors.length + " error(s)\n" + result.errors.map((e) => e.path + " [" + e.ruleId + "] " + e.message).join("\n");
    process.stdout.write(output + (output.endsWith("\n") ? "" : "\n"));
    if (!result.valid) process.exitCode = 1;
  } catch (error) {
    process.stderr.write("FAIL — " + error.message + "\n");
    process.exitCode = 2;
  }
}
if (require.main === module) main(process.argv.slice(2));
module.exports = { validateFeature, validateCatalog, quaternionIsNormalized };
