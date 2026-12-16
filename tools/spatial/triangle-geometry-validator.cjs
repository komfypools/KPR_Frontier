"use strict";

function validateMeshTriangleIntersection(THREE, meshA, meshB, options = {}) {
  if (!THREE || typeof THREE.Triangle !== "function" || typeof THREE.Box3 !== "function" || typeof THREE.Vector3 !== "function") {
    throw new TypeError("A compatible Three.js namespace is required.");
  }
  if (!meshA?.geometry?.attributes?.position || !meshB?.geometry?.attributes?.position) {
    throw new TypeError("Both inputs must be meshes with position attributes.");
  }
  const maxTrianglePairTests = Number.isInteger(options.maxTrianglePairTests) && options.maxTrianglePairTests > 0
    ? options.maxTrianglePairTests : 250000;
  meshA.updateWorldMatrix?.(true, false);
  meshB.updateWorldMatrix?.(true, false);
  const boundsA = meshA.geometry.boundingBox || (meshA.geometry.computeBoundingBox(), meshA.geometry.boundingBox);
  const boundsB = meshB.geometry.boundingBox || (meshB.geometry.computeBoundingBox(), meshB.geometry.boundingBox);
  const worldBoundsA = boundsA.clone().applyMatrix4(meshA.matrixWorld);
  const worldBoundsB = boundsB.clone().applyMatrix4(meshB.matrixWorld);
  if (!worldBoundsA.intersectsBox(worldBoundsB)) {
    return { status: "separated-aabb", boundsOverlap: false, trianglePairsTested: 0, triangleCountA: 0, triangleCountB: 0 };
  }

  function triangles(mesh) {
    const geometry = mesh.geometry, position = geometry.attributes.position, index = geometry.index;
    const start = Math.max(0, geometry.drawRange?.start || 0);
    const available = index ? index.count : position.count;
    const end = Math.min(available, Number.isFinite(geometry.drawRange?.count) ? start + geometry.drawRange.count : available);
    const count = Math.floor((end - start) / 3), result = [];
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const offset = start + i * 3;
      const ia = index ? index.getX(offset) : offset;
      const ib = index ? index.getX(offset + 1) : offset + 1;
      const ic = index ? index.getX(offset + 2) : offset + 2;
      a.fromBufferAttribute(position, ia).applyMatrix4(mesh.matrixWorld);
      b.fromBufferAttribute(position, ib).applyMatrix4(mesh.matrixWorld);
      c.fromBufferAttribute(position, ic).applyMatrix4(mesh.matrixWorld);
      result.push(new THREE.Triangle(a.clone(), b.clone(), c.clone()));
    }
    return result;
  }

  const trianglesA = triangles(meshA), trianglesB = triangles(meshB);
  let trianglePairsTested = 0;
  for (const a of trianglesA) {
    for (const b of trianglesB) {
      if (trianglePairsTested >= maxTrianglePairTests) {
        return { status: "inconclusive-limit", boundsOverlap: true, trianglePairsTested, triangleCountA: trianglesA.length, triangleCountB: trianglesB.length, maxTrianglePairTests };
      }
      trianglePairsTested++;
      if (a.intersectsTriangle(b, true)) {
        return { status: "intersecting", boundsOverlap: true, trianglePairsTested, triangleCountA: trianglesA.length, triangleCountB: trianglesB.length, maxTrianglePairTests };
      }
    }
  }
  return { status: "separated-triangles", boundsOverlap: true, trianglePairsTested, triangleCountA: trianglesA.length, triangleCountB: trianglesB.length, maxTrianglePairTests };
}

module.exports = { validateMeshTriangleIntersection };
