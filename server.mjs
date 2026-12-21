import QRCode from "qrcode";
import { networkInterfaces } from "node:os";
import net from "node:net";
import http from "node:http";
import fs from "node:fs";
import { randomBytes } from "node:crypto";
import { WebSocketServer } from "ws";
import { deck } from "./quiz.mjs";
const { HOST = "127.0.0.1", TCP_PORT = 7140, PORT = 7141 } = process.env;
const webHost = process.env.WEB_HOST || HOST;
const lan = Object.values(networkInterfaces())
  .flat()
  .find(
    (i) =>
      i.family === "IPv4" &&
      !i.internal &&
      /^(10[.]|192[.]168[.]|172[.](1[6-9]|2[0-9]|3[01])[.])/.test(i.address),
  );
const rooms = new Map();
const scoreFile = process.env.SCORES === "off" ? null : "scores.json";
let leaders =
  scoreFile && fs.existsSync(scoreFile)
    ? JSON.parse(fs.readFileSync(scoreFile))
    : [];
function send(p, msg) {
  if (!p.socket.destroyed) p.socket.write(JSON.stringify(msg) + "\n");
}
function error(p, message) {
  send(p, { type: "error", message });
}
const online = (r) => r.players.filter((p) => !p.left);
function broadcast(r, msg) {
  for (const p of online(r)) send(p, msg);
}
function board(r) {
  return [...r.players]
    .sort((a, b) => b.score - a.score)
    .map(({ name, score, left, avatar }) => ({
      avatar,
      name,
      score,
      left,
      rank: 1 + r.players.filter((p) => p.score > score).length,
    }));
}
function lobby(r) {
  broadcast(r, {
    type: "lobby",
    code: r.code,
    lan: webHost === "0.0.0.0" && lan ? lan.address : null,
    kind: r.kind,
    source: r.source,
    skill: r.skill,
    owner: r.players[0].name,
    players: board(r),
  });
}
function clear(r) {
  clearTimeout(r.timer);
  rooms.delete(r.code);
}
function begin(r) {
  if (!r || r.phase !== "lobby") return;
  clearTimeout(r.timer);
  r.deck = deck(r.source, r.skill);
  r.index = 0;
  next(r);
}
function next(r) {
  if (r.index === 10) {
    r.phase = "end";
    const players = board(r);
    broadcast(r, { type: "end", players });
    for (const p of online(r)) {
      leaders.unshift({
        name: p.name,
        avatar: p.avatar,
        kind: r.kind,
        score: p.score,
        date: Date.now(),
      });
      p.room = null;
    }
    leaders = leaders.slice(0, 10000);
    try {
      if (scoreFile) fs.writeFileSync(scoreFile, JSON.stringify(leaders));
    } catch (e) {
      console.error(e.message);
    }
    clear(r);
    return;
  }
  r.phase = "question";
  for (const p of r.players) p.choice = null;
  const { answer, note, ...q } = r.deck[r.index++];
  r.id = randomBytes(6).toString("hex");
  r.deadline = Date.now() + 20000;
  broadcast(r, {
    type: "question",
    id: r.id,
    n: r.index,
    ...q,
    video: fs.existsSync("public/video/" + q.audio + ".mp4"),
    deadline: r.deadline,
    now: Date.now(),
    players: board(r),
  });
  r.timer = setTimeout(() => closeRound(r), 20000);
}
function closeRound(r) {
  if (r.phase !== "question") return;
  clearTimeout(r.timer);
  r.phase = "result";
  const { answer, note } = r.deck[r.index - 1];
  for (const p of r.players) if (p.choice === answer) p.score += 10;
  for (const p of online(r))
    send(p, {
      type: "result",
      answer,
      note,
      choice: p.choice,
      players: board(r),
    });
  r.timer = setTimeout(() => next(r), 4000);
}
function leave(p) {
  const r = p.room;
  if (!r) return;
  p.room = null;
  p.left = true;
  if (!online(r).length) return clear(r);
  if (r.phase === "lobby") {
    r.players = online(r);
    lobby(r);
  } else {
    broadcast(r, { type: "players", players: board(r) });
    if (online(r).every((a) => a.choice !== null)) closeRound(r);
  }
}
function handle(p, m) {
  let r = p.room;
  if (m.type === "join" && !r) {
    const { kind = "join", source = -1, skill = 0 } = m;
    const name = String(m.name ?? "").trim();
    if (!/^[\p{L}\d _.-]{2,20}$/u.test(name))
      return error(
        p,
        "Adın 2–20 karakter olmalı. Harf, sayı, boşluk, nokta, tire veya alt çizgi kullan.",
      );
    if (
      !["solo", "quick", "private", "join", "class"].includes(kind) ||
      ![0, 1, 2, 3, 4, 5, 6].includes(skill) ||
      !Number.isInteger(source) ||
      source < -1 ||
      source >= 41
    )
      return error(p, "Geçersiz ayar.");
    let code = kind === "class" ? "SINIF" : String(m.code || "").toUpperCase();
    if (kind === "join" || kind === "class") r = rooms.get(code);
    if (kind === "join" && (!r || !["class", "private"].includes(r.kind)))
      return error(p, "Oda bulunamadı. Kodu kontrol et.");
    if (kind === "quick")
      r = [...rooms.values()].find(
        (a) =>
          a.phase === "lobby" &&
          a.kind === kind &&
          a.skill === skill &&
          a.source === source &&
          !a.players.some((x) => x.name.toLowerCase() === name.toLowerCase()),
      );
    if (!r) {
      if (kind !== "class")
        do {
          code = "CA-" + randomBytes(3).toString("hex").toUpperCase();
        } while (rooms.has(code));
      r = { kind, source, skill, code, players: [], phase: "lobby" };
      rooms.set(code, r);
      r.timer = setTimeout(() => {
        broadcast(r, { type: "error", message: "Odanın süresi doldu." });
        for (const x of r.players) x.socket.end();
        clear(r);
      }, 900000);
    }
    if (r.phase !== "lobby") return error(p, "Yarışma başladı.");
    if (r.players.length >= 20) return error(p, "Oda dolu.");
    if (
      r.players.some(
        (x) => x.name.toLocaleLowerCase("tr") === name.toLocaleLowerCase("tr"),
      )
    )
      return error(p, "Bu isim kullanımda. Başka bir ad seç.");
    Object.assign(p, {
      avatar:
        Number.isInteger(m.avatar) && m.avatar >= 0 && m.avatar < 10
          ? m.avatar
          : 0,
      room: r,
      name,
      score: 0,
      left: false,
    });
    r.players.push(p);
    lobby(r);
    if (kind === "solo" || (kind === "quick" && r.players.length === 2))
      begin(r);
    return;
  }
  if (!r) return error(p, "Önce bir odaya katıl.");
  if (
    m.type === "start" &&
    r.kind === "private" &&
    r.players[0] === p &&
    r.players.length >= 2 &&
    r.phase === "lobby"
  )
    return begin(r);
  if (
    m.type !== "answer" ||
    r.phase !== "question" ||
    m.id !== r.id ||
    Date.now() >= r.deadline ||
    ![0, 1, 2, 3].includes(m.choice) ||
    p.choice !== null
  )
    return error(
      p,
      "İşlem reddedildi. Soru, süre veya seçim geçersiz ya da cevap zaten alındı.",
    );
  p.choice = m.choice;
  send(p, { type: "accepted", choice: p.choice });
  if (online(r).every((x) => x.choice !== null)) closeRound(r);
}
net
  .createServer((socket) => {
    const p = { socket };
    let buf = "";
    socket.setEncoding("utf8");
    socket.setKeepAlive(true, 15000);
    socket.on("data", (data) => {
      buf += data;
      let i;
      while ((i = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, i);
        buf = buf.slice(i + 1);
        if (i > 4096) return socket.destroy();
        try {
          handle(p, JSON.parse(line));
        } catch {
          error(p, "Geçersiz mesaj.");
        }
      }
      if (buf.length > 4096 || socket.writableLength > 65536) socket.destroy();
    });
    socket.on("error", () => socket.destroy());
    socket.on("close", () => leave(p));
  })
  .listen(+TCP_PORT, HOST, () =>
    console.log("TCP", HOST, TCP_PORT, "• start SINIF"),
  );
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  for (const line of chunk.trim().split("\n")) {
    const [cmd, code = "SINIF"] = line.trim().split(/ +/);
    if (cmd === "start") begin(rooms.get(code.toUpperCase()));
    else
      console.log([...rooms.values()].map((r) => [r.code, r.phase, board(r)]));
  }
});
const server = http.createServer((req, res) => {
  let path = req.url.split("?")[0];
  if (path === "/qr") {
    const value =
      new URL(req.url, "http://localhost").searchParams.get("value") || "";
    if (!/^https?:\/\/[a-z0-9.:-]{1,100}\/\?oda=CA-[0-9A-F]{6}$/i.test(value)) {
      res.writeHead(400);
      return res.end();
    }
    res.setHeader("Content-Type", "image/png");
    return QRCode.toBuffer(value, { width: 300, margin: 2 })
      .then((buf) => res.end(buf))
      .catch(() => res.end());
  }
  if (path === "/scores") {
    res.setHeader("Content-Type", "application/json");
    return res.end(JSON.stringify(leaders));
  }
  if (path === "/") path = "/index.html";
  if (path === "/brand/") path += "index.html";
  const file =
    path === "/icons.js"
      ? "node_modules/lucide/dist/umd/lucide.min.js"
      : "public" + path;
  const mime = {
    html: "text/html; charset=utf-8",
    css: "text/css",
    js: "text/javascript",
    svg: "image/svg+xml",
    jpg: "image/jpeg",
    png: "image/png",
    mp3: "audio/mpeg",
    mp4: "video/mp4",
    woff2: "font/woff2",
  }[file.split(".").pop()];
  if (!mime || path.includes("..") || !fs.existsSync(file)) {
    res.writeHead(404);
    return res.end();
  }
  res.setHeader("Content-Type", mime);
  fs.createReadStream(file)
    .on("error", () => res.destroy())
    .pipe(res);
});
new WebSocketServer({ server, maxPayload: 4096 }).on(
  "connection",
  (ws, req) => {
    if (
      req.headers.origin &&
      !["http://", "https://"].some(
        (s) => s + req.headers.host === req.headers.origin,
      )
    )
      return ws.close();
    const tcp = net.connect(+TCP_PORT, HOST === "0.0.0.0" ? "127.0.0.1" : HOST);
    let buf = "";
    tcp.setEncoding("utf8");
    tcp.on("data", (data) => {
      buf += data;
      let lines = buf.split("\n");
      buf = lines.pop();
      for (const line of lines) ws.send(line);
    });
    ws.on("message", (data) => {
      if (!data.includes(10)) tcp.write(data + "\n");
    });
    tcp.on("error", () => ws.close());
    tcp.on("close", () => ws.close());
    ws.on("close", () => tcp.destroy());
    ws.on("error", () => tcp.destroy());
  },
);
server.listen(+PORT, webHost, () =>
  console.log(
    "http://" +
      (webHost === "0.0.0.0" && lan ? lan.address : webHost) +
      ":" +
      PORT,
  ),
);
