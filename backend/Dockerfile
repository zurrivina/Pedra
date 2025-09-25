FROM python:3.11-slim

WORKDIR /app

# Instalar dependencias del sistema
RUN apt-get update && apt-get install -y \
    postgresql-client \
    && rm -rf /var/lib/apt/lists/*

# Instalar Poetry
RUN pip install poetry
RUN poetry config virtualenvs.create false

# Copiar dependencias primero
COPY pyproject.toml poetry.lock* ./
RUN poetry install --without dev --no-interaction --no-ansi

# Copiar código
COPY . .

# Hacer ejecutable
RUN chmod +x entrypoint.sh

# Puerto para Render (importante)
EXPOSE 10000

# Usar el entrypoint modificado
CMD ["./entrypoint.sh"]
