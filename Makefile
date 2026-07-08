.PHONY: install web api dev clean

install:      ## install both apps
	cd web && npm install
	cd api && python3 -m venv .venv && . .venv/bin/activate && pip install -e '.[dev]'

web:          ## run frontend on :3000
	cd web && npm run dev

api:          ## run backend on :8080
	cd api && . .venv/bin/activate && uvicorn app.main:app --reload --port 8080

dev:          ## run both (needs two terminals; this runs them backgrounded)
	@echo "Starting api on :8080 and web on :3000 ..."
	@(cd api && . .venv/bin/activate && uvicorn app.main:app --reload --port 8080 &) ; \
	 (cd web && npm run dev)

clean:
	rm -rf web/.next web/node_modules api/.venv api/**/__pycache__
