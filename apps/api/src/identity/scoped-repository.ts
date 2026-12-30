import { Injectable } from '@nestjs/common';
import type {
  BotMembershipRecord,
  BotRecord,
  BotSetupGrantRecord,
  CheckpointProfileRecord,
  ControlPlaneState,
  CredentialRefRecord,
  P0Platform,
  PlatformIdentityRecord,
  PlatformInstallationRecord,
  SessionRecord,
  SessionSourceKind,
  StorageProfileRecord,
  TenantRecord,
  UserRecord,
  WebSessionRecord,
} from './types';

/**
 * In-memory tenant-scoped control-plane repository mirroring the 13 P0 tables.
 * Read and denied paths must never mutate repository state.
 */
@Injectable()
export class ControlPlaneRepository {
  private readonly state: ControlPlaneState = {
    tenants: [],
    users: [],
    platformIdentities: [],
    platformApplicationInstallations: [],
    bots: [],
    botMemberships: [],
    botSetupGrants: [],
    sessions: [],
    webSessions: [],
    credentialRefs: [],
    storageProfiles: [],
    checkpointProfiles: [],
    securityAudit: [],
    processedSourceEvents: [],
  };

  snapshot(): ControlPlaneState {
    return structuredClone(this.state);
  }

  findUserById(userId: string): UserRecord | undefined {
    return this.state.users.find((u) => u.id === userId);
  }

  insertUser(user: UserRecord): UserRecord {
    this.state.users.push(user);
    return user;
  }

  findPlatformIdentity(
    platform: P0Platform,
    platformUserId: string,
  ): PlatformIdentityRecord | undefined {
    return this.state.platformIdentities.find(
      (pi) => pi.platform === platform && pi.platformUserId === platformUserId,
    );
  }

  findPlatformIdentityByUser(
    userId: string,
    platform: P0Platform,
  ): PlatformIdentityRecord | undefined {
    return this.state.platformIdentities.find(
      (pi) => pi.userId === userId && pi.platform === platform,
    );
  }

  insertPlatformIdentity(record: PlatformIdentityRecord): PlatformIdentityRecord {
    this.state.platformIdentities.push(record);
    return record;
  }

  findTenantById(tenantId: string): TenantRecord | undefined {
    return this.state.tenants.find((t) => t.id === tenantId);
  }

  insertTenant(tenant: TenantRecord): TenantRecord {
    this.state.tenants.push(tenant);
    return tenant;
  }

  findInstallationByPlatformApp(
    platform: P0Platform,
    applicationRef: string,
  ): PlatformInstallationRecord | undefined {
    return this.state.platformApplicationInstallations.find(
      (i) => i.platform === platform && i.applicationRef === applicationRef,
    );
  }

  findInstallationById(installationId: string): PlatformInstallationRecord | undefined {
    return this.state.platformApplicationInstallations.find((i) => i.id === installationId);
  }

  insertInstallation(record: PlatformInstallationRecord): PlatformInstallationRecord {
    this.state.platformApplicationInstallations.push(record);
    return record;
  }

  findBotById(botId: string): BotRecord | undefined {
    return this.state.bots.find((b) => b.id === botId);
  }

  findBotByScopedId(botId: string, tenantId: string): BotRecord | undefined {
    return this.state.bots.find((b) => b.id === botId && b.tenantId === tenantId);
  }

  insertBot(bot: BotRecord): BotRecord {
    this.state.bots.push(bot);
    return bot;
  }

  findMembership(botId: string, userId: string): BotMembershipRecord | undefined {
    return this.state.botMemberships.find((m) => m.botId === botId && m.userId === userId);
  }

  hasActiveMembershipInTenant(userId: string, tenantId: string): boolean {
    return this.state.botMemberships.some(
      (m) => m.userId === userId && m.tenantId === tenantId && m.status === 'ACTIVE',
    );
  }

