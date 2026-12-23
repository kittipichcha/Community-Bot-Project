# AUTO-GENERATED FILE — DO NOT EDIT DIRECTLY. Source: packages/contracts
from __future__ import annotations

import json
import re
from datetime import datetime
from pathlib import Path
from typing import Any
from urllib.parse import unquote_to_bytes, urlparse

_BUNDLE_PATH = Path(__file__).with_name("schema_bundle.json")
_BUNDLE: dict[str, Any] = json.loads(_BUNDLE_PATH.read_text(encoding="utf-8"))

CONTRACT_VERSION: str = _BUNDLE["contract_version"]
CONTRACT_LIMITS: dict[str, Any] = _BUNDLE["limits"]
P0_ROUTE_INVENTORY: list[dict[str, Any]] = _BUNDLE["p0_route_inventory"]

_FORBIDDEN_SECRET_KEYS = frozenset({
    "api_key",
    "client_secret",
    "access_token",
    "refresh_token",
    "private_key",
    "secret_ref",
    "raw_token",
    "bot_token",
    "webhook_secret",
})

_CREDENTIAL_SENTINEL_PATTERNS = [
    re.compile(r"\bsk-(?:live|test|proj|byok)-[A-Za-z0-9_-]{8,}"),
    re.compile(r"\bBearer\s+eyJ[A-Za-z0-9_-]+"),
    re.compile(r"\bgh[pousr]_[A-Za-z0-9]{16,}"),
    re.compile(r"\bxox[baprs]-[A-Za-z0-9-]{10,}"),
]

_EXTRA_RESPONSE_FORBIDDEN_KEYS = frozenset({
    "endpoint",
    "handler",
    "approval_token",
    "callback_url",
    "raw_url",
})

_P0_DISCORD_EXTRA_KINDS = frozenset({
    "status_card",
    "consent_card",
    "error_notice",
    "management_link",
    "button",
})

_HTML_TAG_PATTERN = re.compile(r"<[a-zA-Z!/][^>]*>|<script\b", re.IGNORECASE)
_UNSAFE_URI_SCHEME_PATTERN = re.compile(r"(?:javascript|vbscript|data):", re.IGNORECASE)
_UUID_PATTERN = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", re.IGNORECASE)
_DATETIME_RFC3339_PATTERN = re.compile(
    r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$"
)


def _is_plain_object(value: Any) -> bool:
    return isinstance(value, dict)


def _resolve_json_pointer(root_doc: dict[str, Any], ref: str) -> Any:
    if not isinstance(ref, str) or not ref.startswith("#/"):
        raise ValueError(f"Unsupported $ref format: {ref}")
    parts = [s.replace("~1", "/").replace("~0", "~") for s in ref[2:].split("/")]
    cur: Any = root_doc
    for part in parts:
        if not isinstance(cur, dict) or part not in cur:
            return None
        cur = cur[part]
    return cur


def _deref_schema(schema: dict[str, Any], root_doc: dict[str, Any], seen: set[str] | None = None) -> dict[str, Any]:
    if seen is None:
        seen = set()
    cur = schema
    while isinstance(cur, dict) and isinstance(cur.get("$ref"), str):
        ref = cur["$ref"]
        if ref in seen:
            raise ValueError(f"Cyclic $ref detected: {ref}")
        seen.add(ref)
        resolved = _resolve_json_pointer(root_doc, ref)
        if resolved is None:
            return {"__brokenRef": ref}
        cur = resolved
    return cur


def _matches_type(value: Any, type_name: str) -> bool:
    if type_name == "null":
        return value is None
    if type_name == "boolean":
        return isinstance(value, bool)
    if type_name == "integer":
        return isinstance(value, int) and not isinstance(value, bool)
    if type_name == "number":
        return isinstance(value, (int, float)) and not isinstance(value, bool)
    if type_name == "string":
        return isinstance(value, str)
    if type_name == "array":
        return isinstance(value, list)
    if type_name == "object":
        return isinstance(value, dict)
    return False


def _matches_format(value: str, fmt: str) -> bool:
    if not isinstance(value, str):
        return True
    if fmt == "uuid":
        return bool(_UUID_PATTERN.fullmatch(value))
    if fmt == "date-time":
        if not _DATETIME_RFC3339_PATTERN.fullmatch(value):
            return False
        offset = re.search(r"[+-](\d{2}):(\d{2})$", value)
        if offset and (int(offset[1]) > 23 or int(offset[2]) > 59):
            return False
        try:
            iso = value[:-1] + "+00:00" if value.endswith("Z") else value
            datetime.fromisoformat(iso)
            return True
        except ValueError:
            return False
    if fmt == "uri":
        parsed = urlparse(value)
        return parsed.scheme in ("https", "http") and bool(parsed.netloc)
    return True


def _matches_pattern(pattern: str, value: str) -> bool:
    if pattern.startswith("^") and pattern.endswith("$"):
        core = pattern[1:-1]
        return re.fullmatch(core, value) is not None
    return re.search(pattern, value) is not None


