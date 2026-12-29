// Drives RoomCore through lobby -> full game -> back to lobby, with two "humans"
// (played by the bot through {t:"act"} messages, as a phone would send them) and
// two server bots.   node highlands/tests/room.js
import { RoomCore } from "../server/room.js";
import { waitingOn, RuleError } from "../engine/game.js";
import { candidates, respondToOffer, makeRandom } from "../engine/bot.js";

const fail = (m) => {
  console.log("FAIL", m);
  process.exit(1);
};
const expectError = (fn, why) => {
  try {
    fn();
  } catch (e) {
    if (e instanceof RuleError) return;
    throw e;
  }
  fail("expected refusal: " + why);
};

for (const rules of [{ sea: false, knights: false, scenario: "base" }, { sea: true, knights: true, scenario: "westerocean" }]) {
  const room = new RoomCore();
  let clock = 0, waits = 0, offerChecked = false;
  room.now = () => clock; // the test turns the clock by hand
  const ann = { pid: "ann-device-01", role: "player" };
  const bea = { pid: "bea-device-02", role: "player" };
  const tv = { pid: "board-x", role: "board" };
  room.hello(ann, "Ann");
  room.hello(bea, "Bea");
  room.hello(tv);
  if (room.d.seats.length !== 2 || room.d.host !== ann.pid) fail("seating");
  expectError(() => room.message(bea, { t: "addBot" }), "only host adds bots");
  expectError(() => room.message(ann, { t: "start" }) && room.message(ann, { t: "setRules", rules }), "rules after start");
  room.d.game = null; // undo the start above; set rules first
  room.message(ann, { t: "setRules", rules });
  room.message(ann, { t: "addBot" });
  room.message(ann, { t: "addBot" });
  expectError(() => room.message(ann, { t: "addBot" }), "table full");
  // Characters and ready-up: nobody can start until every person is ready.
  room.message(bea, { t: "setAvatar", avatar: "pumpking" });
  expectError(() => room.message(bea, { t: "setAvatar", avatar: "nobody" }), "unknown character");
  room.message(ann, { t: "ready", ready: true });
  expectError(() => room.message(ann, { t: "start" }), "Bea isn't ready");
  room.message(bea, { t: "ready", ready: true });
  const lob = room.snapshotFor(ann, [], new Set([ann.pid, bea.pid]));
  if (lob.seats.some((st) => !st.avatar || !st.color || !st.ready)) fail("lobby seats need avatar, colour and ready");
  if (new Set(lob.seats.map((st) => st.color)).size !== lob.seats.length) fail("two seats share a colour");
  room.message(ann, { t: "start" });
  if (!room.d.game) fail("no game");
  const seatOf = (c) => room.seatOf(c.pid);

  const rnd = makeRandom(42);
  const online = new Set([ann.pid, bea.pid]);
  let steps = 0, turnSteps = 0, lastTurn = 0, left = false;
  const cara = { pid: "cara-device-03", role: "player" };
  while (room.d.game.winner === null && steps < 40000) {
    // Part way through, Bea leaves: a bot takes her seat; then Cara arrives and takes it over.
    if (steps === 150 && !left) {
      left = true;
      const bSeat = seatOf(bea);
      room.message(bea, { t: "leave" });
      const st = room.d.seats[bSeat];
      if (!st.bot || !st.vacated || !room.d.game.players[bSeat].name.endsWith("(bot)")) fail("leaving should hand the seat to a bot");
      if (seatOf(bea) !== -1) fail("Bea should no longer have a seat");
      room.hello(cara, "Cara");
      expectError(() => room.message(cara, { t: "claim", seat: (bSeat + 1) % 4 === seatOf(ann) ? (bSeat + 2) % 4 : (bSeat + 1) % 4 }), "only a left seat can be taken");
      room.message(cara, { t: "claim", seat: bSeat, name: "Cara" });
      if (seatOf(cara) !== bSeat || room.d.seats[bSeat].bot || room.d.game.players[bSeat].name !== "Cara") fail("Cara should hold Bea's old seat");
    }
    steps++;
    const g = room.d.game;
    // Humans answer trade offers (though not always at once: a bot must wait for them).
    if (g.offer && !g.pending.length) {
      for (const c of [ann, bea, cara]) {
        if (seatOf(c) < 0) continue; // not at the table (left, or not arrived yet)
        if (room.d.seats[g.offer.from] && room.d.seats[g.offer.from].bot && rnd() < 0.5) continue; // thinking it over
        const a = respondToOffer(g, seatOf(c), rnd);
        if (a) room.message(c, { t: "act", action: a });
      }
    }
    // Once per game, on a copy: a bot that puts up an offer gives people 5 seconds to answer
    // (other bots may reply meanwhile), then moves on.
    if (!offerChecked && room.botsPending() && !g.offer && !g.pending.length && g.turn && g.turn.rolled && room.d.seats[g.turn.player].bot
        && room.d.seats.some((st, i) => !st.bot && i !== g.turn.player)) {
      const probe = new RoomCore(structuredClone(room.d));
      let t = 0;
      probe.now = () => t;
      probe.d.game.offer = { from: g.turn.player, give: { timber: 1 }, get: { chicken: 1 }, resp: {} };
      if (probe.botWaitMs() !== 5000) fail("a bot offer should give people 5 s, not " + probe.botWaitMs());
      for (let i = 0; i < 8 && probe.botWork(); i++); // the other bots answer...
      if (!probe.d.game.offer || probe.botWork() !== null) fail("a bot moved on before people could answer its offer");
      t += 5000;
      if (probe.botWaitMs() !== 0 || !probe.botWork()) fail("a bot should move on once people have had 5 s");
      offerChecked = true;
    }
    if (room.botsPending()) {
      if (!room.botWork()) {
        const wait = room.botWaitMs(); // a bot giving people time to answer its offer: let it pass
        if (wait > 0) {
          if (wait > 5000) fail("waited too long: " + wait);
          waits++;
          clock += wait;
          continue;
        }
        fail("bot stuck " + JSON.stringify({ p: room.d.game.pending[0], offer: room.d.game.offer, turn: room.d.game.turn, seats: room.d.seats.map((s) => s.bot) }));
      }
      continue;
    }
    const who = waitingOn(room.d.game)[0];
    const c = [ann, bea, cara].find((x) => seatOf(x) === who);
    if (room.d.game.turn && room.d.game.turn.n !== lastTurn) {
      lastTurn = room.d.game.turn.n;
      turnSteps = 0;
    }
    let done = false;
    for (const action of candidates(room.d.game, who, rnd, turnSteps++)) {
      try {
        room.message(c, { t: "act", action });
        done = true;
        break;
      } catch (e) {
        if (!(e instanceof RuleError)) throw e;
      }
    }
    if (!done) fail("human stuck");
    // Privacy: the board and the other human never see a hand.
    const other = c === ann ? (seatOf(bea) >= 0 ? bea : cara) : ann;
    const sTv = room.snapshotFor(tv, [], online), sOther = room.snapshotFor(other, [], online);
    if (room.d.game.winner === null) {
      if (sTv.view.players.some((p) => p.res !== null)) fail("board sees a hand");
      const peek = room.d.game.pending[0];
      const peekOk = peek && peek.who[0] === seatOf(other) && peek.type === "masterMerchant" && peek.target === who;
      if (sOther.view.players[who].res !== null && !peekOk) fail("player sees another hand");
    }
  }
  if (room.d.game.winner === null) fail("no winner in " + steps + " steps");
  if (!offerChecked) fail("never got to check a bot waiting on its offer");
  // Statistics: at the end each person (not the board) gets the game's id and what they did.
  const ra = room.snapshotFor(ann, [], online).result, rc = room.snapshotFor(cara, [], online).result;
  if (!ra || !rc || ra.id !== rc.id || !ra.id) fail("the end of a game should bring its result");
  if (room.snapshotFor(tv, [], online).result) fail("the board has no result of its own");
  const annBuilt = Object.values(room.d.game.pieces.v).filter((b) => b.owner === seatOf(ann)).length;
  if ((ra.tally.crofts || 0) + (rules.knights ? 1 : 0) < annBuilt || !ra.tally.roads) // (with knights, one starts as a tower)
    fail("tally doesn't match the board " + JSON.stringify([ra.tally, annBuilt]));
  // When the last person leaves, the table closes.
  const solo = new RoomCore();
  const dan = { pid: "dan-device-04", role: "player" };
  solo.hello(dan, "Dan");
  solo.message(dan, { t: "addBot" });
  solo.message(dan, { t: "ready", ready: true });
  solo.message(dan, { t: "start" });
  solo.message(dan, { t: "leave" });
  if (solo.d.game !== null || solo.d.seats.length !== 0) fail("a table with only bots should close");
  // Watching players can't act.
  expectError(() => room.message(tv, { t: "act", action: { type: "endTurn" } }), "board can't act");
  room.message(ann, { t: "newGame" });
  if (room.d.game !== null || room.d.seats.length !== 4) fail("back to lobby");
  // Room data must survive a save/load round trip (Durable Object storage).
  const copy = new RoomCore(structuredClone(room.d));
  if (JSON.stringify(copy.d) !== JSON.stringify(room.d)) fail("storage round trip");
  console.log(`${rules.scenario}${rules.knights ? "+knights" : ""}: game finished in ${steps} steps, bots waited on offers ${waits} times`);
}
console.log("OK");
