# Gaming: 5×3 slot demo

A small monorepo for a 5-reel, 3-row, 20-line slot. The game logic is TypeScript, it is checked statistically in Python, and it runs on Google Cloud Run. There are no accounts, database or cookies. Demo credits are stored in the browser's `localStorage`.

| Path | What |
| --- | --- |
| `packages/slot-engine` | Pure TS engine + the one game spec `specs/classic-5x3.v1.json` |
| `apps/web` | TanStack Start app: UI, `GET /api/health`, `POST /api/spin`, `/` (landing page with the Haxe client in an iframe; `/play` redirects there), `/about` (architecture, RTP proofs and benchmark results) |
| `apps/client` | Haxe 4.3.7 + Heaps WebGL game client, launcher. PNG assets in `res/` ship as `res.pak` plus a KTX2/Basis copy `res-ktx2.pak` (transcoded to BC7/BC3/RGBA in the browser) |
| `math` | Python checks: exact RTP (float and rational), brute force over every stop combination, Monte Carlo, and replaying the same rounds through TS and Python to compare them (CI only, never deployed) |
| `infra/gcp` | OpenTofu: `bootstrap` (run once by an admin), `env` (applied by CI) |
| `.github/workflows` | `web`, `math`, manual `deploy-gcp` |

## Local

```sh
pnpm install
make test      # build engine, format check, lint, typecheck, unit tests
make client    # Haxe client: install pinned libs, test, package into apps/web/public
make math      # ruff + pytest (exact RTP, 500k-round simulation, TS/Python parity)
make report    # RTP / volatility report
make benchmark # 100M-round benchmark, writes apps/web/src/data/math-report.json for /about
make dev       # http://localhost:3000
make up-web    # production container on :3000
```

Math is in integers only (bets, payouts, balances). If you change the spec, run `make report`, put the new exact RTP in `mathBounds.expectedAnalyticalRtp`, run `pnpm run build:packages` again so the parity CLI uses the new spec, and run `make benchmark` so `/about` shows the new numbers (a test fails until you do).

## Deploy to GCP

1. Bootstrap once with your own credentials:
   ```sh
   gcloud auth application-default login
   cd infra/gcp/bootstrap
   tofu init
   tofu apply -var project_id=<project> -var state_bucket=<unique-bucket> -var github_repo=<owner/name>
   ```
2. In GitHub, create the `stage` and `prod` environments. In each one, set the variable `GCP_DEPLOY_SA` to that environment's address from the `deploy_service_accounts` output. Then set these repository variables: `GCP_PROJECT_ID`, `GCP_REGION` (optional, defaults to `europe-west1`), `GCP_STATE_BUCKET`, `GCP_WIF_PROVIDER` (the `wif_provider_name` output) and `DEPLOYS_ENABLED=true`.
3. Run **Actions → deploy-gcp**. It runs the web and math checks, pushes the image by digest, runs `tofu apply` for `infra/gcp/env`, and then checks `/api/health`.

The service is public (`allUsers` can call it). If your organisation's policy blocks that, the IAM step will fail.
