# Chapterly — common commands. Run `make` or `make help` to list them.

PORT ?= 5173

.DEFAULT_GOAL := help
.PHONY: help install dev build preview clean reset

help: ## List available commands
	@grep -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*## "} {printf "  \033[36m%-10s\033[0m %s\n", $$1, $$2}'

node_modules: package.json
	npm install
	@touch node_modules

install: node_modules ## Install dependencies

dev: node_modules ## Start the dev server (PORT=5173)
	npx vite --port $(PORT)

build: node_modules ## Build for production into dist/
	npx vite build

preview: build ## Build, then serve dist/ (PORT=5173)
	npx vite preview --port $(PORT)

clean: ## Remove dist/
	rm -rf dist

reset: clean ## Remove dist/ and node_modules/
	rm -rf node_modules