def _collect_allowed_properties(schema: dict[str, Any], root_doc: dict[str, Any], seen: set[str] | None = None) -> set[str]:
    if seen is None:
        seen = set()
    allowed: set[str] = set()
    resolved = _deref_schema(schema, root_doc, set(seen))
    if not isinstance(resolved, dict) or "__brokenRef" in resolved:
        return allowed
    props = resolved.get("properties")
    if isinstance(props, dict):
        allowed.update(props.keys())
    all_of = resolved.get("allOf")
    if isinstance(all_of, list):
        for branch in all_of:
            allowed.update(_collect_allowed_properties(branch, root_doc, seen))
    return allowed


def _validate_schema_node(
    schema: Any,
    value: Any,
    root_doc: dict[str, Any],
    field_path: str,
    ignore_top_level_additional_props: bool = False,
) -> list[dict[str, str]]:
    errors: list[dict[str, str]] = []
    if not isinstance(schema, dict):
        return errors

    resolved = _deref_schema(schema, root_doc)
    if "__brokenRef" in resolved:
        errors.append({
            "field": field_path or "$",
            "code": "BROKEN_REF",
            "message": f"Unresolvable schema ref {resolved['__brokenRef']}",
        })
        return errors

    if "const" in resolved:
        const_val = resolved["const"]
        if type(value) is not type(const_val) or value != const_val:
            errors.append({
                "field": field_path or "$",
                "code": "CONST_MISMATCH",
                "message": f"Expected constant value {json.dumps(const_val)}",
            })
            return errors

    if isinstance(resolved.get("enum"), list):
        if not any(type(v) is type(value) and v == value for v in resolved["enum"]):
            errors.append({
                "field": field_path or "$",
                "code": "ENUM_MISMATCH",
                "message": f"Value not in allowed enum [{', '.join(map(str, resolved['enum']))}]",
            })
            return errors

    if "type" in resolved:
        raw_t = resolved["type"]
        allowed_types = raw_t if isinstance(raw_t, list) else [raw_t]
        if not any(_matches_type(value, t) for t in allowed_types):
            errors.append({
                "field": field_path or "$",
                "code": "TYPE_MISMATCH",
                "message": f"Expected type {'|'.join(allowed_types)}",
            })
            return errors

    if isinstance(value, str):
        if "minLength" in resolved and len(value) < resolved["minLength"]:
            errors.append({
                "field": field_path or "$",
                "code": "MIN_LENGTH",
                "message": f"String length must be >= {resolved['minLength']}",
            })
        if "maxLength" in resolved and len(value) > resolved["maxLength"]:
            errors.append({
                "field": field_path or "$",
                "code": "MAX_LENGTH",
                "message": f"String length must be <= {resolved['maxLength']}",
            })
        if "pattern" in resolved and not _matches_pattern(resolved["pattern"], value):
            errors.append({
                "field": field_path or "$",
                "code": "PATTERN_MISMATCH",
                "message": "String does not match required pattern",
            })
        if "format" in resolved and not _matches_format(value, resolved["format"]):
            errors.append({
                "field": field_path or "$",
                "code": "FORMAT_MISMATCH",
                "message": f"String does not match format {resolved['format']}",
            })

    if isinstance(value, (int, float)) and not isinstance(value, bool):
        if "minimum" in resolved and value < resolved["minimum"]:
            errors.append({
                "field": field_path or "$",
                "code": "MINIMUM",
                "message": f"Number must be >= {resolved['minimum']}",
            })
        if "maximum" in resolved and value > resolved["maximum"]:
            errors.append({
                "field": field_path or "$",
                "code": "MAXIMUM",
                "message": f"Number must be <= {resolved['maximum']}",
            })

    if isinstance(value, list):
        if "minItems" in resolved and len(value) < resolved["minItems"]:
            errors.append({
                "field": field_path or "$",
                "code": "MIN_ITEMS",
                "message": f"Array length must be >= {resolved['minItems']}",
            })
        if "maxItems" in resolved and len(value) > resolved["maxItems"]:
            errors.append({
                "field": field_path or "$",
                "code": "MAX_ITEMS",
                "message": f"Array length must be <= {resolved['maxItems']}",
            })
        if "items" in resolved:
            for i, item in enumerate(value):
                errors.extend(_validate_schema_node(resolved["items"], item, root_doc, f"{field_path}[{i}]"))

    if isinstance(value, dict):
        if isinstance(resolved.get("required"), list):
            for req_key in resolved["required"]:
                if req_key not in value:
                    errors.append({
                        "field": f"{field_path}.{req_key}" if field_path else req_key,
                        "code": "REQUIRED_FIELD",
                        "message": f"Missing required field {req_key}",
                    })

        props = resolved.get("properties")
        if isinstance(props, dict):
            for prop_key, prop_schema in props.items():
                if prop_key in value:
                    next_path = f"{field_path}.{prop_key}" if field_path else prop_key
                    errors.extend(_validate_schema_node(prop_schema, value[prop_key], root_doc, next_path))

        add_props = resolved.get("additionalProperties")
        if not ignore_top_level_additional_props and add_props is False and not isinstance(resolved.get("allOf"), list):
            declared = props if isinstance(props, dict) else {}
            for key in value:
                if key not in declared:
                    errors.append({
                        "field": f"{field_path}.{key}" if field_path else key,
                        "code": "ADDITIONAL_PROPERTY",
                        "message": f"Unexpected property {key}",
                    })
        elif isinstance(add_props, dict):
            declared = props if isinstance(props, dict) else {}
            for key, prop_val in value.items():
                if key not in declared:
                    next_path = f"{field_path}.{key}" if field_path else key
                    errors.extend(_validate_schema_node(add_props, prop_val, root_doc, next_path, False))

        if not ignore_top_level_additional_props and (
            resolved.get("unevaluatedProperties") is False or (
                isinstance(resolved.get("allOf"), list) and add_props is False
            )
        ):
            allowed = _collect_allowed_properties(resolved, root_doc)
            for key in value:
                if key not in allowed:
                    errors.append({
                        "field": f"{field_path}.{key}" if field_path else key,
                        "code": "ADDITIONAL_PROPERTY",
                        "message": f"Unexpected property {key}",
                    })

    if isinstance(resolved.get("allOf"), list):
        for branch in resolved["allOf"]:
            errors.extend(_validate_schema_node(branch, value, root_doc, field_path, True))

    if isinstance(resolved.get("oneOf"), list):
        match_count = 0
        for branch in resolved["oneOf"]:
            if not _validate_schema_node(branch, value, root_doc, field_path):
                match_count += 1
        if match_count != 1:
            errors.append({
                "field": field_path or "$",
                "code": "ONEOF_MISMATCH",
                "message": "Value does not match any oneOf branch" if match_count == 0 else "Value matched multiple oneOf branches",
            })

    if isinstance(resolved.get("anyOf"), list):
        if not any(not _validate_schema_node(b, value, root_doc, field_path) for b in resolved["anyOf"]):
            errors.append({
                "field": field_path or "$",
                "code": "ANYOF_MISMATCH",
                "message": "Value does not match any anyOf branch",
            })

    if "not" in resolved:
        if not _validate_schema_node(resolved["not"], value, root_doc, field_path):
            errors.append({
                "field": field_path or "$",
                "code": "NOT_VIOLATED",
                "message": "Value matched forbidden schema branch",
            })

    if "if" in resolved:
        if not _validate_schema_node(resolved["if"], value, root_doc, field_path):
            if "then" in resolved:
                errors.extend(_validate_schema_node(resolved["then"], value, root_doc, field_path))
        elif "else" in resolved:
            errors.extend(_validate_schema_node(resolved["else"], value, root_doc, field_path))

    return errors


