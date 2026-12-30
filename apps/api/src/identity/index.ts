export { ControlPlaneRepository } from './scoped-repository';
export { AuthorizationService } from './authorization.service';
export { IdentityService } from './identity.service';
export { AuthController } from './auth.controller';
export { PrismaService } from './prisma.service';
export { PrismaControlPlaneRepository } from './prisma-repository';
export type {
  PrismaInstallDiscordInput,
  PrismaGrantSetupInput,
  PrismaRevokeSetupInput,
  PrismaUpdateBotConfigInput,
  PrismaResolveSessionInput,
} from './prisma-repository';
export { IdentityError, buildErrorResponse } from './errors';
export type {
  AppRole,
  AuthMeResponse,
  BotMembershipRecord,
  BotRecord,
  BotSetupGrantRecord,
  BotStatus,
  CheckpointBackend,
  CheckpointMode,
  CheckpointPlacement,
  CheckpointProfileRecord,
  CheckpointStatus,
  ControlPlaneState,
  CredentialRefRecord,
  ErrorResponse,
  FieldError,
  P0ExecutionMode,
  P0Platform,
  PlatformIdentityRecord,
  PlatformInstallationRecord,
  SecurityAuditRecord,
  SessionEventDedupRecord,
  SessionRecord,
  SessionSourceKind,
  SetupGrantStatus,
  StorageLocation,
  StorageProfileRecord,
  StorageStatus,
  TenantRecord,
  UserRecord,
  WebSessionRecord,
} from './types';
