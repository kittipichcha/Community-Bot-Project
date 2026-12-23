import {
  CONTRACT_VERSION, loadSourceRegistry, loadComponents, isPlainObject,
  resolveJsonPointer, derefSchema, scanSchemaForSecretFields,
} from './schema-validator.mjs';

function collectRefsInObject(node, pathPrefix, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (typeof node.$ref === 'string') {
    out.push({ ref: node.$ref, at: pathPrefix });
  }
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i++) {
      collectRefsInObject(node[i], `${pathPrefix}[${i}]`, out);
    }
  } else {
    for (const [k, v] of Object.entries(node)) {
      collectRefsInObject(v, pathPrefix ? `${pathPrefix}.${k}` : k, out);
    }
  }
  return out;
}

function validateOpenApiContract(openapiDoc, registry = loadSourceRegistry(), components = loadComponents()) {
  const errors = [];
  if (!isPlainObject(openapiDoc) || openapiDoc.openapi !== '3.1.0') {
    errors.push({ field: 'openapi', code: 'OPENAPI_VERSION', message: 'openapi must be 3.1.0' });
    return { ok: false, errors };
  }

  const methods = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace'];
  const ops = [];
  for (const [routePath, pathItem] of Object.entries(openapiDoc.paths || {})) {
    if (!isPlainObject(pathItem)) continue;
    for (const method of methods) {
      if (pathItem[method]) {
        ops.push({
          apiId: pathItem[method]['x-api-id'],
          method: method.toUpperCase(),
          path: routePath,
          operationId: pathItem[method].operationId,
          operation: pathItem[method],
        });
      }
    }
  }

  const forbiddenRegexes = (registry.forbiddenLegacyPatterns || []).map((p) => new RegExp(p));
  const excludedIds = new Set((registry.excludedRoutes || []).map((r) => r.apiId));
  const expectedTuples = new Set(
    registry.p0Operations.map((r) => `${r.apiId} ${r.method} ${r.path} ${r.operationId}`),
  );
  const expectedOperations = new Map(registry.p0Operations.map((r) => [r.operationId, r]));
  const actualTuples = new Set();
  const seenOpIds = new Set();
  const seenApiIds = new Set();

  for (const op of ops) {
    if (seenOpIds.has(op.operationId)) {
      errors.push({ field: op.operationId, code: 'DUPLICATE_OPERATION_ID', message: `Duplicate operationId ${op.operationId}` });
    }
    seenOpIds.add(op.operationId);
    seenApiIds.add(op.apiId);

    if (excludedIds.has(op.apiId)) {
      errors.push({ field: op.apiId, code: 'EXCLUDED_ROUTE_PRESENT', message: `Excluded route ${op.apiId} registered in openapi.p0.json` });
    }
    for (const re of forbiddenRegexes) {
      if (re.test(op.path)) {
        errors.push({ field: op.path, code: 'FORBIDDEN_LEGACY_PATH', message: `Legacy path ${op.path} is forbidden` });
      }
    }

    const tuple = `${op.apiId} ${op.method} ${op.path} ${op.operationId}`;
    actualTuples.add(tuple);
    if (!expectedTuples.has(tuple)) {
      errors.push({ field: tuple, code: 'UNEXPECTED_OPERATION', message: `Unexpected operation ${tuple}` });
    }

    const placeholders = new Set([...op.path.matchAll(/\{([^{}]+)\}/g)].map((match) => match[1]));
    const declaredPathParams = new Set();
    const pathItem = openapiDoc.paths[op.path];
    const pathParams = Array.isArray(pathItem.parameters) ? pathItem.parameters : [];
    const operationParams = Array.isArray(op.operation.parameters) ? op.operation.parameters : [];
    for (const rawParam of [...pathParams, ...operationParams]) {
      let param;
      try {
        param = derefSchema(rawParam, openapiDoc);
      } catch {
        errors.push({ field: `${op.operationId}.parameters`, code: 'INVALID_PATH_PARAMETER', message: 'Unresolvable path parameter reference' });
        continue;
      }
      if (param?.in !== 'path') continue;
      declaredPathParams.add(param.name);
      if (!placeholders.has(param.name) || param.required !== true) {
        errors.push({ field: `${op.operationId}.parameters`, code: 'INVALID_PATH_PARAMETER', message: `Invalid path parameter ${String(param.name)}` });
      }
    }
    for (const name of placeholders) {
      if (!declaredPathParams.has(name)) {
        errors.push({ field: `${op.operationId}.parameters`, code: 'MISSING_PATH_PARAMETER', message: `Missing required path parameter ${name}` });
      }
    }

    const expectedOp = expectedOperations.get(op.operationId);
    if (expectedOp && expectedTuples.has(tuple)) {
      const actualRequestRef = op.operation.requestBody?.content?.['application/json']?.schema?.$ref;
      const expectedRequestRef = expectedOp.requestSchema ? `#/components/schemas/${expectedOp.requestSchema}` : undefined;
      if (actualRequestRef !== expectedRequestRef) {
        errors.push({ field: `${op.operationId}.requestBody`, code: 'REQUEST_SCHEMA_MISMATCH', message: `Request schema does not match registry for ${op.operationId}` });
      }
      for (const [status, expectedResponse] of Object.entries(expectedOp.responses || {})) {
        const actualResponse = op.operation.responses?.[status];
        const actualSchemaRef = actualResponse ? derefSchema(actualResponse, openapiDoc)?.content?.['application/json']?.schema?.$ref : undefined;
        if (!actualResponse || (expectedResponse.ref && actualResponse.$ref !== expectedResponse.ref) ||
            (expectedResponse.schemaRef && actualSchemaRef !== expectedResponse.schemaRef)) {
          errors.push({ field: `${op.operationId}.${status}`, code: 'RESPONSE_SCHEMA_MISMATCH', message: `Response ${status} does not match registry for ${op.operationId}` });
        }
      }
    }

    const responses = op.operation.responses || {};
    if (responses['204']) {
      const r204 = derefSchema(responses['204'], openapiDoc);
      if (r204.__brokenRef || r204.content !== undefined) {
        errors.push({ field: `${op.operationId}.204`, code: 'INVALID_204', message: `${op.operationId} 204 must not define content` });
      }
    }
    if (responses['303']) {
      const r303 = derefSchema(responses['303'], openapiDoc);
      const loc = r303.headers?.Location ? derefSchema(r303.headers.Location, openapiDoc) : null;
      if (r303.__brokenRef || !loc || loc.__brokenRef || r303.content?.['application/json'] !== undefined) {
        errors.push({ field: `${op.operationId}.303`, code: 'INVALID_303', message: `${op.operationId} 303 must declare Location header and no JSON body` });
      }
    }

    for (const [status, respDef] of Object.entries(responses)) {
      const resolvedResp = derefSchema(respDef, openapiDoc);
      const jsonSchema = resolvedResp?.content?.['application/json']?.schema;
      if (jsonSchema) {
        scanSchemaForSecretFields(jsonSchema, openapiDoc, `${op.operationId}.${status}`, errors);
      }
    }
  }

  for (const tuple of expectedTuples) {
    if (!actualTuples.has(tuple)) {
      errors.push({ field: tuple, code: 'MISSING_OPERATION', message: `Missing required P0 operation ${tuple}` });
    }
  }

  if (seenApiIds.size !== 42) {
    errors.push({ field: 'paths', code: 'API_ID_COUNT', message: `Expected 42 unique x-api-id values, got ${seenApiIds.size}` });
  }
  if (ops.length !== 46) {
    errors.push({ field: 'paths', code: 'OPERATION_COUNT', message: `Expected 46 P0 operations, got ${ops.length}` });
  }

  for (const { ref, at } of collectRefsInObject(openapiDoc, 'openapi')) {
    if (!ref.startsWith('#/') || resolveJsonPointer(openapiDoc, ref) === undefined) {
      errors.push({ field: at, code: 'BROKEN_REF', message: `Unresolvable $ref ${ref}` });
    }
  }

  if (isPlainObject(components)) {
    for (const { ref, at } of collectRefsInObject(components, 'components')) {
      if (!ref.startsWith('#/') || resolveJsonPointer({ components }, ref) === undefined) {
        errors.push({ field: at, code: 'BROKEN_REF', message: `Unresolvable component $ref ${ref}` });
      }
    }
      if (isPlainObject(components.schemas)) {
      for (const [name, schema] of Object.entries(components.schemas)) {
        if (/(?:Response|Receipt|Summary|Item|Detail|Page|Overview|Catalog)$/.test(name)) {
          scanSchemaForSecretFields(schema, { components }, name, errors);
        }
      }
    }
  }

  return { ok: errors.length === 0, errors };
}

