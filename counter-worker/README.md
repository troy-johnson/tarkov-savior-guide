# Exfil fuel counter

This Worker checks the official UNTAR Control counter every 30 minutes. It stores the last good reading, check and failure times, and up to 14 days of history. A drop must repeat before the Worker accepts it. `GET /api/fuel` returns `503` before the first good reading. A reading becomes stale after three hours. The Worker has no squad data.

## Test locally

From `counter-worker/`, install the dependencies and check the types:

```sh
npm ci
npm run check
```

Serve the trimmed fixture in a second terminal, then start the Worker:

```sh
python3 -m http.server 8795 --bind 127.0.0.1 --directory ../tests/fixtures
```

```sh
npx wrangler dev --local --test-scheduled --port 8794 --var DEV_SOURCE_URL:http://127.0.0.1:8795/fuel-counter.json
```

```sh
curl 'http://localhost:8794/cdn-cgi/local/scheduled?cron=*/30+*+*+*+*'
curl -i -H 'Origin: http://localhost:5204' http://localhost:8794/api/fuel
```

Set `VITE_FUEL_COUNTER_URL=http://localhost:8794` when starting Vite to preview this reading.

## Deploy or remove

With approval, run `cd counter-worker && npm ci && npx wrangler deploy` from the repository root. Omit `DEV_SOURCE_URL`. Allow one scheduled run, then check `/api/fuel`.

To remove the service and its stored readings, delete **exfil-fuel-counter** in the Cloudflare dashboard. Exfil falls back to the official link and manual switch.
