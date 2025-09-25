FROM python:3.11-slim

WORKDIR /app

# Instalar system dependencies
RUN apt-get update && apt-get install -y \
    postgresql-client \
    && rm -rf /var/lib/apt/lists/*

# Instalar Poetry
RUN pip install poetry

# Configurar Poetry para no crear virtualenv
RUN poetry config virtualenvs.create false

# Copiar archivos de dependencias
COPY pyproject.toml poetry.lock* ./

# Instalar dependencias
RUN poetry install --without dev --no-interaction --no-ansi

# Copiar el código
COPY . .

# Hacer el entrypoint ejecutable
RUN chmod +x entrypoint.sh

# Exponer puerto (Render usa $PORT)
EXPOSE 8080

# Usar el mismo entrypoint que tienes
CMD ["./entrypoint-render.sh"]
