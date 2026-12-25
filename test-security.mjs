import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { once, on } from "node:events";
import { spawn, execFileSync } from "node:child_process";
import WebSocket from "ws";
import { loadLimits, rateLimit } from "./limits.mjs";

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function timed(promise, label) {
  let timer;
  try {
    return await Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("Güvenlik testi zaman aşımı: " + label)), 6000);
    })]);
  } finally { clearTimeout(timer); }
}
async function reserve() {
  const s = net.createServer();
  s.listen(0, "127.0.0.1"); await once(s, "listening");
  return s;
}

// Gerçek sunucu, ayrı portlar ve yalnızca bu teste ait ortam değişkenleri.
async function withServer(settings, check) {
  const a = await reserve(), b = await reserve();
  const tcpPort = a.address().port, webPort = b.address().port;
  await Promise.all([new Promise((r) => a.close(r)), new Promise((r) => b.close(r))]);
  const proc = spawn(process.execPath, ["server.mjs"], {
    env: { ...process.env, HOST: "127.0.0.1", WEB_HOST: "127.0.0.1",
      TCP_PORT: tcpPort, PORT: webPort, SCORES: "off", ...settings },
  });
  const sockets = [];
  const base = `http://127.0.0.1:${webPort}`;
  let output = "", errors = "";
  proc.stderr.on("data", (data) => { errors += data; });
  const exited = new Promise((resolve) => proc.once("exit", resolve));
  function watch(s, source, event) {
    sockets.push(s); s.on("error", () => {});
    const closed = new Promise((resolve) => s.once("close", resolve));
    const received = [];
    source.on(event, (data) => { received.push(JSON.parse(data.toString())); });
    const messages = on(source, event);
    return { s, closed, received,
      send(m) { const text = JSON.stringify(m); s instanceof WebSocket ? s.send(text) : s.write(text + "\n"); },
      async get(type) {
        // Oda/sıralama yayınları araya girebilir; hata mesajları atlanmaz.
        while (true) {
          const next = await timed(messages.next(), type);
          assert.equal(next.done, false);
          const m = JSON.parse(next.value[0].toString());
          if (m.type === type) return m;
          assert.notEqual(m.type, "error", m.message);
          assert.ok(["lobby", "players"].includes(m.type), "Beklenmeyen mesaj: " + m.type);
        }
      } };
  }
  function tcp(name, code) {
    const s = net.connect(tcpPort, "127.0.0.1");
    const lines = createInterface({ input: s }); lines.on("error", () => {});
    const p = watch(s, lines, "line");
    if (name) p.send({ type: "join", name, kind: code ? "join" : "private", code });
    return p;
  }
  async function web(name, code, options = {}) {
    const s = new WebSocket(base.replace("http:", "ws:"), options);
    const p = watch(s, s, "message");
    await timed(once(s, "open"), "WebSocket açılışı");
    if (name) p.send({ type: "join", name, kind: code ? "join" : "private", code });
    return p;
  }
  async function rejectedWeb(options = {}) {
    const s = new WebSocket(base.replace("http:", "ws:"), options);
    sockets.push(s); s.on("error", () => {});
    return timed(new Promise((resolve, reject) => {
      s.on("open", () => reject(new Error("WebSocket reddedilmeliydi.")));
      s.on("unexpected-response", (_, res) => {
        const status = res.statusCode; res.resume(); s.terminate(); resolve(status);
      });
    }), "WebSocket reddi");
  }
  try {
    await timed(new Promise((resolve, reject) => {
      proc.stdout.on("data", (data) => { output += data; if (output.includes("http://")) resolve(); });
      proc.once("exit", () => reject(new Error("Test sunucusu açılamadı: " + errors)));
    }), "sunucu başlangıcı");
    await check({ tcp, web, rejectedWeb, base, webPort, sockets });
    assert.equal(proc.exitCode, null, errors);
    assert.doesNotMatch(errors, /Unhandled|TypeError|ReferenceError/);
  } finally {
    for (const s of sockets) s instanceof WebSocket ? s.terminate() : s.destroy();
    proc.kill(); await timed(exited, "sunucu kapanışı");
  }
}

