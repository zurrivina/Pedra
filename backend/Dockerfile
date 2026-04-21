FROM python:3.11-slim

WORKDIR /app

# Install build essentials + Poetry
RUN apt-get update && \
    apt-get install -y --no-install-recommends curl && \
    curl -sSL https://install.python-poetry.org | python3 - && \
    apt-get purge -y --auto-remove curl && \
    rm -rf /var/lib/apt/lists/*

# Add Poetry to PATH (Poetry v1.5+)
ENV PATH="/root/.local/bin:$PATH"

COPY pyproject.toml poetry.lock* ./

# Install dependencies without dev for runtime; use --no-interaction
RUN poetry config virtualenvs.create false --local && \
    poetry install --no-dev --no-interaction --no-ansi

COPY . .

EXPOSE 10000

CMD ["poetry", "run", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "10000"]