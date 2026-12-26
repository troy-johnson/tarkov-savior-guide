# Squad sync Worker

Deploy with `npx wrangler deploy` in this folder.

## Move a squad

Use this when a squad ID leaks. The new squad has the same players, player IDs and progress. Ask the players to stop first.

1. Set a long random key: `npx wrangler secret put MOVE_KEY`.
2. Copy: `POST /api/admin/copy` with `{"from": "<old ID>"}` and the header `Authorization: Bearer <key>`. It returns the new ID.
3. Compare both squads before anyone opens the new one.
4. Shut off the old ID: `POST /api/admin/retire` with `{"from": "<old ID>", "to": "<new ID>"}`.
   It answers 409 and changes nothing if the two squads differ.
5. Delete the key: `npx wrangler secret delete MOVE_KEY`. Without it, both endpoints return 404.

Never write a squad ID or the key in this repo.
