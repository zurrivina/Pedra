from python:3.11-slim

RUN apt-get update \
 && apt-get install -y --no-install-recommends \
   libpq-dev \
   python3-dev \
   curl \
   build-essential \
   libsnappy-dev \
 && apt-get clean \
 && rm -rf /var/lib/apt/lists/*

RUN pip install poetry>=1.5 wheel psycopg2-binary

WORKDIR /app
ENV PYTHONPATH=/app/pedra

COPY . /app

RUN poetry config virtualenvs.create false && poetry install --no-interaction

EXPOSE 5000

CMD [ "uvicorn", "pedra.main:app", "--host", "0.0.0.0", "--port", "5000" ]