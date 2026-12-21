FROM python:3.12-slim
WORKDIR /app
RUN pip install --no-cache-dir uv==0.9.28
COPY pyproject.toml uv.lock ./
COPY services/agent-worker ./services/agent-worker
RUN uv sync --locked --package agent-worker
CMD ["/app/.venv/bin/python", "-m", "agent_worker", "--health"]