def _scan_payload_for_secrets(node: Any, field_path: str, errors: list[dict[str, str]], check_keys: bool = True) -> None:
    if isinstance(node, str):
        for pat in _CREDENTIAL_SENTINEL_PATTERNS:
            if pat.search(node):
                errors.append({
                    "field": field_path or "$",
                    "code": "CREDENTIAL_SENTINEL_LEAK",
                    "message": "Response payload contains credential-like token pattern",
                })
                break
        return
    if isinstance(node, list):
        for i, item in enumerate(node):
            _scan_payload_for_secrets(item, f"{field_path}[{i}]", errors, check_keys)
        return
    if isinstance(node, dict):
        for k, v in node.items():
            next_path = f"{field_path}.{k}" if field_path else k
            if check_keys and k in _FORBIDDEN_SECRET_KEYS:
                errors.append({
                    "field": next_path,
                    "code": "SECRET_FIELD_IN_RESPONSE",
                    "message": f"Forbidden secret field {k} in response payload",
                })
            _scan_payload_for_secrets(v, next_path, errors, check_keys)


def _scan_schema_for_secret_fields(
    schema: Any,
    root_doc: dict[str, Any],
    field_path: str,
    errors: list[dict[str, str]],
    visited: set[str] | None = None,
) -> None:
    if visited is None:
        visited = set()
    if not isinstance(schema, dict):
        return
    if isinstance(schema.get("$ref"), str):
        ref = schema["$ref"]
        if ref in visited:
            return
        visited.add(ref)
        resolved = _resolve_json_pointer(root_doc, ref)
        if resolved is not None:
            _scan_schema_for_secret_fields(resolved, root_doc, field_path, errors, visited)
        return
    props = schema.get("properties")
    if isinstance(props, dict):
        for k, prop_schema in props.items():
            next_path = f"{field_path}.{k}" if field_path else k
            if k in _FORBIDDEN_SECRET_KEYS:
                errors.append({
                    "field": next_path,
                    "code": "SECRET_FIELD_IN_RESPONSE_SCHEMA",
                    "message": f"Response schema must not expose secret field {k}",
                })
            _scan_schema_for_secret_fields(prop_schema, root_doc, next_path, errors, visited)
    for key in ("allOf", "oneOf", "anyOf", "prefixItems"):
        branches = schema.get(key)
        if isinstance(branches, list):
            for b in branches:
                _scan_schema_for_secret_fields(b, root_doc, field_path, errors, visited)
    for key in ("additionalProperties", "if", "then", "else", "not", "items"):
        if isinstance(schema.get(key), dict):
            _scan_schema_for_secret_fields(schema[key], root_doc, f"{field_path}.{key}", errors, visited)
    if isinstance(schema.get("$defs"), dict):
        for name, definition in schema["$defs"].items():
            _scan_schema_for_secret_fields(definition, root_doc, f"{field_path}.$defs.{name}", errors, visited)


