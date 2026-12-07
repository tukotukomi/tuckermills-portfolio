// Over-the-wire test against `wrangler dev` (server/ on port 8787):
//   node highlands/tests/wire.js [ws://127.0.0.1:8787]
// Real WebSocket players and a board screen: lobby, start, hundreds of moves, privacy
// of every snapshot, reconnecting into the same seat, and paced server bots.
import { candidates, makeRandom } from "../engine/bot.js";

const SERVER = process.argv[2] || "ws://127.0.0.1:8787";
const fail = (m) => {
  console.log("FAIL", m);
  process.exit(1);
};
const rid = () => "t" + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);

function client(room, role, pid, name) {
  const q = new URLSearchParams({ role });
  if (pid) q.set("pid", pid);
  if (name) q.set("name", name);
  const ws = new WebSocket(`${SERVER}/room/${room}?${q}`);
  const c = { ws, last: null, waiters: [], all: [] };
  ws.onmessage = (e) => {
    if (e.data === "pong") return;
    const m = JSON.parse(e.data);
    c.all.push(m);
    if (m.t !== "error") c.last = m;
    const w = c.waiters.shift();
    if (w) w(m);
  };
  c.next = (ms = 8000) => new Promise((res, rej) => {
    const timer = setTimeout(() => rej(new Error("timeout")), ms);
    c.waiters.push((m) => {
      clearTimeout(timer);
      res(m);
    });
  });
  c.open = new Promise((res, rej) => {
    ws.onopen = res;
    ws.onerror = () => rej(new Error("connect failed"));
  });
  c.send = (o) => ws.send(JSON.stringify(o));
  return c;
}

// Wait until some condition on a client's latest snapshot holds.
async function until(c, pred, ms = 15000) {
  const end = Date.now() + ms;
  while (!(c.last && pred(c.last))) {
    if (Date.now() > end) throw new Error("condition not met");
    await c.next(end - Date.now()).catch(() => {});
  }
  return c.last;
}

function checkPrivacy(snap, who) {
  if (snap.t !== "game" || snap.view.winner !== null) return;
  snap.view.players.forEach((p, i) => {
    if (i === snap.you) return;
    const pd = snap.view.pending[0];
    const peek = pd && pd.who[0] === snap.you && pd.type === "masterMerchant" && pd.target === i;
    if (p.res !== null && !peek) fail(`${who} can see player ${i}'s hand`);
  });
  if (snap.view.rng !== undefined || snap.view.seed !== undefined) fail("seed leaked");
  if (Array.isArray(snap.view.devDeck)) fail("deck leaked");
}

