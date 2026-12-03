FROM python:3.11-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
RUN pip install --no-cache-dir torch==2.9.0 --index-url https://download.pytorch.org/whl/cpu
RUN pip install --no-cache-dir transformers==4.57.3 numpy==2.2.6
ENV HF_HUB_DISABLE_TELEMETRY=1 TOKENIZERS_PARALLELISM=false
WORKDIR /app
COPY cloud/music-analysis/main.py /app/main.py
# Pin and cache model in the image, not on listeners' phones or Matthew's Mac.
RUN python main.py --download
CMD ["python", "main.py"]