function extractPropertyFingerprint(propSchema, rootDoc) {
  const resolved = derefSchema(propSchema, rootDoc);
  if (!resolved || resolved.__brokenRef) return { types: [], nullable: false };

  if (Array.isArray(resolved.oneOf)) {
    const types = new Set();
    let nullable = false;
    for (const branch of resolved.oneOf) {
      const fp = extractPropertyFingerprint(branch, rootDoc);
      for (const t of fp.types) types.add(t);
      if (fp.nullable) nullable = true;
    }
    return { types: [...types].sort(), nullable };
  }

  const rawTypes = Array.isArray(resolved.type)
    ? resolved.type
    : resolved.type
      ? [resolved.type]
      : [];
  const nullable = rawTypes.includes('null');
  const types = rawTypes.filter((t) => t !== 'null').sort();
  return { types, nullable };
}

function extractSchemaFingerprint(schema, rootDoc, seen = new Set()) {
  const resolved = derefSchema(schema, rootDoc, new Set(seen));
  if (!resolved || resolved.__brokenRef) return { kind: 'other' };

  if (Array.isArray(resolved.enum)) {
    return { kind: 'enum', enum: [...resolved.enum] };
  }

  const properties = {};
  const required = new Set();

  const collectFrom = (node) => {
    const r = derefSchema(node, rootDoc, new Set(seen));
    if (!r || r.__brokenRef) return;
    if (Array.isArray(r.required)) {
      for (const req of r.required) required.add(req);
    }
    if (isPlainObject(r.properties)) {
      for (const [k, propSchema] of Object.entries(r.properties)) {
        properties[k] = extractPropertyFingerprint(propSchema, rootDoc);
      }
    }
    if (Array.isArray(r.allOf)) {
      for (const branch of r.allOf) collectFrom(branch);
    }
  };

  if (resolved.type === 'object' || isPlainObject(resolved.properties) || Array.isArray(resolved.allOf)) {
    collectFrom(resolved);
    return {
      kind: 'object',
      required: [...required].sort(),
      properties,
    };
  }

  return {
    kind: 'primitive',
    ...extractPropertyFingerprint(resolved, rootDoc),
  };
}

