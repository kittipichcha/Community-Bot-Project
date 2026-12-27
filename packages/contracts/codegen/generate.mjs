import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');
const CONTRACTS_DIR = path.resolve(__dirname, '..');

const readJson = (filePath) => JSON.parse(fs.readFileSync(filePath, 'utf8'));

function resolveSources(sourceRoot) {
  const base = fs.existsSync(path.join(sourceRoot, 'packages', 'contracts', 'openapi', 'components.json'))
    ? path.join(sourceRoot, 'packages', 'contracts')
    : CONTRACTS_DIR;

  const limits = readJson(path.join(base, 'openapi', 'limits.json'));
  const components = readJson(path.join(base, 'openapi', 'components.json'));
  const registry = readJson(path.join(base, 'openapi', 'source.registry.json'));
  const platformSchema = readJson(path.join(base, 'platform.schema.json'));
  const responseSchema = readJson(path.join(base, 'response.schema.json'));
  const budgetSchema = readJson(path.join(base, 'config', 'budgets.schema.json'));
  const reliabilitySchema = readJson(path.join(base, 'config', 'reliability.schema.json'));

  const eventsDir = path.join(base, 'events');
  const events = {};
  for (const file of fs.readdirSync(eventsDir).sort()) {
    if (!file.endsWith('.schema.json')) continue;
    const schema = readJson(path.join(eventsDir, file));
    if (schema.title) events[schema.title] = schema;
  }

  return {
    limits,
    components,
    registry,
    events,
    platformSchema,
    responseSchema,
    budgetSchema,
    reliabilitySchema,
  };
}

function buildOpenApiDocument(sources) {
  const { registry, components } = sources;
  const statusMap = {
    '400': '#/components/responses/BadRequest400',
    '401': '#/components/responses/Unauthorized401',
    '403': '#/components/responses/Forbidden403',
    '404': '#/components/responses/NotFound404',
    '409': '#/components/responses/Conflict409',
    '410': '#/components/responses/Gone410',
    '422': '#/components/responses/UnprocessableEntity422',
    '429': '#/components/responses/TooManyRequests429',
    '503': '#/components/responses/ServiceUnavailable503',
  };

  const noStore = { $ref: '#/components/headers/CacheControlNoStore' };
  const responseComponents = structuredClone(components.responses);
  responseComponents.NoContent204.headers = { ...responseComponents.NoContent204.headers, 'Cache-Control': noStore };
  const paths = {};
  for (const op of registry.p0Operations) {
    if (!paths[op.path]) paths[op.path] = {};
    const methodKey = op.method.toLowerCase();

    const parameters = [];
    for (const pName of op.pathParams || []) {
      parameters.push({ $ref: `#/components/parameters/${pName}` });
    }
    for (const qName of op.queryParams || []) {
      parameters.push({ $ref: `#/components/parameters/${qName}` });
    }

    const responses = {};
    for (const [status, def] of Object.entries(op.responses)) {
      if (def.ref) {
        responses[status] = { $ref: def.ref };
      } else {
        responses[status] = {
          description: def.description,
          ...(!['API-016', 'API-017'].includes(op.apiId) && (/^2/.test(status) || status === '303')
            ? { headers: { 'Cache-Control': noStore } }
            : {}),
          content: {
            'application/json': {
              schema: { $ref: def.schemaRef },
            },
          },
        };
      }
    }
    for (const errStatus of op.errorStatuses || []) {
      if (!responses[errStatus] && statusMap[errStatus]) {
        responses[errStatus] = { $ref: statusMap[errStatus] };
      }
    }

    const opObj = {
      'x-api-id': op.apiId,
      operationId: op.operationId,
      tags: op.tags,
      summary: op.summary,
      ...(op.xHandler ? { 'x-handler': op.xHandler } : {}),
      ...(parameters.length > 0 ? { parameters } : {}),
      ...(op.requestSchema
        ? {
            requestBody: {
              required: Boolean(op.requestRequired),
              content: {
                'application/json': {
                  schema: { $ref: `#/components/schemas/${op.requestSchema}` },
                },
              },
            },
          }
        : {}),
      responses,
    };

    paths[op.path][methodKey] = opObj;
  }

  return {
    openapi: '3.1.0',
    info: {
      title: 'Community Bot Project P0 API',
      version: registry.version,
      'x-contract-release': 'P0',
    },
    paths,
    components: {
      schemas: components.schemas,
      headers: components.headers,
      responses: responseComponents,
      parameters: components.parameters,
    },
  };
}

