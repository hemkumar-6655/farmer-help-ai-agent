FROM python:3.11-slim

WORKDIR /app

COPY farmer-helper/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY data ./data
COPY farmer-helper ./farmer-helper

WORKDIR /app/farmer-helper

ENV PORT=8000
EXPOSE 8000

CMD ["python", "server.py"]
