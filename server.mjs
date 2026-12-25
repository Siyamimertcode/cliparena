import QRCode from "qrcode";
import { networkInterfaces } from "node:os";
import net from "node:net";
import http from "node:http";
import fs from "node:fs";
import { randomBytes } from "node:crypto";
import { WebSocket, WebSocketServer } from "ws";
import { deck, loadQuestionBank } from "./quiz.mjs";
import { validateHost, validatePort, networkError, urlHost } from "./network.mjs";
import { readScores, writeScores } from "./scores-store.mjs";
import { loadLimits, rateLimit } from "./limits.mjs";
let questionBank;
let HOST, TCP_PORT, PORT, webHost, leaders, limits;
const scoreFile = process.env.SCORES === "off" ? null : process.env.SCORES_FILE || "scores.json";
try {
  limits = loadLimits();
  HOST = validateHost(process.env.HOST ?? "127.0.0.1", "HOST");
  webHost = validateHost(process.env.WEB_HOST ?? HOST, "WEB_HOST");
  TCP_PORT = validatePort(process.env.TCP_PORT ?? 7140, "TCP_PORT");
  PORT = validatePort(process.env.PORT ?? 7141, "PORT");
  if (TCP_PORT === PORT) throw new Error("TCP_PORT ve PORT farklı olmalı; TCP ve web için ayrı port seçin.");
  questionBank = loadQuestionBank();
  leaders = scoreFile ? readScores(scoreFile) : [];
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
const lan = Object.values(networkInterfaces())
  .flat()
  .find(
    (i) =>
      i.family === "IPv4" &&
      !i.internal &&
      /^(10[.]|192[.]168[.]|172[.](1[6-9]|2[0-9]|3[01])[.])/.test(i.address),
  );
const rooms = new Map();
const names = new Map();
const connections = new Set();
const allowRoom = rateLimit(limits.ROOMS_PER_MINUTE, 60000);
const allowUpgrade = rateLimit(limits.WS_UPGRADES_PER_MINUTE, 60000);
const allowQR = rateLimit(limits.QR_PER_MINUTE, 60000);
function rejectConnection(p, message) {
  error(p, message);
  p.socket.destroySoon();
}
function waitForJoin(p) {
  clearTimeout(p.joinTimer);
  p.joinTimer = setTimeout(() => rejectConnection(p, "Katılım süresi doldu. Yeniden bağlanıp bir odaya katıl."), limits.JOIN_TIMEOUT_MS);
  p.joinTimer.unref();
}
const nameKey = (name) => name.normalize("NFC").toLocaleLowerCase("tr");
function releaseName(p) {
  // Eski bağlantı, aynı adı sonradan alan oyuncunun kaydını silemez.
  if (names.get(p.nameKey) === p) names.delete(p.nameKey);
}
function send(p, msg) {
  if (p.socket.writableLength > 65536) return p.socket.destroy();
  if (!p.socket.destroyed && !p.socket.writableEnded && p.socket.writable)
    p.socket.write(JSON.stringify(msg) + "\n");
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
  r.timer = null;
  r.phase = "closed";
  rooms.delete(r.code);
}
function begin(r) {
  if (!r || r.phase !== "lobby") return;
  clearTimeout(r.timer);
  r.deck = deck(r.source, r.skill, questionBank);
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
      releaseName(p);
      waitForJoin(p);
    }
    leaders = leaders.slice(0, 10000);
    try {
      if (scoreFile) writeScores(scoreFile, leaders);
    } catch (e) {
      console.error(`Puanlar kaydedilemedi (${e.code || e.message}). Önceki dosya korundu; yeni sonuçlar bu oturumun belleğinde tutuluyor.`);
    }
    clear(r);
    return;
  }
  r.phase = "question";
  for (const p of r.players) p.choice = null;
  const q = r.deck[r.index++];
  r.id = randomBytes(6).toString("hex");
  r.deadline = Date.now() + 20000;
  broadcast(r, {
    type: "question",
    id: r.id,
    n: r.index,
    // Kalıcı soru kimliği ile her turda değişen ağ kimliği ayrıdır.
    questionId: q.id,
    prompt: q.prompt,
    options: q.options,
    audio: q.audio,
    mode: q.mode,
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
  releaseName(p);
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
  if (!m || typeof m !== "object" || Array.isArray(m) ||
      !["join", "start", "answer"].includes(m.type))
    return error(p, "Geçersiz mesaj türü. join, start veya answer gönderin.");
  let r = p.room;
  if (m.type === "join" && !r) {
    if (typeof m.name !== "string" || (m.code !== undefined && typeof m.code !== "string"))
      return error(p, "Katılım için oyuncu adı ve varsa oda kodu metin olmalı.");
    const { kind = "join", source = -1, skill = 0 } = m;
    const name = String(m.name ?? "").trim().normalize("NFC");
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
    const key = nameKey(name);
    if (names.has(key))
      return error(p, "Bu isim kullanımda. Başka bir ad seç.");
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
          a.source === source,
      );
    if (!r) {
      if (rooms.size >= limits.MAX_ROOMS)
        return error(p, "Sunucunun oda sınırına ulaşıldı. Mevcut bir odaya katıl veya daha sonra dene.");
      if (!allowRoom() || !p.allowRoom())
        return error(p, "Çok sık oda oluşturuldu. Biraz bekle veya mevcut bir odaya katıl.");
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
    Object.assign(p, {
      avatar:
        Number.isInteger(m.avatar) && m.avatar >= 0 && m.avatar < 10
          ? m.avatar
          : 0,
      room: r,
      name,
      nameKey: key,
      score: 0,
      left: false,
    });
    names.set(key, p);
    clearTimeout(p.joinTimer);
    p.joinTimer = null;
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
const tcpServer = net.createServer((socket) => {
    socket.on("error", () => socket.destroy());
    const p = { socket, allowRoom: rateLimit(limits.ROOMS_PER_CONNECTION_MINUTE, 60000) };
    if (connections.size >= limits.MAX_CONNECTIONS)
      return rejectConnection(p, "Sunucunun bağlantı sınırına ulaşıldı. Daha sonra yeniden dene.");
    connections.add(p);
    waitForJoin(p);
    const allowMessage = rateLimit(limits.MESSAGE_BURST, limits.MESSAGE_BURST * 1000 / limits.MESSAGES_PER_SECOND);
    let buf = "";
    socket.setEncoding("utf8");
    socket.setKeepAlive(true, 15000);
    socket.on("data", (data) => {
      buf += data;
      let i;
      while ((i = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, i);
        buf = buf.slice(i + 1);
        if (Buffer.byteLength(line, "utf8") > 4096) return socket.destroy();
        if (!allowMessage()) return rejectConnection(p, "Mesaj sınırı aşıldı. Bağlantını yeniden açmadan önce bekle.");
        try {
          handle(p, JSON.parse(line));
        } catch {
          error(p, "Geçersiz mesaj.");
        }
      }
      if (Buffer.byteLength(buf, "utf8") > 4096 || socket.writableLength > 65536) socket.destroy();
    });
    socket.on("close", () => {
      clearTimeout(p.joinTimer);
      connections.delete(p);
      leave(p);
    });
  });
tcpServer.on("error", (e) => {
  console.error(networkError(e, "TCP sunucusu", HOST, TCP_PORT));
  process.exit(1);
});
tcpServer.listen(TCP_PORT, HOST, () =>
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
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "same-origin");
  if (!["GET", "HEAD"].includes(req.method)) {
    res.writeHead(405, { Allow: "GET, HEAD" });
    return res.end();
  }
  let path = req.url.split("?")[0];
  if (path === "/qr") {
    const value =
      new URL(req.url, "http://localhost").searchParams.get("value") || "";
    if (!/^https?:\/\/[a-z0-9.:-]{1,100}\/\?oda=CA-[0-9A-F]{6}$/i.test(value)) {
      res.writeHead(400);
      return res.end();
    }
    res.setHeader("Content-Type", "image/png");
    if (req.method === "HEAD") return res.end();
    if (!allowQR()) {
      res.writeHead(429, { "Retry-After": "1" });
      return res.end();
    }
    return QRCode.toBuffer(value, { width: 300, margin: 2 })
      .then((buf) => res.end(buf))
      .catch(() => res.end());
  }
  if (path === "/scores") {
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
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
  if (req.method === "HEAD") return res.end();
  fs.createReadStream(file)
    .on("error", () => res.destroy())
    .pipe(res);
});
function webFailure(e) {
  console.error(networkError(e, "Web sunucusu", webHost, PORT));
  process.exit(1);
}
server.maxConnections = limits.MAX_WEB_CONNECTIONS;
server.headersTimeout = 10000;
server.requestTimeout = 15000;
server.keepAliveTimeout = 5000;
const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
// Denetim WebSocket'e yükseltmeden yapılır. X-Forwarded-For/X-Real-IP kullanılmaz.
server.on("upgrade", (req, socket, head) => {
  socket.on("error", () => socket.destroy());
  if (req.headers.origin && !["http://", "https://"].some((s) => s + req.headers.host === req.headers.origin))
    return socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n", () => socket.destroy());
  if (wss.clients.size >= limits.MAX_CONNECTIONS || connections.size >= limits.MAX_CONNECTIONS || !allowUpgrade())
    return socket.end("HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\nRetry-After: 1\r\n\r\n", () => socket.destroy());
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
});
wss.on("error", webFailure).on(
  "connection",
  (ws, req) => {
    ws.alive = true;
    ws.on("pong", () => { ws.alive = true; });
    const allowMessage = rateLimit(limits.MESSAGE_BURST, limits.MESSAGE_BURST * 1000 / limits.MESSAGES_PER_SECOND);
    const tcp = net.connect(TCP_PORT, HOST === "0.0.0.0" ? "127.0.0.1" : HOST === "::" ? "::1" : HOST);
    let buf = "";
    tcp.setEncoding("utf8");
    tcp.on("data", (data) => {
      buf += data;
      let lines = buf.split("\n");
      buf = lines.pop();
      for (const line of lines) {
        if (ws.readyState !== WebSocket.OPEN) return;
        if (ws.bufferedAmount > 65536) { ws.terminate(); tcp.destroy(); return; }
        ws.send(line, (e) => { if (e) tcp.destroy(); });
      }
    });
    ws.on("message", (data) => {
      if (!allowMessage()) { tcp.destroy(); return ws.close(1008, "Mesaj sınırı aşıldı."); }
      if (data.includes(10)) {
        if (ws.readyState === WebSocket.OPEN)
          ws.send(JSON.stringify({ type: "error", message: "Bir WebSocket mesajında tek bir JSON nesnesi gönderin." }));
      } else if (!tcp.destroyed && !tcp.writableEnded) tcp.write(data + "\n");
    });
    tcp.on("error", () => ws.close());
    tcp.on("close", () => ws.close());
    ws.on("close", () => tcp.destroy());
    ws.on("error", () => tcp.destroy());
  },
);
const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.readyState !== WebSocket.OPEN) continue;
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false;
    ws.ping();
  }
}, limits.WS_HEARTBEAT_MS);
heartbeat.unref();
server.on("close", () => clearInterval(heartbeat));
server.on("error", webFailure);
server.listen(PORT, webHost, () =>
  console.log(
    "http://" +
      urlHost(webHost === "0.0.0.0" && lan ? lan.address : webHost) +
      ":" +
      PORT,
  ),
);
