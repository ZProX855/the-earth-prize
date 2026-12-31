# Cloud 24/7 Docker runtime for Circular Blueprint Studio's Blood 3D Worker
# Compatible with Render (port 8080 / $PORT) and Hugging Face Spaces (port 7860)
FROM ubuntu:24.04

ENV DEBIAN_FRONTEND=noninteractive
ENV HOME=/root
ENV PATH="/root/.blood/bin:${PATH}"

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

# Worker reads PORT dynamically from env (8080 default on Back4app, 7860 fallback on Hugging Face Spaces)
CMD ["/app/blood-worker"]