function wireShape(schema) {
  if (!isPlainObject(schema)) return schema;
  if (typeof schema.$ref === 'string') return { ref: schema.$ref };
  const shape = {};
  if (schema.type !== undefined) shape.types = (Array.isArray(schema.type) ? schema.type : [schema.type]).slice().sort();
  if (Object.hasOwn(schema, 'const')) shape.const = schema.const;
  if (Array.isArray(schema.enum)) shape.enum = schema.enum;
  if (Array.isArray(schema.required)) shape.required = schema.required.slice().sort();
  if (isPlainObject(schema.properties)) {
    shape.properties = Object.fromEntries(Object.entries(schema.properties).map(([key, value]) => [key, wireShape(value)]));
  }
  if (schema.additionalProperties !== undefined) shape.additionalProperties = wireShape(schema.additionalProperties);
  for (const key of ['items', 'if', 'then', 'else', 'not']) {
    if (schema[key] !== undefined) shape[key] = wireShape(schema[key]);
  }
  for (const key of ['oneOf', 'anyOf', 'allOf', 'prefixItems']) {
    if (Array.isArray(schema[key])) shape[key] = schema[key].map(wireShape);
  }
  if (isPlainObject(schema.$defs)) {
    shape.$defs = Object.fromEntries(Object.entries(schema.$defs).map(([key, value]) => [key, wireShape(value)]));
  }
  return shape;
}

