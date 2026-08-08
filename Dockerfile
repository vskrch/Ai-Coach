FROM node:22-slim AS frontend-build
WORKDIR /fe
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.13-slim

WORKDIR /app

COPY backend/pyproject.toml backend/alembic.ini ./
COPY backend/app/ ./app/
COPY backend/alembic/ ./alembic/

RUN pip install --no-cache-dir .

COPY --from=frontend-build /fe/dist/ ./static/

EXPOSE 8000

CMD ["sh", "-c", "alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT"]
