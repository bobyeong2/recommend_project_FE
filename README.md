# recommend_project_FE

## Browser auth E2E

Use a disposable sibling checkout of recommend_project configured per its README.
The test creates a unique account that remains in the local database. From the frontend root run

```sh
docker compose -f ../recommend_project/docker-compose.yml up -d --build --wait app
docker compose -f ../recommend_project/docker-compose.yml exec -T app alembic upgrade head
npm ci
npx playwright install chromium
npm run test:e2e
```

Run the Compose commands from the backend directory without the `-f` option if using
a backend-local override. Playwright builds with `VITE_API_BASE_URL=http://localhost:8000`
and owns the preview on localhost port 5173 (leave it free for CORS and cookie tests).
The backend stays running for repeat runs. Stop it with `docker compose down` in its directory.
`npm test` runs Vitest alone.

Require **Auth E2E (Chromium + backend main)** in frontend branch protection.
Backend-only pushes do not trigger this workflow. Use Run workflow to retest a frontend
branch against the latest backend main.

## Production static serving

Run the nginx image locally and check a Vue Router route and a hashed asset.

```sh
docker compose -f docker-compose.prod.yml up -d --build
curl -I http://localhost:8080/login
curl http://localhost:8080/
# Copy a /assets/... URL from the HTML and check it with curl -I.
docker compose -f docker-compose.prod.yml down
```

Expect HTML with `no-cache, must-revalidate` on `/login` and a one-year
`immutable` cache lifetime on the hashed asset. Static checks need no backend.

For deployment, set `VITE_API_BASE_URL` in the shell or project `.env` to the
backend base URL reachable from the visitor's browser (local default
`http://localhost:8000`). Vite embeds it in the bundle, so rebuild after changes.
This nginx container serves static files only and does not proxy API requests.
