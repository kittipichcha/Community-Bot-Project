# AUTO-GENERATED FILE — DO NOT EDIT DIRECTLY. Source: packages/contracts
from __future__ import annotations

from dataclasses import dataclass, field, is_dataclass
from enum import Enum
from typing import Any, Literal, Optional, Union


def _serialize_value(value: Any) -> Any:
    if isinstance(value, Enum):
        return value.value
    if is_dataclass(value) and not isinstance(value, type):
        return value.to_dict()
    if isinstance(value, (list, tuple)):
        return [_serialize_value(item) for item in value]
    if isinstance(value, dict):
        return {k: _serialize_value(v) for k, v in value.items()}
    return value

class Platform(str, Enum):
    DISCORD = "DISCORD"
    LINE = "LINE"
    GMAIL = "GMAIL"
    GOOGLE_CALENDAR = "GOOGLE_CALENDAR"
    GITHUB = "GITHUB"

class P0Platform(str, Enum):
    DISCORD = "DISCORD"

class ReleaseGate(str, Enum):
    P0 = "P0"
    P1 = "P1"
    P2 = "P2"
    P3A = "P3A"
    P3B = "P3B"
    P3C = "P3C"
    P4 = "P4"
    ICEBOX = "ICEBOX"
    RETIRED = "RETIRED"

class AppRole(str, Enum):
    ADMIN = "ADMIN"
    MEMBER = "MEMBER"

class BotStatus(str, Enum):
    UNCONFIGURED = "UNCONFIGURED"
    PENDING_STORAGE = "PENDING_STORAGE"
    READY = "READY"
    STOPPED = "STOPPED"
    DELETING = "DELETING"
    REMOVED = "REMOVED"
    SETUP_DISABLED = "SETUP_DISABLED"

class RequestStatus(str, Enum):
    QUEUED = "QUEUED"
    RUNNING = "RUNNING"
    PAUSE_REQUESTED = "PAUSE_REQUESTED"
    PAUSED = "PAUSED"
    CANCEL_REQUESTED = "CANCEL_REQUESTED"
    CANCELLED = "CANCELLED"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"
    EXPIRED = "EXPIRED"
    REJECTED = "REJECTED"
    RECOVERY_REQUIRED = "RECOVERY_REQUIRED"

class AllReleaseRequestStatus(str, Enum):
    QUEUED = "QUEUED"
    RUNNING = "RUNNING"
    PAUSE_REQUESTED = "PAUSE_REQUESTED"
    PAUSED = "PAUSED"
    CANCEL_REQUESTED = "CANCEL_REQUESTED"
    CANCELLED = "CANCELLED"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"
    EXPIRED = "EXPIRED"
    REJECTED = "REJECTED"
    RECOVERY_REQUIRED = "RECOVERY_REQUIRED"
    WAITING_APPROVAL = "WAITING_APPROVAL"

class ExecutionMode(str, Enum):
    SIMPLE = "SIMPLE"
    EXTERNAL_AGENT = "EXTERNAL_AGENT"
    HYBRID = "HYBRID"
    MULTI_AGENT = "MULTI_AGENT"

class P0ExecutionMode(str, Enum):
    SIMPLE = "SIMPLE"

class AgentRole(str, Enum):
    SIMPLE = "SIMPLE"
    ORCHESTRATOR = "ORCHESTRATOR"
    REVIEWER = "REVIEWER"
    DISCORD = "DISCORD"
    LINE = "LINE"
    GMAIL = "GMAIL"
    GOOGLE_CALENDAR = "GOOGLE_CALENDAR"
    GITHUB = "GITHUB"

class P0AgentRole(str, Enum):
    SIMPLE = "SIMPLE"

class FundingSource(str, Enum):
    PROJECT_FUNDED = "PROJECT_FUNDED"
    BYOK = "BYOK"

class AllReleaseFundingSource(str, Enum):
    PROJECT_FUNDED = "PROJECT_FUNDED"
    BYOK = "BYOK"
    CHATGPT_PLAN = "CHATGPT_PLAN"
    CLAUDE_SUBSCRIPTION = "CLAUDE_SUBSCRIPTION"

class Audience(str, Enum):
    PRIVATE = "PRIVATE"
    GROUP = "GROUP"

class ConnectedAccountStatus(str, Enum):
    ACTIVE = "ACTIVE"
    REVOKED = "REVOKED"
    AUTH_REQUIRED = "AUTH_REQUIRED"
    UNAVAILABLE = "UNAVAILABLE"

class StorageLocation(str, Enum):
    HOSTED = "HOSTED"
    USER_CLOUD = "USER_CLOUD"
    USER_LOCAL = "USER_LOCAL"

class StorageStatus(str, Enum):
    PENDING = "PENDING"
    READY = "READY"
    UNAVAILABLE = "UNAVAILABLE"

class CheckpointMode(str, Enum):
    OFF = "OFF"
    METADATA_ONLY = "METADATA_ONLY"
    FULL_CONTENT = "FULL_CONTENT"

class P0CheckpointMode(str, Enum):
    OFF = "OFF"
    METADATA_ONLY = "METADATA_ONLY"

class CheckpointBackend(str, Enum):
    POSTGRESQL = "POSTGRESQL"

class CheckpointPlacement(str, Enum):
    SHARED_APP_SCHEMA = "SHARED_APP_SCHEMA"
    DEDICATED = "DEDICATED"

class CheckpointStatus(str, Enum):
    OFF = "OFF"
    PENDING = "PENDING"
    READY = "READY"
    UNAVAILABLE = "UNAVAILABLE"

class TracingExportMode(str, Enum):
    OFF = "OFF"
    METADATA_ONLY = "METADATA_ONLY"

class CommandSyncStatus(str, Enum):
    PENDING = "PENDING"
    SYNCED = "SYNCED"
    FALLBACK = "FALLBACK"

class SetupGrantStatus(str, Enum):
    ACTIVE = "ACTIVE"
    REVOKED = "REVOKED"
    NONE = "NONE"
    EXPIRED = "EXPIRED"

class SetupGrantOperation(str, Enum):
    GRANT = "GRANT"
    REVOKE = "REVOKE"

class HistoryConsentDecisionAction(str, Enum):
    ALLOW = "ALLOW"
    DECLINE = "DECLINE"
    WITHDRAW = "WITHDRAW"

class HistoryConsentDecisionState(str, Enum):
    ALLOW = "ALLOW"
    DECLINE = "DECLINE"
    WITHDRAWN = "WITHDRAWN"

class HistoryConsentEffectiveState(str, Enum):
    DISABLED = "DISABLED"
    PENDING = "PENDING"
    ENABLED = "ENABLED"

class InvitationStatus(str, Enum):
    ISSUED = "ISSUED"
    ACTIVE = "ACTIVE"
    CONSUMED = "CONSUMED"
    EXPIRED = "EXPIRED"
    REVOKED = "REVOKED"

class FormAction(str, Enum):
    SETUP = "SETUP"
    GUILD_BOOTSTRAP = "GUILD_BOOTSTRAP"
    DM_ENROLLMENT = "DM_ENROLLMENT"
    MODEL_CONFIG = "MODEL_CONFIG"
    STORAGE_CONFIG = "STORAGE_CONFIG"
    HISTORY_CONSENT = "HISTORY_CONSENT"
    APPROVAL = "APPROVAL"
    ACCOUNT_CONSENT = "ACCOUNT_CONSENT"
    BOT_CONNECTION = "BOT_CONNECTION"
    PEOPLE_EDIT = "PEOPLE_EDIT"
    TRIGGER_POLICY = "TRIGGER_POLICY"
    DELETION = "DELETION"
    TOOL_GRANT = "TOOL_GRANT"

class P0CreateFormAction(str, Enum):
    SETUP = "SETUP"
    MODEL_CONFIG = "MODEL_CONFIG"
    STORAGE_CONFIG = "STORAGE_CONFIG"

class P0FormAction(str, Enum):
    SETUP = "SETUP"
    GUILD_BOOTSTRAP = "GUILD_BOOTSTRAP"
    DM_ENROLLMENT = "DM_ENROLLMENT"
    MODEL_CONFIG = "MODEL_CONFIG"
    STORAGE_CONFIG = "STORAGE_CONFIG"
    HISTORY_CONSENT = "HISTORY_CONSENT"

class ErrorReportCategory(str, Enum):
    CONNECTION = "CONNECTION"
    BEHAVIOR = "BEHAVIOR"
    RESPONSE = "RESPONSE"
    PERMISSION = "PERMISSION"
    OTHER = "OTHER"

class ProviderOutcome(str, Enum):
    ACCEPTED = "ACCEPTED"
    COMPLETED = "COMPLETED"
    RETRYABLE_FAILURE = "RETRYABLE_FAILURE"
    PERMANENT_FAILURE = "PERMANENT_FAILURE"
    UNKNOWN = "UNKNOWN"

class ActionLedgerState(str, Enum):
    QUEUED = "QUEUED"
    CLAIMED = "CLAIMED"
    EXECUTING = "EXECUTING"
    SUCCEEDED = "SUCCEEDED"
    FAILED = "FAILED"
    UNCERTAIN = "UNCERTAIN"
    CANCELLED = "CANCELLED"

class CacheStatus(str, Enum):
    HIT = "HIT"
    MISS = "MISS"
    UNSUPPORTED = "UNSUPPORTED"
    UNKNOWN = "UNKNOWN"

class CacheCapabilityStatus(str, Enum):
    SUPPORTED = "supported"
    UNSUPPORTED = "unsupported"
    UNKNOWN = "unknown"

class NotificationSeverity(str, Enum):
    INFO = "INFO"
    WARNING = "WARNING"
    ERROR = "ERROR"
    RECOVERY = "RECOVERY"

class NotificationDeliveryStatus(str, Enum):
    PENDING = "PENDING"
    DELIVERED = "DELIVERED"
    UNKNOWN = "UNKNOWN"
    FAILED = "FAILED"

class AuthorizationSource(str, Enum):
    SYSTEM_AUTHORIZED = "SYSTEM_AUTHORIZED"
    EXPLICIT_APPROVAL = "EXPLICIT_APPROVAL"
    TRIGGER_POLICY = "TRIGGER_POLICY"

class OriginPrincipalType(str, Enum):
    USER = "USER"
    BOT = "BOT"
    SERVICE = "SERVICE"

class ExposureScope(str, Enum):
    PUBLIC = "public"
    INTERNAL = "internal"
    MODEL_VISIBLE = "model_visible"

@dataclass(frozen=True)
class EmptyRequest:
    pass

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "EmptyRequest":
        return cls()

    def to_dict(self) -> dict[str, Any]:
        return {}