def assert_no_secret_leakage(
    schema_name_or_obj: str | dict[str, Any],
    payload: Any = None,
    *,
    direction: str = "response",
) -> dict[str, Any]:
    errors: list[dict[str, str]] = []
    components = _BUNDLE["components"]
    if isinstance(schema_name_or_obj, str):
        schema_obj = components["schemas"].get(schema_name_or_obj)
        if schema_obj is None:
            return {
                "ok": False,
                "errors": [{"field": "$", "code": "UNKNOWN_SCHEMA", "message": f"Unknown schema {schema_name_or_obj}"}],
            }
    else:
        schema_obj = schema_name_or_obj

    if direction == "response":
        if schema_obj is not None:
            _scan_schema_for_secret_fields(schema_obj, {"components": components}, "", errors)
        if payload is not None:
            _scan_payload_for_secrets(payload, "", errors, True)
    elif payload is not None:
        _scan_payload_for_secrets(payload, "", errors, False)

    return {"ok": len(errors) == 0, "errors": errors}


def validate_dto(schema_name: str, value: Any, *, release: str = "P0", direction: str = "request") -> dict[str, Any]:
    components = _BUNDLE["components"]
    schema = components["schemas"].get(schema_name)
    if schema is None:
        return {
            "ok": False,
            "errors": [{"field": "$", "code": "UNKNOWN_SCHEMA", "message": f"Unknown DTO schema {schema_name}"}],
        }
    if release == "P0" and schema.get("x-release") and schema.get("x-release") != "P0":
        return {
            "ok": False,
            "errors": [{"field": "$", "code": "FEATURE_DISABLED", "message": f"Schema {schema_name} is gated to {schema['x-release']}"}],
        }
    errors = _validate_schema_node(schema, value, {"components": components}, "")
    if direction == "response":
        leak = assert_no_secret_leakage(schema_name, value, direction="response")
        errors.extend(leak["errors"])
    return {"ok": len(errors) == 0, "errors": errors}


def _normalize_event_key(event_name: str) -> str:
    if "-" in event_name:
        return "".join(part[:1].upper() + part[1:] for part in event_name.split("-"))
    return event_name


def validate_event(event_name: str, value: Any) -> dict[str, Any]:
    key = _normalize_event_key(event_name)
    schema = _BUNDLE["events"].get(key)
    if schema is None:
        return {
            "ok": False,
            "errors": [{"field": "$", "code": "UNKNOWN_EVENT", "message": f"Unknown event schema {event_name}"}],
        }
    errors = _validate_schema_node(schema, value, schema, "")
    return {"ok": len(errors) == 0, "errors": errors}


def _inspect_extra_response_node(node: Any, field_path: str, errors: list[dict[str, str]]) -> None:
    if isinstance(node, str):
        if _HTML_TAG_PATTERN.search(node) or _UNSAFE_URI_SCHEME_PATTERN.search(node):
            errors.append({
                "field": field_path or "$",
                "code": "UNSAFE_HTML_OR_SCRIPT",
                "message": "HTML tags and script URI schemes are forbidden in extra_response",
            })
        if node.lower().startswith("http://"):
            errors.append({
                "field": field_path or "$",
                "code": "INSECURE_URL",
                "message": "Non-HTTPS URLs are forbidden in extra_response",
            })
        return
    if isinstance(node, list):
        for i, item in enumerate(node):
            _inspect_extra_response_node(item, f"{field_path}[{i}]", errors)
        return
    if isinstance(node, dict):
        for k, v in node.items():
            next_path = f"{field_path}.{k}" if field_path else k
            if k in _EXTRA_RESPONSE_FORBIDDEN_KEYS or k in _FORBIDDEN_SECRET_KEYS:
                errors.append({
                    "field": next_path,
                    "code": "FORBIDDEN_EXTRA_RESPONSE_KEY",
                    "message": f"Forbidden field {k} in extra_response",
                })
            _inspect_extra_response_node(v, next_path, errors)


