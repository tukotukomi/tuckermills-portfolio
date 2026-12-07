// Connection to the Hearth & Highlands server, with automatic reconnecting.
//
//   const net = connect({ room, role: "player" | "board", name, onMessage, onStatus });
//   net.send({ t: "act", action: {...} });
//
// The device keeps one random player id in localStorage, so reloading the page or
// losing signal puts you back in your own seat.

const PID_KEY = "highlands.pid";

export function playerId() {
  let id = localStorage.getItem(PID_KEY);
  if (!id || !/^[A-Za-z0-9_-]{8,64}$/.test(id)) {
    id = randomId(16);
    localStorage.setItem(PID_KEY, id);
  }
  return id;
}

export function randomId(n = 16) {
  const bytes = crypto.getRandomValues(new Uint8Array(n));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// pid: the seat to use at this table, if not this device's own (a seat you hold from
// another device, picked up through your account).
export function connect({ server, room, role, name, avatar, outfit, pid = null, join = false, onMessage, onStatus }) {
  let ws = null, timer = null, ping = null, tries = 0, closed = false;
  const queue = [];

  function url() {
    const q = new URLSearchParams({ role });
    if (join) q.set("join", "1"); // join only: the server says so if there's no such table
    if (role === "player") {
      q.set("pid", pid || playerId());
      if (name) q.set("name", name);
      const av = typeof avatar === "function" ? avatar() : avatar; // read fresh on every reconnect
      if (av) q.set("avatar", av);
      if (outfit) q.set("outfit", outfit());
    }
    return `${server}/room/${encodeURIComponent(room)}?${q}`;
  }

  function open() {
    if (closed) return;
    onStatus && onStatus(tries ? "reconnecting" : "connecting");
    ws = new WebSocket(url());
    ws.onopen = () => {
      tries = 0;
      onStatus && onStatus("open");
      while (queue.length) ws.send(queue.shift());
      clearInterval(ping);
      ping = setInterval(() => ws && ws.readyState === 1 && ws.send("ping"), 25000);
    };
    ws.onmessage = (e) => {
      if (e.data === "pong") return;
      try {
        onMessage(JSON.parse(e.data));
      } catch (err) {
        console.error(err);
      }
    };
    ws.onclose = (e) => {
      clearInterval(ping);
      if (closed) return;
      if (e.code === 4000) {
        // This seat was opened on another tab or device.
        onStatus && onStatus("replaced");
        return;
      }
      tries++;
      onStatus && onStatus("reconnecting");
      timer = setTimeout(open, Math.min(10000, 500 * 2 ** Math.min(tries, 5)));
    };
  }

  // Come back fast when a phone wakes up.
  const wake = () => {
    if (document.visibilityState === "visible" && ws && ws.readyState > 1) {
      clearTimeout(timer);
      open();
    }
  };
  document.addEventListener("visibilitychange", wake);

  open();
  return {
    send(obj) {
      const s = JSON.stringify(obj);
      if (ws && ws.readyState === 1) ws.send(s);
      else queue.push(s);
    },
    close() {
      closed = true;
      clearTimeout(timer);
      clearInterval(ping);
      document.removeEventListener("visibilitychange", wake);
      if (ws) ws.close();
    },
    reopen() {
      clearTimeout(timer);
      if (ws) try { ws.close(); } catch (e) {}
      closed = false;
      tries = 0;
      open();
    },
  };
}
