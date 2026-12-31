# Cloud 24/7 Docker runtime for Circular Blueprint Studio's Blood 3D Worker
# Compatible with Render (port 8080 / $PORT) and Hugging Face Spaces (port 7860)
FROM ubuntu:24.04

ENV DEBIAN_FRONTEND=noninteractive
ENV HOME=/root
ENV PATH="/root/.blood/bin:${PATH}"
ENV PORT=7860

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    ca-certificates \
    clang \
    lld \
    git \
    && rm -rf /var/lib/apt/lists/*

# Install Blood compiler & toolchain
RUN curl -fsSL https://blood-lang.org/install.sh | sh \
    && blood --version

WORKDIR /app

COPY package.blood server.blood ./

# Lock & fetch Blood packages, typecheck, and build native binary (fail fast on compiler/package errors)
RUN blood pkg lock \
    && blood pkg fetch \
    && blood check \
    && blood build blood_worker.main -o /app/blood-worker

EXPOSE 7860 8080

# Compiled worker reads PORT from environment variables (7860 in HF Spaces/Docker, 8080 locally or $PORT on Render)
CMD ["sh", "-c", "PORT=${PORT:-7860} /app/blood-worker"]
