"use strict";
const { validateFeature } = require("./semantic-validator.cjs");
const STAGE_ORDER = Object.freeze(["render","physical","support","navigation","interactions","listeners","timers","gpu","resources"]);
function stableJson(value) {
  if (Array.isArray(value)) return "[" + value.map(stableJson).join(",") + "]";
  if (value && typeof value === "object") return "{" + Object.keys(value).sort().map(k => JSON.stringify(k) + ":" + stableJson(value[k])).join(",") + "}";
  return JSON.stringify(value);
}
function createWorldFeatureLifecycleAdapter(options) {
  const config=options||{}, identity=config.identityAdapter, world=config.world, journal=config.journal, stages=config.stages||{};
  const active=new Map(), pending=new Map(), now=typeof config.now==="function"?config.now:Date.now;
  if(!identity||typeof identity.reserve!=="function"||typeof identity.registerFeature!=="function"||typeof identity.markRetired!=="function"||typeof identity.markReserved!=="function"||typeof identity.updateDefinition!=="function"||typeof identity.reparent!=="function") throw new TypeError("A WorldFeature identity adapter with reservation recovery, definition updates and reparenting is required.");
  if(!world||typeof world.remove!=="function") throw new TypeError("The authoritative One World remove API is required.");
  if(!journal||typeof journal.write!=="function") throw new TypeError("A durable lifecycle journal is required.");
  if(!stages.render||typeof stages.render.create!=="function"||typeof stages.render.remove!=="function") throw new TypeError("A render stage with create/remove is required.");
  for(const name of STAGE_ORDER){const stage=stages[name];if(stage&&(typeof stage.create!=="function"||typeof stage.remove!=="function"))throw new TypeError("Lifecycle stage "+name+" must implement create/remove.");}
  function record(id,state,revision,definition,handles,metadata){
    journal.write({id,state,revision,resourceNames:STAGE_ORDER.filter(n=>Object.prototype.hasOwnProperty.call(handles,n)).concat(handles.identity?["one-world-entity"]:[]),definition:JSON.parse(JSON.stringify(definition)),metadata:{updatedAt:now(),...(metadata||{})}});
  }
  function cleanupStack(stack){const errors=[];for(let i=stack.length-1;i>=0;i--){if(stack[i].done)continue;try{stack[i].run();stack[i].done=true;}catch(error){errors.push({stage:stack[i].name,message:error.message});}}return errors;}
  function rebuild(existing,definition,fingerprint){
    if(definition.parentId!==existing.definition.parentId)throw new Error("Rebuild cannot change immutable logical parentage.");
    const names=STAGE_ORDER.filter(n=>Object.prototype.hasOwnProperty.call(existing.handles,n));
    for(const n of names)if(typeof stages[n].rebuild!=="function")throw new Error("Stage "+n+" does not support transactional rebuild.");
    const undo=[],nextHandles={...existing.handles},context={id:existing.id,definition,entity:existing.entity,handles:nextHandles,rebuilding:true};
    try{
      record(existing.id,"replacing",existing.revision+1,definition,existing.handles);
      for(const n of names){
        const result=stages[n].rebuild(existing.handles[n],definition,context);
        if(typeof result==="function")undo.push(result);
        else if(result&&typeof result.rollback==="function"){undo.push(result.rollback);if(Object.prototype.hasOwnProperty.call(result,"handle"))nextHandles[n]=result.handle;}
        else throw new Error("Stage "+n+" rebuild must return a rollback function or {handle, rollback}.");
      }
      identity.updateDefinition(existing.id,definition);
      const nextRevision=existing.revision+1;
      record(existing.id,"active",nextRevision,definition,nextHandles);
      existing.definition=JSON.parse(JSON.stringify(definition));existing.fingerprint=fingerprint;existing.handles=nextHandles;existing.revision=nextRevision;
      return {id:existing.id,reused:false,rebuilt:true,entity:existing.entity,handles:{...nextHandles}};
    }catch(error){
      const rollbackErrors=[];for(let i=undo.length-1;i>=0;i--){try{undo[i]();}catch(e){rollbackErrors.push(e.message);}}
      try{identity.updateDefinition(existing.id,existing.definition);}catch(e){rollbackErrors.push("identity: "+e.message);}
      try{record(existing.id,rollbackErrors.length?"cleanup-required":"active",existing.revision+1,existing.definition,existing.handles,{rollbackErrors});}catch(e){rollbackErrors.push(e.message);}
      if(rollbackErrors.length)error.message+=" Rebuild rollback incomplete: "+rollbackErrors.join("; ");
      throw error;
    }
  }
  function build(input){
    const definition=input&&input.definition;
    if(!definition||typeof definition!=="object")throw new TypeError("build requires a WorldFeature definition.");
    const validation=validateFeature(definition);
    if(validation.length)throw new Error("WorldFeature definition rejected: "+validation.map(x=>x.path+" ["+x.ruleId+"] "+x.message).join(" | "));
    const authoredKey=String(input.authoredKey||"").trim();if(!authoredKey)throw new TypeError("A stable authoredKey is required.");
    const template=String(input.template||definition.template||"default"),id=String(definition.id),fingerprint=stableJson(definition);
    const existing=active.get(id);if(existing)return existing.fingerprint===fingerprint?{id,reused:true,entity:existing.entity,handles:{...existing.handles}}:rebuild(existing,definition,fingerprint);
    const reservation=identity.reserve({bodyId:definition.bodyId,kind:definition.kind,authoredKey,template,parentId:definition.parentId});
    if(reservation.id!==id)throw new Error("Reserved identity does not match the validated definition ID.");
    const handles={},stack=[];let entity=null,revision=1;
    const context={id,definition,reservation,handles,metadata:input.metadata||{}};
    try{
      record(id,"constructing",revision,definition,handles,context.metadata);
      const render=stages.render.create(definition,context);if(render==null)throw new Error("Render stage returned no owned handle.");
      handles.render=render;stack.push({name:"render",done:false,run:()=>stages.render.remove(render,context)});
      record(id,"constructing",++revision,definition,handles,context.metadata);
      handles.identity={id};
      stack.push({name:"identity",done:false,run:()=>world.remove(id)});
      const registration=identity.registerFeature({definition,object:render,authoredKey,template});
      entity=registration&&registration.entity;if(!entity||entity.id!==id)throw new Error("One World identity registration did not return the reserved entity.");
      handles.identity=entity;
      record(id,"registered",++revision,definition,handles,context.metadata);
      for(const name of STAGE_ORDER.slice(1)){
        const stage=stages[name];if(!stage)continue;
        const handle=stage.create(definition,{...context,entity});
        if(handle==null)continue;
        handles[name]=handle;stack.push({name,done:false,run:()=>stage.remove(handle,{...context,entity})});
        record(id,"registered",++revision,definition,handles,context.metadata);
      }
      const item={id,definition:JSON.parse(JSON.stringify(definition)),fingerprint,handles,entity,cleanup:stack,revision:revision+1,authoredKey,template};
      record(id,"active",item.revision,definition,handles,context.metadata);
      active.set(id,item);
      return {id,reused:false,entity,handles:{...handles}};
    }catch(error){
      const cleanupErrors=cleanupStack(stack);
      if(!cleanupErrors.length){try{identity.markReserved(id);}catch(e){cleanupErrors.push({stage:"identity-recovery",message:e.message});}}
      try{if(cleanupErrors.length)record(id,"cleanup-required",++revision,definition,handles,{cleanupErrors});else if(typeof journal.remove==="function")journal.remove(id);}catch(e){cleanupErrors.push({stage:"journal",message:e.message});}
      if(cleanupErrors.length){pending.set(id,{id,definition,handles,cleanup:stack,revision});error.cleanupErrors=cleanupErrors;error.message+=" Rollback incomplete: "+cleanupErrors.map(x=>x.stage+": "+x.message).join("; ");}else pending.delete(id);
      throw error;
    }
  }
  function retire(id,options){
    const key=String(id),opts=options||{},item=active.get(key);
    if(!item){const previous=typeof journal.get==="function"?journal.get(key):null;return previous&&previous.state==="retired"?{id:key,retired:true,reused:true}:{id:key,retired:false,missing:true};}
    const children=Array.from(active.values()).filter(x=>x.definition.parentId===key),policy=opts.policy||item.definition.lifecycle.removalPolicy;
    if(policy==="reject-if-children"&&children.length)throw new Error("Cannot retire feature while logical children remain active.");
    if(policy==="reparent"&&children.length){
      if(!opts.newParentId||typeof opts.reparentFeature!=="function")throw new Error("Reparent removal requires newParentId and reparentFeature.");
      const undo=[];
      try{
        for(const child of children){
          const externalRollback=opts.reparentFeature(child.id,opts.newParentId);
          if(typeof externalRollback!=="function")throw new Error("Each reparent operation must return a rollback function.");
          try{const identityRollback=identity.reparent(child.id,opts.newParentId);undo.push(()=>{identityRollback();externalRollback();});}
          catch(error){externalRollback();throw error;}
        }
      }catch(error){const rollbackErrors=[];for(let i=undo.length-1;i>=0;i--){try{undo[i]();}catch(e){rollbackErrors.push(e.message);}}if(rollbackErrors.length)error.message+=" Reparent rollback incomplete: "+rollbackErrors.join("; ");throw error;}
      const previous=children.map(child=>({child,definition:JSON.parse(JSON.stringify(child.definition)),fingerprint:child.fingerprint,revision:child.revision}));
      try{
        for(const child of children){
          child.definition.parentId=opts.newParentId;
          child.fingerprint=stableJson(child.definition);
          child.revision++;
          record(child.id,"active",child.revision,child.definition,child.handles,{reparentedFrom:key});
        }
      }catch(error){
        const rollbackErrors=[];
        for(let i=previous.length-1;i>=0;i--){
          const prior=previous[i],child=prior.child;
          child.definition=prior.definition;child.fingerprint=prior.fingerprint;child.revision=prior.revision;
          try{record(child.id,"active",prior.revision,prior.definition,child.handles,{reparentRollback:true});}catch(e){rollbackErrors.push("journal "+child.id+": "+e.message);}
        }
        for(let i=undo.length-1;i>=0;i--){try{undo[i]();}catch(e){rollbackErrors.push("reparent "+e.message);}}
        if(rollbackErrors.length)error.message+=" Reparent commit rollback incomplete: "+rollbackErrors.join("; ");
        throw error;
      }
    }else if(policy==="cascade"){for(const child of children)retire(child.id,{policy:"cascade"});}
    else if(policy!=="reject-if-children"&&policy!=="reparent"&&policy!=="cascade")throw new RangeError("Unsupported removal policy: "+String(policy));
    record(key,"retiring",item.revision+1,item.definition,item.handles);
    const errors=cleanupStack(item.cleanup);
    if(errors.length){record(key,"cleanup-required",item.revision+2,item.definition,item.handles,{cleanupErrors:errors});throw new Error("Feature teardown incomplete: "+errors.map(x=>x.stage+": "+x.message).join("; "));}
    identity.markRetired(key);active.delete(key);record(key,"retired",item.revision+2,item.definition,{});
    return {id:key,retired:true,reused:false};
  }
  return Object.freeze({
    build,
    rebuild(input){const id=String(input&&input.id||input&&input.definition&&input.definition.id),item=active.get(id);if(!item)throw new Error("Cannot rebuild a feature that is not active.");const errors=validateFeature(input.definition);if(errors.length)throw new Error("WorldFeature definition rejected: "+errors.map(x=>x.message).join(" | "));return rebuild(item,input.definition,stableJson(input.definition));},
    retryCleanup(id){const key=String(id),item=pending.get(key);if(!item)return{ id:key,cleaned:false,missing:true };const errors=cleanupStack(item.cleanup);if(errors.length){record(key,"cleanup-required",item.revision+1,item.definition,item.handles,{cleanupErrors:errors});return{id:key,cleaned:false,errors};}identity.markReserved(key);pending.delete(key);if(typeof journal.remove==="function")journal.remove(key);return{id:key,cleaned:true};},
    retire,
    get(id){const item=active.get(String(id));return item?{id:item.id,definition:JSON.parse(JSON.stringify(item.definition)),entity:item.entity,handles:{...item.handles}}:null;},
    list(){return Array.from(active.keys());},
    get stageOrder(){return STAGE_ORDER.slice();}
  });
}
module.exports={STAGE_ORDER,createWorldFeatureLifecycleAdapter};
