"use strict";

function requiredFunction(target, name, label) {
  if (!target || typeof target[name] !== "function") throw new TypeError(label + "." + name + " must be a function.");
  return target[name].bind(target);
}
function lifecycleError(message, cause, rollbackErrors) {
  const error = new Error(message + (rollbackErrors.length ? " Rollback also reported " + rollbackErrors.length + " error(s)." : ""));
  error.name = "WorldFeatureLifecycleError";
  error.cause = cause || null;
  error.rollbackErrors = rollbackErrors;
  return error;
}
function createWorldFeatureLifecycle(options) {
  const config = options || {};
  const identity = config.identity;
  const registerFeature = requiredFunction(identity, "registerFeature", "identity");
  const lookup = requiredFunction(identity, "lookup", "identity");
  const getReservation = requiredFunction(identity, "getReservation", "identity");
  const markRetired = requiredFunction(identity, "markRetired", "identity");
  const rollbackRegistration = requiredFunction(identity, "rollbackRegistration", "identity");
  const world = identity.world;
  const removeEntity = config.removeEntity
    ? config.removeEntity
    : requiredFunction(world, "remove", "identity.world");
  const resources = Array.isArray(config.resources) ? config.resources.slice() : [];
  const active = new Map();
  const inFlight = new Map();
  const journal = config.journal || null;
  if (journal && (typeof journal.write !== "function" || typeof journal.get !== "function" ||
      typeof journal.list !== "function" || typeof journal.remove !== "function")) {
    throw new TypeError("journal must provide write, get, list and remove functions.");
  }
  function writeJournal(id, state, definition, metadata, revision, resourceNames) {
    if (!journal) return null;
    return journal.write({
      id, state, revision: revision || 1,
      definition: definition || {},
      metadata: metadata || {},
      resourceNames: resourceNames || []
    });
  }

  resources.forEach((resource, index) => {
    if (!resource || typeof resource.name !== "string" || !resource.name.trim()) throw new TypeError("resources[" + index + "].name is required.");
    if (typeof resource.create !== "function" || typeof resource.dispose !== "function") throw new TypeError("resources[" + index + "] must provide create and dispose functions.");
  });

  async function disposeCreated(created, context) {
    const errors = [];
    for (let index = created.length - 1; index >= 0; index--) {
      const entry = created[index];
      if (entry.disposed) continue;
      try { await entry.resource.dispose(entry.handle, context); entry.disposed = true; }
      catch (error) { errors.push({ resource: entry.resource.name, error }); }
    }
    return errors;
  }

  async function constructInternal(input) {
    if (!input || !input.definition || !input.object) throw new TypeError("construct requires definition and object.");
    const id = String(input.definition.id || "");
    if (!id) throw new TypeError("definition.id is required.");
    if (active.has(id) || lookup(id)) throw new Error("World feature is already active: " + id);
    const context = { id, definition: input.definition, object: input.object, authoredKey: input.authoredKey, template: input.template || "default", metadata: input.metadata || {} };
    let registered = false;
    const created = [];
    let stage = "identity-registration";
    try {
      writeJournal(id, "constructing", input.definition, context.metadata, 1, resources.map(resource => resource.name));
      const registration = await registerFeature({ definition: input.definition, object: input.object, authoredKey: input.authoredKey, template: context.template });
      registered = true;
      context.entity = registration.entity;
      context.reservation = registration.reservation;
      writeJournal(id, "registered", input.definition, context.metadata, 1, resources.map(resource => resource.name));
      for (const resource of resources) {
        stage = "resource:" + resource.name;
        const handle = await resource.create(context);
        created.push({ resource, handle, disposed: false });
      }
      writeJournal(id, "active", input.definition, context.metadata, 1, created.map(item => item.resource.name));
      const record = { id, definition: input.definition, object: input.object, entity: context.entity, resources: created.slice(), context, revision: 1, replacementCleanup: null, state: "active" };
      active.set(id, record);
      return { id, entity: context.entity, state: "active", resourceNames: created.map(item => item.resource.name) };
    } catch (cause) {
      const rollbackErrors = await disposeCreated(created, context);
      if (rollbackErrors.length) {
        try { writeJournal(id, "cleanup-required", input.definition, { ...context.metadata, cleanupMode: "construction" }, 1, created.map(item => item.resource.name)); }
        catch (error) { rollbackErrors.push({ resource: "lifecycle-journal", error }); }
        active.set(id, { id, definition: input.definition, object: input.object, entity: lookup(id), resources: created.slice(), state: "cleanup-required", context });
        throw lifecycleError("World feature construction failed at " + stage + "; resource cleanup remains pending for " + id + ".", cause, rollbackErrors);
      }
      try {
        if (registered || lookup(id)) {
          if (lookup(id)) await removeEntity(id);
          if (lookup(id)) throw new Error("One World entity remains after removal attempt: " + id);
        }
      } catch (error) { rollbackErrors.push({ resource: "one-world-entity", error }); }
      try {
        if (!lookup(id) && getReservation(id)) await rollbackRegistration(id);
      } catch (error) { rollbackErrors.push({ resource: "identity-reservation", error }); }
      if (rollbackErrors.length && (lookup(id) || getReservation(id))) {
        try { writeJournal(id, "cleanup-required", input.definition, { ...context.metadata, cleanupMode: "construction" }, 1, created.map(item => item.resource.name)); }
        catch (error) { rollbackErrors.push({ resource: "lifecycle-journal", error }); }
        active.set(id, { id, definition: input.definition, object: input.object, entity: lookup(id), resources: created.slice(), state: "cleanup-required", context });
      } else if (journal) {
        try { journal.remove(id); }
        catch (error) {
          rollbackErrors.push({ resource: "lifecycle-journal", error });
          active.set(id, { id, definition: input.definition, object: input.object, entity: null, resources: [], state: "cleanup-required", context, journalCleanup: true });
        }
      }
      throw lifecycleError("World feature construction failed at " + stage + ": " + (cause && cause.message || String(cause)), cause, rollbackErrors);
    }
  }

  function construct(input) {
    const id = String(input && input.definition && input.definition.id || "");
    if (!id) return Promise.reject(new TypeError("definition.id is required."));
    if (inFlight.has(id)) return Promise.reject(new Error("World feature construction is already in progress: " + id));
    const operation = constructInternal(input);
    inFlight.set(id, operation);
    return operation.finally(() => {
      if (inFlight.get(id) === operation) inFlight.delete(id);
    });
  }

  function descendantsOf(id) {
    const records = typeof identity.list === "function" ? identity.list() : [];
    const children = records.filter(record => record.parentId === id && record.status !== "retired");
    return children;
  }
  function retirementOrder(id, policy) {
    const order = [];
    const visiting = new Set();
    const visited = new Set();
    function visit(current) {
      if (visiting.has(current)) throw new Error("Identity parent cycle detected during retirement.");
      if (visited.has(current)) return;
      visiting.add(current);
      const children = descendantsOf(current);
      if (children.length && policy === "reject-if-children") throw new Error("Cannot retire feature with active children: " + current);
      if (children.length && policy === "reparent") {
        if (typeof config.reparentChild !== "function") throw new Error("reparent removal requires a reparentChild callback.");
        return;
      }
      for (const child of children) visit(child.id);
      visiting.delete(current);
      visited.add(current);
      order.push(current);
    }
    visit(id);
    return order;
  }

  async function retireOne(id) {
    const currentRecord = active.get(id);
    if (currentRecord && currentRecord.replacementCleanup) throw new Error("Cannot retire feature while replacement cleanup is pending: " + id);
    const reservation = getReservation(id);
    if (!reservation) throw new Error("Cannot retire an unknown feature: " + id);
    if (reservation.status === "retired") return { id, state: "retired", reused: true };
    const record = active.get(id);
    const context = { id, definition: record && record.definition, object: record && record.object, entity: lookup(id), reservation };
    const created = record ? record.resources : [];
    writeJournal(id, "retiring", record && record.definition || reservation.definition || {}, record && record.context.metadata || {}, record && record.revision || 1, created.map(item => item.resource.name));
    const disposalErrors = await disposeCreated(created, context);
    if (disposalErrors.length) {
      try { writeJournal(id, "cleanup-required", record && record.definition || reservation.definition || {}, { ...(record && record.context.metadata || {}), cleanupMode: "retirement" }, record && record.revision || 1, created.map(item => item.resource.name)); }
      catch (journalError) { disposalErrors.push({ resource: "lifecycle-journal", error: journalError }); }
      throw lifecycleError("Resource teardown failed for " + id + "; One World entity was retained for safe retry.", null, disposalErrors);
    }
    if (lookup(id)) {
      await removeEntity(id);
      if (lookup(id)) throw new Error("One World entity remains after retirement removal: " + id);
    }
    const retired = await markRetired(id);
    active.delete(id);
    writeJournal(id, "retired", record && record.definition || reservation.definition || {}, record && record.context.metadata || {}, record && record.revision || 1, []);
    return { id, state: "retired", reservation: retired };
  }

  async function retryCleanupInternal(id) {
    const key = String(id);
    const record = active.get(key);
    if (record && record.journalCleanup) {
      if (journal) journal.remove(key);
      active.delete(key);
      return { id: key, state: "reserved" };
    }
    if (record && record.replacementCleanup) {
      const pending = record.replacementCleanup;
      if (pending.mode === "journal-finalize") {
        try { writeJournal(key, "active", record.definition, record.context.metadata, record.revision, record.resources.map(item => item.resource.name)); }
        catch (error) { throw lifecycleError("Lifecycle journal finalization is still pending for " + key + ".", error, [{ resource: "lifecycle-journal", error }]); }
        record.replacementCleanup = null;
        record.state = "active";
        return { id: key, state: "active", revision: record.revision };
      }
      if (pending.mode === "swap-rollback-incomplete") {
        const activationErrors = [];
        for (const item of record.resources) {
          if (!item.handle || typeof item.handle.activate !== "function") {
            activationErrors.push({ resource: item.resource.name, error: new Error("Previous resource cannot be reactivated.") });
            continue;
          }
          try { await item.handle.activate(); }
          catch (error) { activationErrors.push({ resource: item.resource.name, error }); }
        }
        if (activationErrors.length) {
          throw lifecycleError("Previous active resources could not yet be fully restored for " + key + ".", null, activationErrors);
        }
        record.state = "active";
        pending.mode = "staged";
      }
      const errors = await disposeCreated(pending.resources, pending.context);
      if (errors.length) {
        try { writeJournal(key, "cleanup-required", record.definition, { ...record.context.metadata, cleanupMode: "staged-replacement" }, record.revision, record.resources.map(item => item.resource.name)); }
        catch (journalError) { errors.push({ resource: "lifecycle-journal", error: journalError }); }
        throw lifecycleError("Replacement resource cleanup is still pending for " + key + ".", null, errors);
      }
      record.replacementCleanup = null;
      record.state = "active";
      writeJournal(key, "active", record.definition, record.context.metadata, record.revision, record.resources.map(item => item.resource.name));
      return { id: key, state: "active", revision: record.revision };
    }
    if (!record || record.state !== "cleanup-required") throw new Error("No pending construction cleanup exists for " + key);
    const cleanupErrors = await disposeCreated(record.resources, record.context);
    if (cleanupErrors.length) throw lifecycleError("Construction cleanup is still pending for " + key + ".", null, cleanupErrors);
    if (lookup(key)) {
      await removeEntity(key);
      if (lookup(key)) throw lifecycleError("One World entity remains after cleanup removal attempt: " + key, null, [{ resource: "one-world-entity", error: new Error("entity remains") }]);
    }
    const reservation = getReservation(key);
    if (reservation && reservation.status === "registered") await rollbackRegistration(key);
    if (reservation && reservation.status === "retired") throw new Error("Cannot roll back a retired identity during cleanup: " + key);
    if (journal) journal.remove(key);
    active.delete(key);
    return { id: key, state: "reserved" };
  }



  function retryCleanup(id) {
    const key = String(id);
    if (!key) return Promise.reject(new TypeError("id is required."));
    if (inFlight.has(key)) return Promise.reject(new Error("Another lifecycle operation is already in progress: " + key));
    const operation = retryCleanupInternal(key);
    inFlight.set(key, operation);
    return operation.finally(() => {
      if (inFlight.get(key) === operation) inFlight.delete(key);
    });
  }

  async function replaceInternal(id, input) {
    const key = String(id);
    const record = active.get(key);
    if (!record || record.state !== "active") throw new Error("Only an active feature can be replaced: " + key);
    if (record.replacementCleanup) throw new Error("A previous replacement cleanup must finish before another replacement: " + key);
    if (typeof config.swapResources !== "function") throw new TypeError("replace requires an atomic swapResources callback.");
    const context = {
      ...record.context,
      metadata: { ...(record.context.metadata || {}), ...((input && input.metadata) || {}) },
      revision: (record.revision || 1) + 1,
      replacement: true
    };
    const staged = [];
    let stage = "replacement-staging";
    writeJournal(key, "replacing", record.definition, context.metadata, context.revision, resources.map(resource => resource.name));
    try {
      for (const resource of resources) {
        stage = "replacement-resource:" + resource.name;
        const handle = await resource.create(context);
        staged.push({ resource, handle, disposed: false });
      }
    } catch (cause) {
      const errors = await disposeCreated(staged, context);
      if (errors.length) {
        record.replacementCleanup = { resources: staged, context, mode: "staged" };
        try { writeJournal(key, "cleanup-required", record.definition, { ...record.context.metadata, cleanupMode: "staged-replacement" }, record.revision, record.resources.map(item => item.resource.name)); }
        catch (journalError) { errors.push({ resource: "lifecycle-journal", error: journalError }); }
      } else {
        try { writeJournal(key, "active", record.definition, record.context.metadata, record.revision, record.resources.map(item => item.resource.name)); }
        catch (journalError) {
          record.state = "cleanup-required";
          record.replacementCleanup = { resources: [], context: record.context, mode: "journal-finalize" };
          errors.push({ resource: "lifecycle-journal", error: journalError });
        }
      }
      throw lifecycleError("World feature replacement staging failed at " + stage + "; the previous active feature was preserved.", cause, errors);
    }
    const previous = { context: record.context, resources: record.resources };
    const replacement = { context, resources: staged };
    try {
      await config.swapResources({ id: key, previous, replacement, entity: record.entity });
    } catch (cause) {
      const rollbackErrors = cause && Array.isArray(cause.rollbackErrors)
        ? cause.rollbackErrors.map(error => ({ resource: "resource-swap-rollback", error }))
        : [];
      const errors = await disposeCreated(staged, context);
      if (rollbackErrors.length) {
        record.state = "cleanup-required";
        record.replacementCleanup = { resources: staged, context, mode: "swap-rollback-incomplete" };
        errors.push(...rollbackErrors);
        try { writeJournal(key, "cleanup-required", record.definition, { ...record.context.metadata, cleanupMode: "swap-rollback-incomplete" }, record.revision, record.resources.map(item => item.resource.name)); }
        catch (journalError) { errors.push({ resource: "lifecycle-journal", error: journalError }); }
      } else if (errors.length) {
        record.replacementCleanup = { resources: staged, context, mode: "staged" };
        try { writeJournal(key, "cleanup-required", record.definition, { ...record.context.metadata, cleanupMode: "staged-replacement" }, record.revision, record.resources.map(item => item.resource.name)); }
        catch (journalError) { errors.push({ resource: "lifecycle-journal", error: journalError }); }
      } else {
        try { writeJournal(key, "active", record.definition, record.context.metadata, record.revision, record.resources.map(item => item.resource.name)); }
        catch (journalError) {
          record.state = "cleanup-required";
          record.replacementCleanup = { resources: [], context: record.context, mode: "journal-finalize" };
          errors.push({ resource: "lifecycle-journal", error: journalError });
        }
      }
      throw lifecycleError("World feature replacement swap failed; the previous active feature remains authoritative or requires retryable restoration.", cause, errors);
    }
    record.resources = staged;
    record.context = context;
    record.revision = context.revision;
    try {
      writeJournal(key, "active", record.definition, context.metadata, record.revision, staged.map(item => item.resource.name));
    } catch (journalError) {
      const rollbackErrors = [];
      try { await config.swapResources({ id: key, previous: replacement, replacement: previous, entity: record.entity, rollback: true }); }
      catch (error) { rollbackErrors.push({ resource: "resource-swap-rollback", error }); }
      if (rollbackErrors.length) {
        record.resources = previous.resources;
        record.context = previous.context;
        record.revision = Math.max(1, context.revision - 1);
        record.state = "cleanup-required";
        record.replacementCleanup = { resources: staged, context, mode: "swap-rollback-incomplete" };
        throw lifecycleError("Replacement swap committed but durable journal update failed; previous resources require retryable restoration.", journalError, rollbackErrors);
      }
      record.resources = previous.resources;
      record.context = previous.context;
      record.revision = Math.max(1, context.revision - 1);
      const disposeErrors = await disposeCreated(staged, context);
      if (disposeErrors.length) {
        record.replacementCleanup = { resources: staged, context, mode: "staged" };
        try { writeJournal(key, "cleanup-required", record.definition, { ...record.context.metadata, cleanupMode: "staged-replacement" }, record.revision, record.resources.map(item => item.resource.name)); }
        catch (error) { disposeErrors.push({ resource: "lifecycle-journal", error }); }
      } else {
        record.state = "cleanup-required";
        record.replacementCleanup = { resources: [], context: record.context, mode: "journal-finalize" };
      }
      throw lifecycleError("Replacement was rolled back because its durable journal update failed.", journalError, disposeErrors);
    }
    const cleanupErrors = await disposeCreated(previous.resources, previous.context);
    if (cleanupErrors.length) {
      record.replacementCleanup = { resources: previous.resources, context: previous.context, mode: "previous" };
      try { writeJournal(key, "cleanup-required", record.definition, { ...context.metadata, cleanupMode: "superseded-resources" }, record.revision, staged.map(item => item.resource.name)); }
      catch (journalError) { cleanupErrors.push({ resource: "lifecycle-journal", error: journalError }); }
      throw lifecycleError("Replacement committed for " + key + "; cleanup of superseded resources remains pending.", null, cleanupErrors);
    }
    return { id: key, state: "active", revision: record.revision, resourceNames: staged.map(item => item.resource.name) };
  }

  function replace(id, input) {
    const key = String(id);
    if (!key) return Promise.reject(new TypeError("id is required."));
    if (inFlight.has(key)) return Promise.reject(new Error("Another lifecycle operation is already in progress: " + key));
    const operation = replaceInternal(key, input || {});
    inFlight.set(key, operation);
    return operation.finally(() => {
      if (inFlight.get(key) === operation) inFlight.delete(key);
    });
  }

  function retire(id, options) {
    const key = String(id);
    if (!key) return Promise.reject(new TypeError("id is required."));
    let order;
    try { order = retirementOrder(key, options && options.removalPolicy || "reject-if-children"); }
    catch (error) { return Promise.reject(error); }
    if (order.some(current => inFlight.has(current))) return Promise.reject(new Error("Another lifecycle operation is already in progress for this retirement tree."));
    const operation = retireInternal(key, options);
    for (const current of order) inFlight.set(current, operation);
    return operation.finally(() => {
      for (const current of order) if (inFlight.get(current) === operation) inFlight.delete(current);
    });
  }

  async function retireInternal(id, options) {
    const policy = options && options.removalPolicy || "reject-if-children";
    if (!["cascade", "reject-if-children", "reparent"].includes(policy)) throw new RangeError("Unsupported removalPolicy: " + policy);
    const order = retirementOrder(String(id), policy);
    if (policy === "reparent") throw new Error("reparent removal is not yet supported by the immutable identity contract.");
    const results = [];
    for (const current of order) results.push(await retireOne(current));
    return { id: String(id), state: "retired", removalPolicy: policy, retired: results };
  }

  async function restoreInternal(input) {
    if (!journal) throw new Error("restore requires a durable lifecycle journal.");
    if (!input || !input.id || !input.object) throw new TypeError("restore requires id and a reconstructed object.");
    const id = String(input.id), entry = journal.get(id);
    if (!entry || entry.state !== "active") throw new Error("Only active journal entries can be restored: " + id);
    if (active.has(id)) throw new Error("World feature is already restored: " + id);
    const entity = lookup(id);
    if (!entity) {
      writeJournal(id, "orphaned", entry.definition, entry.metadata, entry.revision, entry.resourceNames);
      throw new Error("Cannot restore feature without its registered One World entity: " + id);
    }
    const definition = input.definition || entry.definition;
    const context = { id, definition, object: input.object, entity, metadata: { ...(entry.metadata || {}), ...(input.metadata || {}) }, revision: entry.revision, restored: true };
    const created = [];
    try {
      for (const resource of resources) {
        const handle = typeof resource.restore === "function"
          ? await resource.restore(context)
          : await resource.create(context);
        created.push({ resource, handle, disposed: false });
      }
      active.set(id, { id, definition, object: input.object, entity, resources: created, context, revision: entry.revision, replacementCleanup: null, state: "active" });
      return { id, state: "active", revision: entry.revision, restored: true, resourceNames: created.map(item => item.resource.name) };
    } catch (cause) {
      const errors = await disposeCreated(created, context);
      if (errors.length) {
        active.set(id, { id, definition, object: input.object, entity, resources: created, context, revision: entry.revision, replacementCleanup: null, state: "cleanup-required" });
        try { writeJournal(id, "cleanup-required", definition, { ...context.metadata, cleanupMode: "restore" }, entry.revision, entry.resourceNames); }
        catch (journalError) { errors.push({ resource: "lifecycle-journal", error: journalError }); }
      } else {
        try { writeJournal(id, "active", definition, context.metadata, entry.revision, entry.resourceNames); }
        catch (journalError) { errors.push({ resource: "lifecycle-journal", error: journalError }); }
      }
      throw lifecycleError("World feature restore failed for " + id + ".", cause, errors);
    }
  }

  function restore(input) {
    const id = String(input && input.id || "");
    if (!id) return Promise.reject(new TypeError("restore requires id."));
    if (inFlight.has(id)) return Promise.reject(new Error("Another lifecycle operation is already in progress: " + id));
    const operation = restoreInternal(input);
    inFlight.set(id, operation);
    return operation.finally(() => {
      if (inFlight.get(id) === operation) inFlight.delete(id);
    });
  }

  return Object.freeze({
    schema: "kepler-world-feature-lifecycle/1",
    construct,
    retire,
    retryCleanup,
    replace,
    restore,
    async reconcile(options) {
      if (!journal) throw new Error("reconcile requires a durable lifecycle journal.");
      const config = options || {};
      if (typeof config.resolveObject !== "function") throw new TypeError("reconcile requires resolveObject(entry, entity).");
      const results = [];
      for (const entry of journal.list()) {
        const reservation = getReservation(entry.id);
        if (reservation && reservation.status === "retired") {
          if (entry.state !== "retired") writeJournal(entry.id, "retired", entry.definition, entry.metadata, entry.revision, []);
          results.push({ id: entry.id, state: "retired", skipped: true, tombstoneReconciled: true });
          continue;
        }
        if (entry.state === "retired") { results.push({ id: entry.id, state: "retired", skipped: true }); continue; }
        if (entry.state !== "active") { results.push({ id: entry.id, state: entry.state, unresolved: true }); continue; }
        const entity = lookup(entry.id);
        if (!entity) {
          writeJournal(entry.id, "orphaned", entry.definition, entry.metadata, entry.revision, entry.resourceNames);
          results.push({ id: entry.id, state: "orphaned", unresolved: true });
          continue;
        }
        const object = await config.resolveObject(entry, entity);
        const restored = await restore({ id: entry.id, object, definition: entry.definition, metadata: entry.metadata });
        results.push(restored);
      }
      return { pass: results.every(item => item.state === "active" || item.state === "retired"), results };
    },
    get(id) {
      const record = active.get(String(id));
      return record ? { id: record.id, state: record.state, revision: record.revision || 1, cleanupPending: !!record.replacementCleanup, resourceNames: record.resources.map(item => item.resource.name) } : null;
    },
    list() { return Array.from(active.keys()); }
  });
}
module.exports = { createWorldFeatureLifecycle };
