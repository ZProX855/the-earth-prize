# Blood 3D Worker (`anomalyco/blood`)

Dedicated HTTP worker for **Circular Blueprint Studio** built on [`anomalyco/blood`](https://github.com/anomalyco/blood) (`pkg/http`, `pkg/shader`, `pkg/materials`, `pkg/image`).

## Contract
- **Listens on:** `0.0.0.0:8080`
- **Health:** `GET /health`
- **Render:** `POST /render`
  - Accepts: `{ usedMaterials, materialVisualSpec, geometryInstruction, referenceSketchImage, sceneSpec, style, bakeText }`
  - Returns: `{ ok: true, provider: "anomalyco/blood", imageDataUrl: "data:image/png;base64,..." }`

## Quick Start (3 Commands)

1. Install Blood (macOS / Linux / WSL):
   ```sh
   curl -fsSL https://blood-lang.org/install.sh | sh && export PATH="$HOME/.blood/bin:$PATH"
   ```
2. Run the Blood 3D worker locally:
   ```sh
   cd blood-worker && blood run server.blood
   ```
3. Expose port `8080` via Cloudflare Tunnel (free) and paste the HTTPS URL into Vercel `BLOOD_API_URL`:
   ```sh
   npx cloudflared tunnel --url http://localhost:8080
   ```