def validate_extra_response(value: Any, *, platform: str = "DISCORD", release: str = "P0") -> dict[str, Any]:
    schema = _BUNDLE["response_schema"]
    errors = _validate_schema_node(schema, value, schema, "")
    if isinstance(value, dict) and isinstance(value.get("extra_response"), list):
        items = value["extra_response"]
        if platform == "DISCORD" and release == "P0":
            if len(items) > CONTRACT_LIMITS["discordMaxExtraComponents"]:
                errors.append({
                    "field": "extra_response",
                    "code": "MAX_ITEMS",
                    "message": f"Discord P0 allows at most {CONTRACT_LIMITS['discordMaxExtraComponents']} components",
                })
            for i, item in enumerate(items):
                if isinstance(item, dict) and item.get("kind") not in _P0_DISCORD_EXTRA_KINDS:
                    errors.append({
                        "field": f"extra_response[{i}].kind",
                        "code": "UNSUPPORTED_COMPONENT_KIND",
                        "message": f"Unsupported component kind {item.get('kind')} for {platform} {release}",
                    })
        _inspect_extra_response_node(items, "extra_response", errors)
    return {"ok": len(errors) == 0, "errors": errors}


def _scan_json_structure(text: str, max_depth: int) -> dict[str, Any]:
    depth = 0
    brackets: list[str] = []
    in_string = False
    i = 0
    n = len(text)
    while i < n:
        ch = text[i]
        if in_string:
            if ch == '"':
                in_string = False
                i += 1
                continue
            if ch == "\\":
                if i + 1 >= n:
                    return {"ok": False, "code": "INVALID_JSON", "message": "Unterminated escape sequence."}
                nxt = text[i + 1]
                if nxt == "u":
                    hex_part = text[i + 2 : i + 6]
                    if len(hex_part) != 4 or not all(c in "0123456789abcdefABCDEF" for c in hex_part):
                        return {"ok": False, "code": "INVALID_JSON", "message": "Malformed unicode escape sequence."}
                    unit = int(hex_part, 16)
                    if 0xD800 <= unit <= 0xDBFF:
                        if text[i + 6 : i + 8] != "\\u":
                            return {"ok": False, "code": "INVALID_UNICODE", "message": "Unpaired Unicode surrogate escape rejected."}
                        low_hex = text[i + 8 : i + 12]
                        if len(low_hex) != 4 or not all(c in "0123456789abcdefABCDEF" for c in low_hex):
                            return {"ok": False, "code": "INVALID_UNICODE", "message": "Unpaired Unicode surrogate escape rejected."}
                        low_unit = int(low_hex, 16)
                        if not (0xDC00 <= low_unit <= 0xDFFF):
                            return {"ok": False, "code": "INVALID_UNICODE", "message": "Unpaired Unicode surrogate escape rejected."}
                        i += 12
                        continue
                    if 0xDC00 <= unit <= 0xDFFF:
                        return {"ok": False, "code": "INVALID_UNICODE", "message": "Unpaired Unicode surrogate escape rejected."}
                    i += 6
                    continue
                i += 2
                continue
            i += 1
            continue

        if ch == '"':
            in_string = True
        elif ch in ("{", "["):
            brackets.append(ch)
            depth += 1
            if depth > max_depth:
                return {
                    "ok": False,
                    "code": "JSON_DEPTH_EXCEEDED",
                    "message": f"JSON nesting depth exceeds maximum of {max_depth}.",
                }
        elif ch in ("}", "]"):
            if not brackets or brackets.pop() != ("{" if ch == "}" else "["):
                return {"ok": False, "code": "INVALID_JSON", "message": "Malformed JSON payload."}
            depth -= 1
        i += 1
    return {"ok": True}


def _reject_json_constant(value: str) -> None:
    raise ValueError(f"Invalid JSON constant: {value}")


def parse_strict_json(
    raw: bytes | bytearray | str,
    *,
    max_depth: int | None = None,
    max_bytes: int | None = None,
) -> dict[str, Any]:
    depth_cap = CONTRACT_LIMITS["maxJsonDepth"] if max_depth is None else max_depth
    bytes_cap = CONTRACT_LIMITS["maxJsonBytes"] if max_bytes is None else max_bytes

    if isinstance(raw, (bytes, bytearray)):
        if len(raw) > bytes_cap:
            return {"ok": False, "code": "PAYLOAD_TOO_LARGE", "message": f"JSON payload exceeds {bytes_cap} bytes."}
        try:
            text = bytes(raw).decode("utf-8", errors="strict")
        except UnicodeDecodeError:
            return {"ok": False, "code": "INVALID_UTF8", "message": "Malformed UTF-8 byte sequence rejected."}
    elif isinstance(raw, str):
        if any(0xD800 <= ord(ch) <= 0xDFFF for ch in raw):
            return {"ok": False, "code": "INVALID_UNICODE", "message": "Unpaired UTF-16 surrogate rejected."}
        encoded = raw.encode("utf-8")
        if len(encoded) > bytes_cap:
            return {"ok": False, "code": "PAYLOAD_TOO_LARGE", "message": f"JSON payload exceeds {bytes_cap} bytes."}
        text = raw
    else:
        return {"ok": False, "code": "INVALID_JSON", "message": "JSON input must be a string or bytes."}

    scan = _scan_json_structure(text, depth_cap)
    if not scan["ok"]:
        return scan

    try:
        return {"ok": True, "value": json.loads(text, parse_constant=_reject_json_constant)}
    except Exception:
        return {"ok": False, "code": "INVALID_JSON", "message": "Malformed JSON payload."}


