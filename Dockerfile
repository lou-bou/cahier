# Cahier answers API. Python standard library only; Caddy on the host serves dist/ and proxies
# /api here. deploy/ingest.py stays on the host (it needs git and the deploy key).
FROM python:3.13-slim
# Africa/Algiers dates need the time zone database.
# tzdata, plus Debian security fixes newer than the base image (refreshed monthly by the server's ~/maint/monthly-rebuild.sh)
RUN apt-get update && apt-get install -y --no-install-recommends tzdata && apt-get upgrade -y --no-install-recommends && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY server.py add.py tasks.py ./
# modules/ (read by add.check_*) and data/ are mounted at run time, see docker-compose.yml.
ENV ANSWERS_DB=/data/answers.db ANSWERS_HOST=0.0.0.0 ANSWERS_PORT=8001 PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
EXPOSE 8001
HEALTHCHECK --interval=30s --timeout=5s CMD python3 -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8001/api/health', timeout=4)"
CMD ["python3", "server.py"]
