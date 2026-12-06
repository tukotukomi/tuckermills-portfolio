// Address of the game server (see server/). On a local dev page it uses
// `wrangler dev` on port 8787; online, the deployed worker.
export const SERVER = /^(localhost|127\.0\.0\.1)$/.test(location.hostname)
  ? "ws://localhost:8787"
  : "wss://highlands-server.fractalize-studio.workers.dev";
