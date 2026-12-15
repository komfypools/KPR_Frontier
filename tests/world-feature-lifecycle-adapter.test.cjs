"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const {createWorldFeatureIdentityAdapter,deterministicFeatureId}=require("../tools/world-feature/identity-adapter.cjs");
const {createWorldFeatureLifecycleAdapter}=require("../tools/world-feature/lifecycle-adapter.cjs");

function storage(){
  const values=new Map();
  return {persistent:true,getItem(key){return values.get(key)||null;},setItem(key,value){values.set(key,value);},values};
}
function fakeWorld(events=[]){
  const entities=new Map();
  return {
    entities,
    get(id){return entities.get(String(id))||null;},
    register(object,profile){
      const entity={id:profile.id,name:profile.name,kind:profile.kind,parentId:profile.parentId,
        objectUuid:object.uuid||null,metadata:{...(profile.metadata||{}),logicalParentId:profile.parentId}};
      entities.set(entity.id,entity);events.push("world:register:"+entity.id);return entity;
    },
    remove(id){const key=String(id);events.push("world:remove:"+key);return entities.delete(key);},
    setParent(id,parentId){
      const entity=entities.get(String(id));if(!entity)return false;
      entity.parentId=parentId;entity.metadata={...entity.metadata,logicalParentId:parentId};
      events.push("world:reparent:"+id+":"+parentId);return {...entity};
    }
  };
}
function makeDefinition(spec,parentId=null,policy="cascade"){
  const id=deterministicFeatureId(spec),frame=spec.kind==="body"?"body-local":"object-local";
  return {schema:"kepler-world-feature/1",id,name:spec.authoredKey,kind:spec.kind,version:1,parentId,
    bodyId:spec.bodyId,coordinateFrame:frame,units:"m",
    transform:{frame,positionM:[0,0,0],rotationQuaternion:[0,0,0,1],scale:[1,1,1]},
    bounds:{frame,aabb:{min:[-1,-1,-1],max:[1,1,1]}},
    physical:{collision:[],support:[],navigation:[],interactions:[]},
    lifecycle:{state:"active",removalPolicy:policy}};
}
function fixture(options={}){
  const events=options.events||[],world=fakeWorld(events),identities=createWorldFeatureIdentityAdapter({storage:storage(),world});
  const rootSpec={bodyId:"haven",kind:"body",authoredKey:"root",template:"world-root",parentId:null};
  const rootDefinition=makeDefinition(rootSpec,null);
  identities.registerFeature({definition:rootDefinition,object:{uuid:"root-object"},authoredKey:rootSpec.authoredKey,template:rootSpec.template});
  const stageEvents=events;
  const stages=options.stages||{
    allocateRender({id,track}){stageEvents.push("render:allocate:"+id);track(()=>stageEvents.push("render:dispose:"+id),{kind:"render",label:id});return {object:{uuid:"render-"+id}};},
    registerPhysical({id,track}){stageEvents.push("physical:register:"+id);track(()=>stageEvents.push("physical:dispose:"+id),{kind:"physical",label:id});},
    registerNavigation({id,track}){stageEvents.push("navigation:register:"+id);track(()=>stageEvents.push("navigation:dispose:"+id),{kind:"navigation",label:id});},
    registerInteractions({id,track}){stageEvents.push("interactions:register:"+id);track(()=>stageEvents.push("interactions:dispose:"+id),{kind:"interactions",label:id});},
    verify(){return true;}
  };
  return {world,identities,stages,events,rootId:rootDefinition.id,
    lifecycle:createWorldFeatureLifecycleAdapter({identityAdapter:identities,world,stages})};
}
function spec(kind,key,parentId,bodyId="haven"){
  return {bodyId,kind,authoredKey:key,template:kind+"-v1",parentId};
}
async function build(lifecycle,featureSpec,policy="cascade"){
  const definition=makeDefinition(featureSpec,featureSpec.parentId,policy);
  return lifecycle.build({definition,authoredKey:featureSpec.authoredKey,template:featureSpec.template});
}