function resolveSchemaRef(components, ref) {
  if (typeof ref !== 'string' || !ref.startsWith('#/components/schemas/')) return null;
  const name = ref.slice('#/components/schemas/'.length);
  return components.schemas[name] || null;
}

function flattenObjectSchema(schema, components, seen = new Set()) {
  if (!schema || typeof schema !== 'object') return { properties: {}, required: new Set() };
  if (typeof schema.$ref === 'string') {
    if (seen.has(schema.$ref)) return { properties: {}, required: new Set() };
    seen.add(schema.$ref);
    return flattenObjectSchema(resolveSchemaRef(components, schema.$ref), components, seen);
  }
  const properties = {};
  const required = new Set();
  if (Array.isArray(schema.allOf)) {
    for (const branch of schema.allOf) {
      const flat = flattenObjectSchema(branch, components, seen);
      Object.assign(properties, flat.properties);
      for (const r of flat.required) required.add(r);
    }
  }
  if (schema.properties && typeof schema.properties === 'object') {
    Object.assign(properties, schema.properties);
  }
  if (Array.isArray(schema.required)) {
    for (const r of schema.required) required.add(r);
  }
  return { properties, required };
}

function tsTypeFromSchema(schema, components) {
  if (!schema || typeof schema !== 'object') return 'unknown';
  if (typeof schema.$ref === 'string' && schema.$ref.startsWith('#/components/schemas/')) {
    return schema.$ref.slice('#/components/schemas/'.length);
  }
  if (Object.hasOwn(schema, 'const')) {
    return JSON.stringify(schema.const);
  }
  if (Array.isArray(schema.enum)) {
    return schema.enum.map((v) => JSON.stringify(v)).join(' | ');
  }
  if (Array.isArray(schema.oneOf)) {
    return schema.oneOf.map((b) => tsTypeFromSchema(b, components)).join(' | ');
  }
  if (Array.isArray(schema.anyOf)) {
    return schema.anyOf.map((b) => tsTypeFromSchema(b, components)).join(' | ');
  }
  if (Array.isArray(schema.type)) {
    return schema.type.map((t) => tsPrimitive(t, schema, components)).join(' | ');
  }
  if (typeof schema.type === 'string') {
    return tsPrimitive(schema.type, schema, components);
  }
  return 'unknown';
}

function tsPrimitive(typeName, schema, components) {
  switch (typeName) {
    case 'null':
      return 'null';
    case 'boolean':
      return 'boolean';
    case 'integer':
    case 'number':
      return 'number';
    case 'string':
      return 'string';
    case 'array': {
      const inner = schema.items ? tsTypeFromSchema(schema.items, components) : 'unknown';
      return inner.includes(' | ') ? `Array<${inner}>` : `${inner}[]`;
    }
    case 'object': {
      if (!schema.properties) return 'Record<string, unknown>';
      const fields = Object.entries(schema.properties).map(([k, propSchema]) => {
        const opt = Array.isArray(schema.required) && schema.required.includes(k) ? '' : '?';
        return `${k}${opt}: ${tsTypeFromSchema(propSchema, components)}`;
      });
      return `{ ${fields.join('; ')} }`;
    }
    default:
      return 'unknown';
  }
}

