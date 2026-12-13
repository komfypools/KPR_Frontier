"use strict";

const BODY_ALIASES = Object.freeze({ haven: "haven", planet: "haven", luna: "luna", moon: "luna" });
const EPSILON = 1e-10;
const finite = (value, label) => {
  const number = Number(value);
  if (!Number.isFinite(number)) throw new TypeError(label + " must be finite.");
  return number;
};
const vector3 = (value, label) => {
  if (!Array.isArray(value) || value.length !== 3) throw new TypeError(label + " must be a three-element array.");
  return value.map((entry, index) => finite(entry, label + "[" + index + "]"));
};
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const subtract = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const magnitude = a => Math.hypot(a[0], a[1], a[2]);
const normalize = (a, label) => {
  const length = magnitude(a);
  if (length < EPSILON) throw new RangeError(label + " must be non-zero.");
  return scale(a, 1 / length);
};
function normalizeBodyId(value) {
  const bodyId = BODY_ALIASES[String(value || "").trim().toLowerCase()];
  if (!bodyId) throw new RangeError("bodyId must resolve to canonical 'haven' or 'luna'.");
  return bodyId;
}
function wrapLongitude(value) {
  const wrapped = ((finite(value, "longitudeDegrees") + 180) % 360 + 360) % 360 - 180;
  return Object.is(wrapped, -0) ? 0 : wrapped;
}
function directionFromLatLon(latitudeDegrees, longitudeDegrees) {
  const latitude = finite(latitudeDegrees, "latitudeDegrees");
  if (latitude < -90 || latitude > 90) throw new RangeError("latitudeDegrees must be in [-90, 90].");
  const longitude = wrapLongitude(longitudeDegrees);
  const p = latitude * Math.PI / 180;
  const l = longitude * Math.PI / 180;
  const c = Math.cos(p);
  return [c * Math.cos(l), Math.sin(p), c * Math.sin(l)];
}
function latLonFromDirection(direction) {
  const d = normalize(vector3(direction, "direction"), "direction");
  const latitudeDegrees = Math.asin(Math.max(-1, Math.min(1, d[1]))) * 180 / Math.PI;
  const longitudeDegrees = Math.abs(Math.abs(d[1]) - 1) < 1e-12 ? 0 : wrapLongitude(Math.atan2(d[2], d[0]) * 180 / Math.PI);
  return { latitudeDegrees, longitudeDegrees };
}
function geographicToBodyLocal(input) {
  const bodyId = normalizeBodyId(input && input.bodyId);
  const latitudeDegrees = finite(input.latitudeDegrees, "latitudeDegrees");
  const longitudeDegrees = wrapLongitude(input.longitudeDegrees);
  const altitudeM = finite(input.altitudeM === undefined ? 0 : input.altitudeM, "altitudeM");
  const bodyRadiusM = finite(input.bodyRadiusM, "bodyRadiusM");
  const terrainElevationM = finite(input.terrainElevationM, "terrainElevationM");
  if (bodyRadiusM <= 0) throw new RangeError("bodyRadiusM must be positive.");
  const radialDistanceM = bodyRadiusM + terrainElevationM + altitudeM;
  if (radialDistanceM <= 0) throw new RangeError("Terrain-relative placement resolves at or below the body centre.");
  return {
    bodyId, frame: "body-local", units: "m",
    latitudeDegrees, longitudeDegrees, altitudeM, terrainElevationM,
    positionM: scale(directionFromLatLon(latitudeDegrees, longitudeDegrees), radialDistanceM)
  };
}
function bodyLocalToGeographic(input) {
  const bodyId = normalizeBodyId(input && input.bodyId);
  const positionM = vector3(input.positionM, "positionM");
  const bodyRadiusM = finite(input.bodyRadiusM, "bodyRadiusM");
  if (bodyRadiusM <= 0) throw new RangeError("bodyRadiusM must be positive.");
  const radialDistanceM = magnitude(positionM);
  if (radialDistanceM < EPSILON) throw new RangeError("Body-local position cannot be at the body centre.");
  const direction = scale(positionM, 1 / radialDistanceM);
  const coordinate = latLonFromDirection(direction);
  if (typeof input.sampleTerrain !== "function") throw new TypeError("sampleTerrain is required to recover terrain-relative altitude.");
  const sample = input.sampleTerrain({ bodyId, direction: direction.slice(), latitudeDegrees: coordinate.latitudeDegrees, longitudeDegrees: coordinate.longitudeDegrees });
  const terrainElevationM = finite(sample && (sample.elevationM === undefined ? sample.elevation : sample.elevationM), "sampleTerrain.elevationM");
  return {
    bodyId, frame: "body-geographic", units: "m",
    latitudeDegrees: coordinate.latitudeDegrees, longitudeDegrees: coordinate.longitudeDegrees,
    altitudeM: radialDistanceM - bodyRadiusM - terrainElevationM,
    terrainElevationM, bodyRadiusM
  };
}
function createEnuOrigin(input) {
  if (!input || typeof input !== "object") throw new TypeError("ENU origin definition is required.");
  const bodyId = normalizeBodyId(input.bodyId);
  const originId = String(input.originId || "").trim();
  if (!originId) throw new TypeError("originId is required and immutable.");
  const version = Number(input.version);
  if (!Number.isInteger(version) || version < 1) throw new RangeError("ENU origin version must be a positive integer.");
  const latitudeDegrees = finite(input.latitudeDegrees, "latitudeDegrees");
  const longitudeDegrees = wrapLongitude(input.longitudeDegrees);
  const altitudeM = finite(input.altitudeM, "altitudeM");
  const bodyLocalOriginM = vector3(input.bodyLocalOriginM, "bodyLocalOriginM");
  const radial = normalize(bodyLocalOriginM, "bodyLocalOriginM");
  const expectedRadial = directionFromLatLon(latitudeDegrees, longitudeDegrees);
  if (dot(radial, expectedRadial) < 1 - 1e-6) throw new RangeError("bodyLocalOriginM must agree with the persisted latitude/longitude direction.");
  const up = normalize(input.terrainNormalM ? vector3(input.terrainNormalM, "terrainNormalM") : radial, "terrainNormalM");
  if (dot(up, radial) <= 0) throw new RangeError("terrainNormalM must point outward relative to the body centre.");
  const longitude = longitudeDegrees * Math.PI / 180;
  let east = [-Math.sin(longitude), 0, Math.cos(longitude)];
  east = normalize(subtract(east, scale(up, dot(east, up))), "east tangent");
  const north = normalize(cross(east, up), "north tangent");
  east = normalize(cross(up, north), "east tangent");
  const determinant = dot(cross(east, north), up);
  if (Math.abs(determinant + 1) > 1e-6) throw new Error("ENU basis handedness invariant failed.");
  const record = {
    schema: "kepler-survey-origin/1", originId, bodyId, version,
    latitudeDegrees, longitudeDegrees, altitudeM,
    bodyLocalOriginM, basisBodyLocal: { east, north, up },
    basisHandedness: "left-handed-relative-to-current-body-local-axes",
    createdAt: input.createdAt === undefined ? null : String(input.createdAt)
  };
  return deepFreeze(record);
}
function deepFreeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.keys(value).forEach(key => deepFreeze(value[key]));
    Object.freeze(value);
  }
  return value;
}
function resolveFeatureSurveyOrigin(feature, originStore) {
  if (!feature || feature.coordinateFrame !== "local-enu" || !feature.surveyOrigin) throw new TypeError("Feature must declare a local-enu frame and surveyOrigin reference.");
  if (!originStore || originStore.persistent !== true || typeof originStore.get !== "function") throw new TypeError("A persistent survey-origin store is required.");
  const origin = originStore.get(feature.surveyOrigin.originId, feature.surveyOrigin.version);
  if (!origin) throw new Error("Referenced survey origin does not exist: " + feature.surveyOrigin.originId + "#" + feature.surveyOrigin.version + ".");
  if (origin.bodyId !== normalizeBodyId(feature.bodyId)) throw new Error("Survey origin and feature must belong to the same canonical body.");
  return origin;
}
function enuToBodyLocal(origin, enuM) {
  const enu = vector3(enuM, "enuM");
  const basis = origin && origin.basisBodyLocal;
  if (!basis || !origin.bodyLocalOriginM) throw new TypeError("A versioned survey origin is required.");
  return add(origin.bodyLocalOriginM, add(add(scale(basis.east, enu[0]), scale(basis.north, enu[1])), scale(basis.up, enu[2])));
}
function bodyLocalToEnu(origin, bodyLocalM) {
  const point = vector3(bodyLocalM, "bodyLocalM");
  const basis = origin && origin.basisBodyLocal;
  if (!basis || !origin.bodyLocalOriginM) throw new TypeError("A versioned survey origin is required.");
  const delta = subtract(point, origin.bodyLocalOriginM);
  return [dot(delta, basis.east), dot(delta, basis.north), dot(delta, basis.up)];
}
function createSurveyOriginStore(options) {
  const config = options || {};
  const storage = config.storage;
  const storageKey = config.storageKey || "kepler-reach-survey-origins-v1";
  if (!storage || storage.persistent !== true || typeof storage.getItem !== "function" || typeof storage.setItem !== "function") throw new TypeError("A synchronous durable storage adapter with persistent=true and getItem/setItem is required.");
  const schema = "kepler-survey-origin-store/1";
  let records = [];
  let loaded = false;
  function persist(next) {
    storage.setItem(storageKey, JSON.stringify({ schema, records: next }));
    records = next;
  }
  function load() {
    const raw = storage.getItem(storageKey);
    if (!raw) { records = []; loaded = true; return { ok: true, count: 0 }; }
    let parsed;
    try { parsed = JSON.parse(raw); } catch (error) { throw new Error("Survey-origin storage contains malformed JSON: " + error.message); }
    if (!parsed || parsed.schema !== schema || !Array.isArray(parsed.records)) throw new Error("Survey-origin storage has an unsupported schema or shape.");
    const seen = new Set();
    const validated = parsed.records.map(record => {
      const origin = createEnuOrigin(record);
      const key = origin.originId + "#" + origin.version;
      if (seen.has(key)) throw new Error("Survey-origin storage contains a duplicate origin/version.");
      seen.add(key);
      return origin;
    });
    const grouped = new Map();
    for (const origin of validated) {
      const prior = grouped.get(origin.originId) || [];
      if (prior.length && prior[0].bodyId !== origin.bodyId) throw new Error("Survey-origin body ID cannot change between versions.");
      prior.push(origin);
      grouped.set(origin.originId, prior);
    }
    for (const [originId, versions] of grouped) {
      versions.sort((a,b)=>a.version-b.version);
      versions.forEach((origin,index)=>{ if(origin.version !== index+1) throw new Error("Survey-origin versions for " + originId + " must be sequential."); });
    }
    records = validated;
    loaded = true;
    return { ok: true, count: records.length };
  }
  function ensureLoaded() { if (!loaded) load(); }
  function create(input) {
    ensureLoaded();
    const origin = createEnuOrigin(input);
    const key = origin.originId + "#" + origin.version;
    const existing = records.find(record => record.originId + "#" + record.version === key);
    if (existing) {
      if (JSON.stringify(existing) !== JSON.stringify(origin)) throw new Error("Survey origins are immutable; use a new version for changed origin data.");
      return existing;
    }
    const priorOrigins = records.filter(record => record.originId === origin.originId);
    if (priorOrigins.some(record => record.bodyId !== origin.bodyId)) throw new Error("Survey-origin body ID cannot change between versions.");
    const versions = priorOrigins.map(record => record.version);
    const expected = versions.length ? Math.max(...versions) + 1 : 1;
    if (origin.version !== expected) throw new Error("Survey-origin versions must be appended sequentially; expected version " + expected + ".");
    persist(records.concat(origin));
    return origin;
  }
  function get(originId, version) {
    ensureLoaded();
    const matches = records.filter(record => record.originId === String(originId));
    const result = version === undefined ? matches.sort((a,b)=>b.version-a.version)[0] : matches.find(record => record.version === Number(version));
    return result || null;
  }
  function list() { ensureLoaded(); return records.slice().sort((a,b)=>a.originId.localeCompare(b.originId)||a.version-b.version); }
  load();
  return Object.freeze({ schema, create, get, list, load, get persistent() { return true; } });
}
function quaternionToMatrix3(value) {
  const q = vector4(value, "rotationQuaternion");
  const length = Math.hypot(q[0], q[1], q[2], q[3]);
  if (length < EPSILON) throw new RangeError("rotationQuaternion must be non-zero.");
  const x=q[0]/length,y=q[1]/length,z=q[2]/length,w=q[3]/length;
  return [
    [1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],
    [2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],
    [2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]
  ];
}
function vector4(value, label) {
  if (!Array.isArray(value) || value.length !== 4) throw new TypeError(label + " must be a four-element array.");
  return value.map((entry,index)=>finite(entry,label+"["+index+"]"));
}
function composeMatrix4(parent, child) {
  const a = Array.isArray(parent) && parent.length === 16 ? parent : matrix4(parent);
  const b = Array.isArray(child) && child.length === 16 ? child : matrix4(child);
  const out = new Array(16).fill(0);
  for (let row=0; row<4; row++) for (let col=0; col<4; col++) {
    for (let k=0; k<4; k++) out[col*4+row] += a[k*4+row] * b[col*4+k];
  }
  return out;
}
function matrix4(transform) {
  const position = vector3(transform.positionM || transform.position, "transform.position");
  const rotation = quaternionToMatrix3(transform.rotationQuaternion || [0,0,0,1]);
  const s = vector3(transform.scale || [1,1,1], "transform.scale");
  if (s.some(n=>n<=0)) throw new RangeError("transform.scale must be positive.");
  return [
    rotation[0][0]*s[0], rotation[1][0]*s[0], rotation[2][0]*s[0], 0,
    rotation[0][1]*s[1], rotation[1][1]*s[1], rotation[2][1]*s[1], 0,
    rotation[0][2]*s[2], rotation[1][2]*s[2], rotation[2][2]*s[2], 0,
    position[0], position[1], position[2], 1
  ];
}
function transformPoint(matrix, point) {
  const m = matrix.length === 16 ? matrix : matrix4(matrix);
  const p = vector3(point, "point");
  const x=p[0],y=p[1],z=p[2];
  const w=m[3]*x+m[7]*y+m[11]*z+m[15];
  if (Math.abs(w)<EPSILON) throw new RangeError("Transformed point has zero homogeneous coordinate.");
  return [(m[0]*x+m[4]*y+m[8]*z+m[12])/w,(m[1]*x+m[5]*y+m[9]*z+m[13])/w,(m[2]*x+m[6]*y+m[10]*z+m[14])/w];
}
function invertMatrix4(matrix) {
  if (!Array.isArray(matrix) || matrix.length!==16 || !matrix.every(Number.isFinite)) throw new TypeError("matrix must contain sixteen finite numbers.");
  const rows = Array.from({length:4},(_,r)=>Array.from({length:8},(_,c)=>c<4?matrix[c*4+r]:(c-4===r?1:0)));
  for(let col=0;col<4;col++){
    let pivot=col;
    for(let row=col+1;row<4;row++)if(Math.abs(rows[row][col])>Math.abs(rows[pivot][col]))pivot=row;
    if(Math.abs(rows[pivot][col])<EPSILON)throw new RangeError("Transform matrix is singular.");
    [rows[col],rows[pivot]]=[rows[pivot],rows[col]];
    const divisor=rows[col][col];
    for(let c=0;c<8;c++)rows[col][c]/=divisor;
    for(let row=0;row<4;row++)if(row!==col){const factor=rows[row][col];for(let c=0;c<8;c++)rows[row][c]-=factor*rows[col][c];}
  }
  const out=new Array(16);
  for(let row=0;row<4;row++)for(let col=0;col<4;col++)out[col*4+row]=rows[row][col+4];
  return out;
}
function matrix3Multiply(a, b) {
  return Array.from({ length: 3 }, (_, row) => Array.from({ length: 3 }, (_, col) =>
    a[row][0] * b[0][col] + a[row][1] * b[1][col] + a[row][2] * b[2][col]
  ));
}
function matrix3Transpose(matrix) {
  return Array.from({ length: 3 }, (_, row) => Array.from({ length: 3 }, (_, col) => matrix[col][row]));
}
function matrix3ToQuaternion(matrix) {
  const m = matrix;
  const trace = m[0][0] + m[1][1] + m[2][2];
  let x, y, z, w;
  if (trace > 0) {
    const s = Math.sqrt(trace + 1) * 2;
    w = 0.25 * s; x = (m[2][1] - m[1][2]) / s; y = (m[0][2] - m[2][0]) / s; z = (m[1][0] - m[0][1]) / s;
  } else if (m[0][0] > m[1][1] && m[0][0] > m[2][2]) {
    const s = Math.sqrt(1 + m[0][0] - m[1][1] - m[2][2]) * 2;
    w = (m[2][1] - m[1][2]) / s; x = 0.25 * s; y = (m[0][1] + m[1][0]) / s; z = (m[0][2] + m[2][0]) / s;
  } else if (m[1][1] > m[2][2]) {
    const s = Math.sqrt(1 + m[1][1] - m[0][0] - m[2][2]) * 2;
    w = (m[0][2] - m[2][0]) / s; x = (m[0][1] + m[1][0]) / s; y = 0.25 * s; z = (m[1][2] + m[2][1]) / s;
  } else {
    const s = Math.sqrt(1 + m[2][2] - m[0][0] - m[1][1]) * 2;
    w = (m[1][0] - m[0][1]) / s; x = (m[0][2] + m[2][0]) / s; y = (m[1][2] + m[2][1]) / s; z = 0.25 * s;
  }
  const length = Math.hypot(x, y, z, w);
  if (length < EPSILON) throw new RangeError("Rotation matrix cannot be converted to a quaternion.");
  return [x / length, y / length, z / length, w / length];
}
function enuBasisMatrix(origin) {
  const basis = origin && origin.basisBodyLocal;
  if (!basis) throw new TypeError("A versioned survey origin is required.");
  return [
    [basis.east[0], basis.north[0], basis.up[0]],
    [basis.east[1], basis.north[1], basis.up[1]],
    [basis.east[2], basis.north[2], basis.up[2]]
  ];
}
function enuRotationToBodyLocalQuaternion(origin, rotationQuaternion) {
  const basis = enuBasisMatrix(origin);
  const rotation = quaternionToMatrix3(rotationQuaternion);
  return matrix3ToQuaternion(matrix3Multiply(matrix3Multiply(basis, rotation), matrix3Transpose(basis)));
}
function bodyLocalRotationToEnuQuaternion(origin, rotationQuaternion) {
  const basisTranspose = matrix3Transpose(enuBasisMatrix(origin));
  const rotation = quaternionToMatrix3(rotationQuaternion);
  return matrix3ToQuaternion(matrix3Multiply(matrix3Multiply(basisTranspose, rotation), matrix3Transpose(basisTranspose)));
}
function bodyLocalToWorld(bodyRootMatrix, bodyLocalM) {
  const root = Array.isArray(bodyRootMatrix) && bodyRootMatrix.length === 16 ? bodyRootMatrix : matrix4(bodyRootMatrix);
  return transformPoint(root, bodyLocalM);
}
function worldToBodyLocal(bodyRootMatrix, worldPositionM) {
  const root = Array.isArray(bodyRootMatrix) && bodyRootMatrix.length === 16 ? bodyRootMatrix : matrix4(bodyRootMatrix);
  return transformPoint(invertMatrix4(root), worldPositionM);
}
function composeFeatureTransformChain(featureId, featureById, options) {
  if (!(featureById instanceof Map)) throw new TypeError("featureById must be a Map keyed by stable feature ID.");
  const resolver = options && options.resolveTransform;
  if (resolver !== undefined && typeof resolver !== "function") throw new TypeError("resolveTransform must be a function when supplied.");
  const chain=[], seen=new Set();
  let current=String(featureId), bodyId=null;
  while(current){
    if(seen.has(current))throw new Error("Logical parent cycle detected at " + current + ".");
    seen.add(current);
    const feature=featureById.get(current);
    if(!feature)throw new Error("Missing logical feature in transform chain: " + current + ".");
    if(feature.bodyId){
      if(bodyId && feature.bodyId!==bodyId)throw new Error("Logical transform chain crosses body IDs.");
      bodyId=feature.bodyId;
    }
    chain.push(feature);
    current=feature.parentId===null?null:String(feature.parentId);
  }
  let result=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
  for(let i=chain.length-1;i>=0;i--){
    const feature=chain[i];
    const parent=i===chain.length-1?null:chain[i+1];
    let transform=feature.transform;
    const frame=transform && transform.frame;
    const expectedFrame=parent?"object-local":"body-local";
    if(frame && frame!==expectedFrame){
      if(!resolver)throw new Error("Transform frame " + frame + " for " + feature.id + " requires an explicit frame resolver; expected " + expectedFrame + ".");
      transform=resolver(feature,parent);
    }
    result=composeMatrix4(result,matrix4(transform));
  }
  return result;
}
module.exports = {
  normalizeBodyId, wrapLongitude, directionFromLatLon, latLonFromDirection,
  geographicToBodyLocal, bodyLocalToGeographic, createEnuOrigin, resolveFeatureSurveyOrigin,
  enuToBodyLocal, bodyLocalToEnu, createSurveyOriginStore, matrix4, composeMatrix4, transformPoint,
  invertMatrix4, bodyLocalToWorld, worldToBodyLocal, enuRotationToBodyLocalQuaternion,
  bodyLocalRotationToEnuQuaternion, composeFeatureTransformChain
};