test("construction reserves identity before allocating render resources and commits one One World entity",async()=>{
  let context;
  const f=fixture({stages:{
    allocateRender(input){context=input;assert.equal(f.identities.getReservation(input.id).status,"reserved");assert.equal(f.world.get(input.id),null);return {object:{uuid:"render-object"}};},
    verify({id,entity}){return entity&&entity.id===id;}
  }});
  const childSpec=spec("building","hall",f.rootId);
  const result=await build(f.lifecycle,childSpec);
  assert.equal(result.status,"active");
  assert.equal(f.identities.getReservation(result.id).status,"registered");
  assert.equal(f.world.get(result.id).metadata.worldFeatureIdentityKey.length>0,true);
  assert.ok(context);
  assert.equal(f.lifecycle.size,1);
});

test("construction runs all registration stages and teardown disposes in reverse dependency order",async()=>{
  const f=fixture(),childSpec=spec("building","hall",f.rootId),result=await build(f.lifecycle,childSpec);
  const id=result.id;
  await f.lifecycle.remove(id,{policy:"reject-if-children"});
  const sequence=f.events.filter(item=>item.includes(id));
  const disposals=sequence.filter(item=>item.includes(":dispose:")||item.startsWith("world:remove:"));
  assert.deepEqual(disposals,[
    "interactions:dispose:"+id,"navigation:dispose:"+id,"physical:dispose:"+id,
    "world:remove:"+id,"render:dispose:"+id
  ]);
  assert.equal(f.identities.getReservation(id).status,"retired");
  assert.equal(f.lifecycle.size,0);
});

test("each construction stage failure rolls back every prior resource and leaves identity retryable",async()=>{
  const failureStages=["allocateRender","registerPhysical","registerNavigation","registerInteractions","verify"];
  for(const failureStage of failureStages){
    const events=[];
    const stages={
      allocateRender({id,track}){events.push("render:allocate");track(()=>events.push("render:dispose"),{kind:"render"});if(failureStage==="allocateRender")throw new Error("injected allocateRender");return {object:{uuid:"render-"+id}};},
      registerPhysical({track}){events.push("physical:register");track(()=>events.push("physical:dispose"),{kind:"physical"});if(failureStage==="registerPhysical")throw new Error("injected registerPhysical");},
      registerNavigation({track}){events.push("navigation:register");track(()=>events.push("navigation:dispose"),{kind:"navigation"});if(failureStage==="registerNavigation")throw new Error("injected registerNavigation");},
      registerInteractions({track}){events.push("interactions:register");track(()=>events.push("interactions:dispose"),{kind:"interactions"});if(failureStage==="registerInteractions")throw new Error("injected registerInteractions");},
      verify(){if(failureStage==="verify")return {valid:false,reason:"injected verify"};return true;}
    };
    const f=fixture({events,stages}),childSpec=spec("building","failure-"+failureStage,f.rootId);
    const id=deterministicFeatureId(childSpec);
    await assert.rejects(()=>build(f.lifecycle,childSpec),failureStage==="verify"?/postcondition verification failed/:new RegExp("injected "+failureStage));
    assert.equal(f.world.get(id),null,failureStage+" must remove logical One World registration");
    assert.equal(f.identities.getReservation(id).status,"reserved",failureStage+" must retain a retryable reservation");
    assert.equal(f.lifecycle.size,0);
    assert.ok(events.includes("render:dispose"),failureStage+" must dispose render resources");
    if(failureStage!=="allocateRender")assert.ok(events.includes("world:remove:"+id),failureStage+" must roll back One World");
  }
});

test("failed validation and missing physical registration stages allocate no resources",async()=>{
  let allocated=0;
  const f=fixture({stages:{allocateRender(){allocated++;return {object:{uuid:"unused"}};}}});
  const childSpec=spec("building","invalid",f.rootId),definition=makeDefinition(childSpec,f.rootId);
  definition.transform.positionM[0]=NaN;
  await assert.rejects(()=>f.lifecycle.build({definition,authoredKey:childSpec.authoredKey,template:childSpec.template}),/validation failed/);
  assert.equal(allocated,0);
  definition.transform.positionM[0]=0;
  definition.physical.collision.push({id:"collision-1",role:"solid",ownerId:definition.id});
  await assert.rejects(()=>f.lifecycle.build({definition,authoredKey:childSpec.authoredKey,template:childSpec.template}),/no registerPhysical registration stage/);
  assert.equal(allocated,0);
});

