'use strict';

const fs = require('node:fs');
const path = require('node:path');
const contracts = require('../contracts/index.js');

class ConfigurationError extends Error {}

function readYamlJson(configOrPath, defaultPath) {
  if (configOrPath !== undefined && typeof configOrPath !== 'string') {
    return configOrPath;
  }
  const target = configOrPath || defaultPath;
  let raw;
  try {
    raw = fs.readFileSync(target, 'utf8');
  } catch (err) {
    throw new ConfigurationError(`Failed to read config file ${target}: ${err.message}`);
  }
  const parsed = contracts.parseStrictJson(raw);
  if (!parsed.ok) {
    throw new ConfigurationError(`Invalid config JSON/YAML in ${target}: ${parsed.code}`);
  }
  return parsed.value;
}

function assertValid(result, label) {
  if (!result.ok) {
    const details = result.errors.map((e) => `${e.field}:${e.code}`).join(', ');
    throw new ConfigurationError(`Invalid ${label}: ${details}`);
  }
}

function deepFreeze(value) {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

function loadPlatformRegistry(configOrPath) {
  const data = readYamlJson(configOrPath, path.join(__dirname, 'platforms.yaml'));
  assertValid(contracts.validatePlatformConfig(data), 'platform configuration');
  return deepFreeze(structuredClone(data));
}

function resolvePlatformAdapters(registry, platformKey) {
  if (!registry || typeof registry !== 'object' || !registry.platforms) {
    throw new ConfigurationError('Invalid platform registry');
  }
  if (!Object.hasOwn(registry.platforms, platformKey)) {
    throw new ConfigurationError(`Unknown platform ${String(platformKey)}`);
  }
  const spec = registry.platforms[platformKey];
  const allow = registry.adapter_allowlist || {};
  const slots = {
    setup: spec.setup_flow,
    invoke: spec.invoke_adapter,
    connection: spec.connection_adapter,
    tool: spec.tool_adapter,
    trigger: spec.trigger_adapter,
    response: spec.response_adapter,
  };
  for (const [slot, adapter] of Object.entries(slots)) {
    if (!Array.isArray(allow[slot]) || !allow[slot].includes(adapter)) {
      throw new ConfigurationError(`Adapter ${String(adapter)} is not allowlisted for ${slot}`);
    }
  }
  return {
    platform_key: spec.platform_key,
    enabled: spec.enabled,
    release: spec.release,
    ...slots,
  };
}

function loadBudgetConfig(configOrPath) {
  const data = readYamlJson(configOrPath, path.join(__dirname, 'budgets.yaml'));
  assertValid(contracts.validateBudgetConfig(data), 'budget configuration');
  return deepFreeze(structuredClone(data));
}

function loadReliabilityConfig(configOrPath) {
  const data = readYamlJson(configOrPath, path.join(__dirname, 'reliability.yaml'));
  assertValid(contracts.validateReliabilityConfig(data), 'reliability configuration');
  return deepFreeze(structuredClone(data));
}

function loadSharedConfig(configDir = __dirname) {
  return deepFreeze({
    platforms: loadPlatformRegistry(path.join(configDir, 'platforms.yaml')),
    budgets: loadBudgetConfig(path.join(configDir, 'budgets.yaml')),
    reliability: loadReliabilityConfig(path.join(configDir, 'reliability.yaml')),
  });
}

module.exports = {
  ConfigurationError,
  loadPlatformRegistry,
  resolvePlatformAdapters,
  loadBudgetConfig,
  loadReliabilityConfig,
  loadSharedConfig,
};
