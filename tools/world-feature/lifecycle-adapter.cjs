"use strict";

const { validateFeature } = require("./semantic-validator.cjs");

const REMOVAL_POLICIES = new Set(["cascade","reject-if-children","reparent"]);

function aggregateOrThrow(message, errors) {
  if (errors.length === 1) throw errors[0];
  if (errors.length > 1) throw new AggregateError(errors, message);
}

function createWorldFeatureLifecycleAdapter(options) {
  const config=options||{};
  const identity=config.identityAdapter;
  const world=config.world||(identity&&identity.world);
  const stages=config.stages||{};
  if(!identity||typeof identity.reserve!=="function"||typeof identity.registerFeature!=="function"||
      typeof identity.lookup!=="function"||typeof identity.getReservation!=="function"||
      typeof identity.list!=="function"||typeof identity.markRetired!=="function"||
      typeof identity.rollbackRegistration!=="function"||typeof identity.reparentFeature!=="function") {
    throw new TypeError("M4 lifecycle requires the durable World Feature identity adapter and its rollback/reparent operations.");
  }
  if(!world||typeof world.get!=="function"||typeof world.remove!=="function"||typeof world.setParent!=="function") {
    throw new TypeError("M4 lifecycle requires authoritative One World get/remove/setParent operations.");
  }
  if(typeof stages.allocateRender!=="function") {
    throw new TypeError("M4 lifecycle requires an allocateRender stage.");
  }
  const active=new Map();

  function makeIdentitySpec(definition,input) {
    return {bodyId:definition.bodyId,kind:definition.kind,authoredKey:input.authoredKey,
      template:input.template||definition.template||"default",parentId:definition.parentId};
  }
  function addResource(stack,ledger,dispose,metadata) {
    if(typeof dispose!=="function")throw new TypeError("Every allocated resource must provide an explicit disposer.");
    const item={kind:String(metadata&&metadata.kind||"resource"),phase:String(metadata&&metadata.phase||"runtime"),
      label:String(metadata&&metadata.label||"unnamed"),dispose,disposed:false};
    ledger.push(item);stack.push(item);return item;
  }
  async function disposeStack(stack) {
    const errors=[];
    for(let index=stack.length-1;index>=0;index--){
      const item=stack[index];
      if(item.disposed)continue;
      try{await item.dispose();item.disposed=true;}
      catch(error){errors.push(new Error("Failed to dispose "+item.kind+" resource '"+item.label+"': "+String(error&&error.message||error)));}
    }
    aggregateOrThrow("One or more World Feature resources could not be disposed.",errors);
  }
  function stageContext(definition,id,entity,ledger,rollbackStack,phase) {
    return {definition,id,entity,track(dispose,metadata){return addResource(rollbackStack,ledger,dispose,{...(metadata||{}),phase:(metadata&&metadata.phase)||phase});}};
  }
  async function runStage(name,definition,id,entity,ledger,rollbackStack) {
    const fn=stages[name];
    if(typeof fn!=="function")return null;
    const context=stageContext(definition,id,entity,ledger,rollbackStack,name.replace(/^register/,"").toLowerCase());
    const result=await fn(context);
    if(result&&typeof result.dispose==="function")context.track(result.dispose,{kind:result.kind||name,label:result.label||name});
    if(result&&Array.isArray(result.resources)){
      for(const resource of result.resources)context.track(resource.dispose,{kind:resource.kind||name,label:resource.label||name});
    }
    return result;
  }
  function requireRoleStage(definition,role,stageName) {
    const entries=definition.physical&&definition.physical[role];
    if(Array.isArray(entries)&&entries.length&&typeof stages[stageName]!=="function") {
      throw new Error("Feature declares "+role+" components but no "+stageName+" registration stage is configured.");
    }
  }

  async function build(input) {
    if(!input||typeof input!=="object")throw new TypeError("build requires a feature definition and stable authored identity.");
    const definition=input.definition;
    const errors=validateFeature(definition);
    if(errors.length)throw new Error("World Feature validation failed: "+errors.map(item=>item.path+" ["+item.ruleId+"] "+item.message).join(" | "));
    if(typeof input.authoredKey!=="string"||!input.authoredKey.trim())throw new TypeError("A stable authoredKey is required.");
    const spec=makeIdentitySpec(definition,input);
    const expectedId=identity.deterministicId(spec);
    if(definition.id!==expectedId)throw new Error("Definition ID does not match its deterministic identity reservation.");
    requireRoleStage(definition,"collision","registerPhysical");
    requireRoleStage(definition,"support","registerPhysical");
    requireRoleStage(definition,"navigation","registerNavigation");
    requireRoleStage(definition,"interactions","registerInteractions");
    if(definition.parentId!==null&&!identity.lookup(definition.parentId))throw new Error("Logical parent must already be registered before construction.");
    if(active.has(expectedId))throw new Error("World Feature is already active in this lifecycle adapter: "+expectedId+".");

    const reservation=identity.reserve(spec);
    const ledger=[],rollbackStack=[];
    let logicalRollbackAdded=false,renderObject=null,entity=null;
    const track=(dispose,metadata)=>addResource(rollbackStack,ledger,dispose,metadata);
    try {
      const render=await stages.allocateRender({definition,id:expectedId,track(dispose,metadata){return track(dispose,{...(metadata||{}),phase:"render"});}});
      renderObject=render&& (render.object||render.root||render.renderObject);
      if(!renderObject||typeof renderObject!=="object")throw new Error("allocateRender must return an object/root render representation.");
      if(render&&typeof render.dispose==="function")track(render.dispose,{kind:"render",phase:"render",label:render.label||expectedId});
      if(render&&Array.isArray(render.resources)){
        for(const resource of render.resources)track(resource.dispose,{kind:resource.kind||"render",phase:"render",label:resource.label||expectedId});
      }
      // This cleanup is registered before One World registration because registration
      // may throw after the authoritative registry has accepted the object.
      rollbackStack.push({kind:"logical-entity",label:expectedId,disposed:false,dispose:()=>identity.rollbackRegistration(expectedId)});
      logicalRollbackAdded=true;
      const registration=identity.registerFeature({definition,object:renderObject,authoredKey:input.authoredKey,template:spec.template});
      entity=registration.entity;
      await runStage("registerPhysical",definition,expectedId,entity,ledger,rollbackStack);
      await runStage("registerNavigation",definition,expectedId,entity,ledger,rollbackStack);
      await runStage("registerInteractions",definition,expectedId,entity,ledger,rollbackStack);
      if(typeof stages.verify==="function"){
        const verification=await stages.verify({definition,id:expectedId,entity:identity.lookup(expectedId),resources:ledger.map(item=>({kind:item.kind,label:item.label}))});
        const valid=verification===true||(verification&&verification.valid===true);
        if(!valid)throw new Error("World Feature postcondition verification failed: "+JSON.stringify(verification));
      } else if(!identity.lookup(expectedId)) throw new Error("World Feature is missing from authoritative One World after construction.");
      const committed={id:expectedId,definition,entity:identity.lookup(expectedId),reservation:identity.getReservation(expectedId),
        resources:ledger,status:"active",createdAt:Date.now()};
      active.set(expectedId,committed);
      return {id:expectedId,entity:committed.entity,reservation:committed.reservation,reused:!!(registration&&registration.reused),
        resources:ledger.map(item=>({kind:item.kind,label:item.label})),status:"active"};
    } catch(error) {
      const rollbackErrors=[];
      try{await disposeStack(rollbackStack);}catch(rollbackError){
        if(rollbackError instanceof AggregateError)rollbackErrors.push(...rollbackError.errors);
        else rollbackErrors.push(rollbackError);
      }
      if(!logicalRollbackAdded)try{await identity.rollbackRegistration(expectedId);}catch(rollbackError){rollbackErrors.push(rollbackError);}
      if(rollbackErrors.length)throw new AggregateError([error,...rollbackErrors],"World Feature construction failed and rollback was incomplete.");
      throw error;
    }
  }

  async function remove(id,options={}) {
    const key=String(id),entry=active.get(key),reservation=identity.getReservation(key);
    if(!entry){
      if(reservation&&reservation.status==="retired")return {id:key,alreadyRetired:true,status:"retired"};
      throw new Error("Feature is not owned by this lifecycle adapter: "+key+".");
    }
    const policy=String(options.policy||entry.definition.lifecycle.removalPolicy||"reject-if-children");
    if(!REMOVAL_POLICIES.has(policy))throw new RangeError("Unsupported World Feature removal policy: "+policy+".");
    const children=identity.list().filter(record=>record.parentId===key&&record.status!=="retired");
    if(policy==="reject-if-children"&&children.length)throw new Error("Cannot retire a feature with non-retired logical children.");
    if(policy==="cascade"){
      for(const child of children)await remove(child.id,{policy:"cascade"});
    } else if(policy==="reparent"&&children.length) {
      if(reservation.parentId===null)throw new Error("Cannot reparent children above a canonical body root.");
      for(const child of children)identity.reparentFeature(child.id,reservation.parentId);
    }
    const renderResources=entry.resources.filter(resource=>resource.phase==="render");
    const registeredResources=entry.resources.filter(resource=>resource.phase!=="render");
    await disposeStack(registeredResources);
    const existing=world.get(key);
    if(existing&&world.remove(key)===false)throw new Error("One World refused to remove feature "+key+".");
    await disposeStack(renderResources);
    identity.markRetired(key);
    entry.status="retired";active.delete(key);
    return {id:key,status:"retired",policy,childrenAffected:children.length};
  }

  return Object.freeze({
    build,remove,
    get(id){const item=active.get(String(id));return item?{id:item.id,status:item.status,resources:item.resources.map(resource=>({kind:resource.kind,phase:resource.phase,label:resource.label,disposed:resource.disposed}))}:null;},
    list(){return Array.from(active.values(),item=>({id:item.id,status:item.status,resourceCount:item.resources.length}));},
    get size(){return active.size;}
  });
}

module.exports={REMOVAL_POLICIES,createWorldFeatureLifecycleAdapter};
