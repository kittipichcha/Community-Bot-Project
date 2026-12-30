-- Approach B P0 initial control-plane schema for Issue #11 (Planning #5)
-- Tables strictly scoped to P0 control_plane store with Prisma enum parity, composite tenant FKs, and OFF defaults.

CREATE TYPE "Platform" AS ENUM ('DISCORD');
CREATE TYPE "AppRole" AS ENUM ('ADMIN', 'MEMBER');
CREATE TYPE "BotStatus" AS ENUM ('UNCONFIGURED', 'PENDING_STORAGE', 'READY', 'STOPPED', 'DELETING', 'REMOVED', 'SETUP_DISABLED');
CREATE TYPE "SessionSourceKind" AS ENUM ('GUILD_CHANNEL', 'THREAD', 'DM');
CREATE TYPE "P0ExecutionMode" AS ENUM ('SIMPLE');
CREATE TYPE "SetupGrantStatus" AS ENUM ('ACTIVE', 'REVOKED', 'EXPIRED');
CREATE TYPE "StorageLocation" AS ENUM ('HOSTED', 'USER_CLOUD', 'USER_LOCAL');
CREATE TYPE "StorageStatus" AS ENUM ('PENDING', 'READY', 'UNAVAILABLE');
CREATE TYPE "CheckpointMode" AS ENUM ('OFF', 'METADATA_ONLY');
CREATE TYPE "CheckpointStatus" AS ENUM ('OFF', 'PENDING', 'READY', 'UNAVAILABLE');
CREATE TYPE "CheckpointBackend" AS ENUM ('POSTGRESQL');
CREATE TYPE "CheckpointPlacement" AS ENUM ('SHARED_APP_SCHEMA', 'DEDICATED');

CREATE TABLE tenants (
  id UUID PRIMARY KEY,
  deployment_id TEXT NOT NULL,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id UUID PRIMARY KEY,
  display_name TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE platform_identities (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform "Platform" NOT NULL DEFAULT 'DISCORD',
  platform_user_id TEXT NOT NULL,
  display_name TEXT,
  verified_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_platform_identities_platform_user UNIQUE (platform, platform_user_id)
);

CREATE TABLE platform_application_installations (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  platform "Platform" NOT NULL DEFAULT 'DISCORD',
  application_ref TEXT NOT NULL,
  guild_id TEXT NOT NULL,
  guild_name TEXT NOT NULL,
  installed_by_user_id UUID NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_installations_platform_app UNIQUE (platform, application_ref),
  CONSTRAINT uq_installations_tenant_id UNIQUE (tenant_id, id)
);

CREATE TABLE bots (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  platform_installation_id UUID NOT NULL,
  platform "Platform" NOT NULL DEFAULT 'DISCORD',
  guild_id TEXT NOT NULL,
  name TEXT NOT NULL,
  status "BotStatus" NOT NULL DEFAULT 'UNCONFIGURED',
  config_revision INTEGER NOT NULL DEFAULT 1 CHECK (config_revision >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_bots_tenant_id UNIQUE (tenant_id, id),
  CONSTRAINT uq_bots_installation_guild UNIQUE (platform_installation_id, guild_id),
  CONSTRAINT fk_bots_tenant_installation FOREIGN KEY (tenant_id, platform_installation_id) REFERENCES platform_application_installations (tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE bot_memberships (
  id UUID PRIMARY KEY,
  bot_id UUID NOT NULL,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role "AppRole" NOT NULL DEFAULT 'MEMBER',
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_bot_memberships_bot_user UNIQUE (bot_id, user_id),
  CONSTRAINT fk_bot_memberships_tenant_bot FOREIGN KEY (tenant_id, bot_id) REFERENCES bots (tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE bot_setup_grants (
  id UUID PRIMARY KEY,
  bot_id UUID NOT NULL,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  grantee_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  granted_by_user_id UUID NOT NULL REFERENCES users(id),
  capability TEXT NOT NULL DEFAULT 'community_bot.setup' CHECK (capability = 'community_bot.setup'),
  status "SetupGrantStatus" NOT NULL DEFAULT 'ACTIVE',
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  revoked_by_user_id UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT fk_bot_setup_grants_tenant_bot FOREIGN KEY (tenant_id, bot_id) REFERENCES bots (tenant_id, id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX uq_bot_setup_grants_active
  ON bot_setup_grants (bot_id, grantee_user_id, capability)
  WHERE status = 'ACTIVE';

CREATE TABLE sessions (
  id UUID PRIMARY KEY,
  bot_id UUID NOT NULL,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  platform "Platform" NOT NULL DEFAULT 'DISCORD',
  source_kind "SessionSourceKind" NOT NULL,
  source_ref TEXT NOT NULL,
  graph_thread_id TEXT NOT NULL UNIQUE,
  execution_mode "P0ExecutionMode" NOT NULL DEFAULT 'SIMPLE',
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_sessions_bot_scope UNIQUE (bot_id, platform, source_kind, source_ref),
  CONSTRAINT fk_sessions_tenant_bot FOREIGN KEY (tenant_id, bot_id) REFERENCES bots (tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE web_sessions (
  id UUID PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform "Platform" NOT NULL DEFAULT 'DISCORD',
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE credential_refs (
  id UUID PRIMARY KEY,
  deployment_id TEXT NOT NULL,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  scope_type TEXT NOT NULL,
  scope_id TEXT NOT NULL,
  purpose TEXT NOT NULL,
  openbao_path TEXT NOT NULL UNIQUE,
  created_by_user_id UUID NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE storage_profiles (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL UNIQUE REFERENCES tenants(id) ON DELETE CASCADE,
  location "StorageLocation" NOT NULL DEFAULT 'HOSTED',
  status "StorageStatus" NOT NULL DEFAULT 'PENDING',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE checkpoint_profiles (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL UNIQUE REFERENCES tenants(id) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL DEFAULT false,
  status "CheckpointStatus" NOT NULL DEFAULT 'OFF',
  mode "CheckpointMode" NOT NULL DEFAULT 'OFF',
  location "StorageLocation",
  backend "CheckpointBackend" NOT NULL DEFAULT 'POSTGRESQL',
  placement "CheckpointPlacement" NOT NULL DEFAULT 'SHARED_APP_SCHEMA',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE security_audit (
  id UUID PRIMARY KEY,
  tenant_id UUID REFERENCES tenants(id) ON DELETE SET NULL,
  bot_id UUID REFERENCES bots(id) ON DELETE SET NULL,
  actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  outcome TEXT NOT NULL,
  reason_code TEXT,
  trace_id TEXT NOT NULL,
  safe_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