@dataclass(frozen=True)
class FieldError:
    field: str
    message: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "FieldError":
        kwargs: dict[str, Any] = {}
        if "field" in data:
            kwargs["field"] = data["field"]
        if "message" in data:
            kwargs["message"] = data["message"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["field"] = _serialize_value(getattr(self, "field"))
        out["message"] = _serialize_value(getattr(self, "message"))
        return out

@dataclass(frozen=True)
class ErrorResponse:
    code: str
    message: str
    field_errors: list[FieldError]
    trace_id: str
    retryable: bool
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "ErrorResponse":
        kwargs: dict[str, Any] = {}
        if "code" in data:
            kwargs["code"] = data["code"]
        if "message" in data:
            kwargs["message"] = data["message"]
        if "field_errors" in data:
            kwargs["field_errors"] = [FieldError.from_dict(x) if isinstance(x, dict) else x for x in data["field_errors"]] if data["field_errors"] is not None else None
        if "trace_id" in data:
            kwargs["trace_id"] = data["trace_id"]
        if "retryable" in data:
            kwargs["retryable"] = data["retryable"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["code"] = _serialize_value(getattr(self, "code"))
        out["message"] = _serialize_value(getattr(self, "message"))
        out["field_errors"] = _serialize_value(getattr(self, "field_errors"))
        out["trace_id"] = _serialize_value(getattr(self, "trace_id"))
        out["retryable"] = _serialize_value(getattr(self, "retryable"))
        return out

@dataclass(frozen=True)
class RedirectLocationHeader:
    Location: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "RedirectLocationHeader":
        kwargs: dict[str, Any] = {}
        if "Location" in data:
            kwargs["Location"] = data["Location"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["Location"] = _serialize_value(getattr(self, "Location"))
        return out

@dataclass(frozen=True)
class UserInfo:
    user_ref: str
    display_name: Optional[str]
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "UserInfo":
        kwargs: dict[str, Any] = {}
        if "user_ref" in data:
            kwargs["user_ref"] = data["user_ref"]
        if "display_name" in data:
            kwargs["display_name"] = data["display_name"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["user_ref"] = _serialize_value(getattr(self, "user_ref"))
        out["display_name"] = _serialize_value(getattr(self, "display_name"))
        return out

@dataclass(frozen=True)
class AuthMeResponse:
    user_ref: str
    display_name: Optional[str]
    platform: str
    expires_at: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "AuthMeResponse":
        kwargs: dict[str, Any] = {}
        if "user_ref" in data:
            kwargs["user_ref"] = data["user_ref"]
        if "display_name" in data:
            kwargs["display_name"] = data["display_name"]
        if "platform" in data:
            kwargs["platform"] = data["platform"]
        if "expires_at" in data:
            kwargs["expires_at"] = data["expires_at"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["user_ref"] = _serialize_value(getattr(self, "user_ref"))
        out["display_name"] = _serialize_value(getattr(self, "display_name"))
        out["platform"] = _serialize_value(getattr(self, "platform"))
        out["expires_at"] = _serialize_value(getattr(self, "expires_at"))
        return out

@dataclass(frozen=True)
class PageMeta:
    next_cursor: Optional[str]
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "PageMeta":
        kwargs: dict[str, Any] = {}
        if "next_cursor" in data:
            kwargs["next_cursor"] = data["next_cursor"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["next_cursor"] = _serialize_value(getattr(self, "next_cursor"))
        return out

@dataclass(frozen=True)
class ModelCacheCapability:
    status: CacheCapabilityStatus
    policy_controls: list[str]
    retention_support: Optional[str]
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "ModelCacheCapability":
        kwargs: dict[str, Any] = {}
        if "status" in data:
            kwargs["status"] = data["status"]
        if "policy_controls" in data:
            kwargs["policy_controls"] = data["policy_controls"]
        if "retention_support" in data:
            kwargs["retention_support"] = data["retention_support"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["status"] = _serialize_value(getattr(self, "status"))
        out["policy_controls"] = _serialize_value(getattr(self, "policy_controls"))
        out["retention_support"] = _serialize_value(getattr(self, "retention_support"))
        return out

@dataclass(frozen=True)
class ModelSummary:
    provider: str
    model_id: str
    model_name: str
    role: str
    credential_configured: bool
    cache_capability: Optional[ModelCacheCapability] = None
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "ModelSummary":
        kwargs: dict[str, Any] = {}
        if "provider" in data:
            kwargs["provider"] = data["provider"]
        if "model_id" in data:
            kwargs["model_id"] = data["model_id"]
        if "model_name" in data:
            kwargs["model_name"] = data["model_name"]
        if "role" in data:
            kwargs["role"] = data["role"]
        if "credential_configured" in data:
            kwargs["credential_configured"] = data["credential_configured"]
        if "cache_capability" in data:
            val = data["cache_capability"]
            kwargs["cache_capability"] = ModelCacheCapability.from_dict(val) if isinstance(val, dict) else val
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["provider"] = _serialize_value(getattr(self, "provider"))
        out["model_id"] = _serialize_value(getattr(self, "model_id"))
        out["model_name"] = _serialize_value(getattr(self, "model_name"))
        out["role"] = _serialize_value(getattr(self, "role"))
        out["credential_configured"] = _serialize_value(getattr(self, "credential_configured"))
        val_cache_capability = getattr(self, "cache_capability")
        if val_cache_capability is not None or "cache_capability" in self._present_keys:
            out["cache_capability"] = _serialize_value(val_cache_capability)
        return out

@dataclass(frozen=True)
class BotSummary:
    bot_id: str
    name: str
    platform: Platform
    conversation_label: str
    status: BotStatus
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "BotSummary":
        kwargs: dict[str, Any] = {}
        if "bot_id" in data:
            kwargs["bot_id"] = data["bot_id"]
        if "name" in data:
            kwargs["name"] = data["name"]
        if "platform" in data:
            kwargs["platform"] = data["platform"]
        if "conversation_label" in data:
            kwargs["conversation_label"] = data["conversation_label"]
        if "status" in data:
            kwargs["status"] = data["status"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["bot_id"] = _serialize_value(getattr(self, "bot_id"))
        out["name"] = _serialize_value(getattr(self, "name"))
        out["platform"] = _serialize_value(getattr(self, "platform"))
        out["conversation_label"] = _serialize_value(getattr(self, "conversation_label"))
        out["status"] = _serialize_value(getattr(self, "status"))
        return out

@dataclass(frozen=True)
class BotCapabilities:
    can_setup: bool
    can_manage_setup_permissions: bool
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "BotCapabilities":
        kwargs: dict[str, Any] = {}
        if "can_setup" in data:
            kwargs["can_setup"] = data["can_setup"]
        if "can_manage_setup_permissions" in data:
            kwargs["can_manage_setup_permissions"] = data["can_manage_setup_permissions"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["can_setup"] = _serialize_value(getattr(self, "can_setup"))
        out["can_manage_setup_permissions"] = _serialize_value(getattr(self, "can_manage_setup_permissions"))
        return out

@dataclass(frozen=True)
class BotListItem:
    bot_id: str
    name: str
    platform: Platform
    conversation_label: str
    status: BotStatus
    can_setup: bool
    can_manage_setup_permissions: bool
    model: Optional[ModelSummary]
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "BotListItem":
        kwargs: dict[str, Any] = {}
        if "bot_id" in data:
            kwargs["bot_id"] = data["bot_id"]
        if "name" in data:
            kwargs["name"] = data["name"]
        if "platform" in data:
            kwargs["platform"] = data["platform"]
        if "conversation_label" in data:
            kwargs["conversation_label"] = data["conversation_label"]
        if "status" in data:
            kwargs["status"] = data["status"]
        if "can_setup" in data:
            kwargs["can_setup"] = data["can_setup"]
        if "can_manage_setup_permissions" in data:
            kwargs["can_manage_setup_permissions"] = data["can_manage_setup_permissions"]
        if "model" in data:
            val = data["model"]
            kwargs["model"] = ModelSummary.from_dict(val) if isinstance(val, dict) else val
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["bot_id"] = _serialize_value(getattr(self, "bot_id"))
        out["name"] = _serialize_value(getattr(self, "name"))
        out["platform"] = _serialize_value(getattr(self, "platform"))
        out["conversation_label"] = _serialize_value(getattr(self, "conversation_label"))
        out["status"] = _serialize_value(getattr(self, "status"))
        out["can_setup"] = _serialize_value(getattr(self, "can_setup"))
        out["can_manage_setup_permissions"] = _serialize_value(getattr(self, "can_manage_setup_permissions"))
        out["model"] = _serialize_value(getattr(self, "model"))
        return out

@dataclass(frozen=True)
class BotListPage:
    next_cursor: Optional[str]
    items: list[BotListItem]
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "BotListPage":
        kwargs: dict[str, Any] = {}
        if "next_cursor" in data:
            kwargs["next_cursor"] = data["next_cursor"]
        if "items" in data:
            kwargs["items"] = [BotListItem.from_dict(x) if isinstance(x, dict) else x for x in data["items"]] if data["items"] is not None else None
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["next_cursor"] = _serialize_value(getattr(self, "next_cursor"))
        out["items"] = _serialize_value(getattr(self, "items"))
        return out

@dataclass(frozen=True)
class RequestCounts:
    queued: int
    running: int
    waiting_approval: int
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "RequestCounts":
        kwargs: dict[str, Any] = {}
        if "queued" in data:
            kwargs["queued"] = data["queued"]
        if "running" in data:
            kwargs["running"] = data["running"]
        if "waiting_approval" in data:
            kwargs["waiting_approval"] = data["waiting_approval"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["queued"] = _serialize_value(getattr(self, "queued"))
        out["running"] = _serialize_value(getattr(self, "running"))
        out["waiting_approval"] = _serialize_value(getattr(self, "waiting_approval"))
        return out

@dataclass(frozen=True)
class ApprovalCounts:
    pending: int
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "ApprovalCounts":
        kwargs: dict[str, Any] = {}
        if "pending" in data:
            kwargs["pending"] = data["pending"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["pending"] = _serialize_value(getattr(self, "pending"))
        return out

@dataclass(frozen=True)
class FeatureSummary:
    enabled: bool
    release: ReleaseGate
    count: Optional[int]
    reason_code: Optional[str]
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "FeatureSummary":
        kwargs: dict[str, Any] = {}
        if "enabled" in data:
            kwargs["enabled"] = data["enabled"]
        if "release" in data:
            kwargs["release"] = data["release"]
        if "count" in data:
            kwargs["count"] = data["count"]
        if "reason_code" in data:
            kwargs["reason_code"] = data["reason_code"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["enabled"] = _serialize_value(getattr(self, "enabled"))
        out["release"] = _serialize_value(getattr(self, "release"))
        out["count"] = _serialize_value(getattr(self, "count"))
        out["reason_code"] = _serialize_value(getattr(self, "reason_code"))
        return out

@dataclass(frozen=True)
class SafeScope:
    platforms: list[str]
    tool_ids: list[str]
    operations: list[str]
    resource_labels: list[str]
    audience: Audience
    expires_at: Optional[str]
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "SafeScope":
        kwargs: dict[str, Any] = {}
        if "platforms" in data:
            kwargs["platforms"] = data["platforms"]
        if "tool_ids" in data:
            kwargs["tool_ids"] = data["tool_ids"]
        if "operations" in data:
            kwargs["operations"] = data["operations"]
        if "resource_labels" in data:
            kwargs["resource_labels"] = data["resource_labels"]
        if "audience" in data:
            kwargs["audience"] = data["audience"]
        if "expires_at" in data:
            kwargs["expires_at"] = data["expires_at"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["platforms"] = _serialize_value(getattr(self, "platforms"))
        out["tool_ids"] = _serialize_value(getattr(self, "tool_ids"))
        out["operations"] = _serialize_value(getattr(self, "operations"))
        out["resource_labels"] = _serialize_value(getattr(self, "resource_labels"))
        out["audience"] = _serialize_value(getattr(self, "audience"))
        out["expires_at"] = _serialize_value(getattr(self, "expires_at"))
        return out

@dataclass(frozen=True)
class SafePreviewChange:
    field: str
    value_masked: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "SafePreviewChange":
        kwargs: dict[str, Any] = {}
        if "field" in data:
            kwargs["field"] = data["field"]
        if "value_masked" in data:
            kwargs["value_masked"] = data["value_masked"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["field"] = _serialize_value(getattr(self, "field"))
        out["value_masked"] = _serialize_value(getattr(self, "value_masked"))
        return out

@dataclass(frozen=True)
class SafePreview:
    action_label: str
    target_label: str
    changes: list[SafePreviewChange]
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "SafePreview":
        kwargs: dict[str, Any] = {}
        if "action_label" in data:
            kwargs["action_label"] = data["action_label"]
        if "target_label" in data:
            kwargs["target_label"] = data["target_label"]
        if "changes" in data:
            kwargs["changes"] = [SafePreviewChange.from_dict(x) if isinstance(x, dict) else x for x in data["changes"]] if data["changes"] is not None else None
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["action_label"] = _serialize_value(getattr(self, "action_label"))
        out["target_label"] = _serialize_value(getattr(self, "target_label"))
        out["changes"] = _serialize_value(getattr(self, "changes"))
        return out

@dataclass(frozen=True)
class SafeLogEvent:
    timestamp: str
    level: str
    service: str
    event_type: str
    trace_id: str
    reason_code: Optional[str]
    safe_metadata: dict[str, Any]
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "SafeLogEvent":
        kwargs: dict[str, Any] = {}
        if "timestamp" in data:
            kwargs["timestamp"] = data["timestamp"]
        if "level" in data:
            kwargs["level"] = data["level"]
        if "service" in data:
            kwargs["service"] = data["service"]
        if "event_type" in data:
            kwargs["event_type"] = data["event_type"]
        if "trace_id" in data:
            kwargs["trace_id"] = data["trace_id"]
        if "reason_code" in data:
            kwargs["reason_code"] = data["reason_code"]
        if "safe_metadata" in data:
            kwargs["safe_metadata"] = data["safe_metadata"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["timestamp"] = _serialize_value(getattr(self, "timestamp"))
        out["level"] = _serialize_value(getattr(self, "level"))
        out["service"] = _serialize_value(getattr(self, "service"))
        out["event_type"] = _serialize_value(getattr(self, "event_type"))
        out["trace_id"] = _serialize_value(getattr(self, "trace_id"))
        out["reason_code"] = _serialize_value(getattr(self, "reason_code"))
        out["safe_metadata"] = _serialize_value(getattr(self, "safe_metadata"))
        return out

@dataclass(frozen=True)
class ConnectionSummary:
    connection_id: str
    bot_label: str
    status: str
    scope: SafeScope
    expires_at: Optional[str]
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "ConnectionSummary":
        kwargs: dict[str, Any] = {}
        if "connection_id" in data:
            kwargs["connection_id"] = data["connection_id"]
        if "bot_label" in data:
            kwargs["bot_label"] = data["bot_label"]
        if "status" in data:
            kwargs["status"] = data["status"]
        if "scope" in data:
            val = data["scope"]
            kwargs["scope"] = SafeScope.from_dict(val) if isinstance(val, dict) else val
        if "expires_at" in data:
            kwargs["expires_at"] = data["expires_at"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["connection_id"] = _serialize_value(getattr(self, "connection_id"))
        out["bot_label"] = _serialize_value(getattr(self, "bot_label"))
        out["status"] = _serialize_value(getattr(self, "status"))
        out["scope"] = _serialize_value(getattr(self, "scope"))
        out["expires_at"] = _serialize_value(getattr(self, "expires_at"))
        return out

@dataclass(frozen=True)
class ConnectionAggregateSummary:
    enabled: bool
    incoming: list[ConnectionSummary]
    outgoing: list[ConnectionSummary]
    pending_count: Optional[int]
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "ConnectionAggregateSummary":
        kwargs: dict[str, Any] = {}
        if "enabled" in data:
            kwargs["enabled"] = data["enabled"]
        if "incoming" in data:
            kwargs["incoming"] = [ConnectionSummary.from_dict(x) if isinstance(x, dict) else x for x in data["incoming"]] if data["incoming"] is not None else None
        if "outgoing" in data:
            kwargs["outgoing"] = [ConnectionSummary.from_dict(x) if isinstance(x, dict) else x for x in data["outgoing"]] if data["outgoing"] is not None else None
        if "pending_count" in data:
            kwargs["pending_count"] = data["pending_count"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["enabled"] = _serialize_value(getattr(self, "enabled"))
        out["incoming"] = _serialize_value(getattr(self, "incoming"))
        out["outgoing"] = _serialize_value(getattr(self, "outgoing"))
        out["pending_count"] = _serialize_value(getattr(self, "pending_count"))
        return out

@dataclass(frozen=True)
class CommandSyncSummary:
    status: CommandSyncStatus
    reason_code: Optional[str]
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "CommandSyncSummary":
        kwargs: dict[str, Any] = {}
        if "status" in data:
            kwargs["status"] = data["status"]
        if "reason_code" in data:
            kwargs["reason_code"] = data["reason_code"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["status"] = _serialize_value(getattr(self, "status"))
        out["reason_code"] = _serialize_value(getattr(self, "reason_code"))
        return out

@dataclass(frozen=True)
class CacheUsageMetrics:
    cache_status: Optional[CacheStatus] = None
    input_tokens: Optional[int] = None
    cached_input_tokens: Optional[int] = None
    cache_write_tokens: Optional[int] = None
    cache_write_cost: Optional[float] = None
    estimated_cache_savings: Optional[float] = None
    ttft_ms: Optional[int] = None
    policy_revision: Optional[int] = None
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "CacheUsageMetrics":
        kwargs: dict[str, Any] = {}
        if "cache_status" in data:
            kwargs["cache_status"] = data["cache_status"]
        if "input_tokens" in data:
            kwargs["input_tokens"] = data["input_tokens"]
        if "cached_input_tokens" in data:
            kwargs["cached_input_tokens"] = data["cached_input_tokens"]
        if "cache_write_tokens" in data:
            kwargs["cache_write_tokens"] = data["cache_write_tokens"]
        if "cache_write_cost" in data:
            kwargs["cache_write_cost"] = data["cache_write_cost"]
        if "estimated_cache_savings" in data:
            kwargs["estimated_cache_savings"] = data["estimated_cache_savings"]
        if "ttft_ms" in data:
            kwargs["ttft_ms"] = data["ttft_ms"]
        if "policy_revision" in data:
            kwargs["policy_revision"] = data["policy_revision"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        val_cache_status = getattr(self, "cache_status")
        if val_cache_status is not None or "cache_status" in self._present_keys:
            out["cache_status"] = _serialize_value(val_cache_status)
        val_input_tokens = getattr(self, "input_tokens")
        if val_input_tokens is not None or "input_tokens" in self._present_keys:
            out["input_tokens"] = _serialize_value(val_input_tokens)
        val_cached_input_tokens = getattr(self, "cached_input_tokens")
        if val_cached_input_tokens is not None or "cached_input_tokens" in self._present_keys:
            out["cached_input_tokens"] = _serialize_value(val_cached_input_tokens)
        val_cache_write_tokens = getattr(self, "cache_write_tokens")
        if val_cache_write_tokens is not None or "cache_write_tokens" in self._present_keys:
            out["cache_write_tokens"] = _serialize_value(val_cache_write_tokens)
        val_cache_write_cost = getattr(self, "cache_write_cost")
        if val_cache_write_cost is not None or "cache_write_cost" in self._present_keys:
            out["cache_write_cost"] = _serialize_value(val_cache_write_cost)
        val_estimated_cache_savings = getattr(self, "estimated_cache_savings")
        if val_estimated_cache_savings is not None or "estimated_cache_savings" in self._present_keys:
            out["estimated_cache_savings"] = _serialize_value(val_estimated_cache_savings)
        val_ttft_ms = getattr(self, "ttft_ms")
        if val_ttft_ms is not None or "ttft_ms" in self._present_keys:
            out["ttft_ms"] = _serialize_value(val_ttft_ms)
        val_policy_revision = getattr(self, "policy_revision")
        if val_policy_revision is not None or "policy_revision" in self._present_keys:
            out["policy_revision"] = _serialize_value(val_policy_revision)
        return out

@dataclass(frozen=True)
class HealthComponent:
    name: str
    status: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "HealthComponent":
        kwargs: dict[str, Any] = {}
        if "name" in data:
            kwargs["name"] = data["name"]
        if "status" in data:
            kwargs["status"] = data["status"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["name"] = _serialize_value(getattr(self, "name"))
        out["status"] = _serialize_value(getattr(self, "status"))
        return out

@dataclass(frozen=True)
class HealthSummary:
    status: str
    components: list[HealthComponent]
    cache_status: Optional[CacheStatus] = None
    input_tokens: Optional[int] = None
    cached_input_tokens: Optional[int] = None
    cache_write_tokens: Optional[int] = None
    cache_write_cost: Optional[float] = None
    estimated_cache_savings: Optional[float] = None
    ttft_ms: Optional[int] = None
    policy_revision: Optional[int] = None
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "HealthSummary":
        kwargs: dict[str, Any] = {}
        if "status" in data:
            kwargs["status"] = data["status"]
        if "components" in data:
            kwargs["components"] = [HealthComponent.from_dict(x) if isinstance(x, dict) else x for x in data["components"]] if data["components"] is not None else None
        if "cache_status" in data:
            kwargs["cache_status"] = data["cache_status"]
        if "input_tokens" in data:
            kwargs["input_tokens"] = data["input_tokens"]
        if "cached_input_tokens" in data:
            kwargs["cached_input_tokens"] = data["cached_input_tokens"]
        if "cache_write_tokens" in data:
            kwargs["cache_write_tokens"] = data["cache_write_tokens"]
        if "cache_write_cost" in data:
            kwargs["cache_write_cost"] = data["cache_write_cost"]
        if "estimated_cache_savings" in data:
            kwargs["estimated_cache_savings"] = data["estimated_cache_savings"]
        if "ttft_ms" in data:
            kwargs["ttft_ms"] = data["ttft_ms"]
        if "policy_revision" in data:
            kwargs["policy_revision"] = data["policy_revision"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["status"] = _serialize_value(getattr(self, "status"))
        out["components"] = _serialize_value(getattr(self, "components"))
        val_cache_status = getattr(self, "cache_status")
        if val_cache_status is not None or "cache_status" in self._present_keys:
            out["cache_status"] = _serialize_value(val_cache_status)
        val_input_tokens = getattr(self, "input_tokens")
        if val_input_tokens is not None or "input_tokens" in self._present_keys:
            out["input_tokens"] = _serialize_value(val_input_tokens)
        val_cached_input_tokens = getattr(self, "cached_input_tokens")
        if val_cached_input_tokens is not None or "cached_input_tokens" in self._present_keys:
            out["cached_input_tokens"] = _serialize_value(val_cached_input_tokens)
        val_cache_write_tokens = getattr(self, "cache_write_tokens")
        if val_cache_write_tokens is not None or "cache_write_tokens" in self._present_keys:
            out["cache_write_tokens"] = _serialize_value(val_cache_write_tokens)
        val_cache_write_cost = getattr(self, "cache_write_cost")
        if val_cache_write_cost is not None or "cache_write_cost" in self._present_keys:
            out["cache_write_cost"] = _serialize_value(val_cache_write_cost)
        val_estimated_cache_savings = getattr(self, "estimated_cache_savings")
        if val_estimated_cache_savings is not None or "estimated_cache_savings" in self._present_keys:
            out["estimated_cache_savings"] = _serialize_value(val_estimated_cache_savings)
        val_ttft_ms = getattr(self, "ttft_ms")
        if val_ttft_ms is not None or "ttft_ms" in self._present_keys:
            out["ttft_ms"] = _serialize_value(val_ttft_ms)
        val_policy_revision = getattr(self, "policy_revision")
        if val_policy_revision is not None or "policy_revision" in self._present_keys:
            out["policy_revision"] = _serialize_value(val_policy_revision)
        return out

@dataclass(frozen=True)
class QuotaSummaryProjectFunded:
    funding_source: str
    runs_today: int
    runs_day_limit: int
    runs_month: int
    runs_month_limit: int
    spend_thb_month: float
    spend_thb_limit: float
    warning_threshold_reached: bool
    reset_at: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "QuotaSummaryProjectFunded":
        kwargs: dict[str, Any] = {}
        if "funding_source" in data:
            kwargs["funding_source"] = data["funding_source"]
        if "runs_today" in data:
            kwargs["runs_today"] = data["runs_today"]
        if "runs_day_limit" in data:
            kwargs["runs_day_limit"] = data["runs_day_limit"]
        if "runs_month" in data:
            kwargs["runs_month"] = data["runs_month"]
        if "runs_month_limit" in data:
            kwargs["runs_month_limit"] = data["runs_month_limit"]
        if "spend_thb_month" in data:
            kwargs["spend_thb_month"] = data["spend_thb_month"]
        if "spend_thb_limit" in data:
            kwargs["spend_thb_limit"] = data["spend_thb_limit"]
        if "warning_threshold_reached" in data:
            kwargs["warning_threshold_reached"] = data["warning_threshold_reached"]
        if "reset_at" in data:
            kwargs["reset_at"] = data["reset_at"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["funding_source"] = _serialize_value(getattr(self, "funding_source"))
        out["runs_today"] = _serialize_value(getattr(self, "runs_today"))
        out["runs_day_limit"] = _serialize_value(getattr(self, "runs_day_limit"))
        out["runs_month"] = _serialize_value(getattr(self, "runs_month"))
        out["runs_month_limit"] = _serialize_value(getattr(self, "runs_month_limit"))
        out["spend_thb_month"] = _serialize_value(getattr(self, "spend_thb_month"))
        out["spend_thb_limit"] = _serialize_value(getattr(self, "spend_thb_limit"))
        out["warning_threshold_reached"] = _serialize_value(getattr(self, "warning_threshold_reached"))
        out["reset_at"] = _serialize_value(getattr(self, "reset_at"))
        return out

@dataclass(frozen=True)
class QuotaSummaryByok:
    funding_source: str
    selected_model: str
    predicted_request_cost_thb: Optional[float]
    provider_status: Literal["AVAILABLE", "EXHAUSTED", "STALE", "UNKNOWN"]
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "QuotaSummaryByok":
        kwargs: dict[str, Any] = {}
        if "funding_source" in data:
            kwargs["funding_source"] = data["funding_source"]
        if "selected_model" in data:
            kwargs["selected_model"] = data["selected_model"]
        if "predicted_request_cost_thb" in data:
            kwargs["predicted_request_cost_thb"] = data["predicted_request_cost_thb"]
        if "provider_status" in data:
            kwargs["provider_status"] = data["provider_status"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["funding_source"] = _serialize_value(getattr(self, "funding_source"))
        out["selected_model"] = _serialize_value(getattr(self, "selected_model"))
        out["predicted_request_cost_thb"] = _serialize_value(getattr(self, "predicted_request_cost_thb"))
        out["provider_status"] = _serialize_value(getattr(self, "provider_status"))
        return out

@dataclass(frozen=True)
class HistoryConsentOverview:
    own_decision: Optional[HistoryConsentDecisionState]
    effective_state: HistoryConsentEffectiveState
    effective_at: Optional[str]
    policy_version: str
    revision: int
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "HistoryConsentOverview":
        kwargs: dict[str, Any] = {}
        if "own_decision" in data:
            kwargs["own_decision"] = data["own_decision"]
        if "effective_state" in data:
            kwargs["effective_state"] = data["effective_state"]
        if "effective_at" in data:
            kwargs["effective_at"] = data["effective_at"]
        if "policy_version" in data:
            kwargs["policy_version"] = data["policy_version"]
        if "revision" in data:
            kwargs["revision"] = data["revision"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["own_decision"] = _serialize_value(getattr(self, "own_decision"))
        out["effective_state"] = _serialize_value(getattr(self, "effective_state"))
        out["effective_at"] = _serialize_value(getattr(self, "effective_at"))
        out["policy_version"] = _serialize_value(getattr(self, "policy_version"))
        out["revision"] = _serialize_value(getattr(self, "revision"))
        return out

@dataclass(frozen=True)
class NotificationSummary:
    severity: NotificationSeverity
    source: str
    status: str
    safe_code: str
    occurred_at: str
    delivery_status: NotificationDeliveryStatus
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "NotificationSummary":
        kwargs: dict[str, Any] = {}
        if "severity" in data:
            kwargs["severity"] = data["severity"]
        if "source" in data:
            kwargs["source"] = data["source"]
        if "status" in data:
            kwargs["status"] = data["status"]
        if "safe_code" in data:
            kwargs["safe_code"] = data["safe_code"]
        if "occurred_at" in data:
            kwargs["occurred_at"] = data["occurred_at"]
        if "delivery_status" in data:
            kwargs["delivery_status"] = data["delivery_status"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["severity"] = _serialize_value(getattr(self, "severity"))
        out["source"] = _serialize_value(getattr(self, "source"))
        out["status"] = _serialize_value(getattr(self, "status"))
        out["safe_code"] = _serialize_value(getattr(self, "safe_code"))
        out["occurred_at"] = _serialize_value(getattr(self, "occurred_at"))
        out["delivery_status"] = _serialize_value(getattr(self, "delivery_status"))
        return out

@dataclass(frozen=True)
class SessionProjection:
    session_ref: str
    execution_mode: P0ExecutionMode
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "SessionProjection":
        kwargs: dict[str, Any] = {}
        if "session_ref" in data:
            kwargs["session_ref"] = data["session_ref"]
        if "execution_mode" in data:
            kwargs["execution_mode"] = data["execution_mode"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["session_ref"] = _serialize_value(getattr(self, "session_ref"))
        out["execution_mode"] = _serialize_value(getattr(self, "execution_mode"))
        return out

@dataclass(frozen=True)
class BotOverviewResponse:
    can_setup: bool
    can_manage_setup_permissions: bool
    bot: BotSummary
    revision: int
    models: list[ModelSummary]
    sessions: list[SessionProjection]
    storage: StorageSummary
    health: HealthSummary
    requests: RequestCounts
    approvals: ApprovalCounts
    triggers: FeatureSummary
    connections: ConnectionAggregateSummary
    command_sync: CommandSyncSummary
    history_consent: HistoryConsentOverview
    notifications: list[NotificationSummary]
    quota_summary: Optional[QuotaSummary]
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "BotOverviewResponse":
        kwargs: dict[str, Any] = {}
        if "can_setup" in data:
            kwargs["can_setup"] = data["can_setup"]
        if "can_manage_setup_permissions" in data:
            kwargs["can_manage_setup_permissions"] = data["can_manage_setup_permissions"]
        if "bot" in data:
            val = data["bot"]
            kwargs["bot"] = BotSummary.from_dict(val) if isinstance(val, dict) else val
        if "revision" in data:
            kwargs["revision"] = data["revision"]
        if "models" in data:
            kwargs["models"] = [ModelSummary.from_dict(x) if isinstance(x, dict) else x for x in data["models"]] if data["models"] is not None else None
        if "sessions" in data:
            kwargs["sessions"] = [SessionProjection.from_dict(x) if isinstance(x, dict) else x for x in data["sessions"]] if data["sessions"] is not None else None
        if "storage" in data:
            val = data["storage"]
            kwargs["storage"] = StorageSummary.from_dict(val) if isinstance(val, dict) else val
        if "health" in data:
            val = data["health"]
            kwargs["health"] = HealthSummary.from_dict(val) if isinstance(val, dict) else val
        if "requests" in data:
            val = data["requests"]
            kwargs["requests"] = RequestCounts.from_dict(val) if isinstance(val, dict) else val
        if "approvals" in data:
            val = data["approvals"]
            kwargs["approvals"] = ApprovalCounts.from_dict(val) if isinstance(val, dict) else val
        if "triggers" in data:
            val = data["triggers"]
            kwargs["triggers"] = FeatureSummary.from_dict(val) if isinstance(val, dict) else val
        if "connections" in data:
            val = data["connections"]
            kwargs["connections"] = ConnectionAggregateSummary.from_dict(val) if isinstance(val, dict) else val
        if "command_sync" in data:
            val = data["command_sync"]
            kwargs["command_sync"] = CommandSyncSummary.from_dict(val) if isinstance(val, dict) else val
        if "history_consent" in data:
            val = data["history_consent"]
            kwargs["history_consent"] = HistoryConsentOverview.from_dict(val) if isinstance(val, dict) else val
        if "notifications" in data:
            kwargs["notifications"] = [NotificationSummary.from_dict(x) if isinstance(x, dict) else x for x in data["notifications"]] if data["notifications"] is not None else None
        if "quota_summary" in data:
            kwargs["quota_summary"] = data["quota_summary"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["can_setup"] = _serialize_value(getattr(self, "can_setup"))
        out["can_manage_setup_permissions"] = _serialize_value(getattr(self, "can_manage_setup_permissions"))
        out["bot"] = _serialize_value(getattr(self, "bot"))
        out["revision"] = _serialize_value(getattr(self, "revision"))
        out["models"] = _serialize_value(getattr(self, "models"))
        out["sessions"] = _serialize_value(getattr(self, "sessions"))
        out["storage"] = _serialize_value(getattr(self, "storage"))
        out["health"] = _serialize_value(getattr(self, "health"))
        out["requests"] = _serialize_value(getattr(self, "requests"))
        out["approvals"] = _serialize_value(getattr(self, "approvals"))
        out["triggers"] = _serialize_value(getattr(self, "triggers"))
        out["connections"] = _serialize_value(getattr(self, "connections"))
        out["command_sync"] = _serialize_value(getattr(self, "command_sync"))
        out["history_consent"] = _serialize_value(getattr(self, "history_consent"))
        out["notifications"] = _serialize_value(getattr(self, "notifications"))
        out["quota_summary"] = _serialize_value(getattr(self, "quota_summary"))
        return out

@dataclass(frozen=True)
class BotUpdateRequest:
    name: str
    revision: int
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "BotUpdateRequest":
        kwargs: dict[str, Any] = {}
        if "name" in data:
            kwargs["name"] = data["name"]
        if "revision" in data:
            kwargs["revision"] = data["revision"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["name"] = _serialize_value(getattr(self, "name"))
        out["revision"] = _serialize_value(getattr(self, "revision"))
        return out

@dataclass(frozen=True)
class BotUpdateResponse:
    bot: BotSummary
    revision: int
    command_sync: CommandSyncSummary
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "BotUpdateResponse":
        kwargs: dict[str, Any] = {}
        if "bot" in data:
            val = data["bot"]
            kwargs["bot"] = BotSummary.from_dict(val) if isinstance(val, dict) else val
        if "revision" in data:
            kwargs["revision"] = data["revision"]
        if "command_sync" in data:
            val = data["command_sync"]
            kwargs["command_sync"] = CommandSyncSummary.from_dict(val) if isinstance(val, dict) else val
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["bot"] = _serialize_value(getattr(self, "bot"))
        out["revision"] = _serialize_value(getattr(self, "revision"))
        out["command_sync"] = _serialize_value(getattr(self, "command_sync"))
        return out

@dataclass(frozen=True)
class BotLifecycleResponse:
    bot_id: str
    status: BotStatus
    trace_id: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "BotLifecycleResponse":
        kwargs: dict[str, Any] = {}
        if "bot_id" in data:
            kwargs["bot_id"] = data["bot_id"]
        if "status" in data:
            kwargs["status"] = data["status"]
        if "trace_id" in data:
            kwargs["trace_id"] = data["trace_id"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["bot_id"] = _serialize_value(getattr(self, "bot_id"))
        out["status"] = _serialize_value(getattr(self, "status"))
        out["trace_id"] = _serialize_value(getattr(self, "trace_id"))
        return out

@dataclass(frozen=True)
class PlatformCatalogItem:
    platform: Platform
    label: str
    release: ReleaseGate
    enabled: bool
    setup_available: bool
    reason_code: Optional[str]
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "PlatformCatalogItem":
        kwargs: dict[str, Any] = {}
        if "platform" in data:
            kwargs["platform"] = data["platform"]
        if "label" in data:
            kwargs["label"] = data["label"]
        if "release" in data:
            kwargs["release"] = data["release"]
        if "enabled" in data:
            kwargs["enabled"] = data["enabled"]
        if "setup_available" in data:
            kwargs["setup_available"] = data["setup_available"]
        if "reason_code" in data:
            kwargs["reason_code"] = data["reason_code"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["platform"] = _serialize_value(getattr(self, "platform"))
        out["label"] = _serialize_value(getattr(self, "label"))
        out["release"] = _serialize_value(getattr(self, "release"))
        out["enabled"] = _serialize_value(getattr(self, "enabled"))
        out["setup_available"] = _serialize_value(getattr(self, "setup_available"))
        out["reason_code"] = _serialize_value(getattr(self, "reason_code"))
        return out

@dataclass(frozen=True)
class PlatformCatalogResponse:
    platforms: list[PlatformCatalogItem]
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "PlatformCatalogResponse":
        kwargs: dict[str, Any] = {}
        if "platforms" in data:
            kwargs["platforms"] = [PlatformCatalogItem.from_dict(x) if isinstance(x, dict) else x for x in data["platforms"]] if data["platforms"] is not None else None
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["platforms"] = _serialize_value(getattr(self, "platforms"))
        return out

@dataclass(frozen=True)
class AccountListItem:
    account_ref: str
    platform: Platform
    label: Optional[str]
    status: ConnectedAccountStatus
    visible_scopes: list[str]
    audience: Audience
    can_revoke: bool
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "AccountListItem":
        kwargs: dict[str, Any] = {}
        if "account_ref" in data:
            kwargs["account_ref"] = data["account_ref"]
        if "platform" in data:
            kwargs["platform"] = data["platform"]
        if "label" in data:
            kwargs["label"] = data["label"]
        if "status" in data:
            kwargs["status"] = data["status"]
        if "visible_scopes" in data:
            kwargs["visible_scopes"] = data["visible_scopes"]
        if "audience" in data:
            kwargs["audience"] = data["audience"]
        if "can_revoke" in data:
            kwargs["can_revoke"] = data["can_revoke"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["account_ref"] = _serialize_value(getattr(self, "account_ref"))
        out["platform"] = _serialize_value(getattr(self, "platform"))
        out["label"] = _serialize_value(getattr(self, "label"))
        out["status"] = _serialize_value(getattr(self, "status"))
        out["visible_scopes"] = _serialize_value(getattr(self, "visible_scopes"))
        out["audience"] = _serialize_value(getattr(self, "audience"))
        out["can_revoke"] = _serialize_value(getattr(self, "can_revoke"))
        return out

@dataclass(frozen=True)
class AccountDetailResponse:
    account_ref: str
    platform: Platform
    label: Optional[str]
    status: ConnectedAccountStatus
    visible_scopes: list[str]
    audience: Audience
    can_revoke: bool
    connected_at: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "AccountDetailResponse":
        kwargs: dict[str, Any] = {}
        if "account_ref" in data:
            kwargs["account_ref"] = data["account_ref"]
        if "platform" in data:
            kwargs["platform"] = data["platform"]
        if "label" in data:
            kwargs["label"] = data["label"]
        if "status" in data:
            kwargs["status"] = data["status"]
        if "visible_scopes" in data:
            kwargs["visible_scopes"] = data["visible_scopes"]
        if "audience" in data:
            kwargs["audience"] = data["audience"]
        if "can_revoke" in data:
            kwargs["can_revoke"] = data["can_revoke"]
        if "connected_at" in data:
            kwargs["connected_at"] = data["connected_at"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["account_ref"] = _serialize_value(getattr(self, "account_ref"))
        out["platform"] = _serialize_value(getattr(self, "platform"))
        out["label"] = _serialize_value(getattr(self, "label"))
        out["status"] = _serialize_value(getattr(self, "status"))
        out["visible_scopes"] = _serialize_value(getattr(self, "visible_scopes"))
        out["audience"] = _serialize_value(getattr(self, "audience"))
        out["can_revoke"] = _serialize_value(getattr(self, "can_revoke"))
        out["connected_at"] = _serialize_value(getattr(self, "connected_at"))
        return out

@dataclass(frozen=True)
class ConnectedAccountListPage:
    next_cursor: Optional[str]
    items: list[AccountListItem]
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "ConnectedAccountListPage":
        kwargs: dict[str, Any] = {}
        if "next_cursor" in data:
            kwargs["next_cursor"] = data["next_cursor"]
        if "items" in data:
            kwargs["items"] = [AccountListItem.from_dict(x) if isinstance(x, dict) else x for x in data["items"]] if data["items"] is not None else None
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["next_cursor"] = _serialize_value(getattr(self, "next_cursor"))
        out["items"] = _serialize_value(getattr(self, "items"))
        return out

@dataclass(frozen=True)
class AccountOAuthStartRequest:
    requested_scopes: list[str]
    form_ref: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "AccountOAuthStartRequest":
        kwargs: dict[str, Any] = {}
        if "requested_scopes" in data:
            kwargs["requested_scopes"] = data["requested_scopes"]
        if "form_ref" in data:
            kwargs["form_ref"] = data["form_ref"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["requested_scopes"] = _serialize_value(getattr(self, "requested_scopes"))
        out["form_ref"] = _serialize_value(getattr(self, "form_ref"))
        return out

@dataclass(frozen=True)
class AuthorizationUrlResponse:
    authorization_url: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "AuthorizationUrlResponse":
        kwargs: dict[str, Any] = {}
        if "authorization_url" in data:
            kwargs["authorization_url"] = data["authorization_url"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["authorization_url"] = _serialize_value(getattr(self, "authorization_url"))
        return out

@dataclass(frozen=True)
class WriteOnlyCredentialInput:
    api_key: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "WriteOnlyCredentialInput":
        kwargs: dict[str, Any] = {}
        if "api_key" in data:
            kwargs["api_key"] = data["api_key"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["api_key"] = _serialize_value(getattr(self, "api_key"))
        return out

@dataclass(frozen=True)
class AgentConfigItem:
    role: P0AgentRole
    model: ModelSummary
    parameters: dict[str, Any]
    credential_configured: bool
    revision: int
    funding_source: FundingSource
    policy_retry_limit: int
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "AgentConfigItem":
        kwargs: dict[str, Any] = {}
        if "role" in data:
            kwargs["role"] = data["role"]
        if "model" in data:
            val = data["model"]
            kwargs["model"] = ModelSummary.from_dict(val) if isinstance(val, dict) else val
        if "parameters" in data:
            kwargs["parameters"] = data["parameters"]
        if "credential_configured" in data:
            kwargs["credential_configured"] = data["credential_configured"]
        if "revision" in data:
            kwargs["revision"] = data["revision"]
        if "funding_source" in data:
            kwargs["funding_source"] = data["funding_source"]
        if "policy_retry_limit" in data:
            kwargs["policy_retry_limit"] = data["policy_retry_limit"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["role"] = _serialize_value(getattr(self, "role"))
        out["model"] = _serialize_value(getattr(self, "model"))
        out["parameters"] = _serialize_value(getattr(self, "parameters"))
        out["credential_configured"] = _serialize_value(getattr(self, "credential_configured"))
        out["revision"] = _serialize_value(getattr(self, "revision"))
        out["funding_source"] = _serialize_value(getattr(self, "funding_source"))
        out["policy_retry_limit"] = _serialize_value(getattr(self, "policy_retry_limit"))
        return out

@dataclass(frozen=True)
class AgentListResponse:
    agents: list[AgentConfigItem]
    supported_modes: list[P0ExecutionMode]
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "AgentListResponse":
        kwargs: dict[str, Any] = {}
        if "agents" in data:
            kwargs["agents"] = [AgentConfigItem.from_dict(x) if isinstance(x, dict) else x for x in data["agents"]] if data["agents"] is not None else None
        if "supported_modes" in data:
            kwargs["supported_modes"] = data["supported_modes"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["agents"] = _serialize_value(getattr(self, "agents"))
        out["supported_modes"] = _serialize_value(getattr(self, "supported_modes"))
        return out

@dataclass(frozen=True)
class ModelCapabilitiesResponse:
    models: list[ModelSummary]
    supported_params: dict[str, Any]
    tool_constraints: dict[str, Any]
    funding_sources: list[FundingSource]
    default_provider: str
    default_model_id: str
    policy_retry_limit: int
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "ModelCapabilitiesResponse":
        kwargs: dict[str, Any] = {}
        if "models" in data:
            kwargs["models"] = [ModelSummary.from_dict(x) if isinstance(x, dict) else x for x in data["models"]] if data["models"] is not None else None
        if "supported_params" in data:
            kwargs["supported_params"] = data["supported_params"]
        if "tool_constraints" in data:
            kwargs["tool_constraints"] = data["tool_constraints"]
        if "funding_sources" in data:
            kwargs["funding_sources"] = data["funding_sources"]
        if "default_provider" in data:
            kwargs["default_provider"] = data["default_provider"]
        if "default_model_id" in data:
            kwargs["default_model_id"] = data["default_model_id"]
        if "policy_retry_limit" in data:
            kwargs["policy_retry_limit"] = data["policy_retry_limit"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["models"] = _serialize_value(getattr(self, "models"))
        out["supported_params"] = _serialize_value(getattr(self, "supported_params"))
        out["tool_constraints"] = _serialize_value(getattr(self, "tool_constraints"))
        out["funding_sources"] = _serialize_value(getattr(self, "funding_sources"))
        out["default_provider"] = _serialize_value(getattr(self, "default_provider"))
        out["default_model_id"] = _serialize_value(getattr(self, "default_model_id"))
        out["policy_retry_limit"] = _serialize_value(getattr(self, "policy_retry_limit"))
        return out

@dataclass(frozen=True)
class ModelConnectionTestRequest:
    funding_source: FundingSource
    provider: str
    model_id: str
    parameters: dict[str, Any]
    confirm_cost: bool
    form_session_ref: str
    expected_revision: int
    consent_ref: str
    idempotency_key: str
    credential: Optional[WriteOnlyCredentialInput] = None
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "ModelConnectionTestRequest":
        kwargs: dict[str, Any] = {}
        if "funding_source" in data:
            kwargs["funding_source"] = data["funding_source"]
        if "provider" in data:
            kwargs["provider"] = data["provider"]
        if "model_id" in data:
            kwargs["model_id"] = data["model_id"]
        if "parameters" in data:
            kwargs["parameters"] = data["parameters"]
        if "credential" in data:
            val = data["credential"]
            kwargs["credential"] = WriteOnlyCredentialInput.from_dict(val) if isinstance(val, dict) else val
        if "confirm_cost" in data:
            kwargs["confirm_cost"] = data["confirm_cost"]
        if "form_session_ref" in data:
            kwargs["form_session_ref"] = data["form_session_ref"]
        if "expected_revision" in data:
            kwargs["expected_revision"] = data["expected_revision"]
        if "consent_ref" in data:
            kwargs["consent_ref"] = data["consent_ref"]
        if "idempotency_key" in data:
            kwargs["idempotency_key"] = data["idempotency_key"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["funding_source"] = _serialize_value(getattr(self, "funding_source"))
        out["provider"] = _serialize_value(getattr(self, "provider"))
        out["model_id"] = _serialize_value(getattr(self, "model_id"))
        out["parameters"] = _serialize_value(getattr(self, "parameters"))
        out["confirm_cost"] = _serialize_value(getattr(self, "confirm_cost"))
        out["form_session_ref"] = _serialize_value(getattr(self, "form_session_ref"))
        out["expected_revision"] = _serialize_value(getattr(self, "expected_revision"))
        out["consent_ref"] = _serialize_value(getattr(self, "consent_ref"))
        out["idempotency_key"] = _serialize_value(getattr(self, "idempotency_key"))
        val_credential = getattr(self, "credential")
        if val_credential is not None or "credential" in self._present_keys:
            out["credential"] = _serialize_value(val_credential)
        return out

@dataclass(frozen=True)
class ModelSettingsUpdateRequest:
    funding_source: FundingSource
    model_catalog_ref: str
    parameters: dict[str, Any]
    revision: int
    credential: Optional[WriteOnlyCredentialInput] = None
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "ModelSettingsUpdateRequest":
        kwargs: dict[str, Any] = {}
        if "funding_source" in data:
            kwargs["funding_source"] = data["funding_source"]
        if "model_catalog_ref" in data:
            kwargs["model_catalog_ref"] = data["model_catalog_ref"]
        if "parameters" in data:
            kwargs["parameters"] = data["parameters"]
        if "credential" in data:
            val = data["credential"]
            kwargs["credential"] = WriteOnlyCredentialInput.from_dict(val) if isinstance(val, dict) else val
        if "revision" in data:
            kwargs["revision"] = data["revision"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["funding_source"] = _serialize_value(getattr(self, "funding_source"))
        out["model_catalog_ref"] = _serialize_value(getattr(self, "model_catalog_ref"))
        out["parameters"] = _serialize_value(getattr(self, "parameters"))
        out["revision"] = _serialize_value(getattr(self, "revision"))
        val_credential = getattr(self, "credential")
        if val_credential is not None or "credential" in self._present_keys:
            out["credential"] = _serialize_value(val_credential)
        return out

@dataclass(frozen=True)
class ModelRevisionResponse:
    model: ModelSummary
    revision: int
    auth_status: str
    funding_source: FundingSource
    policy_retry_limit: int
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "ModelRevisionResponse":
        kwargs: dict[str, Any] = {}
        if "model" in data:
            val = data["model"]
            kwargs["model"] = ModelSummary.from_dict(val) if isinstance(val, dict) else val
        if "revision" in data:
            kwargs["revision"] = data["revision"]
        if "auth_status" in data:
            kwargs["auth_status"] = data["auth_status"]
        if "funding_source" in data:
            kwargs["funding_source"] = data["funding_source"]
        if "policy_retry_limit" in data:
            kwargs["policy_retry_limit"] = data["policy_retry_limit"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["model"] = _serialize_value(getattr(self, "model"))
        out["revision"] = _serialize_value(getattr(self, "revision"))
        out["auth_status"] = _serialize_value(getattr(self, "auth_status"))
        out["funding_source"] = _serialize_value(getattr(self, "funding_source"))
        out["policy_retry_limit"] = _serialize_value(getattr(self, "policy_retry_limit"))
        return out

@dataclass(frozen=True)
class AppDataStorageSummary:
    location: Optional[StorageLocation]
    status: StorageStatus
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "AppDataStorageSummary":
        kwargs: dict[str, Any] = {}
        if "location" in data:
            kwargs["location"] = data["location"]
        if "status" in data:
            kwargs["status"] = data["status"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["location"] = _serialize_value(getattr(self, "location"))
        out["status"] = _serialize_value(getattr(self, "status"))
        return out

@dataclass(frozen=True)
class CheckpointStorageSummary:
    enabled: bool
    mode: CheckpointMode
    backend: Optional[CheckpointBackend]
    placement: Optional[CheckpointPlacement]
    location: Optional[StorageLocation]
    retention_seconds: Optional[int]
    status: CheckpointStatus
    consent_revision: Optional[int]
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "CheckpointStorageSummary":
        kwargs: dict[str, Any] = {}
        if "enabled" in data:
            kwargs["enabled"] = data["enabled"]
        if "mode" in data:
            kwargs["mode"] = data["mode"]
        if "backend" in data:
            kwargs["backend"] = data["backend"]
        if "placement" in data:
            kwargs["placement"] = data["placement"]
        if "location" in data:
            kwargs["location"] = data["location"]
        if "retention_seconds" in data:
            kwargs["retention_seconds"] = data["retention_seconds"]
        if "status" in data:
            kwargs["status"] = data["status"]
        if "consent_revision" in data:
            kwargs["consent_revision"] = data["consent_revision"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["enabled"] = _serialize_value(getattr(self, "enabled"))
        out["mode"] = _serialize_value(getattr(self, "mode"))
        out["backend"] = _serialize_value(getattr(self, "backend"))
        out["placement"] = _serialize_value(getattr(self, "placement"))
        out["location"] = _serialize_value(getattr(self, "location"))
        out["retention_seconds"] = _serialize_value(getattr(self, "retention_seconds"))
        out["status"] = _serialize_value(getattr(self, "status"))
        out["consent_revision"] = _serialize_value(getattr(self, "consent_revision"))
        return out

@dataclass(frozen=True)
class StorageSummary:
    managed_selected: bool
    app_data: AppDataStorageSummary
    checkpoint: CheckpointStorageSummary
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "StorageSummary":
        kwargs: dict[str, Any] = {}
        if "managed_selected" in data:
            kwargs["managed_selected"] = data["managed_selected"]
        if "app_data" in data:
            val = data["app_data"]
            kwargs["app_data"] = AppDataStorageSummary.from_dict(val) if isinstance(val, dict) else val
        if "checkpoint" in data:
            val = data["checkpoint"]
            kwargs["checkpoint"] = CheckpointStorageSummary.from_dict(val) if isinstance(val, dict) else val
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["managed_selected"] = _serialize_value(getattr(self, "managed_selected"))
        out["app_data"] = _serialize_value(getattr(self, "app_data"))
        out["checkpoint"] = _serialize_value(getattr(self, "checkpoint"))
        return out

@dataclass(frozen=True)
class StorageDetailResponse:
    managed_selected: bool
    app_data: AppDataStorageSummary
    checkpoint: CheckpointStorageSummary
    revision: int
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "StorageDetailResponse":
        kwargs: dict[str, Any] = {}
        if "managed_selected" in data:
            kwargs["managed_selected"] = data["managed_selected"]
        if "app_data" in data:
            val = data["app_data"]
            kwargs["app_data"] = AppDataStorageSummary.from_dict(val) if isinstance(val, dict) else val
        if "checkpoint" in data:
            val = data["checkpoint"]
            kwargs["checkpoint"] = CheckpointStorageSummary.from_dict(val) if isinstance(val, dict) else val
        if "revision" in data:
            kwargs["revision"] = data["revision"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["managed_selected"] = _serialize_value(getattr(self, "managed_selected"))
        out["app_data"] = _serialize_value(getattr(self, "app_data"))
        out["checkpoint"] = _serialize_value(getattr(self, "checkpoint"))
        out["revision"] = _serialize_value(getattr(self, "revision"))
        return out

@dataclass(frozen=True)
class StorageUpdateResponse:
    managed_selected: bool
    app_data: AppDataStorageSummary
    checkpoint: CheckpointStorageSummary
    revision: int
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "StorageUpdateResponse":
        kwargs: dict[str, Any] = {}
        if "managed_selected" in data:
            kwargs["managed_selected"] = data["managed_selected"]
        if "app_data" in data:
            val = data["app_data"]
            kwargs["app_data"] = AppDataStorageSummary.from_dict(val) if isinstance(val, dict) else val
        if "checkpoint" in data:
            val = data["checkpoint"]
            kwargs["checkpoint"] = CheckpointStorageSummary.from_dict(val) if isinstance(val, dict) else val
        if "revision" in data:
            kwargs["revision"] = data["revision"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["managed_selected"] = _serialize_value(getattr(self, "managed_selected"))
        out["app_data"] = _serialize_value(getattr(self, "app_data"))
        out["checkpoint"] = _serialize_value(getattr(self, "checkpoint"))
        out["revision"] = _serialize_value(getattr(self, "revision"))
        return out

@dataclass(frozen=True)
class StorageValidateRequest:
    managed_selected: bool
    checkpoint_enabled: Optional[bool] = None
    checkpoint_consent: Optional[bool] = None
    checkpoint_mode: Optional[P0CheckpointMode] = None
    checkpoint_backend: Optional[CheckpointBackend] = None
    checkpoint_placement: Optional[CheckpointPlacement] = None
    checkpoint_retention_seconds: Optional[int] = None
    checkpoint_storage_ref: Optional[str] = None
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "StorageValidateRequest":
        kwargs: dict[str, Any] = {}
        if "managed_selected" in data:
            kwargs["managed_selected"] = data["managed_selected"]
        if "checkpoint_enabled" in data:
            kwargs["checkpoint_enabled"] = data["checkpoint_enabled"]
        if "checkpoint_consent" in data:
            kwargs["checkpoint_consent"] = data["checkpoint_consent"]
        if "checkpoint_mode" in data:
            kwargs["checkpoint_mode"] = data["checkpoint_mode"]
        if "checkpoint_backend" in data:
            kwargs["checkpoint_backend"] = data["checkpoint_backend"]
        if "checkpoint_placement" in data:
            kwargs["checkpoint_placement"] = data["checkpoint_placement"]
        if "checkpoint_retention_seconds" in data:
            kwargs["checkpoint_retention_seconds"] = data["checkpoint_retention_seconds"]
        if "checkpoint_storage_ref" in data:
            kwargs["checkpoint_storage_ref"] = data["checkpoint_storage_ref"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["managed_selected"] = _serialize_value(getattr(self, "managed_selected"))
        val_checkpoint_enabled = getattr(self, "checkpoint_enabled")
        if val_checkpoint_enabled is not None or "checkpoint_enabled" in self._present_keys:
            out["checkpoint_enabled"] = _serialize_value(val_checkpoint_enabled)
        val_checkpoint_consent = getattr(self, "checkpoint_consent")
        if val_checkpoint_consent is not None or "checkpoint_consent" in self._present_keys:
            out["checkpoint_consent"] = _serialize_value(val_checkpoint_consent)
        val_checkpoint_mode = getattr(self, "checkpoint_mode")
        if val_checkpoint_mode is not None or "checkpoint_mode" in self._present_keys:
            out["checkpoint_mode"] = _serialize_value(val_checkpoint_mode)
        val_checkpoint_backend = getattr(self, "checkpoint_backend")
        if val_checkpoint_backend is not None or "checkpoint_backend" in self._present_keys:
            out["checkpoint_backend"] = _serialize_value(val_checkpoint_backend)
        val_checkpoint_placement = getattr(self, "checkpoint_placement")
        if val_checkpoint_placement is not None or "checkpoint_placement" in self._present_keys:
            out["checkpoint_placement"] = _serialize_value(val_checkpoint_placement)
        val_checkpoint_retention_seconds = getattr(self, "checkpoint_retention_seconds")
        if val_checkpoint_retention_seconds is not None or "checkpoint_retention_seconds" in self._present_keys:
            out["checkpoint_retention_seconds"] = _serialize_value(val_checkpoint_retention_seconds)
        val_checkpoint_storage_ref = getattr(self, "checkpoint_storage_ref")
        if val_checkpoint_storage_ref is not None or "checkpoint_storage_ref" in self._present_keys:
            out["checkpoint_storage_ref"] = _serialize_value(val_checkpoint_storage_ref)
        return out

@dataclass(frozen=True)
class StorageUpdateRequest:
    managed_selected: bool
    revision: int
    checkpoint_enabled: Optional[bool] = None
    checkpoint_consent: Optional[bool] = None
    checkpoint_mode: Optional[P0CheckpointMode] = None
    checkpoint_backend: Optional[CheckpointBackend] = None
    checkpoint_placement: Optional[CheckpointPlacement] = None
    checkpoint_retention_seconds: Optional[int] = None
    checkpoint_storage_ref: Optional[str] = None
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "StorageUpdateRequest":
        kwargs: dict[str, Any] = {}
        if "managed_selected" in data:
            kwargs["managed_selected"] = data["managed_selected"]
        if "checkpoint_enabled" in data:
            kwargs["checkpoint_enabled"] = data["checkpoint_enabled"]
        if "checkpoint_consent" in data:
            kwargs["checkpoint_consent"] = data["checkpoint_consent"]
        if "checkpoint_mode" in data:
            kwargs["checkpoint_mode"] = data["checkpoint_mode"]
        if "checkpoint_backend" in data:
            kwargs["checkpoint_backend"] = data["checkpoint_backend"]
        if "checkpoint_placement" in data:
            kwargs["checkpoint_placement"] = data["checkpoint_placement"]
        if "checkpoint_retention_seconds" in data:
            kwargs["checkpoint_retention_seconds"] = data["checkpoint_retention_seconds"]
        if "checkpoint_storage_ref" in data:
            kwargs["checkpoint_storage_ref"] = data["checkpoint_storage_ref"]
        if "revision" in data:
            kwargs["revision"] = data["revision"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["managed_selected"] = _serialize_value(getattr(self, "managed_selected"))
        out["revision"] = _serialize_value(getattr(self, "revision"))
        val_checkpoint_enabled = getattr(self, "checkpoint_enabled")
        if val_checkpoint_enabled is not None or "checkpoint_enabled" in self._present_keys:
            out["checkpoint_enabled"] = _serialize_value(val_checkpoint_enabled)
        val_checkpoint_consent = getattr(self, "checkpoint_consent")
        if val_checkpoint_consent is not None or "checkpoint_consent" in self._present_keys:
            out["checkpoint_consent"] = _serialize_value(val_checkpoint_consent)
        val_checkpoint_mode = getattr(self, "checkpoint_mode")
        if val_checkpoint_mode is not None or "checkpoint_mode" in self._present_keys:
            out["checkpoint_mode"] = _serialize_value(val_checkpoint_mode)
        val_checkpoint_backend = getattr(self, "checkpoint_backend")
        if val_checkpoint_backend is not None or "checkpoint_backend" in self._present_keys:
            out["checkpoint_backend"] = _serialize_value(val_checkpoint_backend)
        val_checkpoint_placement = getattr(self, "checkpoint_placement")
        if val_checkpoint_placement is not None or "checkpoint_placement" in self._present_keys:
            out["checkpoint_placement"] = _serialize_value(val_checkpoint_placement)
        val_checkpoint_retention_seconds = getattr(self, "checkpoint_retention_seconds")
        if val_checkpoint_retention_seconds is not None or "checkpoint_retention_seconds" in self._present_keys:
            out["checkpoint_retention_seconds"] = _serialize_value(val_checkpoint_retention_seconds)
        val_checkpoint_storage_ref = getattr(self, "checkpoint_storage_ref")
        if val_checkpoint_storage_ref is not None or "checkpoint_storage_ref" in self._present_keys:
            out["checkpoint_storage_ref"] = _serialize_value(val_checkpoint_storage_ref)
        return out

@dataclass(frozen=True)
class ValidationCheckItem:
    name: str
    passed: bool
    reason_code: Optional[str]
    message: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "ValidationCheckItem":
        kwargs: dict[str, Any] = {}
        if "name" in data:
            kwargs["name"] = data["name"]
        if "passed" in data:
            kwargs["passed"] = data["passed"]
        if "reason_code" in data:
            kwargs["reason_code"] = data["reason_code"]
        if "message" in data:
            kwargs["message"] = data["message"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["name"] = _serialize_value(getattr(self, "name"))
        out["passed"] = _serialize_value(getattr(self, "passed"))
        out["reason_code"] = _serialize_value(getattr(self, "reason_code"))
        out["message"] = _serialize_value(getattr(self, "message"))
        return out

@dataclass(frozen=True)
class ValidationResultResponse:
    valid: bool
    checks: list[ValidationCheckItem]
    warnings: list[str]
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "ValidationResultResponse":
        kwargs: dict[str, Any] = {}
        if "valid" in data:
            kwargs["valid"] = data["valid"]
        if "checks" in data:
            kwargs["checks"] = [ValidationCheckItem.from_dict(x) if isinstance(x, dict) else x for x in data["checks"]] if data["checks"] is not None else None
        if "warnings" in data:
            kwargs["warnings"] = data["warnings"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["valid"] = _serialize_value(getattr(self, "valid"))
        out["checks"] = _serialize_value(getattr(self, "checks"))
        out["warnings"] = _serialize_value(getattr(self, "warnings"))
        return out

@dataclass(frozen=True)
class TracingConfigResponse:
    enabled: bool
    export_mode: TracingExportMode
    key_configured: bool
    workspace: Optional[str]
    project: Optional[str]
    destination_label: Optional[str]
    retention_notice: Optional[str]
    revision: int
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "TracingConfigResponse":
        kwargs: dict[str, Any] = {}
        if "enabled" in data:
            kwargs["enabled"] = data["enabled"]
        if "export_mode" in data:
            kwargs["export_mode"] = data["export_mode"]
        if "key_configured" in data:
            kwargs["key_configured"] = data["key_configured"]
        if "workspace" in data:
            kwargs["workspace"] = data["workspace"]
        if "project" in data:
            kwargs["project"] = data["project"]
        if "destination_label" in data:
            kwargs["destination_label"] = data["destination_label"]
        if "retention_notice" in data:
            kwargs["retention_notice"] = data["retention_notice"]
        if "revision" in data:
            kwargs["revision"] = data["revision"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["enabled"] = _serialize_value(getattr(self, "enabled"))
        out["export_mode"] = _serialize_value(getattr(self, "export_mode"))
        out["key_configured"] = _serialize_value(getattr(self, "key_configured"))
        out["workspace"] = _serialize_value(getattr(self, "workspace"))
        out["project"] = _serialize_value(getattr(self, "project"))
        out["destination_label"] = _serialize_value(getattr(self, "destination_label"))
        out["retention_notice"] = _serialize_value(getattr(self, "retention_notice"))
        out["revision"] = _serialize_value(getattr(self, "revision"))
        return out

@dataclass(frozen=True)
class TracingConfigUpdateRequest:
    enabled: bool
    export_mode: TracingExportMode
    revision: int
    workspace: Optional[str] = None
    project: Optional[str] = None
    endpoint: Optional[str] = None
    api_key: Optional[str] = None
    remove_key: Optional[bool] = None
    consent_confirmed: Optional[bool] = None
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "TracingConfigUpdateRequest":
        kwargs: dict[str, Any] = {}
        if "enabled" in data:
            kwargs["enabled"] = data["enabled"]
        if "export_mode" in data:
            kwargs["export_mode"] = data["export_mode"]
        if "workspace" in data:
            kwargs["workspace"] = data["workspace"]
        if "project" in data:
            kwargs["project"] = data["project"]
        if "endpoint" in data:
            kwargs["endpoint"] = data["endpoint"]
        if "api_key" in data:
            kwargs["api_key"] = data["api_key"]
        if "remove_key" in data:
            kwargs["remove_key"] = data["remove_key"]
        if "consent_confirmed" in data:
            kwargs["consent_confirmed"] = data["consent_confirmed"]
        if "revision" in data:
            kwargs["revision"] = data["revision"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["enabled"] = _serialize_value(getattr(self, "enabled"))
        out["export_mode"] = _serialize_value(getattr(self, "export_mode"))
        out["revision"] = _serialize_value(getattr(self, "revision"))
        val_workspace = getattr(self, "workspace")
        if val_workspace is not None or "workspace" in self._present_keys:
            out["workspace"] = _serialize_value(val_workspace)
        val_project = getattr(self, "project")
        if val_project is not None or "project" in self._present_keys:
            out["project"] = _serialize_value(val_project)
        val_endpoint = getattr(self, "endpoint")
        if val_endpoint is not None or "endpoint" in self._present_keys:
            out["endpoint"] = _serialize_value(val_endpoint)
        val_api_key = getattr(self, "api_key")
        if val_api_key is not None or "api_key" in self._present_keys:
            out["api_key"] = _serialize_value(val_api_key)
        val_remove_key = getattr(self, "remove_key")
        if val_remove_key is not None or "remove_key" in self._present_keys:
            out["remove_key"] = _serialize_value(val_remove_key)
        val_consent_confirmed = getattr(self, "consent_confirmed")
        if val_consent_confirmed is not None or "consent_confirmed" in self._present_keys:
            out["consent_confirmed"] = _serialize_value(val_consent_confirmed)
        return out

@dataclass(frozen=True)
class RequestSummary:
    request_id: str
    status: RequestStatus
    execution_mode: P0ExecutionMode
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "RequestSummary":
        kwargs: dict[str, Any] = {}
        if "request_id" in data:
            kwargs["request_id"] = data["request_id"]
        if "status" in data:
            kwargs["status"] = data["status"]
        if "execution_mode" in data:
            kwargs["execution_mode"] = data["execution_mode"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["request_id"] = _serialize_value(getattr(self, "request_id"))
        out["status"] = _serialize_value(getattr(self, "status"))
        out["execution_mode"] = _serialize_value(getattr(self, "execution_mode"))
        return out

@dataclass(frozen=True)
class RequestAdmissionRequest:
    session_ref: str
    message: str
    client_event_ref: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "RequestAdmissionRequest":
        kwargs: dict[str, Any] = {}
        if "session_ref" in data:
            kwargs["session_ref"] = data["session_ref"]
        if "message" in data:
            kwargs["message"] = data["message"]
        if "client_event_ref" in data:
            kwargs["client_event_ref"] = data["client_event_ref"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["session_ref"] = _serialize_value(getattr(self, "session_ref"))
        out["message"] = _serialize_value(getattr(self, "message"))
        out["client_event_ref"] = _serialize_value(getattr(self, "client_event_ref"))
        return out

@dataclass(frozen=True)
class RequestAdmissionResponse:
    request_id: str
    status: RequestStatus
    execution_mode: P0ExecutionMode
    trace_id: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "RequestAdmissionResponse":
        kwargs: dict[str, Any] = {}
        if "request_id" in data:
            kwargs["request_id"] = data["request_id"]
        if "status" in data:
            kwargs["status"] = data["status"]
        if "execution_mode" in data:
            kwargs["execution_mode"] = data["execution_mode"]
        if "trace_id" in data:
            kwargs["trace_id"] = data["trace_id"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["request_id"] = _serialize_value(getattr(self, "request_id"))
        out["status"] = _serialize_value(getattr(self, "status"))
        out["execution_mode"] = _serialize_value(getattr(self, "execution_mode"))
        out["trace_id"] = _serialize_value(getattr(self, "trace_id"))
        return out

@dataclass(frozen=True)
class RequestListItem:
    request_id: str
    status: RequestStatus
    execution_mode: P0ExecutionMode
    queue_position: Optional[int]
    created_at: str
    error_code: Optional[str]
    can_control: bool
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "RequestListItem":
        kwargs: dict[str, Any] = {}
        if "request_id" in data:
            kwargs["request_id"] = data["request_id"]
        if "status" in data:
            kwargs["status"] = data["status"]
        if "execution_mode" in data:
            kwargs["execution_mode"] = data["execution_mode"]
        if "queue_position" in data:
            kwargs["queue_position"] = data["queue_position"]
        if "created_at" in data:
            kwargs["created_at"] = data["created_at"]
        if "error_code" in data:
            kwargs["error_code"] = data["error_code"]
        if "can_control" in data:
            kwargs["can_control"] = data["can_control"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["request_id"] = _serialize_value(getattr(self, "request_id"))
        out["status"] = _serialize_value(getattr(self, "status"))
        out["execution_mode"] = _serialize_value(getattr(self, "execution_mode"))
        out["queue_position"] = _serialize_value(getattr(self, "queue_position"))
        out["created_at"] = _serialize_value(getattr(self, "created_at"))
        out["error_code"] = _serialize_value(getattr(self, "error_code"))
        out["can_control"] = _serialize_value(getattr(self, "can_control"))
        return out

@dataclass(frozen=True)
class RequestListPage:
    next_cursor: Optional[str]
    items: list[RequestListItem]
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "RequestListPage":
        kwargs: dict[str, Any] = {}
        if "next_cursor" in data:
            kwargs["next_cursor"] = data["next_cursor"]
        if "items" in data:
            kwargs["items"] = [RequestListItem.from_dict(x) if isinstance(x, dict) else x for x in data["items"]] if data["items"] is not None else None
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["next_cursor"] = _serialize_value(getattr(self, "next_cursor"))
        out["items"] = _serialize_value(getattr(self, "items"))
        return out

@dataclass(frozen=True)
class RequestStatusResponse:
    request_id: str
    status: RequestStatus
    execution_mode: P0ExecutionMode
    queue_position: Optional[int]
    error_code: Optional[str]
    can_control: bool
    trace_id: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "RequestStatusResponse":
        kwargs: dict[str, Any] = {}
        if "request_id" in data:
            kwargs["request_id"] = data["request_id"]
        if "status" in data:
            kwargs["status"] = data["status"]
        if "execution_mode" in data:
            kwargs["execution_mode"] = data["execution_mode"]
        if "queue_position" in data:
            kwargs["queue_position"] = data["queue_position"]
        if "error_code" in data:
            kwargs["error_code"] = data["error_code"]
        if "can_control" in data:
            kwargs["can_control"] = data["can_control"]
        if "trace_id" in data:
            kwargs["trace_id"] = data["trace_id"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["request_id"] = _serialize_value(getattr(self, "request_id"))
        out["status"] = _serialize_value(getattr(self, "status"))
        out["execution_mode"] = _serialize_value(getattr(self, "execution_mode"))
        out["queue_position"] = _serialize_value(getattr(self, "queue_position"))
        out["error_code"] = _serialize_value(getattr(self, "error_code"))
        out["can_control"] = _serialize_value(getattr(self, "can_control"))
        out["trace_id"] = _serialize_value(getattr(self, "trace_id"))
        return out

@dataclass(frozen=True)
class RequestControlResponse:
    request_id: str
    status: RequestStatus
    can_control: bool
    trace_id: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "RequestControlResponse":
        kwargs: dict[str, Any] = {}
        if "request_id" in data:
            kwargs["request_id"] = data["request_id"]
        if "status" in data:
            kwargs["status"] = data["status"]
        if "can_control" in data:
            kwargs["can_control"] = data["can_control"]
        if "trace_id" in data:
            kwargs["trace_id"] = data["trace_id"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["request_id"] = _serialize_value(getattr(self, "request_id"))
        out["status"] = _serialize_value(getattr(self, "status"))
        out["can_control"] = _serialize_value(getattr(self, "can_control"))
        out["trace_id"] = _serialize_value(getattr(self, "trace_id"))
        return out

@dataclass(frozen=True)
class HistoryConsentDecisionRequest:
    kind: str
    session_ref: str
    decision: HistoryConsentDecisionAction
    policy_version: str
    revision: int
    idempotency_key: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "HistoryConsentDecisionRequest":
        kwargs: dict[str, Any] = {}
        if "kind" in data:
            kwargs["kind"] = data["kind"]
        if "session_ref" in data:
            kwargs["session_ref"] = data["session_ref"]
        if "decision" in data:
            kwargs["decision"] = data["decision"]
        if "policy_version" in data:
            kwargs["policy_version"] = data["policy_version"]
        if "revision" in data:
            kwargs["revision"] = data["revision"]
        if "idempotency_key" in data:
            kwargs["idempotency_key"] = data["idempotency_key"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["kind"] = _serialize_value(getattr(self, "kind"))
        out["session_ref"] = _serialize_value(getattr(self, "session_ref"))
        out["decision"] = _serialize_value(getattr(self, "decision"))
        out["policy_version"] = _serialize_value(getattr(self, "policy_version"))
        out["revision"] = _serialize_value(getattr(self, "revision"))
        out["idempotency_key"] = _serialize_value(getattr(self, "idempotency_key"))
        return out

@dataclass(frozen=True)
class SensitiveToolConsentRequest:
    kind: str
    session_ref: str
    resource_ref: str
    allowed_read_operations: list[str]
    audience: Audience
    expires_at: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "SensitiveToolConsentRequest":
        kwargs: dict[str, Any] = {}
        if "kind" in data:
            kwargs["kind"] = data["kind"]
        if "session_ref" in data:
            kwargs["session_ref"] = data["session_ref"]
        if "resource_ref" in data:
            kwargs["resource_ref"] = data["resource_ref"]
        if "allowed_read_operations" in data:
            kwargs["allowed_read_operations"] = data["allowed_read_operations"]
        if "audience" in data:
            kwargs["audience"] = data["audience"]
        if "expires_at" in data:
            kwargs["expires_at"] = data["expires_at"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["kind"] = _serialize_value(getattr(self, "kind"))
        out["session_ref"] = _serialize_value(getattr(self, "session_ref"))
        out["resource_ref"] = _serialize_value(getattr(self, "resource_ref"))
        out["allowed_read_operations"] = _serialize_value(getattr(self, "allowed_read_operations"))
        out["audience"] = _serialize_value(getattr(self, "audience"))
        out["expires_at"] = _serialize_value(getattr(self, "expires_at"))
        return out

@dataclass(frozen=True)
class SessionConsentResponse:
    consent_id: str
    status: str
    own_decision: Optional[HistoryConsentDecisionState] = None
    effective_state: Optional[HistoryConsentEffectiveState] = None
    effective_at: Optional[str] = None
    revision: Optional[int] = None
    policy_version: Optional[str] = None
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "SessionConsentResponse":
        kwargs: dict[str, Any] = {}
        if "consent_id" in data:
            kwargs["consent_id"] = data["consent_id"]
        if "status" in data:
            kwargs["status"] = data["status"]
        if "own_decision" in data:
            kwargs["own_decision"] = data["own_decision"]
        if "effective_state" in data:
            kwargs["effective_state"] = data["effective_state"]
        if "effective_at" in data:
            kwargs["effective_at"] = data["effective_at"]
        if "revision" in data:
            kwargs["revision"] = data["revision"]
        if "policy_version" in data:
            kwargs["policy_version"] = data["policy_version"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["consent_id"] = _serialize_value(getattr(self, "consent_id"))
        out["status"] = _serialize_value(getattr(self, "status"))
        val_own_decision = getattr(self, "own_decision")
        if val_own_decision is not None or "own_decision" in self._present_keys:
            out["own_decision"] = _serialize_value(val_own_decision)
        val_effective_state = getattr(self, "effective_state")
        if val_effective_state is not None or "effective_state" in self._present_keys:
            out["effective_state"] = _serialize_value(val_effective_state)
        val_effective_at = getattr(self, "effective_at")
        if val_effective_at is not None or "effective_at" in self._present_keys:
            out["effective_at"] = _serialize_value(val_effective_at)
        val_revision = getattr(self, "revision")
        if val_revision is not None or "revision" in self._present_keys:
            out["revision"] = _serialize_value(val_revision)
        val_policy_version = getattr(self, "policy_version")
        if val_policy_version is not None or "policy_version" in self._present_keys:
            out["policy_version"] = _serialize_value(val_policy_version)
        return out

@dataclass(frozen=True)
class HistoryConsentInvitationCreateRequest:
    session_ref: str
    policy_version: str
    revision: int
    ttl_seconds: Optional[int] = None
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "HistoryConsentInvitationCreateRequest":
        kwargs: dict[str, Any] = {}
        if "session_ref" in data:
            kwargs["session_ref"] = data["session_ref"]
        if "policy_version" in data:
            kwargs["policy_version"] = data["policy_version"]
        if "revision" in data:
            kwargs["revision"] = data["revision"]
        if "ttl_seconds" in data:
            kwargs["ttl_seconds"] = data["ttl_seconds"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["session_ref"] = _serialize_value(getattr(self, "session_ref"))
        out["policy_version"] = _serialize_value(getattr(self, "policy_version"))
        out["revision"] = _serialize_value(getattr(self, "revision"))
        val_ttl_seconds = getattr(self, "ttl_seconds")
        if val_ttl_seconds is not None or "ttl_seconds" in self._present_keys:
            out["ttl_seconds"] = _serialize_value(val_ttl_seconds)
        return out

@dataclass(frozen=True)
class HistoryInvitationReceipt:
    invitation_ref: str
    private_delivery_ref: str
    expires_at: str
    status: InvitationStatus
    policy_version: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "HistoryInvitationReceipt":
        kwargs: dict[str, Any] = {}
        if "invitation_ref" in data:
            kwargs["invitation_ref"] = data["invitation_ref"]
        if "private_delivery_ref" in data:
            kwargs["private_delivery_ref"] = data["private_delivery_ref"]
        if "expires_at" in data:
            kwargs["expires_at"] = data["expires_at"]
        if "status" in data:
            kwargs["status"] = data["status"]
        if "policy_version" in data:
            kwargs["policy_version"] = data["policy_version"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["invitation_ref"] = _serialize_value(getattr(self, "invitation_ref"))
        out["private_delivery_ref"] = _serialize_value(getattr(self, "private_delivery_ref"))
        out["expires_at"] = _serialize_value(getattr(self, "expires_at"))
        out["status"] = _serialize_value(getattr(self, "status"))
        out["policy_version"] = _serialize_value(getattr(self, "policy_version"))
        return out

@dataclass(frozen=True)
class HistoryConsentInvitationRedeemRequest:
    pass

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "HistoryConsentInvitationRedeemRequest":
        return cls()

    def to_dict(self) -> dict[str, Any]:
        return {}

@dataclass(frozen=True)
class TransactionRedeemResponse:
    form_session_ref: str
    expires_at: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "TransactionRedeemResponse":
        kwargs: dict[str, Any] = {}
        if "form_session_ref" in data:
            kwargs["form_session_ref"] = data["form_session_ref"]
        if "expires_at" in data:
            kwargs["expires_at"] = data["expires_at"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["form_session_ref"] = _serialize_value(getattr(self, "form_session_ref"))
        out["expires_at"] = _serialize_value(getattr(self, "expires_at"))
        return out

@dataclass(frozen=True)
class SetupPermissionItem:
    member_ref: str
    display_label: str
    native_role: AppRole
    grant_status: SetupGrantStatus
    revision: int
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "SetupPermissionItem":
        kwargs: dict[str, Any] = {}
        if "member_ref" in data:
            kwargs["member_ref"] = data["member_ref"]
        if "display_label" in data:
            kwargs["display_label"] = data["display_label"]
        if "native_role" in data:
            kwargs["native_role"] = data["native_role"]
        if "grant_status" in data:
            kwargs["grant_status"] = data["grant_status"]
        if "revision" in data:
            kwargs["revision"] = data["revision"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["member_ref"] = _serialize_value(getattr(self, "member_ref"))
        out["display_label"] = _serialize_value(getattr(self, "display_label"))
        out["native_role"] = _serialize_value(getattr(self, "native_role"))
        out["grant_status"] = _serialize_value(getattr(self, "grant_status"))
        out["revision"] = _serialize_value(getattr(self, "revision"))
        return out

@dataclass(frozen=True)
class SetupPermissionListPage:
    next_cursor: Optional[str]
    items: list[SetupPermissionItem]
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "SetupPermissionListPage":
        kwargs: dict[str, Any] = {}
        if "next_cursor" in data:
            kwargs["next_cursor"] = data["next_cursor"]
        if "items" in data:
            kwargs["items"] = [SetupPermissionItem.from_dict(x) if isinstance(x, dict) else x for x in data["items"]] if data["items"] is not None else None
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["next_cursor"] = _serialize_value(getattr(self, "next_cursor"))
        out["items"] = _serialize_value(getattr(self, "items"))
        return out

@dataclass(frozen=True)
class SetupPermissionMutationRequest:
    operation: SetupGrantOperation
    grantee_ref: str
    expected_revision: int
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "SetupPermissionMutationRequest":
        kwargs: dict[str, Any] = {}
        if "operation" in data:
            kwargs["operation"] = data["operation"]
        if "grantee_ref" in data:
            kwargs["grantee_ref"] = data["grantee_ref"]
        if "expected_revision" in data:
            kwargs["expected_revision"] = data["expected_revision"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["operation"] = _serialize_value(getattr(self, "operation"))
        out["grantee_ref"] = _serialize_value(getattr(self, "grantee_ref"))
        out["expected_revision"] = _serialize_value(getattr(self, "expected_revision"))
        return out

@dataclass(frozen=True)
class GrantMutationResponse:
    grant_id: str
    status: Literal["ACTIVE", "REVOKED"]
    revision: int
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "GrantMutationResponse":
        kwargs: dict[str, Any] = {}
        if "grant_id" in data:
            kwargs["grant_id"] = data["grant_id"]
        if "status" in data:
            kwargs["status"] = data["status"]
        if "revision" in data:
            kwargs["revision"] = data["revision"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["grant_id"] = _serialize_value(getattr(self, "grant_id"))
        out["status"] = _serialize_value(getattr(self, "status"))
        out["revision"] = _serialize_value(getattr(self, "revision"))
        return out

@dataclass(frozen=True)
class CreateFormSessionRequest:
    action: P0CreateFormAction
    expected_revision: int
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "CreateFormSessionRequest":
        kwargs: dict[str, Any] = {}
        if "action" in data:
            kwargs["action"] = data["action"]
        if "expected_revision" in data:
            kwargs["expected_revision"] = data["expected_revision"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["action"] = _serialize_value(getattr(self, "action"))
        out["expected_revision"] = _serialize_value(getattr(self, "expected_revision"))
        return out

@dataclass(frozen=True)
class FormSessionCreatedResponse:
    form_session_ref: str
    expires_at: str
    revision: int
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "FormSessionCreatedResponse":
        kwargs: dict[str, Any] = {}
        if "form_session_ref" in data:
            kwargs["form_session_ref"] = data["form_session_ref"]
        if "expires_at" in data:
            kwargs["expires_at"] = data["expires_at"]
        if "revision" in data:
            kwargs["revision"] = data["revision"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["form_session_ref"] = _serialize_value(getattr(self, "form_session_ref"))
        out["expires_at"] = _serialize_value(getattr(self, "expires_at"))
        out["revision"] = _serialize_value(getattr(self, "revision"))
        return out

@dataclass(frozen=True)
class FormFieldDescriptor:
    name: str
    kind: Literal["text", "select", "boolean", "secret", "readonly"]
    label: str
    required: bool
    sensitive: bool
    options: Optional[list[str]] = None
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "FormFieldDescriptor":
        kwargs: dict[str, Any] = {}
        if "name" in data:
            kwargs["name"] = data["name"]
        if "kind" in data:
            kwargs["kind"] = data["kind"]
        if "label" in data:
            kwargs["label"] = data["label"]
        if "required" in data:
            kwargs["required"] = data["required"]
        if "sensitive" in data:
            kwargs["sensitive"] = data["sensitive"]
        if "options" in data:
            kwargs["options"] = data["options"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["name"] = _serialize_value(getattr(self, "name"))
        out["kind"] = _serialize_value(getattr(self, "kind"))
        out["label"] = _serialize_value(getattr(self, "label"))
        out["required"] = _serialize_value(getattr(self, "required"))
        out["sensitive"] = _serialize_value(getattr(self, "sensitive"))
        val_options = getattr(self, "options")
        if val_options is not None or "options" in self._present_keys:
            out["options"] = _serialize_value(val_options)
        return out

@dataclass(frozen=True)
class FormSessionDetailResponse:
    action: P0FormAction
    fields: list[FormFieldDescriptor]
    expires_at: str
    revision: int
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "FormSessionDetailResponse":
        kwargs: dict[str, Any] = {}
        if "action" in data:
            kwargs["action"] = data["action"]
        if "fields" in data:
            kwargs["fields"] = [FormFieldDescriptor.from_dict(x) if isinstance(x, dict) else x for x in data["fields"]] if data["fields"] is not None else None
        if "expires_at" in data:
            kwargs["expires_at"] = data["expires_at"]
        if "revision" in data:
            kwargs["revision"] = data["revision"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["action"] = _serialize_value(getattr(self, "action"))
        out["fields"] = _serialize_value(getattr(self, "fields"))
        out["expires_at"] = _serialize_value(getattr(self, "expires_at"))
        out["revision"] = _serialize_value(getattr(self, "revision"))
        return out

@dataclass(frozen=True)
class FormSubmitRequest:
    values: dict[str, Any]
    revision: int
    confirmation: Optional[bool] = None
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "FormSubmitRequest":
        kwargs: dict[str, Any] = {}
        if "values" in data:
            kwargs["values"] = data["values"]
        if "revision" in data:
            kwargs["revision"] = data["revision"]
        if "confirmation" in data:
            kwargs["confirmation"] = data["confirmation"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["values"] = _serialize_value(getattr(self, "values"))
        out["revision"] = _serialize_value(getattr(self, "revision"))
        val_confirmation = getattr(self, "confirmation")
        if val_confirmation is not None or "confirmation" in self._present_keys:
            out["confirmation"] = _serialize_value(val_confirmation)
        return out

@dataclass(frozen=True)
class FormSubmitResponse:
    status: str
    revision: int
    job_ref: Optional[str] = None
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "FormSubmitResponse":
        kwargs: dict[str, Any] = {}
        if "status" in data:
            kwargs["status"] = data["status"]
        if "revision" in data:
            kwargs["revision"] = data["revision"]
        if "job_ref" in data:
            kwargs["job_ref"] = data["job_ref"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["status"] = _serialize_value(getattr(self, "status"))
        out["revision"] = _serialize_value(getattr(self, "revision"))
        val_job_ref = getattr(self, "job_ref")
        if val_job_ref is not None or "job_ref" in self._present_keys:
            out["job_ref"] = _serialize_value(val_job_ref)
        return out

@dataclass(frozen=True)
class DiscordLoginStartRequest:
    installation_ref: Optional[str] = None
    continuation_ref: Optional[str] = None
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "DiscordLoginStartRequest":
        kwargs: dict[str, Any] = {}
        if "installation_ref" in data:
            kwargs["installation_ref"] = data["installation_ref"]
        if "continuation_ref" in data:
            kwargs["continuation_ref"] = data["continuation_ref"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        val_installation_ref = getattr(self, "installation_ref")
        if val_installation_ref is not None or "installation_ref" in self._present_keys:
            out["installation_ref"] = _serialize_value(val_installation_ref)
        val_continuation_ref = getattr(self, "continuation_ref")
        if val_continuation_ref is not None or "continuation_ref" in self._present_keys:
            out["continuation_ref"] = _serialize_value(val_continuation_ref)
        return out

@dataclass(frozen=True)
class DeletionRequest:
    target_ref: str
    confirmation: str
    revision: int
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "DeletionRequest":
        kwargs: dict[str, Any] = {}
        if "target_ref" in data:
            kwargs["target_ref"] = data["target_ref"]
        if "confirmation" in data:
            kwargs["confirmation"] = data["confirmation"]
        if "revision" in data:
            kwargs["revision"] = data["revision"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["target_ref"] = _serialize_value(getattr(self, "target_ref"))
        out["confirmation"] = _serialize_value(getattr(self, "confirmation"))
        out["revision"] = _serialize_value(getattr(self, "revision"))
        return out

@dataclass(frozen=True)
class DeletionJobAdmissionResponse:
    job_id: str
    status: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "DeletionJobAdmissionResponse":
        kwargs: dict[str, Any] = {}
        if "job_id" in data:
            kwargs["job_id"] = data["job_id"]
        if "status" in data:
            kwargs["status"] = data["status"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["job_id"] = _serialize_value(getattr(self, "job_id"))
        out["status"] = _serialize_value(getattr(self, "status"))
        return out

@dataclass(frozen=True)
class DeletionJobDetail:
    job_id: str
    status: str
    completed_classes: list[str]
    pending_classes: list[str]
    error_code: Optional[str]
    updated_at: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "DeletionJobDetail":
        kwargs: dict[str, Any] = {}
        if "job_id" in data:
            kwargs["job_id"] = data["job_id"]
        if "status" in data:
            kwargs["status"] = data["status"]
        if "completed_classes" in data:
            kwargs["completed_classes"] = data["completed_classes"]
        if "pending_classes" in data:
            kwargs["pending_classes"] = data["pending_classes"]
        if "error_code" in data:
            kwargs["error_code"] = data["error_code"]
        if "updated_at" in data:
            kwargs["updated_at"] = data["updated_at"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["job_id"] = _serialize_value(getattr(self, "job_id"))
        out["status"] = _serialize_value(getattr(self, "status"))
        out["completed_classes"] = _serialize_value(getattr(self, "completed_classes"))
        out["pending_classes"] = _serialize_value(getattr(self, "pending_classes"))
        out["error_code"] = _serialize_value(getattr(self, "error_code"))
        out["updated_at"] = _serialize_value(getattr(self, "updated_at"))
        return out

@dataclass(frozen=True)
class LivenessResponse:
    status: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "LivenessResponse":
        kwargs: dict[str, Any] = {}
        if "status" in data:
            kwargs["status"] = data["status"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["status"] = _serialize_value(getattr(self, "status"))
        return out

@dataclass(frozen=True)
class LivenessUnavailableResponse:
    status: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "LivenessUnavailableResponse":
        kwargs: dict[str, Any] = {}
        if "status" in data:
            kwargs["status"] = data["status"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["status"] = _serialize_value(getattr(self, "status"))
        return out

@dataclass(frozen=True)
class ReadinessResponse:
    status: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "ReadinessResponse":
        kwargs: dict[str, Any] = {}
        if "status" in data:
            kwargs["status"] = data["status"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["status"] = _serialize_value(getattr(self, "status"))
        return out

@dataclass(frozen=True)
class ReadinessUnavailableResponse:
    status: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "ReadinessUnavailableResponse":
        kwargs: dict[str, Any] = {}
        if "status" in data:
            kwargs["status"] = data["status"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["status"] = _serialize_value(getattr(self, "status"))
        return out

@dataclass(frozen=True)
class ErrorReportRequest:
    category: ErrorReportCategory
    consent: bool
    idempotency_key: str
    diagnostic_ref: Optional[str] = None
    bot_ref: Optional[str] = None
    description: Optional[str] = None
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "ErrorReportRequest":
        kwargs: dict[str, Any] = {}
        if "diagnostic_ref" in data:
            kwargs["diagnostic_ref"] = data["diagnostic_ref"]
        if "bot_ref" in data:
            kwargs["bot_ref"] = data["bot_ref"]
        if "category" in data:
            kwargs["category"] = data["category"]
        if "description" in data:
            kwargs["description"] = data["description"]
        if "consent" in data:
            kwargs["consent"] = data["consent"]
        if "idempotency_key" in data:
            kwargs["idempotency_key"] = data["idempotency_key"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["category"] = _serialize_value(getattr(self, "category"))
        out["consent"] = _serialize_value(getattr(self, "consent"))
        out["idempotency_key"] = _serialize_value(getattr(self, "idempotency_key"))
        val_diagnostic_ref = getattr(self, "diagnostic_ref")
        if val_diagnostic_ref is not None or "diagnostic_ref" in self._present_keys:
            out["diagnostic_ref"] = _serialize_value(val_diagnostic_ref)
        val_bot_ref = getattr(self, "bot_ref")
        if val_bot_ref is not None or "bot_ref" in self._present_keys:
            out["bot_ref"] = _serialize_value(val_bot_ref)
        val_description = getattr(self, "description")
        if val_description is not None or "description" in self._present_keys:
            out["description"] = _serialize_value(val_description)
        return out

@dataclass(frozen=True)
class ErrorReportReceipt:
    report_id: str
    status: Literal["OPEN", "INVESTIGATING", "RESOLVED", "DISMISSED"]
    created_at: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "ErrorReportReceipt":
        kwargs: dict[str, Any] = {}
        if "report_id" in data:
            kwargs["report_id"] = data["report_id"]
        if "status" in data:
            kwargs["status"] = data["status"]
        if "created_at" in data:
            kwargs["created_at"] = data["created_at"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["report_id"] = _serialize_value(getattr(self, "report_id"))
        out["status"] = _serialize_value(getattr(self, "status"))
        out["created_at"] = _serialize_value(getattr(self, "created_at"))
        return out

@dataclass(frozen=True)
class ModelContextHistoryTurn:
    role: Literal["user", "assistant"]
    text: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "ModelContextHistoryTurn":
        kwargs: dict[str, Any] = {}
        if "role" in data:
            kwargs["role"] = data["role"]
        if "text" in data:
            kwargs["text"] = data["text"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["role"] = _serialize_value(getattr(self, "role"))
        out["text"] = _serialize_value(getattr(self, "text"))
        return out

@dataclass(frozen=True)
class ModelContext:
    bot_display_name: str
    permitted_capabilities: list[str]
    consented_history: list[ModelContextHistoryTurn]
    locale: Literal["en", "th"]
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "ModelContext":
        kwargs: dict[str, Any] = {}
        if "bot_display_name" in data:
            kwargs["bot_display_name"] = data["bot_display_name"]
        if "permitted_capabilities" in data:
            kwargs["permitted_capabilities"] = data["permitted_capabilities"]
        if "consented_history" in data:
            kwargs["consented_history"] = [ModelContextHistoryTurn.from_dict(x) if isinstance(x, dict) else x for x in data["consented_history"]] if data["consented_history"] is not None else None
        if "locale" in data:
            kwargs["locale"] = data["locale"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["bot_display_name"] = _serialize_value(getattr(self, "bot_display_name"))
        out["permitted_capabilities"] = _serialize_value(getattr(self, "permitted_capabilities"))
        out["consented_history"] = _serialize_value(getattr(self, "consented_history"))
        out["locale"] = _serialize_value(getattr(self, "locale"))
        return out

@dataclass(frozen=True)
class ApprovalSummary:
    approval_id: str
    approval_type: str
    status: Literal["PENDING", "APPROVED", "REJECTED", "EXPIRED"]
    preview: SafePreview
    expires_at: str
    revision: int
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "ApprovalSummary":
        kwargs: dict[str, Any] = {}
        if "approval_id" in data:
            kwargs["approval_id"] = data["approval_id"]
        if "approval_type" in data:
            kwargs["approval_type"] = data["approval_type"]
        if "status" in data:
            kwargs["status"] = data["status"]
        if "preview" in data:
            val = data["preview"]
            kwargs["preview"] = SafePreview.from_dict(val) if isinstance(val, dict) else val
        if "expires_at" in data:
            kwargs["expires_at"] = data["expires_at"]
        if "revision" in data:
            kwargs["revision"] = data["revision"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["approval_id"] = _serialize_value(getattr(self, "approval_id"))
        out["approval_type"] = _serialize_value(getattr(self, "approval_type"))
        out["status"] = _serialize_value(getattr(self, "status"))
        out["preview"] = _serialize_value(getattr(self, "preview"))
        out["expires_at"] = _serialize_value(getattr(self, "expires_at"))
        out["revision"] = _serialize_value(getattr(self, "revision"))
        return out

@dataclass(frozen=True)
class ToolSummary:
    tool_id: str
    platform: Platform
    display_name: str
    operations: list[str]
    read_only: bool
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "ToolSummary":
        kwargs: dict[str, Any] = {}
        if "tool_id" in data:
            kwargs["tool_id"] = data["tool_id"]
        if "platform" in data:
            kwargs["platform"] = data["platform"]
        if "display_name" in data:
            kwargs["display_name"] = data["display_name"]
        if "operations" in data:
            kwargs["operations"] = data["operations"]
        if "read_only" in data:
            kwargs["read_only"] = data["read_only"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["tool_id"] = _serialize_value(getattr(self, "tool_id"))
        out["platform"] = _serialize_value(getattr(self, "platform"))
        out["display_name"] = _serialize_value(getattr(self, "display_name"))
        out["operations"] = _serialize_value(getattr(self, "operations"))
        out["read_only"] = _serialize_value(getattr(self, "read_only"))
        return out

@dataclass(frozen=True)
class TriggerSummary:
    trigger_id: str
    platform: Platform
    slug: str
    status: Literal["ACTIVE", "PAUSED", "REVOKED"]
    revision: int
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "TriggerSummary":
        kwargs: dict[str, Any] = {}
        if "trigger_id" in data:
            kwargs["trigger_id"] = data["trigger_id"]
        if "platform" in data:
            kwargs["platform"] = data["platform"]
        if "slug" in data:
            kwargs["slug"] = data["slug"]
        if "status" in data:
            kwargs["status"] = data["status"]
        if "revision" in data:
            kwargs["revision"] = data["revision"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["trigger_id"] = _serialize_value(getattr(self, "trigger_id"))
        out["platform"] = _serialize_value(getattr(self, "platform"))
        out["slug"] = _serialize_value(getattr(self, "slug"))
        out["status"] = _serialize_value(getattr(self, "status"))
        out["revision"] = _serialize_value(getattr(self, "revision"))
        return out

@dataclass(frozen=True)
class SessionSummary:
    session_id: str
    bot_id: str
    session_type: Audience
    platform: Platform
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "SessionSummary":
        kwargs: dict[str, Any] = {}
        if "session_id" in data:
            kwargs["session_id"] = data["session_id"]
        if "bot_id" in data:
            kwargs["bot_id"] = data["bot_id"]
        if "session_type" in data:
            kwargs["session_type"] = data["session_type"]
        if "platform" in data:
            kwargs["platform"] = data["platform"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["session_id"] = _serialize_value(getattr(self, "session_id"))
        out["bot_id"] = _serialize_value(getattr(self, "bot_id"))
        out["session_type"] = _serialize_value(getattr(self, "session_type"))
        out["platform"] = _serialize_value(getattr(self, "platform"))
        return out

@dataclass(frozen=True)
class PrincipalRef:
    principal_type: OriginPrincipalType
    principal_id: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "PrincipalRef":
        kwargs: dict[str, Any] = {}
        if "principal_type" in data:
            kwargs["principal_type"] = data["principal_type"]
        if "principal_id" in data:
            kwargs["principal_id"] = data["principal_id"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["principal_type"] = _serialize_value(getattr(self, "principal_type"))
        out["principal_id"] = _serialize_value(getattr(self, "principal_id"))
        return out

@dataclass(frozen=True)
class DestinationRef:
    bot_id: str
    chat_ref: str
    platform: Platform
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "DestinationRef":
        kwargs: dict[str, Any] = {}
        if "bot_id" in data:
            kwargs["bot_id"] = data["bot_id"]
        if "chat_ref" in data:
            kwargs["chat_ref"] = data["chat_ref"]
        if "platform" in data:
            kwargs["platform"] = data["platform"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["bot_id"] = _serialize_value(getattr(self, "bot_id"))
        out["chat_ref"] = _serialize_value(getattr(self, "chat_ref"))
        out["platform"] = _serialize_value(getattr(self, "platform"))
        return out

@dataclass(frozen=True)
class PresetSummary:
    preset_id: str
    content: str
    revision: int
    updated_at: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "PresetSummary":
        kwargs: dict[str, Any] = {}
        if "preset_id" in data:
            kwargs["preset_id"] = data["preset_id"]
        if "content" in data:
            kwargs["content"] = data["content"]
        if "revision" in data:
            kwargs["revision"] = data["revision"]
        if "updated_at" in data:
            kwargs["updated_at"] = data["updated_at"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["preset_id"] = _serialize_value(getattr(self, "preset_id"))
        out["content"] = _serialize_value(getattr(self, "content"))
        out["revision"] = _serialize_value(getattr(self, "revision"))
        out["updated_at"] = _serialize_value(getattr(self, "updated_at"))
        return out

@dataclass(frozen=True)
class AgentSummary:
    agent_id: str
    agent_role: AgentRole
    skills: list[str]
    availability: Literal["READY", "UNAVAILABLE", "INCOMPATIBLE"]
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "AgentSummary":
        kwargs: dict[str, Any] = {}
        if "agent_id" in data:
            kwargs["agent_id"] = data["agent_id"]
        if "agent_role" in data:
            kwargs["agent_role"] = data["agent_role"]
        if "skills" in data:
            kwargs["skills"] = data["skills"]
        if "availability" in data:
            kwargs["availability"] = data["availability"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["agent_id"] = _serialize_value(getattr(self, "agent_id"))
        out["agent_role"] = _serialize_value(getattr(self, "agent_role"))
        out["skills"] = _serialize_value(getattr(self, "skills"))
        out["availability"] = _serialize_value(getattr(self, "availability"))
        return out

QuotaSummary = Union[QuotaSummaryProjectFunded, QuotaSummaryByok]
SessionConsentRequest = Union[HistoryConsentDecisionRequest, SensitiveToolConsentRequest]

@dataclass(frozen=True)
class LifecycleTransition:
    request_id: str
    from_status: Literal["QUEUED", "RUNNING", "PAUSE_REQUESTED", "PAUSED", "CANCEL_REQUESTED", "CANCELLED", "COMPLETED", "FAILED", "EXPIRED", "REJECTED", "RECOVERY_REQUIRED", "WAITING_APPROVAL"]
    to_status: Literal["QUEUED", "RUNNING", "PAUSE_REQUESTED", "PAUSED", "CANCEL_REQUESTED", "CANCELLED", "COMPLETED", "FAILED", "EXPIRED", "REJECTED", "RECOVERY_REQUIRED", "WAITING_APPROVAL"]
    revision: int
    reason_code: str
    actor_principal_type: Literal["USER", "BOT", "SERVICE"]
    occurred_at: str
    trace_id: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "LifecycleTransition":
        kwargs: dict[str, Any] = {}
        if "request_id" in data:
            kwargs["request_id"] = data["request_id"]
        if "from_status" in data:
            kwargs["from_status"] = data["from_status"]
        if "to_status" in data:
            kwargs["to_status"] = data["to_status"]
        if "revision" in data:
            kwargs["revision"] = data["revision"]
        if "reason_code" in data:
            kwargs["reason_code"] = data["reason_code"]
        if "actor_principal_type" in data:
            kwargs["actor_principal_type"] = data["actor_principal_type"]
        if "occurred_at" in data:
            kwargs["occurred_at"] = data["occurred_at"]
        if "trace_id" in data:
            kwargs["trace_id"] = data["trace_id"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["request_id"] = _serialize_value(getattr(self, "request_id"))
        out["from_status"] = _serialize_value(getattr(self, "from_status"))
        out["to_status"] = _serialize_value(getattr(self, "to_status"))
        out["revision"] = _serialize_value(getattr(self, "revision"))
        out["reason_code"] = _serialize_value(getattr(self, "reason_code"))
        out["actor_principal_type"] = _serialize_value(getattr(self, "actor_principal_type"))
        out["occurred_at"] = _serialize_value(getattr(self, "occurred_at"))
        out["trace_id"] = _serialize_value(getattr(self, "trace_id"))
        return out

@dataclass(frozen=True)
class NormalizedMessage:
    event_id: str
    platform: Literal["DISCORD", "LINE", "GMAIL", "GOOGLE_CALENDAR", "GITHUB"]
    installation_ref: str
    provider_scope_kind: str
    provider_scope_ref: str
    provider_actor_ref: str
    conversation_ref: str
    message_text: str
    occurred_at: str
    is_bot_authored: bool
    verified_source: Literal["DISCORD_GATEWAY", "LINE_WEBHOOK"]
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "NormalizedMessage":
        kwargs: dict[str, Any] = {}
        if "event_id" in data:
            kwargs["event_id"] = data["event_id"]
        if "platform" in data:
            kwargs["platform"] = data["platform"]
        if "installation_ref" in data:
            kwargs["installation_ref"] = data["installation_ref"]
        if "provider_scope_kind" in data:
            kwargs["provider_scope_kind"] = data["provider_scope_kind"]
        if "provider_scope_ref" in data:
            kwargs["provider_scope_ref"] = data["provider_scope_ref"]
        if "provider_actor_ref" in data:
            kwargs["provider_actor_ref"] = data["provider_actor_ref"]
        if "conversation_ref" in data:
            kwargs["conversation_ref"] = data["conversation_ref"]
        if "message_text" in data:
            kwargs["message_text"] = data["message_text"]
        if "occurred_at" in data:
            kwargs["occurred_at"] = data["occurred_at"]
        if "is_bot_authored" in data:
            kwargs["is_bot_authored"] = data["is_bot_authored"]
        if "verified_source" in data:
            kwargs["verified_source"] = data["verified_source"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["event_id"] = _serialize_value(getattr(self, "event_id"))
        out["platform"] = _serialize_value(getattr(self, "platform"))
        out["installation_ref"] = _serialize_value(getattr(self, "installation_ref"))
        out["provider_scope_kind"] = _serialize_value(getattr(self, "provider_scope_kind"))
        out["provider_scope_ref"] = _serialize_value(getattr(self, "provider_scope_ref"))
        out["provider_actor_ref"] = _serialize_value(getattr(self, "provider_actor_ref"))
        out["conversation_ref"] = _serialize_value(getattr(self, "conversation_ref"))
        out["message_text"] = _serialize_value(getattr(self, "message_text"))
        out["occurred_at"] = _serialize_value(getattr(self, "occurred_at"))
        out["is_bot_authored"] = _serialize_value(getattr(self, "is_bot_authored"))
        out["verified_source"] = _serialize_value(getattr(self, "verified_source"))
        return out

@dataclass(frozen=True)
class NotificationEvent:
    event_id: str
    source: str
    event_type: str
    tenant_id: str
    bot_id: str
    session_id: Optional[str]
    audience: Literal["PRIVATE", "GROUP"]
    severity: Literal["INFO", "WARNING", "ERROR", "RECOVERY"]
    revision: int
    dedupe_key: str
    safe_code: str
    delivery_status: Literal["PENDING", "DELIVERED", "UNKNOWN", "FAILED"]
    action_ref: Optional[str]
    recovery_of_event_id: Optional[str]
    occurred_at: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "NotificationEvent":
        kwargs: dict[str, Any] = {}
        if "event_id" in data:
            kwargs["event_id"] = data["event_id"]
        if "source" in data:
            kwargs["source"] = data["source"]
        if "event_type" in data:
            kwargs["event_type"] = data["event_type"]
        if "tenant_id" in data:
            kwargs["tenant_id"] = data["tenant_id"]
        if "bot_id" in data:
            kwargs["bot_id"] = data["bot_id"]
        if "session_id" in data:
            kwargs["session_id"] = data["session_id"]
        if "audience" in data:
            kwargs["audience"] = data["audience"]
        if "severity" in data:
            kwargs["severity"] = data["severity"]
        if "revision" in data:
            kwargs["revision"] = data["revision"]
        if "dedupe_key" in data:
            kwargs["dedupe_key"] = data["dedupe_key"]
        if "safe_code" in data:
            kwargs["safe_code"] = data["safe_code"]
        if "delivery_status" in data:
            kwargs["delivery_status"] = data["delivery_status"]
        if "action_ref" in data:
            kwargs["action_ref"] = data["action_ref"]
        if "recovery_of_event_id" in data:
            kwargs["recovery_of_event_id"] = data["recovery_of_event_id"]
        if "occurred_at" in data:
            kwargs["occurred_at"] = data["occurred_at"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["event_id"] = _serialize_value(getattr(self, "event_id"))
        out["source"] = _serialize_value(getattr(self, "source"))
        out["event_type"] = _serialize_value(getattr(self, "event_type"))
        out["tenant_id"] = _serialize_value(getattr(self, "tenant_id"))
        out["bot_id"] = _serialize_value(getattr(self, "bot_id"))
        out["session_id"] = _serialize_value(getattr(self, "session_id"))
        out["audience"] = _serialize_value(getattr(self, "audience"))
        out["severity"] = _serialize_value(getattr(self, "severity"))
        out["revision"] = _serialize_value(getattr(self, "revision"))
        out["dedupe_key"] = _serialize_value(getattr(self, "dedupe_key"))
        out["safe_code"] = _serialize_value(getattr(self, "safe_code"))
        out["delivery_status"] = _serialize_value(getattr(self, "delivery_status"))
        out["action_ref"] = _serialize_value(getattr(self, "action_ref"))
        out["recovery_of_event_id"] = _serialize_value(getattr(self, "recovery_of_event_id"))
        out["occurred_at"] = _serialize_value(getattr(self, "occurred_at"))
        return out

@dataclass(frozen=True)
class QueueJob:
    job_id: str
    request_ref: str
    session_ref: str
    attempt: int
    available_at: str
    trace_id: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "QueueJob":
        kwargs: dict[str, Any] = {}
        if "job_id" in data:
            kwargs["job_id"] = data["job_id"]
        if "request_ref" in data:
            kwargs["request_ref"] = data["request_ref"]
        if "session_ref" in data:
            kwargs["session_ref"] = data["session_ref"]
        if "attempt" in data:
            kwargs["attempt"] = data["attempt"]
        if "available_at" in data:
            kwargs["available_at"] = data["available_at"]
        if "trace_id" in data:
            kwargs["trace_id"] = data["trace_id"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["job_id"] = _serialize_value(getattr(self, "job_id"))
        out["request_ref"] = _serialize_value(getattr(self, "request_ref"))
        out["session_ref"] = _serialize_value(getattr(self, "session_ref"))
        out["attempt"] = _serialize_value(getattr(self, "attempt"))
        out["available_at"] = _serialize_value(getattr(self, "available_at"))
        out["trace_id"] = _serialize_value(getattr(self, "trace_id"))
        return out

@dataclass(frozen=True)
class RequestEnvelope:
    request_id: str
    tenant_id: str
    bot_id: str
    session_id: str
    actor_user_id: str
    source_event_key: str
    execution_mode: Literal["SIMPLE"]
    origin_principal_type: Literal["USER", "BOT", "SERVICE"]
    trace_id: str
    admitted_at: str
    client_event_ref: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "RequestEnvelope":
        kwargs: dict[str, Any] = {}
        if "request_id" in data:
            kwargs["request_id"] = data["request_id"]
        if "tenant_id" in data:
            kwargs["tenant_id"] = data["tenant_id"]
        if "bot_id" in data:
            kwargs["bot_id"] = data["bot_id"]
        if "session_id" in data:
            kwargs["session_id"] = data["session_id"]
        if "actor_user_id" in data:
            kwargs["actor_user_id"] = data["actor_user_id"]
        if "source_event_key" in data:
            kwargs["source_event_key"] = data["source_event_key"]
        if "execution_mode" in data:
            kwargs["execution_mode"] = data["execution_mode"]
        if "origin_principal_type" in data:
            kwargs["origin_principal_type"] = data["origin_principal_type"]
        if "trace_id" in data:
            kwargs["trace_id"] = data["trace_id"]
        if "admitted_at" in data:
            kwargs["admitted_at"] = data["admitted_at"]
        if "client_event_ref" in data:
            kwargs["client_event_ref"] = data["client_event_ref"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["request_id"] = _serialize_value(getattr(self, "request_id"))
        out["tenant_id"] = _serialize_value(getattr(self, "tenant_id"))
        out["bot_id"] = _serialize_value(getattr(self, "bot_id"))
        out["session_id"] = _serialize_value(getattr(self, "session_id"))
        out["actor_user_id"] = _serialize_value(getattr(self, "actor_user_id"))
        out["source_event_key"] = _serialize_value(getattr(self, "source_event_key"))
        out["execution_mode"] = _serialize_value(getattr(self, "execution_mode"))
        out["origin_principal_type"] = _serialize_value(getattr(self, "origin_principal_type"))
        out["trace_id"] = _serialize_value(getattr(self, "trace_id"))
        out["admitted_at"] = _serialize_value(getattr(self, "admitted_at"))
        out["client_event_ref"] = _serialize_value(getattr(self, "client_event_ref"))
        return out

@dataclass(frozen=True)
class TrustedRunContext:
    request_ref: str
    tenant_id: str
    installation_id: str
    bot_id: str
    session_id: str
    actor_user_id: str
    graph_thread_id: str
    lease_fence: int
    execution_mode: Literal["SIMPLE"]
    funding_source: Literal["PROJECT_FUNDED", "BYOK"]
    provider: str
    model_id: str
    credential_selector: str
    checkpoint_mode: Literal["OFF", "METADATA_ONLY"]
    consent_epoch: int
    trace_id: str
    max_model_calls: int
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "TrustedRunContext":
        kwargs: dict[str, Any] = {}
        if "request_ref" in data:
            kwargs["request_ref"] = data["request_ref"]
        if "tenant_id" in data:
            kwargs["tenant_id"] = data["tenant_id"]
        if "installation_id" in data:
            kwargs["installation_id"] = data["installation_id"]
        if "bot_id" in data:
            kwargs["bot_id"] = data["bot_id"]
        if "session_id" in data:
            kwargs["session_id"] = data["session_id"]
        if "actor_user_id" in data:
            kwargs["actor_user_id"] = data["actor_user_id"]
        if "graph_thread_id" in data:
            kwargs["graph_thread_id"] = data["graph_thread_id"]
        if "lease_fence" in data:
            kwargs["lease_fence"] = data["lease_fence"]
        if "execution_mode" in data:
            kwargs["execution_mode"] = data["execution_mode"]
        if "funding_source" in data:
            kwargs["funding_source"] = data["funding_source"]
        if "provider" in data:
            kwargs["provider"] = data["provider"]
        if "model_id" in data:
            kwargs["model_id"] = data["model_id"]
        if "credential_selector" in data:
            kwargs["credential_selector"] = data["credential_selector"]
        if "checkpoint_mode" in data:
            kwargs["checkpoint_mode"] = data["checkpoint_mode"]
        if "consent_epoch" in data:
            kwargs["consent_epoch"] = data["consent_epoch"]
        if "trace_id" in data:
            kwargs["trace_id"] = data["trace_id"]
        if "max_model_calls" in data:
            kwargs["max_model_calls"] = data["max_model_calls"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["request_ref"] = _serialize_value(getattr(self, "request_ref"))
        out["tenant_id"] = _serialize_value(getattr(self, "tenant_id"))
        out["installation_id"] = _serialize_value(getattr(self, "installation_id"))
        out["bot_id"] = _serialize_value(getattr(self, "bot_id"))
        out["session_id"] = _serialize_value(getattr(self, "session_id"))
        out["actor_user_id"] = _serialize_value(getattr(self, "actor_user_id"))
        out["graph_thread_id"] = _serialize_value(getattr(self, "graph_thread_id"))
        out["lease_fence"] = _serialize_value(getattr(self, "lease_fence"))
        out["execution_mode"] = _serialize_value(getattr(self, "execution_mode"))
        out["funding_source"] = _serialize_value(getattr(self, "funding_source"))
        out["provider"] = _serialize_value(getattr(self, "provider"))
        out["model_id"] = _serialize_value(getattr(self, "model_id"))
        out["credential_selector"] = _serialize_value(getattr(self, "credential_selector"))
        out["checkpoint_mode"] = _serialize_value(getattr(self, "checkpoint_mode"))
        out["consent_epoch"] = _serialize_value(getattr(self, "consent_epoch"))
        out["trace_id"] = _serialize_value(getattr(self, "trace_id"))
        out["max_model_calls"] = _serialize_value(getattr(self, "max_model_calls"))
        return out

@dataclass(frozen=True)
class WorkerLease:
    request_ref: str
    worker_id: str
    lease_fence: int
    acquired_at: str
    expires_at: str
    _present_keys: frozenset[str] = field(default_factory=frozenset, repr=False, compare=False)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "WorkerLease":
        kwargs: dict[str, Any] = {}
        if "request_ref" in data:
            kwargs["request_ref"] = data["request_ref"]
        if "worker_id" in data:
            kwargs["worker_id"] = data["worker_id"]
        if "lease_fence" in data:
            kwargs["lease_fence"] = data["lease_fence"]
        if "acquired_at" in data:
            kwargs["acquired_at"] = data["acquired_at"]
        if "expires_at" in data:
            kwargs["expires_at"] = data["expires_at"]
        kwargs["_present_keys"] = frozenset(data)
        return cls(**kwargs)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        out["request_ref"] = _serialize_value(getattr(self, "request_ref"))
        out["worker_id"] = _serialize_value(getattr(self, "worker_id"))
        out["lease_fence"] = _serialize_value(getattr(self, "lease_fence"))
        out["acquired_at"] = _serialize_value(getattr(self, "acquired_at"))
        out["expires_at"] = _serialize_value(getattr(self, "expires_at"))
        return out

