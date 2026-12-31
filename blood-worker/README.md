# Blood 3D Worker (`anomalyco/blood`)

Dedicated HTTP worker for **Circular Blueprint Studio** built on [`anomalyco/blood`](https://github.com/anomalyco/blood) (`pkg/http`, `pkg/shader`, `pkg/materials`, `pkg/image`).

## Contract
- **Listens on:** `0.0.0.0:${PORT:-8080}` (defaults to `8080` locally, `7860` inside Hugging Face Spaces / Docker, or `$PORT` on Render)
- **Health:** `GET /health`
- **Render:** `POST /render`
  - Accepts: `{ usedMaterials, materialVisualSpec, geometryInstruction, referenceSketchImage, sceneSpec, style, bakeText }`
  - Returns: `{ ok: true, provider: "anomalyco/blood", imageDataUrl: "data:image/png;base64,..." }`

## Cloud 24/7 Free Deploy (Render Blueprint)
1. Click `https://render.com/deploy?repo=https://github.com/ZProX855/the-earth-prize` (uses root `render.yaml` pointing to `blood-worker/Dockerfile`).
2. Once deployed, copy the live `https://circular-blood-3d-worker.onrender.com` URL into Vercel's `BLOOD_API_URL` environment variable.

## Local Quick Start (macOS / Linux / WSL)
1. Install Blood:
   ```sh
   curl -fsSL https://blood-lang.org/install.sh | sh && export PATH="$HOME/.blood/bin:$PATH"
   ```
2. Run the Blood 3D worker locally:
   ```sh
   cd blood-worker && blood run server.blood
   ```
3. Expose port `8080` via Cloudflare Tunnel (free) and set Vercel `BLOOD_API_URL`:
   ```sh
   npx cloudflared tunnel --url http://localhost:8080
   ```
