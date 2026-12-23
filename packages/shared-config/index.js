'use strict';

const {
  ConfigurationError,
  loadPlatformRegistry,
  resolvePlatformAdapters,
  loadBudgetConfig,
  loadReliabilityConfig,
  loadSharedConfig,
} = require('./registry');

function validate(env) {
  const mode = env.DEPLOYMENT_MODE || 'managed', network = env.NETWORK_MODE || 'outbound_only';
  const checkpoint = env.CHECKPOINT_MODE || 'off', discord = env.DISCORD_ENABLED || 'false', tracing = env.TRACING_ENABLED || 'false';
  const port = env.API_PORT || '3000', fields = [];
  if (mode !== 'managed') fields.push('DEPLOYMENT_MODE');
  if (network !== 'outbound_only') fields.push('NETWORK_MODE');
  if (checkpoint !== 'off') fields.push('CHECKPOINT_MODE');
  if (!['true','false'].includes(discord)) fields.push('DISCORD_ENABLED');
  if (!['true','false'].includes(tracing)) fields.push('TRACING_ENABLED');
  if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) fields.push('API_PORT');
  try { if (!['http:','https:'].includes(new URL(env.PUBLIC_BASE_URL || 'http://localhost:3000').protocol)) fields.push('PUBLIC_BASE_URL'); } catch { fields.push('PUBLIC_BASE_URL'); }
  if (discord === 'true') for (const key of ['DISCORD_BOT_TOKEN','DISCORD_CLIENT_ID','DISCORD_CLIENT_SECRET']) {
    if (!env[key]?.trim() || /^(your|replace|placeholder|change|example|<)/i.test(env[key].trim())) fields.push(key);
  }
  if (fields.length) throw new ConfigurationError(`Invalid configuration: ${fields.join(', ')}`);
}

module.exports = {
  validate,
  ConfigurationError,
  loadPlatformRegistry,
  resolvePlatformAdapters,
  loadBudgetConfig,
  loadReliabilityConfig,
  loadSharedConfig,
};