function compareWireShapes(base, current, field, request, errors) {
  if (!isPlainObject(base) || !isPlainObject(current)) {
    if (JSON.stringify(base) !== JSON.stringify(current)) {
      errors.push({ field, code: 'WIRE_COMPAT_SHAPE_CHANGED', message: `Changed wire shape at ${field}` });
    }
    return;
  }
  if (base.ref !== undefined && base.ref !== current.ref) {
    errors.push({ field, code: 'WIRE_COMPAT_REF_CHANGED', message: `Changed schema reference at ${field}` });
  }
  if ((base.types && (!current.types || base.types.some((type) => !current.types.includes(type)))) ||
      (!base.types && current.types)) {
    errors.push({ field, code: 'WIRE_COMPAT_TYPE_NARROWED', message: `Narrowed type at ${field}` });
  }
  if ((Object.hasOwn(base, 'const') || Object.hasOwn(current, 'const')) && JSON.stringify(base.const) !== JSON.stringify(current.const)) {
    errors.push({ field, code: 'WIRE_COMPAT_CONST_CHANGED', message: `Changed const at ${field}` });
  }
  if ((base.enum && (!current.enum || base.enum.some((value) => !current.enum.some((item) => JSON.stringify(item) === JSON.stringify(value))))) ||
      (!base.enum && current.enum)) {
    errors.push({ field, code: 'WIRE_COMPAT_ENUM_NARROWED', message: `Narrowed enum at ${field}` });
  }
  if (base.required || current.required) {
    const oldRequired = new Set(base.required || []);
    const newRequired = new Set(current.required || []);
    const invalid = request
      ? [...newRequired].some((name) => !oldRequired.has(name))
      : [...oldRequired].some((name) => !newRequired.has(name));
    if (invalid) errors.push({ field, code: 'WIRE_COMPAT_REQUIRED_CHANGED', message: `Changed required fields at ${field}` });
  }
  for (const [name, oldProp] of Object.entries(base.properties || {})) {
    if (!Object.hasOwn(current.properties || {}, name)) {
      errors.push({ field: `${field}.${name}`, code: 'WIRE_COMPAT_REMOVED_PROP', message: `Removed property ${name} at ${field}` });
    } else {
      compareWireShapes(oldProp, current.properties[name], `${field}.${name}`, request, errors);
    }
  }
  for (const key of ['additionalProperties', 'items', 'if', 'then', 'else', 'not']) {
    if (Object.hasOwn(base, key) || Object.hasOwn(current, key)) {
      compareWireShapes(base[key], current[key], `${field}.${key}`, request, errors);
    }
  }
  for (const key of ['oneOf', 'anyOf', 'allOf', 'prefixItems']) {
    if (!Object.hasOwn(base, key) && !Object.hasOwn(current, key)) continue;
    if (!Object.hasOwn(base, key)) {
      errors.push({ field: `${field}.${key}`, code: 'WIRE_COMPAT_BRANCH_CHANGED', message: `Added ${key} branch at ${field}` });
      continue;
    }
    const oldBranches = base[key];
    const newBranches = current[key];
    if (!Array.isArray(newBranches) || oldBranches.some((branch) => !newBranches.some((item) => JSON.stringify(item) === JSON.stringify(branch)))) {
      errors.push({ field: `${field}.${key}`, code: 'WIRE_COMPAT_BRANCH_CHANGED', message: `Removed or changed ${key} branch at ${field}` });
    }
  }
  for (const [name, definition] of Object.entries(base.$defs || {})) {
    compareWireShapes(definition, current.$defs?.[name], `${field}.$defs.${name}`, request, errors);
  }
}