  hasActiveAdminInTenant(userId: string, tenantId: string): boolean {
    return this.state.botMemberships.some(
      (m) =>
        m.userId === userId &&
        m.tenantId === tenantId &&
        m.status === 'ACTIVE' &&
        m.role === 'ADMIN',
    );
  }

  hasActiveSetupGrant(botId: string, userId: string, nowMs: number): boolean {
    return this.state.botSetupGrants.some((g) => {
      if (g.botId !== botId || g.granteeUserId !== userId) return false;
      if (g.capability !== 'community_bot.setup') return false;
      if (g.status !== 'ACTIVE' || g.revokedAt !== null) return false;
      if (g.expiresAt !== null && nowMs >= Date.parse(g.expiresAt)) return false;
      return true;
    });
  }

  upsertMembership(record: BotMembershipRecord): BotMembershipRecord {
    const existing = this.findMembership(record.botId, record.userId);
    if (existing) {
      existing.role = record.role;
      existing.status = record.status;
      existing.updatedAt = record.updatedAt;
      return existing;
    }
    this.state.botMemberships.push(record);
    return record;
  }

  listSetupGrants(botId: string, granteeUserId: string): BotSetupGrantRecord[] {
    return this.state.botSetupGrants.filter(
      (g) => g.botId === botId && g.granteeUserId === granteeUserId,
    );
  }

  insertSetupGrant(grant: BotSetupGrantRecord): BotSetupGrantRecord {
    this.state.botSetupGrants.push(grant);
    return grant;
  }

  findSessionByScope(
    botId: string,
    platform: P0Platform,
    sourceKind: SessionSourceKind,
    sourceRef: string,
  ): SessionRecord | undefined {
    return this.state.sessions.find(
      (s) =>
        s.botId === botId &&
        s.platform === platform &&
        s.sourceKind === sourceKind &&
        s.sourceRef === sourceRef,
    );
  }

  insertSession(session: SessionRecord): SessionRecord {
    this.state.sessions.push(session);
    return session;
  }

  hasProcessedSourceEvent(sessionId: string, sourceEventKey: string): boolean {
    return this.state.processedSourceEvents.some(
      (evt) => evt.sessionId === sessionId && evt.sourceEventKey === sourceEventKey,
    );
  }

  recordProcessedSourceEvent(sessionId: string, sourceEventKey: string, recordedAt: string): void {
    this.state.processedSourceEvents.push({ sessionId, sourceEventKey, recordedAt });
  }

  findWebSessionByTokenHash(tokenHash: string): WebSessionRecord | undefined {
    return this.state.webSessions.find((ws) => ws.tokenHash === tokenHash);
  }

  findWebSessionById(sessionId: string): WebSessionRecord | undefined {
    return this.state.webSessions.find((ws) => ws.id === sessionId);
  }

  insertWebSession(session: WebSessionRecord): WebSessionRecord {
    this.state.webSessions.push(session);
    return session;
  }

  findCredentialRefById(credentialId: string): CredentialRefRecord | undefined {
    return this.state.credentialRefs.find((c) => c.id === credentialId);
  }

  insertCredentialRef(record: CredentialRefRecord): CredentialRefRecord {
    this.state.credentialRefs.push(record);
    return record;
  }

  findStorageProfileByTenant(tenantId: string): StorageProfileRecord | undefined {
    return this.state.storageProfiles.find((sp) => sp.tenantId === tenantId);
  }

  insertStorageProfile(profile: StorageProfileRecord): StorageProfileRecord {
    this.state.storageProfiles.push(profile);
    return profile;
  }

  findCheckpointProfileByTenant(tenantId: string): CheckpointProfileRecord | undefined {
    return this.state.checkpointProfiles.find((cp) => cp.tenantId === tenantId);
  }

  insertCheckpointProfile(profile: CheckpointProfileRecord): CheckpointProfileRecord {
    this.state.checkpointProfiles.push(profile);
    return profile;
  }
}
