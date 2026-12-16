"use strict";

const EPSILON = 1e-9;
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const lengthSquared=a=>dot(a,a);

function segmentIntersectsTriangle(p0,p1,triangle,epsilon=EPSILON){
  const [a,b,c]=triangle, direction=sub(p1,p0), edge1=sub(b,a), edge2=sub(c,a);
  const h=cross(direction,edge2), determinant=dot(edge1,h);
  if(Math.abs(determinant)<=epsilon)return false;
  const inverse=1/determinant,s=sub(p0,a),u=inverse*dot(s,h);
  if(u < -epsilon || u > 1+epsilon)return false;
  const q=cross(s,edge1),v=inverse*dot(direction,q);
  if(v < -epsilon || u+v > 1+epsilon)return false;
  const t=inverse*dot(edge2,q);
  return t >= -epsilon && t <= 1+epsilon;
}

function projectTriangle(triangle,dropAxis){
  const axes=[0,1,2].filter(axis=>axis!==dropAxis);
  return triangle.map(point=>[point[axes[0]],point[axes[1]]]);
}
function coplanarTrianglesIntersect(a,b,normal,epsilon){
  const dropAxis=Math.abs(normal[0])>=Math.abs(normal[1])&&Math.abs(normal[0])>=Math.abs(normal[2])?0:
    Math.abs(normal[1])>=Math.abs(normal[2])?1:2;
  const ta=projectTriangle(a,dropAxis),tb=projectTriangle(b,dropAxis);
  const axes=[];
  for(const triangle of [ta,tb])for(let i=0;i<3;i++){
    const p=triangle[i],q=triangle[(i+1)%3],edge=[q[0]-p[0],q[1]-p[1]];
    axes.push([-edge[1],edge[0]]);
  }
  for(const axis of axes){
    const pa=ta.map(p=>p[0]*axis[0]+p[1]*axis[1]),pb=tb.map(p=>p[0]*axis[0]+p[1]*axis[1]);
    if(Math.max(...pa)<Math.min(...pb)-epsilon||Math.max(...pb)<Math.min(...pa)-epsilon)return false;
  }
  return true;
}

function trianglesIntersect3D(a,b,epsilon=EPSILON){
  if(!Array.isArray(a)||!Array.isArray(b)||a.length!==3||b.length!==3)return false;
  const n1=cross(sub(a[1],a[0]),sub(a[2],a[0])),n2=cross(sub(b[1],b[0]),sub(b[2],b[0]));
  const n1sq=lengthSquared(n1),n2sq=lengthSquared(n2);
  if(n1sq<=epsilon*epsilon||n2sq<=epsilon*epsilon)return false;
  const d2=b.map(p=>dot(n1,sub(p,a[0]))),d1=a.map(p=>dot(n2,sub(p,b[0])));
  const tol1=epsilon*Math.sqrt(n1sq),tol2=epsilon*Math.sqrt(n2sq);
  if(d2.every(d=>d>tol1)||d2.every(d=>d < -tol1)||d1.every(d=>d>tol2)||d1.every(d=>d < -tol2))return false;
  const coplanar=d1.every(d=>Math.abs(d)<=tol2)&&d2.every(d=>Math.abs(d)<=tol1);
  if(coplanar)return coplanarTrianglesIntersect(a,b,n1,epsilon);
  for(let i=0;i<3;i++)if(segmentIntersectsTriangle(a[i],a[(i+1)%3],b,epsilon)||segmentIntersectsTriangle(b[i],b[(i+1)%3],a,epsilon))return true;
  return false;
}