function buildBaselineSnapshot(openapiDoc, components = loadComponents()) {
  const methods = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace'];
  const operations = {};
  const requestSchemas = new Set();
  const responseSchemas = new Set();

  for (const [routePath, pathItem] of Object.entries(openapiDoc.paths || {})) {
    if (!isPlainObject(pathItem)) continue;
    for (const method of methods) {
      const op = pathItem[method];
      if (!op) continue;
      operations[op.operationId] = {
        apiId: op['x-api-id'],
        method: method.toUpperCase(),
        path: routePath,
        statuses: Object.keys(op.responses || {}).sort(),
        requestSchemaRef: op.requestBody?.content?.['application/json']?.schema?.$ref ?? null,
        responseSchemaRefs: Object.fromEntries(Object.entries(op.responses || {}).map(([status, response]) => [
          status,
          derefSchema(response, openapiDoc)?.content?.['application/json']?.schema?.$ref ?? null,
        ])),
      };
      const reqRef = op.requestBody?.content?.['application/json']?.schema?.$ref;
      if (reqRef && reqRef.startsWith('#/components/schemas/')) {
        requestSchemas.add(reqRef.split('/').pop());
      }
      for (const resp of Object.values(op.responses || {})) {
        const resolved = derefSchema(resp, openapiDoc);
        const respRef = resolved?.content?.['application/json']?.schema?.$ref;
        if (respRef && respRef.startsWith('#/components/schemas/')) {
          responseSchemas.add(respRef.split('/').pop());
        }
      }
    }
  }

  const schemas = {};
  for (const [name, schema] of Object.entries(components.schemas || {})) {
    schemas[name] = { ...extractSchemaFingerprint(schema, { components }), wireShape: wireShape(schema) };
  }

  return {
    version: CONTRACT_VERSION,
    operations,
    requestSchemas: [...requestSchemas].sort(),
    responseSchemas: [...responseSchemas].sort(),
    schemas,
  };
}