function generateTypeScript(sources) {
  const { registry, limits, components, events } = sources;
  const lines = [
    '/** AUTO-GENERATED FILE — DO NOT EDIT DIRECTLY. Source: packages/contracts */',
    `export const CONTRACT_VERSION = ${JSON.stringify(registry.version)} as const;`,
    '',
    `export const CONTRACT_LIMITS = ${JSON.stringify(limits, null, 2)} as const;`,
    '',
    'export interface P0RouteInventoryItem {',
    '  readonly apiId: string;',
    '  readonly method: string;',
    '  readonly path: string;',
    '  readonly operationId: string;',
    '  readonly xHandler?: string;',
    '  readonly queryRule: string;',
    '}',
    '',
    `export const P0_ROUTE_INVENTORY: readonly P0RouteInventoryItem[] = ${JSON.stringify(
      registry.p0Operations.map((op) => ({
        apiId: op.apiId,
        method: op.method,
        path: op.path,
        operationId: op.operationId,
        ...(op.xHandler ? { xHandler: op.xHandler } : {}),
        queryRule: op.queryRule,
      })),
      null,
      2,
    )};`,
    '',
  ];

  for (const [name, schema] of Object.entries(components.schemas)) {
    if (Array.isArray(schema.enum)) {
      lines.push(`export const ${name} = ${JSON.stringify(schema.enum)} as const;`);
      lines.push(`export type ${name} = (typeof ${name})[number];`);
      lines.push('');
      continue;
    }

    if (Array.isArray(schema.oneOf)) {
      const union = schema.oneOf.map((b) => tsTypeFromSchema(b, components)).join(' | ');
      lines.push(`export type ${name} = ${union};`);
      lines.push('');
      continue;
    }

    if (schema.type === 'object' || Array.isArray(schema.allOf) || schema.properties) {
      const { properties, required } = flattenObjectSchema(schema, components);
      const keys = Object.keys(properties);
      if (keys.length === 0) {
        lines.push(`export type ${name} = Record<string, never>;`);
      } else {
        lines.push(`export interface ${name} {`);
        for (const key of keys) {
          const opt = required.has(key) ? '' : '?';
          const tsType = tsTypeFromSchema(properties[key], components);
          lines.push(`  ${key}${opt}: ${tsType};`);
        }
        lines.push('}');
      }
      lines.push('');
      continue;
    }

    lines.push(`export type ${name} = ${tsTypeFromSchema(schema, components)};`);
    lines.push('');
  }

  for (const [name, schema] of Object.entries(events)) {
    const keys = Object.keys(schema.properties || {});
    const required = new Set(schema.required || []);
    lines.push(`export interface ${name} {`);
    for (const key of keys) {
      const opt = required.has(key) ? '' : '?';
      lines.push(`  ${key}${opt}: ${tsTypeFromSchema(schema.properties[key], components)};`);
    }
    lines.push('}');
    lines.push('');
  }

  return `${lines.join('\n')}\n`;
}

function pySafeEnumMember(val) {
  let member = String(val).replace(/[^A-Za-z0-9_]/g, '_').toUpperCase();
  if (/^\d/.test(member)) member = `V_${member}`;
  return member;
}

function pyTypeFromSchema(schema, components) {
  if (!schema || typeof schema !== 'object') return 'Any';
  if (typeof schema.$ref === 'string' && schema.$ref.startsWith('#/components/schemas/')) {
    const target = schema.$ref.slice('#/components/schemas/'.length);
    const targetSchema = components.schemas[target];
    if (targetSchema && (targetSchema.type === 'object' || Array.isArray(targetSchema.allOf) || Array.isArray(targetSchema.enum) || Array.isArray(targetSchema.oneOf))) {
      return target;
    }
    return pyTypeFromSchema(targetSchema, components);
  }
  if (Object.hasOwn(schema, 'const')) {
    const val = schema.const;
    if (typeof val === 'string') return 'str';
    if (typeof val === 'boolean') return 'bool';
    if (typeof val === 'number') return Number.isInteger(val) ? 'int' : 'float';
    return 'Any';
  }
  if (Array.isArray(schema.enum)) {
    return schema.enum.every((value) => typeof value === 'string')
      ? `Literal[${schema.enum.map((value) => JSON.stringify(value)).join(', ')}]`
      : 'Any';
  }
  if (Array.isArray(schema.oneOf)) {
    const nonNull = schema.oneOf.filter((b) => b.type !== 'null');
    const hasNull = schema.oneOf.some((b) => b.type === 'null');
    const inner = nonNull.length === 1
      ? pyTypeFromSchema(nonNull[0], components)
      : `Union[${nonNull.map((b) => pyTypeFromSchema(b, components)).join(', ')}]`;
    return hasNull ? `Optional[${inner}]` : inner;
  }
  if (Array.isArray(schema.type)) {
    const nonNull = schema.type.filter((t) => t !== 'null');
    const hasNull = schema.type.includes('null');
    const inner = nonNull.length === 1
      ? pyPrimitive(nonNull[0], schema, components)
      : `Union[${nonNull.map((t) => pyPrimitive(t, schema, components)).join(', ')}]`;
    return hasNull ? `Optional[${inner}]` : inner;
  }
  if (typeof schema.type === 'string') {
    return pyPrimitive(schema.type, schema, components);
  }
  return 'Any';
}

