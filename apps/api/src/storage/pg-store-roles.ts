import type { PrismaService } from '../identity/prisma.service';

export interface StoreRoleBootstrapResult {
  applied: boolean;
  controlPlaneRole: string;
  appDataRole: string;
  reasonCode?: string;
}

function assertValidPgIdentifier(name: string, label: string): string {
  if (!/^[a-z_][a-z0-9_]{0,62}$/.test(name)) {
    throw new Error(`Invalid PostgreSQL identifier for ${label}: ${name}`);
  }
  return name;
}

/**
 * Generates idempotent SQL statements to create and bind least-privilege PostgreSQL
 * roles isolating control_plane tables from the app_data logical schema.
 * Intended for explicit DB bootstrap or test fixtures (not run inside P0 migrations
 * so non-superuser managed PostgreSQL instances remain compatible).
 */
export function buildLeastPrivilegeStoreRoleStatements(params: {
  controlPlaneSchema: string;
  appDataSchema?: string;
  controlPlaneRole: string;
  appDataRole: string;
}): string[] {
  const cpSchema = assertValidPgIdentifier(params.controlPlaneSchema, 'controlPlaneSchema');
  const appSchema = assertValidPgIdentifier(params.appDataSchema ?? 'app_data', 'appDataSchema');
  const cpRole = assertValidPgIdentifier(params.controlPlaneRole, 'controlPlaneRole');
  const appRole = assertValidPgIdentifier(params.appDataRole, 'appDataRole');

  return [
    `DO $$ BEGIN
       IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${cpRole}') THEN
         CREATE ROLE "${cpRole}" NOLOGIN;
       END IF;
       IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${appRole}') THEN
         CREATE ROLE "${appRole}" NOLOGIN;
       END IF;
     END $$;`,
    `CREATE SCHEMA IF NOT EXISTS "${appSchema}";`,
    `REVOKE ALL ON SCHEMA "${cpSchema}" FROM PUBLIC, "${appRole}";`,
    `REVOKE ALL ON ALL TABLES IN SCHEMA "${cpSchema}" FROM PUBLIC, "${appRole}";`,
    `REVOKE ALL ON SCHEMA "${appSchema}" FROM PUBLIC, "${cpRole}";`,
    `REVOKE ALL ON ALL TABLES IN SCHEMA "${appSchema}" FROM PUBLIC, "${cpRole}";`,
    `GRANT USAGE ON SCHEMA "${cpSchema}" TO "${cpRole}";`,
    `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA "${cpSchema}" TO "${cpRole}";`,
    `REVOKE UPDATE, DELETE, TRUNCATE ON TABLE "${cpSchema}".security_audit FROM "${cpRole}";`,
    `GRANT USAGE, CREATE ON SCHEMA "${appSchema}" TO "${appRole}";`,
    `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA "${appSchema}" TO "${appRole}";`,
  ];
}

/**
 * Applies least-privilege PostgreSQL store role grants when the active DB connection
 * has CREATEROLE / schema-grant privileges; returns a typed non-applied status when
 * running under a restricted managed role.
 */
export async function bootstrapLeastPrivilegeStoreRoles(
  prisma: PrismaService,
  params: {
    controlPlaneSchema: string;
    appDataSchema?: string;
    controlPlaneRole: string;
    appDataRole: string;
  },
): Promise<StoreRoleBootstrapResult> {
  const statements = buildLeastPrivilegeStoreRoleStatements(params);
  try {
    for (const stmt of statements) {
      await prisma.$executeRawUnsafe(stmt);
    }
    return {
      applied: true,
      controlPlaneRole: params.controlPlaneRole,
      appDataRole: params.appDataRole,
    };
  } catch (err) {
    const code = (err as { code?: string; meta?: { code?: string } })?.meta?.code
      ?? (err as { code?: string })?.code;
    if (code === '42501') {
      return {
        applied: false,
        controlPlaneRole: params.controlPlaneRole,
        appDataRole: params.appDataRole,
        reasonCode: 'INSUFFICIENT_ROLE_PRIVILEGE',
      };
    }
    throw err;
  }
}