function checkWireCompatibility(baselineSnapshot, currentOpenApiDoc, currentComponents) {
  const errors = [];
  const componentsDoc = currentComponents || { schemas: currentOpenApiDoc?.components?.schemas || {} };
  const currentOps = {};
  const methods = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace'];

  for (const [routePath, pathItem] of Object.entries(currentOpenApiDoc?.paths || {})) {
    if (!isPlainObject(pathItem)) continue;
    for (const method of methods) {
      const op = pathItem[method];
      if (!op) continue;
      currentOps[op.operationId] = {
        apiId: op['x-api-id'],
        method: method.toUpperCase(),
        path: routePath,
        statuses: Object.keys(op.responses || {}).sort(),
        requestSchemaRef: op.requestBody?.content?.['application/json']?.schema?.$ref ?? null,
        responseSchemaRefs: Object.fromEntries(Object.entries(op.responses || {}).map(([status, response]) => [
          status,
          derefSchema(response, currentOpenApiDoc)?.content?.['application/json']?.schema?.$ref ?? null,
        ])),
      };
    }
  }

  for (const [opId, baseOp] of Object.entries(baselineSnapshot.operations || {})) {
    const curOp = currentOps[opId];
    if (!curOp) {
      errors.push({ field: opId, code: 'WIRE_COMPAT_REMOVED_OP', message: `Removed operation ${opId}` });
      continue;
    }
    if (curOp.apiId !== baseOp.apiId || curOp.method !== baseOp.method || curOp.path !== baseOp.path) {
      errors.push({ field: opId, code: 'WIRE_COMPAT_CHANGED_OP', message: `Changed route signature for ${opId}` });
    }
    if (curOp.requestSchemaRef !== baseOp.requestSchemaRef) {
      errors.push({ field: `${opId}.requestBody`, code: 'WIRE_COMPAT_REQUEST_SCHEMA_CHANGED', message: `Changed request schema for ${opId}` });
    }
    for (const status of baseOp.statuses) {
      if (!curOp.statuses.includes(status)) {
        errors.push({ field: `${opId}.${status}`, code: 'WIRE_COMPAT_REMOVED_STATUS', message: `Removed status ${status} from ${opId}` });
      } else if (curOp.responseSchemaRefs?.[status] !== baseOp.responseSchemaRefs?.[status]) {
        errors.push({ field: `${opId}.${status}`, code: 'WIRE_COMPAT_RESPONSE_SCHEMA_CHANGED', message: `Changed response schema for ${opId} ${status}` });
      }
    }
  }

  const reqSet = new Set(baselineSnapshot.requestSchemas || []);
  const currentSchemas = componentsDoc.schemas || {};

  for (const [name, baseFp] of Object.entries(baselineSnapshot.schemas || {})) {
    const curRaw = currentSchemas[name];
    if (!curRaw) {
      errors.push({ field: name, code: 'WIRE_COMPAT_REMOVED_SCHEMA', message: `Removed schema ${name}` });
      continue;
    }
    const curFp = extractSchemaFingerprint(curRaw, { components: componentsDoc });
    if (baseFp.wireShape) compareWireShapes(baseFp.wireShape, wireShape(curRaw), name, reqSet.has(name), errors);
    if (baseFp.kind !== curFp.kind) {
      errors.push({ field: name, code: 'WIRE_COMPAT_SCHEMA_KIND', message: `Changed schema kind for ${name}` });
      continue;
    }
    if (baseFp.kind === 'enum') {
      for (const val of baseFp.enum) {
        if (!curFp.enum.includes(val)) {
          errors.push({ field: `${name}.${val}`, code: 'WIRE_COMPAT_ENUM_REMOVED', message: `Removed enum value ${val} from ${name}` });
        }
      }
    } else if (baseFp.kind === 'object') {
      for (const [propName, baseProp] of Object.entries(baseFp.properties || {})) {
        const curProp = curFp.properties?.[propName];
        if (!curProp) {
          errors.push({ field: `${name}.${propName}`, code: 'WIRE_COMPAT_REMOVED_PROP', message: `Removed property ${name}.${propName}` });
          continue;
        }
        if (baseProp.nullable && !curProp.nullable) {
          errors.push({
            field: `${name}.${propName}`,
            code: 'WIRE_COMPAT_NULLABILITY_NARROWED',
            message: `Narrowed nullable field ${name}.${propName}`,
          });
        }
        for (const t of baseProp.types) {
          if (!curProp.types.includes(t)) {
            errors.push({
              field: `${name}.${propName}`,
              code: 'WIRE_COMPAT_TYPE_NARROWED',
              message: `Narrowed type ${t} on ${name}.${propName}`,
            });
          }
        }
      }
      if (reqSet.has(name)) {
        const baseReq = new Set(baseFp.required || []);
        for (const reqField of curFp.required || []) {
          if (!baseReq.has(reqField)) {
            errors.push({
              field: `${name}.${reqField}`,
              code: 'WIRE_COMPAT_NEW_REQUIRED_REQUEST_FIELD',
              message: `Added new required request field ${name}.${reqField}`,
            });
          }
        }
      } else {
        const curReq = new Set(curFp.required || []);
        for (const reqField of baseFp.required || []) {
          if (!curReq.has(reqField)) {
            errors.push({
              field: `${name}.${reqField}`,
              code: 'WIRE_COMPAT_REMOVED_REQUIRED_RESPONSE_FIELD',
              message: `Removed required response field ${name}.${reqField}`,
            });
          }
        }
      }
    }
  }

  return { ok: errors.length === 0, errors };
}


export {
  validateOpenApiContract, buildBaselineSnapshot, checkWireCompatibility,
};