function pyPrimitive(typeName, schema, components) {
  switch (typeName) {
    case 'null':
      return 'None';
    case 'boolean':
      return 'bool';
    case 'integer':
      return 'int';
    case 'number':
      return 'float';
    case 'string':
      return 'str';
    case 'array': {
      const inner = schema.items ? pyTypeFromSchema(schema.items, components) : 'Any';
      return `list[${inner}]`;
    }
    case 'object':
      return 'dict[str, Any]';
    default:
      return 'Any';
  }
}

function resolveDataclassRefName(propSchema, components) {
  if (!propSchema || typeof propSchema !== 'object') return null;
  if (typeof propSchema.$ref === 'string' && propSchema.$ref.startsWith('#/components/schemas/')) {
    const target = propSchema.$ref.slice('#/components/schemas/'.length);
    const s = components.schemas[target];
    if (s && (s.type === 'object' || Array.isArray(s.allOf)) && Object.keys(flattenObjectSchema(s, components).properties).length > 0) {
      return target;
    }
    return null;
  }
  if (Array.isArray(propSchema.oneOf)) {
    const nonNull = propSchema.oneOf.filter((b) => b.type !== 'null');
    if (nonNull.length === 1) return resolveDataclassRefName(nonNull[0], components);
  }
  return null;
}

function resolveListDataclassRefName(propSchema, components) {
  if (!propSchema || typeof propSchema !== 'object') return null;
  if (propSchema.type === 'array' && propSchema.items) {
    return resolveDataclassRefName(propSchema.items, components);
  }
  return null;
}

function emitPythonDataclass(name, properties, required, components, lines) {
  const keys = Object.keys(properties);
  const reqKeys = keys.filter((k) => required.has(k));
  const optKeys = keys.filter((k) => !required.has(k));

  lines.push('@dataclass(frozen=True)');
  lines.push(`class ${name}:`);
  if (keys.length === 0) {
    lines.push('    pass');
  } else {
    for (const k of reqKeys) {
      lines.push(`    ${k}: ${pyTypeFromSchema(properties[k], components)}`);
    }
    for (const k of optKeys) {
      const pyT = pyTypeFromSchema(properties[k], components);
      const annot = pyT.startsWith('Optional[') ? pyT : `Optional[${pyT}]`;
      lines.push(`    ${k}: ${annot} = None`);
    }
    lines.push('    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)');
  }
  lines.push('');
  lines.push('    @classmethod');
  lines.push(`    def from_dict(cls, data: dict[str, Any]) -> "${name}":`);
  if (keys.length === 0) {
    lines.push('        return cls()');
  } else {
    lines.push('        kwargs: dict[str, Any] = {}');
    for (const k of keys) {
      const propSchema = properties[k];
      const nestedCls = resolveDataclassRefName(propSchema, components);
      const listNestedCls = resolveListDataclassRefName(propSchema, components);
      const cond = `if "${k}" in data:`;
      lines.push(`        ${cond}`);
      if (nestedCls) {
        lines.push(`            val = data["${k}"]`);
        lines.push(`            kwargs["${k}"] = ${nestedCls}.from_dict(val) if isinstance(val, dict) else val`);
      } else if (listNestedCls) {
        lines.push(`            kwargs["${k}"] = [${listNestedCls}.from_dict(x) if isinstance(x, dict) else x for x in data["${k}"]] if data["${k}"] is not None else None`);
      } else {
        lines.push(`            kwargs["${k}"] = data["${k}"]`);
      }
    }
    lines.push('        kwargs["_present_keys"] = frozenset(data)');
    lines.push('        return cls(**kwargs)');
  }
  lines.push('');
  lines.push('    def to_dict(self) -> dict[str, Any]:');
  if (keys.length === 0) {
    lines.push('        return {}');
  } else {
    lines.push('        out: dict[str, Any] = {}');
    for (const k of reqKeys) {
      lines.push(`        out["${k}"] = _serialize_value(getattr(self, "${k}"))`);
    }
    for (const k of optKeys) {
      lines.push(`        val_${k} = getattr(self, "${k}")`);
      lines.push(`        if val_${k} is not None or "${k}" in self._present_keys:`);
      lines.push(`            out["${k}"] = _serialize_value(val_${k})`);
    }
    lines.push('        return out');
  }
  lines.push('');
}

