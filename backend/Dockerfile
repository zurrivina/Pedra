FROM python:3.12-slim

WORKDIR /app

# Install build essentials + Poetry
RUN apt-get update && \
    apt-get install -y --no-install-recommends curl && \
    curl -sSL https://install.python-poetry.org | python3 - && \
    apt-get purge -y --auto-remove curl && \
    rm -rf /var/lib/apt/lists/*

# Add Poetry to PATH (Poetry v1.5+)
ENV PATH="/root/.local/bin:$PATH"

COPY pyproject.toml poetry.lock* README.md ./

# Runtime dependencies only; test tooling lives in the dev group
RUN poetry config virtualenvs.create false --local && \
    poetry install --no-interaction --no-ansi --without dev --no-root

COPY . .

EXPOSE 10000

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s \
    CMD python3 -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://localhost:10000/api/v1/health').status == 200 else 1)"

CMD ["poetry", "run", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "10000"]
