FROM python:3.11-slim

WORKDIR /app

# Instalar dependencias del sistema
RUN apt-get update && apt-get install -y \
    postgresql-client \
    && rm -rf /var/lib/apt/lists/*

# Instalar Poetry
RUN pip install poetry
RUN poetry config virtualenvs.create false

# Copiar SOLO los archivos de configuración de Poetry
COPY ./backend/pyproject.toml ./backend/poetry.lock* ./

# Instalar dependencias SIN instalar el proyecto actual
RUN poetry install --without dev --no-interaction --no-ansi --no-root

# Ahora copiar todo el código
COPY ./backend .
COPY ./3dmodels ./3dmodels

# Hacer ejecutable
RUN chmod +x entrypoint.sh
RUN chmod +x check_connection.py

# Puerto para Render
EXPOSE 10000

# Usar el entrypoint
CMD ["./entrypoint.sh"]