function generatePythonModels(sources) {
  const { components, events } = sources;
  const lines = [
    '# AUTO-GENERATED FILE — DO NOT EDIT DIRECTLY. Source: packages/contracts',
    'from __future__ import annotations',
    '',
    'from dataclasses import dataclass, field, is_dataclass',
    'from enum import Enum',
    'from typing import Any, Literal, Optional, Union',
    '',
    '',
    'def _serialize_value(value: Any) -> Any:',
    '    if isinstance(value, Enum):',
    '        return value.value',
    '    if is_dataclass(value) and not isinstance(value, type):',
    '        return value.to_dict()',
    '    if isinstance(value, (list, tuple)):',
    '        return [_serialize_value(item) for item in value]',
    '    if isinstance(value, dict):',
    '        return {k: _serialize_value(v) for k, v in value.items()}',
    '    return value',
    '',
  ];

  const objectNames = [];
  const unionAliases = [];

  for (const [name, schema] of Object.entries(components.schemas)) {
    if (Array.isArray(schema.enum)) {
      lines.push(`class ${name}(str, Enum):`);
      for (const val of schema.enum) {
        lines.push(`    ${pySafeEnumMember(val)} = ${JSON.stringify(val)}`);
      }
      lines.push('');
      continue;
    }

    if (Array.isArray(schema.oneOf)) {
      const branches = schema.oneOf.map((b) => pyTypeFromSchema(b, components));
      unionAliases.push(`${name} = Union[${branches.join(', ')}]`);
      continue;
    }

    if (schema.type === 'object' || Array.isArray(schema.allOf) || schema.properties) {
      objectNames.push([name, schema]);
    }
  }

  for (const [name, schema] of objectNames) {
    const { properties, required } = flattenObjectSchema(schema, components);
    emitPythonDataclass(name, properties, required, components, lines);
  }

  for (const alias of unionAliases) {
    lines.push(alias);
  }
  if (unionAliases.length > 0) lines.push('');

  for (const [name, schema] of Object.entries(events)) {
    const properties = schema.properties || {};
    const required = new Set(schema.required || []);
    emitPythonDataclass(name, properties, required, components, lines);
  }

  return `${lines.join('\n')}\n`;
}

function generatePythonValidator() {
  return fs.readFileSync(path.join(__dirname, 'python_validator_template.py'), 'utf8').replace(/\r\n/g, '\n');
}