def validate_query_params(operation_id: str, raw_query_string: str | None) -> dict[str, Any]:
    op = next((entry for entry in P0_ROUTE_INVENTORY if entry["operationId"] == operation_id), None)
    if op is None:
        return {
            "ok": False,
            "errors": [{"field": "operationId", "code": "UNKNOWN_OPERATION", "message": f"Unknown P0 operationId {operation_id}"}],
        }

    raw = "" if raw_query_string is None else str(raw_query_string)
    trimmed = raw[1:] if raw.startswith("?") else raw
    errors: list[dict[str, str]] = []
    params: dict[str, Any] = {}

    if trimmed:
        seen: set[str] = set()
        for part in trimmed.split("&"):
            if part == "":
                errors.append({"field": "query", "code": "MALFORMED_QUERY", "message": "Empty query parameter segment"})
                continue
            if "=" in part:
                raw_k, raw_v = part.split("=", 1)
            else:
                raw_k, raw_v = part, ""
            try:
                if re.search(r"%(?![0-9a-fA-F]{2})", raw_k) or re.search(r"%(?![0-9a-fA-F]{2})", raw_v):
                    raise ValueError("Malformed percent encoding")
                key = unquote_to_bytes(raw_k.replace("+", " ")).decode("utf-8", errors="strict")
                val = unquote_to_bytes(raw_v.replace("+", " ")).decode("utf-8", errors="strict")
            except (ValueError, UnicodeError):
                errors.append({"field": "query", "code": "INVALID_QUERY_ENCODING", "message": "Malformed URL-encoded query parameter"})
                continue
            if key in seen:
                errors.append({"field": key, "code": "DUPLICATE_QUERY_PARAM", "message": f"Duplicate query parameter {key}"})
                continue
            seen.add(key)
            params[key] = val

    rule = op["queryRule"]
    if rule == "none":
        for key in params:
            errors.append({
                "field": key,
                "code": "UNEXPECTED_QUERY_PARAM",
                "message": f"Query parameter {key} is not allowed on {operation_id}",
            })
    elif rule == "pagination_cursor_limit":
        allowed = {"cursor", "limit"}
        for key in params:
            if key not in allowed:
                errors.append({
                    "field": key,
                    "code": "UNEXPECTED_QUERY_PARAM",
                    "message": f"Query parameter {key} is not allowed on {operation_id}",
                })
        if "cursor" in params:
            if not params["cursor"].strip() or len(params["cursor"]) > 512:
                errors.append({"field": "cursor", "code": "INVALID_CURSOR", "message": "cursor must be 1..512 characters"})
        if "limit" in params:
            if not re.fullmatch(r"[0-9]+", params["limit"]):
                errors.append({"field": "limit", "code": "INVALID_LIMIT", "message": "limit must be an integer"})
            else:
                n = int(params["limit"])
                if n < 1 or n > CONTRACT_LIMITS["maxPageLimit"]:
                    errors.append({
                        "field": "limit",
                        "code": "INVALID_LIMIT",
                        "message": f"limit must be between 1 and {CONTRACT_LIMITS['maxPageLimit']}",
                    })
                else:
                    params["limit"] = n
        else:
            params["limit"] = CONTRACT_LIMITS["defaultPageLimit"]
    elif rule == "oauth_callback":
        allowed = {"code", "error", "state", "iss", "error_description"}
        for key in params:
            if key not in allowed:
                errors.append({
                    "field": key,
                    "code": "UNEXPECTED_QUERY_PARAM",
                    "message": f"Query parameter {key} is not allowed on {operation_id}",
                })
        if not params.get("state", "").strip():
            errors.append({"field": "state", "code": "REQUIRED_QUERY_PARAM", "message": "OAuth callback requires state"})
        has_code = "code" in params
        has_error = "error" in params
        if has_code == has_error or (has_code and not params["code"].strip()) or (has_error and not params["error"].strip()):
            errors.append({
                "field": "code",
                "code": "OAUTH_CALLBACK_XOR",
                "message": "OAuth callback must provide exactly one of code or error",
            })
        if "iss" in params and (not _matches_format(params["iss"], "uri") or not params["iss"].lower().startswith("https://")):
            errors.append({"field": "iss", "code": "INVALID_ISS", "message": "iss must be an HTTPS URI"})

    return {"ok": True, "params": params, "errors": []} if not errors else {"ok": False, "errors": errors}


def _parse_utc(ts: Any) -> datetime | None:
    if not isinstance(ts, str) or not _matches_format(ts, "date-time"):
        return None
    iso = ts[:-1] + "+00:00" if ts.endswith("Z") else ts
    return datetime.fromisoformat(iso)


