# Builds the website, then serves it and the API from one Python server.
FROM node:24-slim AS web
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json frontend/
RUN npm --prefix frontend ci
COPY frontend frontend
COPY docs docs
RUN npm --prefix frontend run build

FROM python:3.13-slim
WORKDIR /app
COPY backend/requirements.txt backend/
RUN pip install --no-cache-dir -r backend/requirements.txt
COPY backend backend
COPY --from=web /app/frontend/dist frontend/dist
RUN useradd --create-home app && mkdir /data && chown app /data
USER app
# /data must be a persistent disk. Set EDUPREDICT_PASSWORD and EDUPREDICT_ALLOWED_HOSTS on the host.
ENV EDUPREDICT_HOST=0.0.0.0 EDUPREDICT_DB_PATH=/data/edupredict.db
EXPOSE 8000
CMD ["python", "backend/run.py"]