test("reject-if-children refuses parent retirement without changing either feature",async()=>{
  const f=fixture(),parentSpec=spec("district","district",f.rootId),parent=await build(f.lifecycle,parentSpec,"reject-if-children");
  const childSpec=spec("building","building",parent.id);const child=await build(f.lifecycle,childSpec);
  await assert.rejects(()=>f.lifecycle.remove(parent.id),/non-retired logical children/);
  assert.equal(f.identities.getReservation(parent.id).status,"registered");
  assert.equal(f.identities.getReservation(child.id).status,"registered");
  await f.lifecycle.remove(child.id);
  await f.lifecycle.remove(parent.id);
});

test("cascade retires descendants deepest-first and is idempotent",async()=>{
  const f=fixture(),parent=await build(f.lifecycle,spec("district","district",f.rootId));
  const child=await build(f.lifecycle,spec("building","building",parent.id));
  const grandchild=await build(f.lifecycle,spec("room","room",child.id));
  const result=await f.lifecycle.remove(parent.id,{policy:"cascade"});
  assert.equal(result.childrenAffected,1);
  for(const item of [parent,child,grandchild])assert.equal(f.identities.getReservation(item.id).status,"retired");
  assert.equal(f.lifecycle.size,0);
  assert.deepEqual(await f.lifecycle.remove(parent.id),{id:parent.id,alreadyRetired:true,status:"retired"});
});

test("reparent policy moves direct children to the retiring feature's parent before removal",async()=>{
  const f=fixture(),parent=await build(f.lifecycle,spec("district","district",f.rootId));
  const child=await build(f.lifecycle,spec("building","building",parent.id));
  const result=await f.lifecycle.remove(parent.id,{policy:"reparent"});
  assert.equal(result.status,"retired");
  assert.equal(f.identities.getReservation(child.id).parentId,f.rootId);
  assert.equal(f.world.get(child.id).parentId,f.rootId);
  assert.equal(f.world.get(child.id).metadata.logicalParentId,f.rootId);
  await f.lifecycle.remove(child.id,{policy:"reject-if-children"});
});

test("reparent policy refuses to move children above a canonical body root",async()=>{
  const f=fixture(),lunaRoot=await build(f.lifecycle,spec("body","luna-root",null,"luna"));
  const child=await build(f.lifecycle,spec("district","luna-child",lunaRoot.id,"luna"));
  await assert.rejects(()=>f.lifecycle.remove(lunaRoot.id,{policy:"reparent"}),/canonical body root/);
  assert.equal(f.identities.getReservation(child.id).status,"registered");
});

test("resource disposal failure preserves a retryable lifecycle record",async()=>{
  const f=fixture();let fail=true;
  const stages={
    allocateRender({id,track}){track(()=>{if(fail)throw new Error("render dispose failure");},{kind:"render"});return {object:{uuid:"render-"+id}};},
    verify(){return true;}
  };
  const lifecycle=createWorldFeatureLifecycleAdapter({identityAdapter:f.identities,world:f.world,stages});
  const childSpec=spec("building","retry-dispose",f.rootId),result=await build(lifecycle,childSpec);
  await assert.rejects(()=>lifecycle.remove(result.id),/Failed to dispose render resource/);
  assert.equal(f.world.get(result.id),null,"One World removal follows successful physical/navigation/interaction cleanup");
  assert.equal(f.identities.getReservation(result.id).status,"registered");
  assert.equal(lifecycle.size,1,"The active ledger remains available to retry the failed render disposal");
  fail=false;
  await lifecycle.remove(result.id);
  assert.equal(f.world.get(result.id),null);
  assert.equal(f.identities.getReservation(result.id).status,"retired");
});