def validate_request_admission_binding(payload: Any, trusted_context: Any) -> dict[str, Any]:
    dto_res = validate_dto("RequestAdmissionRequest", payload, release="P0", direction="request")
    if not dto_res["ok"]:
        return {"ok": False, "errors": dto_res["errors"]}

    if not isinstance(trusted_context, dict):
        return {
            "ok": False,
            "errors": [{"field": "trustedContext", "code": "MISSING_CONTEXT", "message": "Trusted admission context is required"}],
        }

    errors: list[dict[str, str]] = []
    origin = trusted_context.get("origin")
    session = trusted_context.get("session")
    now_str = trusted_context.get("now")
    if now_str is not None and _parse_utc(now_str) is None:
        errors.append({"field": "now", "code": "INVALID_DATE_TIME", "message": "Invalid admission time"})

    if origin not in ("DISCORD_GATEWAY", "BOUND_WORKFLOW"):
        errors.append({
            "field": "origin",
            "code": "FORBIDDEN_ADMISSION_ORIGIN",
            "message": f"Admission origin {origin} is not permitted",
        })

    if not isinstance(session, dict):
        errors.append({"field": "session", "code": "MISSING_SESSION", "message": "Trusted session context is required"})
    else:
        if "active" in session and session["active"] is not True:
            errors.append({"field": "session.active", "code": "INACTIVE_SESSION", "message": "Session is inactive"})
        for id_field in ("session_id", "tenant_id", "bot_id", "actor_user_id"):
            val = session.get(id_field)
            if not isinstance(val, str) or not _UUID_PATTERN.fullmatch(val):
                errors.append({"field": f"session.{id_field}", "code": "INVALID_UUID", "message": f"Invalid session.{id_field}"})
        if payload.get("session_ref") != session.get("session_id"):
            errors.append({
                "field": "session_ref",
                "code": "SESSION_MISMATCH",
                "message": "Request session_ref does not match trusted session",
            })

    if origin == "DISCORD_GATEWAY" and isinstance(session, dict):
        gw = trusted_context.get("gateway_event")
        if not isinstance(gw, dict):
            errors.append({"field": "gateway_event", "code": "MISSING_GATEWAY_EVENT", "message": "Verified gateway_event is required"})
        else:
            if "verified_signature" in gw and gw["verified_signature"] is not True:
                errors.append({"field": "gateway_event.verified_signature", "code": "UNVERIFIED_GATEWAY", "message": "Gateway signature is not verified"})
            if gw.get("session_ref") != session.get("session_id"):
                errors.append({"field": "gateway_event.session_ref", "code": "SCOPE_MISMATCH", "message": "gateway_event.session_ref mismatch"})
            if gw.get("tenant_id") != session.get("tenant_id"):
                errors.append({"field": "gateway_event.tenant_id", "code": "SCOPE_MISMATCH", "message": "gateway_event.tenant_id mismatch"})
            if gw.get("bot_id") != session.get("bot_id"):
                errors.append({"field": "gateway_event.bot_id", "code": "SCOPE_MISMATCH", "message": "gateway_event.bot_id mismatch"})
            if gw.get("actor_user_id") != session.get("actor_user_id"):
                errors.append({"field": "gateway_event.actor_user_id", "code": "SCOPE_MISMATCH", "message": "gateway_event.actor_user_id mismatch"})
            if gw.get("client_event_ref") != payload.get("client_event_ref"):
                errors.append({"field": "gateway_event.client_event_ref", "code": "EVENT_REF_MISMATCH", "message": "client_event_ref mismatch"})

    if origin == "BOUND_WORKFLOW" and isinstance(session, dict):
        wf = trusted_context.get("workflow_binding")
        if not isinstance(wf, dict):
            errors.append({"field": "workflow_binding", "code": "MISSING_WORKFLOW_BINDING", "message": "workflow_binding is required"})
        else:
            if "revoked" in wf and wf["revoked"] is not False:
                errors.append({"field": "workflow_binding.revoked", "code": "REVOKED_BINDING", "message": "Workflow binding is revoked"})
            if wf.get("session_ref") != session.get("session_id"):
                errors.append({"field": "workflow_binding.session_ref", "code": "SCOPE_MISMATCH", "message": "workflow_binding.session_ref mismatch"})
            if wf.get("tenant_id") != session.get("tenant_id"):
                errors.append({"field": "workflow_binding.tenant_id", "code": "SCOPE_MISMATCH", "message": "workflow_binding.tenant_id mismatch"})
            if wf.get("bot_id") != session.get("bot_id"):
                errors.append({"field": "workflow_binding.bot_id", "code": "SCOPE_MISMATCH", "message": "workflow_binding.bot_id mismatch"})
            if wf.get("actor_user_id") != session.get("actor_user_id"):
                errors.append({"field": "workflow_binding.actor_user_id", "code": "SCOPE_MISMATCH", "message": "workflow_binding.actor_user_id mismatch"})
            if "client_event_ref" in wf and wf["client_event_ref"] != payload.get("client_event_ref"):
                errors.append({"field": "workflow_binding.client_event_ref", "code": "EVENT_REF_MISMATCH", "message": "workflow client_event_ref mismatch"})
            if "approved_message" in wf and wf["approved_message"] != payload.get("message"):
                errors.append({"field": "workflow_binding.approved_message", "code": "MESSAGE_MISMATCH", "message": "Message does not match bound workflow input"})
            exp_dt = _parse_utc(wf.get("expires_at"))
            now_dt = _parse_utc(now_str) if now_str is not None else datetime.now(tz=exp_dt.tzinfo if exp_dt else None)
            if exp_dt is None or now_dt is None or exp_dt <= now_dt:
                errors.append({"field": "workflow_binding.expires_at", "code": "EXPIRED_BINDING", "message": "Workflow binding is expired"})

    if errors:
        return {"ok": False, "errors": errors}

    return {
        "ok": True,
        "derivedScope": {
            "tenant_id": session["tenant_id"],
            "bot_id": session["bot_id"],
            "session_id": session["session_id"],
            "actor_user_id": session["actor_user_id"],
            "origin": origin,
        },
        "errors": [],
    }