function generatePythonInit(sources) {
  const enumAndModelNames = [];
  for (const [name, schema] of Object.entries(sources.components.schemas)) {
    if (Array.isArray(schema.enum) || Array.isArray(schema.oneOf) || schema.type === 'object' || Array.isArray(schema.allOf) || schema.properties) {
      enumAndModelNames.push(name);
    }
  }
  for (const name of Object.keys(sources.events)) {
    enumAndModelNames.push(name);
  }

  const validatorNames = [
    'CONTRACT_VERSION',
    'CONTRACT_LIMITS',
    'P0_ROUTE_INVENTORY',
    'validate_dto',
    'validate_event',
    'validate_extra_response',
    'parse_strict_json',
    'validate_query_params',
    'validate_request_admission_binding',
    'validate_platform_config',
    'validate_budget_config',
    'validate_reliability_config',
    'assert_no_secret_leakage',
  ];

  const allExports = [...validatorNames, ...enumAndModelNames];
  return [
    '# AUTO-GENERATED FILE — DO NOT EDIT DIRECTLY. Source: packages/contracts',
    'from __future__ import annotations',
    '',
    'from .models import (',
    ...enumAndModelNames.map((n) => `    ${n},`),
    ')',
    'from .validator import (',
    ...validatorNames.map((n) => `    ${n},`),
    ')',
    '',
    '__all__ = [',
    ...allExports.map((n) => `    ${JSON.stringify(n)},`),
    ']',
    '',
  ].join('\n');
}

function buildGeneratedFiles(sourceRoot) {
  const sources = resolveSources(sourceRoot);
  const openApiDoc = buildOpenApiDocument(sources);
  const schemaBundle = {
    contract_version: sources.registry.version,
    limits: sources.limits,
    p0_route_inventory: sources.registry.p0Operations.map((op) => ({
      apiId: op.apiId,
      method: op.method,
      path: op.path,
      operationId: op.operationId,
      ...(op.xHandler ? { xHandler: op.xHandler } : {}),
      queryRule: op.queryRule,
    })),
    components: sources.components,
    events: sources.events,
    platform_schema: sources.platformSchema,
    response_schema: sources.responseSchema,
    budget_schema: sources.budgetSchema,
    reliability_schema: sources.reliabilitySchema,
  };

  return {
    'packages/contracts/openapi/openapi.p0.json': `${JSON.stringify(openApiDoc, null, 2)}\n`,
    'packages/shared-types/src/index.ts': generateTypeScript(sources),
    'services/agent-worker/src/agent_worker/contracts/schema_bundle.json': `${JSON.stringify(schemaBundle, null, 2)}\n`,
    'services/agent-worker/src/agent_worker/contracts/models.py': generatePythonModels(sources),
    'services/agent-worker/src/agent_worker/contracts/validator.py': generatePythonValidator(),
    'services/agent-worker/src/agent_worker/contracts/__init__.py': generatePythonInit(sources),
  };
}

function generateArtifacts(options = {}) {
  const check = Boolean(options.check);
  const outRoot = options.outRoot ? path.resolve(options.outRoot) : REPO_ROOT;
  const outputs = buildGeneratedFiles(outRoot);

  const drift = [];
  const written = [];

  for (const [relPath, expectedContent] of Object.entries(outputs)) {
    const absPath = path.join(outRoot, relPath);
    if (check) {
      if (!fs.existsSync(absPath)) {
        drift.push(relPath);
        continue;
      }
      const actualContent = fs.readFileSync(absPath, 'utf8').replace(/\r\n/g, '\n');
      if (actualContent !== expectedContent) {
        drift.push(relPath);
      }
    } else {
      fs.mkdirSync(path.dirname(absPath), { recursive: true });
      fs.writeFileSync(absPath, expectedContent, 'utf8');
      written.push(relPath);
    }
  }

  return {
    ok: drift.length === 0,
    drift,
    written,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const check = process.argv.includes('--check');
  const res = generateArtifacts({ check });
  if (check) {
    if (!res.ok) {
      console.error('Contract codegen drift detected:', res.drift.join(', '));
      process.exit(1);
    }
    console.log('Contract codegen check clean.');
  } else {
    console.log(`Generated ${res.written.length} contract artifacts.`);
  }
}

export {
  generateArtifacts,
};
