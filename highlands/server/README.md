# Hearth & Highlands server (Cloudflare Worker + Durable Object)

Each table is one Durable Object (`Table`) that runs the rules engine from
`../engine/` itself and saves the game after every move. Players connect by
WebSocket; each one only ever receives their own cards. See `worker.js` for the
protocol and limits and `room.js` for seats, rules and bots.

## Deploy

From this `server/` folder (Node.js needed; `wrangler login` only the first time):

```
npx wrangler login
npx wrangler deploy
```

It deploys as `highlands-server` on the same Cloudflare account as the Farm Hop relay.
`../config.js` already points at `wss://highlands-server.fractalize-studio.workers.dev`;
change it if `deploy` prints a different address.

## Testing locally

```
npx wrangler dev --port 8787
node ../tests/wire.js          # real WebSocket players against it
```

Open `/highlands/` from the portfolio's local static server: on `localhost` the page
talks to `ws://localhost:8787`. `node ../tests/room.js` and `node ../tests/fuzz.js`
need no server.
