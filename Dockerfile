# 택티컬 댕댕 특공대 — 독립 서버 (Docker)
#   docker build -t uni-gunner .
#   docker run -p 8000:8000 -v uni-gunner-data:/data uni-gunner
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    DATA_DIR=/data \
    PORT=8000

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# SQLite 세이브(uni-gunner.db)가 사는 곳 — 반드시 볼륨으로 빼 둔다
RUN mkdir -p /data
VOLUME ["/data"]
EXPOSE 8000

CMD ["sh", "-c", "gunicorn wsgi:app --bind 0.0.0.0:${PORT:-8000} --workers 1 --threads 8 --timeout 30"]