export async function testSecurity(bank) {
  const defaults = loadLimits({});
  assert.ok(defaults.MAX_CONNECTIONS >= 20 && defaults.MAX_WEB_CONNECTIONS >= 140);
  for (const value of ["0", "-1", "abc", "1.5", "1000001"])
    assert.throws(() => loadLimits({ MAX_CONNECTIONS: value }), /MAX_CONNECTIONS/);
  let time = 0;
  const allow = rateLimit(2, 1000, () => time);
  assert.equal(allow(), true); assert.equal(allow(), true); assert.equal(allow(), false);
  time = 500; assert.equal(allow(), true); assert.equal(allow(), false);
  time = 1000; assert.equal(allow(), true); assert.equal(allow(), false);
  time = 100000; assert.equal(allow(), true); assert.equal(allow(), true); assert.equal(allow(), false);
  console.log("Güvenlik 1 OK: geçersiz sınırlar, hak yenilenmesi ve sınırlı birikme");

  await withServer({ MAX_CONNECTIONS: "2" }, async ({ tcp, rejectedWeb, base }) => {
    const a = tcp("SinirBir"), b = tcp("SinirIki");
    await a.get("lobby"); await b.get("lobby");
    const c = tcp(); assert.match((await c.get("error")).message, /bağlantı sınırı/);
    await timed(c.closed, "fazla TCP kapanışı");
    assert.equal(await rejectedWeb({ headers: { "x-forwarded-for": "203.0.113.8" } }), 503);
    assert.equal((await fetch(base)).status, 200);
    a.s.end(); await timed(a.closed, "boşalan TCP");
    const replacement = tcp("SinirBir"); await replacement.get("lobby");
  });
  console.log("Güvenlik 2 OK: toplam TCP/köprü sınırı, boşalan bağlantı ve sahte IP başlığı");

  await withServer({ MAX_WEB_CONNECTIONS: "2" }, async ({ web, webPort, sockets, base }) => {
    const a = await web(), b = await web();
    const third = net.connect(webPort, "127.0.0.1"); sockets.push(third); third.on("error", () => {});
    await timed(new Promise((resolve) => third.once("close", resolve)), "HTTP bağlantı sınırı");
    assert.equal(a.s.readyState, WebSocket.OPEN); assert.equal(b.s.readyState, WebSocket.OPEN);
    a.s.close(); await timed(a.closed, "HTTP yuvası boşaltma");
    assert.equal((await fetch(base)).status, 200);
  });
  console.log("Güvenlik 3 OK: HTTP/WebSocket taşıma bağlantısı sınırı");

  await withServer({ MESSAGE_BURST: "4", MESSAGES_PER_SECOND: "1" }, async ({ tcp, web }) => {
    const a = tcp("HizliTCP"); const room = await a.get("lobby");
    const observer = tcp("HizGozlemci", room.code); await observer.get("lobby"); await a.get("lobby");
    a.s.write(Array.from({ length: 10 }, () => '{"type":"bilinmeyen"}\n').join(""));
    await timed(a.closed, "TCP mesaj sınırı");
    assert.ok(a.received.some((m) => /Mesaj sınırı/.test(m.message)));
    assert.equal((await observer.get("lobby")).players.length, 1);
    const b = await web("HizliWeb", room.code); await b.get("lobby"); await observer.get("lobby");
    const webClose = new Promise((resolve) => b.s.once("close", (code) => resolve(code)));
    for (let i = 0; i < 10; i++) b.s.send('{}\n{}');
    assert.equal(await timed(webClose, "WS mesaj sınırı"), 1008);
    assert.equal((await observer.get("lobby")).players.length, 1);
    const reused = tcp("HizliWeb", room.code); await reused.get("lobby");
  });
  console.log("Güvenlik 4 OK: TCP ve hatalı WebSocket mesaj hızları, ad/oda temizliği");

  await withServer({ ROOMS_PER_MINUTE: "2" }, async ({ tcp }) => {
    const a = tcp("OdaHizBir"); await a.get("lobby"); a.s.end(); await timed(a.closed, "ilk oda kapanışı");
    const b = tcp("OdaHizIki"); const room = await b.get("lobby");
    const rejected = tcp("OdaHizUc"); assert.match((await rejected.get("error")).message, /sık oda/);
    rejected.send({ type: "join", kind: "join", name: "OdaHizUc", code: room.code });
    assert.equal((await rejected.get("lobby")).players.length, 2);
  });
  console.log("Güvenlik 5 OK: bağlantı değiştirerek oda hız sınırı aşılamıyor, katılım sürüyor");

  await withServer({ JOIN_TIMEOUT_MS: "200" }, async ({ tcp, web }) => {
    const blank = tcp(); blank.s.write('{"type":"bilinmeyen"}\n');
    await timed(blank.closed, "boş TCP");
    assert.ok(blank.received.some((m) => /Katılım süresi/.test(m.message)));
    const emptyWeb = await web(); await timed(emptyWeb.closed, "boş WebSocket");
    const joined = tcp("SureliUye"); await joined.get("lobby");
    await delay(350); assert.equal(joined.s.destroyed, false);
    const peer = tcp("SureliArkadas", joined.received[0].code); await peer.get("lobby");
  });
  console.log("Güvenlik 6 OK: boş TCP/WebSocket kapanıyor, odaya katılan oyuncu atılmıyor");

  await withServer({ WS_HEARTBEAT_MS: "100" }, async ({ tcp, web }) => {
    const owner = tcp("NabizGozlemci"); const room = await owner.get("lobby");
    const silent = await web("PongVermeyen", room.code, { autoPong: false }); await silent.get("lobby"); await owner.get("lobby");
    await timed(silent.closed, "pong vermeyen bağlantı");
    assert.equal((await owner.get("lobby")).players.length, 1);
    const healthy = await web("PongVermeyen", room.code); await healthy.get("lobby"); await owner.get("lobby");
    await delay(350); assert.equal(healthy.s.readyState, WebSocket.OPEN);
    owner.send({ type: "start" }); await owner.get("question"); await healthy.get("question");
  });
  console.log("Güvenlik 7 OK: ping/pong kopma temizliği ve sağlıklı bağlantının devamı");

  await withServer({ WS_UPGRADES_PER_MINUTE: "2", QR_PER_MINUTE: "1" }, async ({ web, rejectedWeb, base }) => {
    assert.equal(await rejectedWeb({ origin: "https://baska.example", headers: { "x-forwarded-host": "baska.example" } }), 403);
    await web(); await web(); assert.equal(await rejectedWeb(), 503);
    const url = base + "/qr?value=" + encodeURIComponent("https://cliparena-ornek.up.railway.app/?oda=CA-ABC123");
    const image = await fetch(url);
    assert.equal(image.status, 200); assert.equal(image.headers.get("content-type"), "image/png");
    assert.equal(Buffer.from(await image.arrayBuffer()).subarray(1, 4).toString(), "PNG");
    assert.equal((await fetch(url)).status, 429);
    assert.equal((await fetch(base)).headers.get("x-content-type-options"), "nosniff");
    assert.equal((await fetch(base + "/scores", { method: "POST" })).status, 405);
  });
  console.log("Güvenlik 8 OK: Origin, yükseltme hızı, HTTPS davet QR'ı ve HTTP kontrolleri");

  // Kalıcı Volume davranışı yerel, geçici bir /data benzeri klasörle sınanır.
  const dir = fs.mkdtempSync(join(tmpdir(), "cliparena-web-"));
  const dataDir = join(dir, "data"), scoreFile = join(dataDir, "scores.json"); fs.mkdirSync(dataDir);
  try {
    await withServer({ MAX_ROOMS: "2", SCORES: "on", SCORES_FILE: scoreFile }, async ({ web, tcp, base }) => {
      assert.deepEqual(await (await fetch(base + "/scores")).json(), []);
      const players = [], owner = await web("Web20_0", undefined, { origin: base.replace("http:", "https:") });
      players.push(owner); const room = await owner.get("lobby");
      for (let i = 1; i < 20; i++) {
        const p = await web("Web20_" + i, room.code, { headers: { "x-forwarded-for": "203.0.113.8" } });
        await p.get("lobby"); players.push(p);
      }
      const spare = tcp("IkinciOda"); await spare.get("lobby");
      const capped = tcp("FazlaOda"); assert.match((await capped.get("error")).message, /oda sınırı/);
      const extra = await web("FazlaOyuncu", room.code); assert.match((await extra.get("error")).message, /Oda dolu/);
      const media = await fetch(base + "/audio/0.mp3"); assert.equal(media.status, 200);
      assert.ok((await media.arrayBuffer()).byteLength > 3000);
      for (const path of ["/questions.json", "/scores.json", "/.env", "/railway.env.example"])
        assert.equal((await fetch(base + path)).status, 404);
      owner.send({ type: "start" });
      for (let n = 1; n <= 10; n++) {
        const questions = await Promise.all(players.map((p) => p.get("question")));
        const q = questions[0];
        assert.ok(questions.every((m) => m.id === q.id && m.players.length === 20 && m.n === n && !Object.hasOwn(m, "answer")));
        const row = bank.questions.find((row) => row.id === q.questionId);
        for (const p of players) p.send({ type: "answer", id: q.id, choice: row.answer });
        await Promise.all(players.map((p) => p.get("accepted")));
        const results = await Promise.all(players.map((p) => p.get("result")));
        assert.ok(results.every((m) => m.players.every((p) => p.score === n * 10 && p.rank === 1)));
      }
      const finals = await Promise.all(players.map((p) => p.get("end")));
      assert.ok(finals.every((m) => m.players.length === 20));
      assert.equal(JSON.parse(fs.readFileSync(scoreFile, "utf8")).length, 20);
    });
    await withServer({ SCORES: "on", SCORES_FILE: scoreFile }, async ({ base }) => {
      const rows = await (await fetch(base + "/scores")).json();
      assert.equal(rows.length, 20); assert.ok(rows.every((r) => r.score === 100));
    });
  } finally {
    if (fs.existsSync(scoreFile)) fs.unlinkSync(scoreFile);
    fs.rmdirSync(dataDir); fs.rmdirSync(dir);
  }
  console.log("Güvenlik 9 OK: aynı ağdan 20 gerçek WebSocket oyuncusu, 10 tur, oda kapasitesi ve kalıcı SCORES_FILE");

  const candidates = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);
  const ignored = new Set(execFileSync("git", ["ls-files", "--cached", "--others", "--ignored", "--exclude-from=.railwayignore", "-z"], { encoding: "utf8" }).split("\0"));
  const allowed = candidates.filter((file) => !ignored.has(file));
  for (const file of ["server.mjs", "limits.mjs", "quiz.mjs", "network.mjs", "scores-store.mjs", "questions.json", "package.json", "package-lock.json", "public/app.js", "public/style.css", "public/brand/LICENSE"])
    assert.ok(allowed.includes(file), "Yükleme listesinde eksik: " + file);
  assert.equal(allowed.filter((f) => /^public\/audio\/\d+\.mp3$/.test(f)).length, 410);
  assert.ok(allowed.every((f) => /^(public\/|package(?:-lock)?\.json$|(?:server|limits|quiz|network|scores-store)\.mjs$|questions\.json$)/.test(f)));
  assert.ok(!allowed.some((f) => /scores\.json|\.env|\.log$|ogrenciler|videolar|test-|^rapor\/|^node_modules\//.test(f)));
  console.log("Güvenlik 10 OK: Railway izin listesi, bütün çalışma modülleri ve 410 ses; yerel/kişisel dosyalar dışarıda");
}
