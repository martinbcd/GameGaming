ifeq ($(OS),Windows_NT)
	SHELL := C:/Program Files/Git/bin/bash.exe
else
	SHELL := bash
endif
.SHELLFLAGS := -eu -o pipefail -c

WEB_PORT ?= 3000

.PHONY: help client dev test math report benchmark up-web down health

help: ## List targets
	@grep -E '^[a-z-]+:.*## ' Makefile | sed 's/:.*## /\t/'

client: ## Build the Haxe client into apps/web/public
	cd apps/client && bash install-libs.sh && haxe test.hxml && bash package.sh

dev: client ## Run the web app in dev mode
	pnpm run dev

test: client ## Build (generates the route tree), then check, lint, typecheck and test all TS workspaces
	pnpm run build:packages && pnpm --filter @gaming/web build && pnpm run check && pnpm run lint && pnpm run typecheck && pnpm run test

math: ## Lint and test the Python math suite
	cd math && uv run ruff check && uv run ruff format --check && uv run pytest -v

report: ## Print the RTP / volatility report
	cd math && uv run python -m slot_math.report

benchmark: ## Exact + brute-force RTP and 100M-round Monte Carlo, written to apps/web/src/data/math-report.json
	cd math && uv run python -m slot_math.benchmark

up-web: ## Build and start the web container, wait until healthy
	docker compose up -d --build
	for i in $$(seq 1 30); do curl -fsS http://127.0.0.1:$(WEB_PORT)/api/health && exit 0; sleep 1; done; echo "web did not become healthy"; exit 1

down: ## Stop the web container
	docker compose down

health: ## Query the running web container
	curl -fsS http://127.0.0.1:$(WEB_PORT)/api/health