function validateMeshTriangleIntersection(THREE,meshA,meshB,options={}){
  if(!THREE||typeof THREE.Box3!=="function"||typeof THREE.Vector3!=="function")throw new TypeError("A compatible Three.js namespace is required.");
  if(!meshA?.geometry?.attributes?.position||!meshB?.geometry?.attributes?.position)throw new TypeError("Both inputs must be meshes with position attributes.");
  for(const [label,mesh] of [["meshA",meshA],["meshB",meshB]]){
    if(mesh.isSkinnedMesh===true)throw new TypeError(label+" is a SkinnedMesh; deformed vertex positions are not yet supported.");
    if(Array.isArray(mesh.morphTargetInfluences)&&mesh.morphTargetInfluences.some(value=>Number.isFinite(value)&&Math.abs(value)>EPSILON))
      throw new TypeError(label+" has active morph targets; deformed vertex positions are not yet supported.");
  }
  const maxTrianglePairTests=Number.isInteger(options.maxTrianglePairTests)&&options.maxTrianglePairTests>0?options.maxTrianglePairTests:250000;
  const epsilon=Number.isFinite(options.epsilon)&&options.epsilon>0?options.epsilon:EPSILON;
  meshA.updateWorldMatrix?.(true,false);meshB.updateWorldMatrix?.(true,false);
  if(meshA.isInstancedMesh===true||meshB.isInstancedMesh===true){
    if(typeof THREE.Matrix4!=="function")throw new TypeError("InstancedMesh validation requires THREE.Matrix4.");
    function expand(mesh){
      if(mesh.isInstancedMesh!==true)return[mesh];
      if(typeof mesh.getMatrixAt!=="function"||!Number.isInteger(mesh.count)||mesh.count<0)throw new TypeError("InstancedMesh requires getMatrixAt() and a valid count.");
      const instances=[],instanceMatrix=new THREE.Matrix4();
      for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,instanceMatrix);
        instances.push({geometry:mesh.geometry,matrixWorld:mesh.matrixWorld.clone().multiply(instanceMatrix),updateWorldMatrix(){},instanceId:i});
      }
      return instances;
    }
    const instancesA=expand(meshA),instancesB=expand(meshB);
    let tested=0,overlap=false,instancePairTests=0,last=null;
    for(const a of instancesA)for(const b of instancesB){
      instancePairTests++;
      const remaining=maxTrianglePairTests-tested;
      if(remaining<=0)return{status:"inconclusive-limit",boundsOverlap:overlap,trianglePairsTested:tested,instancePairTests,instanceCountA:instancesA.length,instanceCountB:instancesB.length,maxTrianglePairTests};
      const result=validateMeshTriangleIntersection(THREE,a,b,{...options,maxTrianglePairTests:remaining});
      tested+=result.trianglePairsTested||0;
      overlap=overlap||result.boundsOverlap===true;
      last=result;
      if(result.status==="intersecting")return{...result,instancePairTests,instanceCountA:instancesA.length,instanceCountB:instancesB.length,instanceA:a.instanceId??null,instanceB:b.instanceId??null,trianglePairsTested:tested};
      if(result.status==="inconclusive-limit")return{...result,instancePairTests,instanceCountA:instancesA.length,instanceCountB:instancesB.length,trianglePairsTested:tested};
    }
    return{status:overlap?"separated-triangles":"separated-aabb",boundsOverlap:overlap,trianglePairsTested:tested,instancePairTests,instanceCountA:instancesA.length,instanceCountB:instancesB.length,lastPairStatus:last?.status||null,maxTrianglePairTests};
  }
  const boundsA=meshA.geometry.boundingBox||(meshA.geometry.computeBoundingBox(),meshA.geometry.boundingBox);
  const boundsB=meshB.geometry.boundingBox||(meshB.geometry.computeBoundingBox(),meshB.geometry.boundingBox);
  const worldBoundsA=boundsA.clone().applyMatrix4(meshA.matrixWorld),worldBoundsB=boundsB.clone().applyMatrix4(meshB.matrixWorld);
  if(!worldBoundsA.intersectsBox(worldBoundsB))return{status:"separated-aabb",boundsOverlap:false,trianglePairsTested:0,triangleCountA:0,triangleCountB:0};
  function triangles(mesh){
    const geometry=mesh.geometry,position=geometry.attributes.position,index=geometry.index;
    const start=Math.max(0,geometry.drawRange?.start||0),available=index?index.count:position.count;
    const end=Math.min(available,Number.isFinite(geometry.drawRange?.count)?start+geometry.drawRange.count:available);
    const count=Math.floor((end-start)/3),result=[];
    const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
    for(let i=0;i<count;i++){
      const offset=start+i*3,ia=index?index.getX(offset):offset,ib=index?index.getX(offset+1):offset+1,ic=index?index.getX(offset+2):offset+2;
      a.fromBufferAttribute(position,ia).applyMatrix4(mesh.matrixWorld);b.fromBufferAttribute(position,ib).applyMatrix4(mesh.matrixWorld);c.fromBufferAttribute(position,ic).applyMatrix4(mesh.matrixWorld);
      result.push([a.toArray(),b.toArray(),c.toArray()]);
    }
    return result;
  }
  const trianglesA=triangles(meshA),trianglesB=triangles(meshB);let trianglePairsTested=0;
  for(const a of trianglesA)for(const b of trianglesB){
    if(trianglePairsTested>=maxTrianglePairTests)return{status:"inconclusive-limit",boundsOverlap:true,trianglePairsTested,triangleCountA:trianglesA.length,triangleCountB:trianglesB.length,maxTrianglePairTests};
    trianglePairsTested++;
    if(trianglesIntersect3D(a,b,epsilon))return{status:"intersecting",boundsOverlap:true,trianglePairsTested,triangleCountA:trianglesA.length,triangleCountB:trianglesB.length,maxTrianglePairTests};
  }
  return{status:"separated-triangles",boundsOverlap:true,trianglePairsTested,triangleCountA:trianglesA.length,triangleCountB:trianglesB.length,maxTrianglePairTests};
}
module.exports={validateMeshTriangleIntersection,trianglesIntersect3D};