def _scan_config_security(node: Any, field_path: str, errors: list[dict[str, str]]) -> None:
    if isinstance(node, str):
        if node.lower().startswith("http://"):
            errors.append({
                "field": field_path or "$",
                "code": "INSECURE_URL",
                "message": "Non-HTTPS URL is forbidden in configuration",
            })
        return
    if isinstance(node, list):
        for i, item in enumerate(node):
            _scan_config_security(item, f"{field_path}[{i}]", errors)
        return
    if isinstance(node, dict):
        for k, v in node.items():
            next_path = f"{field_path}.{k}" if field_path else k
            if k in _FORBIDDEN_SECRET_KEYS:
                errors.append({
                    "field": next_path,
                    "code": "SECRET_IN_CONFIG",
                    "message": f"Secret field {k} is forbidden in configuration",
                })
            _scan_config_security(v, next_path, errors)


def validate_platform_config(config: Any) -> dict[str, Any]:
    schema = _BUNDLE["platform_schema"]
    errors = _validate_schema_node(schema, config, schema, "")
    _scan_config_security(config, "", errors)

    if isinstance(config, dict) and isinstance(config.get("platforms"), dict) and isinstance(config.get("adapter_allowlist"), dict):
        slot_map = {
            "setup_flow": "setup",
            "invoke_adapter": "invoke",
            "connection_adapter": "connection",
            "tool_adapter": "tool",
            "trigger_adapter": "trigger",
            "response_adapter": "response",
        }
        allow_map = config["adapter_allowlist"]
        for key, spec in config["platforms"].items():
            if not isinstance(spec, dict):
                continue
            if spec.get("platform_key") != key:
                errors.append({
                    "field": f"platforms.{key}.platform_key",
                    "code": "PLATFORM_KEY_MISMATCH",
                    "message": f"platform_key {spec.get('platform_key')} must match map key {key}",
                })
            for field_name, allow_key in slot_map.items():
                allowlist = allow_map.get(allow_key) if isinstance(allow_map.get(allow_key), list) else []
                if spec.get(field_name) not in allowlist:
                    errors.append({
                        "field": f"platforms.{key}.{field_name}",
                        "code": "UNALLOWLISTED_ADAPTER",
                        "message": f"Adapter {spec.get(field_name)} is not in adapter_allowlist.{allow_key}",
                    })

    return {"ok": len(errors) == 0, "errors": errors}


def validate_budget_config(config: Any) -> dict[str, Any]:
    schema = _BUNDLE["budget_schema"]
    errors = _validate_schema_node(schema, config, schema, "")
    _scan_config_security(config, "", errors)
    if not errors and (config["hosting_max_thb"] + config["inference_pool_thb"] + config["paid_upgrades_thb"] > config["operating_target_thb"] or config["operating_target_thb"] + config["emergency_reserve_thb"] > config["monthly_total_hard_cap_thb"] or config["user_caps"]["inference_thb_per_month"] > config["inference_pool_thb"]):
        errors.append({"field": "", "code": "INVALID_CONFIG", "message": "Budget limits are inconsistent"})
    return {"ok": len(errors) == 0, "errors": errors}


def validate_reliability_config(config: Any) -> dict[str, Any]:
    schema = _BUNDLE["reliability_schema"]
    errors = _validate_schema_node(schema, config, schema, "")
    _scan_config_security(config, "", errors)
    if not errors and (config["form_idle_ttl_seconds"] > config["form_absolute_ttl_seconds"] or config["initial_delay_ms"] > config["max_backoff_ms"]):
        errors.append({"field": "", "code": "INVALID_CONFIG", "message": "Reliability limits are inconsistent"})
    return {"ok": len(errors) == 0, "errors": errors}
