# @community-bot/shared-config

Shared environment validator and fail-closed configuration loaders.

## YAML 1.2 Note
`platforms.yaml`, `budgets.yaml`, and `reliability.yaml` are authored as strict JSON-formatted YAML 1.2 so Node 24 (`JSON.parse`) and Python 3.12 (`json.loads`) validate them with zero external YAML parser dependencies and zero YAML 1.1 coercion/code-exec risk.
<!-- ponytail: if comments or non-JSON YAML 1.2 features are later required, add pinned `yaml` (Node) and `PyYAML` `safe_load` (Python) dependencies. -->
