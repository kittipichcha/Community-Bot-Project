# Agent worker scaffold

From the repository root, run `uv sync --locked`, then `uv run --locked --package agent-worker python -m agent_worker --health`. Omit `--health` to run the no-op command. No background processing is implemented.