async function main() {
  // ---- four people, one board screen ----
  const room = rid();
  const names = ["Ann", "Bea", "Cal", "Dee"];
  const pids = names.map((n) => (n + "-device-" + rid()).slice(0, 40));
  const ppl = names.map((n, i) => client(room, "player", pids[i], n));
  await Promise.all(ppl.map((c) => c.open));
  const tv = client(room, "board");
  await tv.open;
  const lobby = await until(tv, (m) => m.t === "lobby" && m.seats.length === 4);
  if (lobby.you !== -1) fail("board took a seat");
  const host = ppl[(await until(ppl[0], (m) => m.t === "lobby")).host];
  // Not the host: refused.
  const notHost = ppl.find((c) => c !== host);
  notHost.send({ t: "start" });
  const refusal = await notHost.next();
  if (refusal.t !== "error") fail("a non-host could start the game");
  host.send({ t: "setRules", rules: { sea: true, knights: true, scenario: "innsegall" } });
  await until(tv, (m) => m.t === "lobby" && m.rules.scenario === "innsegall");
  for (const c of ppl) c.send({ t: "ready", ready: true });
  await until(tv, (m) => m.t === "lobby" && m.seats.every((st) => st.ready));
  host.send({ t: "start" });
  await until(tv, (m) => m.t === "game");
  await Promise.all(ppl.map((c) => until(c, (m) => m.t === "game")));
  console.log("lobby and start: ok");

  // ---- play: each person acts from their own view only ----
  const rnd = makeRandom(7);
  let accepted = 0, refused = 0, turnSteps = 0, lastTurn = 0, reconnected = false;
  while (accepted < 400) {
    const snap = tv.last;
    const g = snap.view;
    if (g.winner !== null) break;
    const waiting = g.pending.length ? (g.pending[0].type === "defenderTie" ? [g.pending[0].who[0]] : g.pending[0].who)
      : g.setup ? [g.setup.order[g.setup.i]] : [g.turn.player];
    const seat = waiting[0];
    const c = ppl.find((x) => x.last && x.last.you === seat);
    const mine = c.last.view;
    if (mine.turn && mine.turn.n !== lastTurn) {
      lastTurn = mine.turn.n;
      turnSteps = 0;
    }
    let ok = false;
    for (const action of candidates(mine, seat, rnd, turnSteps++).slice(0, 6)) {
      c.send({ t: "act", action });
      const m = await c.next();
      if (m.t === "error") {
        refused++;
        continue;
      }
      ok = true;
      accepted++;
      break;
    }
    if (!ok) {
      // Fall back to ending the turn (bots may pick moves a view can't judge).
      c.send({ t: "act", action: { type: "endTurn" } });
      const m = await c.next();
      if (m.t === "error") fail(`seat ${seat} stuck: ${m.msg} ${JSON.stringify(g.pending[0] || "")}`);
      accepted++;
    }
    // Let every client catch up, then check what each one can see.
    await new Promise((r) => setTimeout(r, 15));
    for (const [i, x] of ppl.entries()) checkPrivacy(x.last, names[i]);
    checkPrivacy(tv.last, "board");
    // Halfway: drop a player's connection and come back with the same id.
    if (accepted === 200 && !reconnected) {
      const i = 2, before = ppl[i].last.you;
      ppl[i].ws.close();
      ppl[i] = client(room, "player", pids[i], names[i]);
      await ppl[i].open;
      const back = await until(ppl[i], (m) => m.t === "game");
      if (back.you !== before) fail("reconnect lost the seat");
      reconnected = true;
      console.log("reconnect into the same seat: ok");
    }
  }
  console.log(`play: ${accepted} moves accepted over the wire, ${refused} refused tries, privacy ok`);

  // ---- one person and two server bots: bots move on their own ----
  const room2 = rid();
  const solo = client(room2, "player", "solo-device-" + rid().slice(0, 10), "Solo");
  await solo.open;
  await until(solo, (m) => m.t === "lobby");
  solo.send({ t: "addBot" });
  solo.send({ t: "addBot" });
  await until(solo, (m) => m.t === "lobby" && m.seats.length === 3);
  solo.send({ t: "ready", ready: true });
  await until(solo, (m) => m.t === "lobby" && m.seats.every((st) => st.ready));
  solo.send({ t: "start" });
  let s = await until(solo, (m) => m.t === "game");
  const t0 = Date.now();
  let botMoves = 0;
  const rnd2 = makeRandom(9);
  while (Date.now() - t0 < 20000 && botMoves < 12) {
    const g = s.view;
    const waiting = g.pending.length ? g.pending[0].who : g.setup ? [g.setup.order[g.setup.i]] : [g.turn.player];
    if (waiting.includes(s.you)) {
      for (const action of candidates(g, s.you, rnd2, 0).slice(0, 6)) {
        solo.send({ t: "act", action });
        const m = await solo.next();
        if (m.t !== "error") break;
      }
    } else {
      const m = await solo.next(5000);
      if (m.t === "game") botMoves++;
    }
    s = solo.last;
  }
  if (botMoves < 12) fail("server bots did not move on their own");
  console.log(`server bots: ${botMoves} paced moves in ${((Date.now() - t0) / 1000).toFixed(1)} s`);

  for (const c of [...ppl, tv, solo]) c.ws.close();
  console.log("OK");
  process.exit(0);
}
main().catch((e) => fail(e.stack));
