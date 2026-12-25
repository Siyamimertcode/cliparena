import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import { createInterface } from "node:readline";
import { once, on } from "node:events";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import WebSocket from "ws";
import { readScores, writeScores } from "./scores-store.mjs";
import { validateHost, validatePort } from "./network.mjs";

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function reserve() {
  const server = net.createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return { server, port: server.address().port };
}
const closeServer = (server) => new Promise((resolve) => server.close(resolve));
const startup = (env) => spawnSync(process.execPath, ["server.mjs"], {
  env: { ...process.env, HOST: "127.0.0.1", WEB_HOST: "127.0.0.1", SCORES: "off", ...env },
  encoding: "utf8", timeout: 5000,
});
function failed(result, pattern) {
  assert.equal(result.error, undefined);
  assert.equal(result.status, 1);
  assert.match(result.stderr, pattern);
  assert.doesNotMatch(result.stderr, /Unhandled|at .*\.mjs/);
}

export async function testStartupAndScores() {
  assert.equal(validateHost("localhost"), "127.0.0.1");
  assert.equal(validateHost("::1"), "::1");
  assert.equal(validatePort("7140"), 7140);
  for (const env of [{ HOST: "yanlis" }, { WEB_HOST: "999.1.1.1" },
    { TCP_PORT: "0" }, { PORT: "65536" }, { PORT: "3.5" }, { PORT: "abc" },
    { TCP_PORT: "7140", PORT: "7140" }]) failed(startup(env), /IP|PORT|port|tam sayı/);
  failed(spawnSync(process.execPath, ["client.mjs", "127.0.0.1", "-1", "Test"],
    { encoding: "utf8", timeout: 5000 }), /tam sayı/);
  console.log("Dayanıklılık 1 OK: IP/port doğrulaması ve anlaşılır istemci hatası");

  const occupied = await reserve(), free = await reserve();
  await closeServer(free.server);
  try {
    failed(startup({ TCP_PORT: String(occupied.port), PORT: String(free.port) }), /TCP sunucusu:.*kullanımda/);
    failed(startup({ TCP_PORT: String(free.port), PORT: String(occupied.port) }), /Web sunucusu:.*kullanımda/);
    failed(spawnSync(process.execPath, ["client.mjs", "127.0.0.1", String(free.port), "Test"],
      { encoding: "utf8", timeout: 5000 }), /bağlantıyı reddetti/);
  } finally { await closeServer(occupied.server); }
  console.log("Dayanıklılık 2 OK: TCP/web port çakışması ve kapalı sunucu");

  const dir = fs.mkdtempSync(join(tmpdir(), "cliparena-scores-"));
  const file = join(dir, "scores.json");
  const records = [{ name: "Korunan", avatar: 0, kind: "solo", score: 20, date: 1 }];
  try {
    const warnings = [];
    assert.deepEqual(readScores(file, (m) => warnings.push(m)), []);
    assert.equal(warnings.length, 1);
    for (const contents of ["{bozuk", "{}", '[{"name":"eksik"}]']) {
      fs.writeFileSync(file, contents);
      assert.throws(() => readScores(file), /Puan dosyası/);
      failed(startup({ SCORES: "on", SCORES_FILE: file }), /Puan dosyası/);
      assert.equal(fs.readFileSync(file, "utf8"), contents);
    }
    console.log("Dayanıklılık 3 OK: eksik/bozuk puan dosyası, eski veri korunuyor");

    writeScores(file, records);
    assert.deepEqual(readScores(file), records);
    const original = fs.readFileSync(file, "utf8");
    const next = [...records, { ...records[0], name: "Yeni", score: 30 }];
    // İzin/disk hatasını yalnızca testte taklit et; gerçek dosya izinlerine dokunma.
    const rename = fs.renameSync, write = fs.writeFileSync;
    try {
      fs.writeFileSync = (fd) => { fs.writeSync(fd, "yarım veri"); throw Object.assign(new Error("Disk dolu"), { code: "ENOSPC" }); };
      assert.throws(() => writeScores(file, next), /Disk dolu/);
    } finally { fs.writeFileSync = write; }
    assert.equal(fs.readFileSync(file, "utf8"), original);
    try {
      fs.renameSync = () => { throw Object.assign(new Error("Yazma izni yok"), { code: "EACCES" }); };
      assert.throws(() => writeScores(file, next), /Yazma izni yok/);
    } finally { fs.renameSync = rename; }
    assert.equal(fs.readFileSync(file, "utf8"), original);
    assert.deepEqual(fs.readdirSync(dir), ["scores.json"]);
    writeScores(file, next);
    assert.deepEqual(readScores(file), next);
    console.log("Dayanıklılık 4 OK: atomik kayıt, yarım yazma/izin hatasında veri kaybı yok");
  } finally {
    for (const entry of fs.readdirSync(dir)) fs.unlinkSync(join(dir, entry));
    fs.rmdirSync(dir);
  }
}

export async function testNetworkFailures(proc) {
  const sockets = [];
  function tcp() {
    const s = net.connect(17940, "127.0.0.1");
    s.setNoDelay(true);
    s.on("error", () => {}); // Bağlantı sıfırlama testlerinde hata bekleniyor.
    const closed = new Promise((resolve) => s.once("close", resolve));
    const lines = on(createInterface({ input: s }), "line");
    sockets.push(s);
    return { s, closed, send: (m) => s.write(JSON.stringify(m) + "\n"),
      get: async (type) => {
        let timer;
        try {
          const event = await Promise.race([lines.next(), new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error(`TCP mesajı beklenirken süre doldu: ${type}`)), 3000);
          })]);
          const m = JSON.parse(event.value[0]);
          assert.equal(m.type, type);
          return m;
        } finally { clearTimeout(timer); }
      } };
  }
  async function joinRoom(name, code) {
    const p = tcp();
    p.send({ type: "join", name, kind: code ? "join" : "private", code });
    return { p, room: await p.get("lobby") };
  }
  async function web(name, code) {
    const s = new WebSocket("ws://127.0.0.1:17941");
    s.on("error", () => {});
    const closed = new Promise((resolve) => s.once("close", resolve));
    const messages = on(s, "message");
    sockets.push(s);
    await once(s, "open");
    s.send(JSON.stringify({ type: "join", name, kind: code ? "join" : "private", code }));
    return { s, closed, get: async (type) => {
      const m = JSON.parse((await messages.next()).value[0].toString());
      assert.equal(m.type, type); return m;
    } };
  }
  try {
    const fragmented = tcp();
    await once(fragmented.s, "connect");
    const bytes = Buffer.from(JSON.stringify({ type: "join", kind: "private", name: "İpekÇığ", probe: "🦉" }) + "\n");
    const first = bytes.indexOf(Buffer.from("İ")) + 1, second = bytes.indexOf(Buffer.from("🦉")) + 2;
    fragmented.s.write(bytes.subarray(0, first));
    await delay(15);
    fragmented.s.write(bytes.subarray(first, second));
    await delay(15);
    fragmented.s.write(Buffer.concat([bytes.subarray(second), Buffer.from('{"type":"bilinmeyen"}\n{"type":"bilinmeyen"}\n')]));
    assert.equal((await fragmented.get("lobby")).players[0].name, "İpekÇığ");
    await fragmented.get("error"); await fragmented.get("error");
    fragmented.s.end(); await fragmented.closed;
    console.log("Dayanıklılık 5 OK: parçalı UTF-8 (2/4 bayt) ve birleşik JSON mesajları");

    const malformed = tcp();
    const bad = [null, [], {}, { type: "bilinmeyen" }, { type: "join" }, { type: "join", name: null }, { type: "answer" }];
    malformed.s.write("not json\n" + bad.map((m) => JSON.stringify(m) + "\n").join(""));
    for (let i = 0; i <= bad.length; i++) await malformed.get("error");
    malformed.send({ type: "join", name: "HataSonrasi", kind: "private" });
    await malformed.get("lobby");
    malformed.s.end(); await malformed.closed;
    console.log("Dayanıklılık 6 OK: bozuk JSON, bilinmeyen tür ve eksik alan sonrası sunucu çalışıyor");

    for (const payload of [JSON.stringify({ type: "bilinmeyen", padding: "ş".repeat(2100) }) + "\n", "X".repeat(4097)]) {
      const { p, room } = await joinRoom("BuyukMesaj");
      p.s.write(payload); await p.closed;
      const retry = await joinRoom("BuyukMesaj");
      const probe = tcp();
      probe.send({ type: "join", kind: "join", name: "Yoklama", code: room.code });
      assert.match((await probe.get("error")).message, /Oda bulunamadı/);
      probe.s.end(); await probe.closed;
      retry.p.s.end(); await retry.p.closed;
    }
    console.log("Dayanıklılık 7 OK: bayt sınırını aşan Türkçe mesaj ve satır sonu olmayan büyük mesaj");

    const owner = await joinRoom("AniAyrilan"), peer = await joinRoom("KalanOyuncu", owner.room.code);
    await owner.p.get("lobby");
    owner.p.s.resetAndDestroy();
    assert.equal((await peer.p.get("lobby")).players.length, 1);
    const returned = await joinRoom("AniAyrilan", owner.room.code);
    await peer.p.get("lobby");
    returned.p.s.end(); await peer.p.get("lobby");
    peer.p.s.end(); await peer.p.closed;
    console.log("Dayanıklılık 8 OK: ani TCP sıfırlaması, oda devamı ve adın serbest kalması");

    const bridge = await web("AniWeb");
    const room = await bridge.get("lobby");
    const watcher = await joinRoom("WebGozlemci", room.code);
    await bridge.get("lobby");
    bridge.s.terminate();
    assert.equal((await watcher.p.get("lobby")).players.length, 1);
    const again = await web("AniWeb", room.code);
    await again.get("lobby"); await watcher.p.get("lobby");
    again.s.send("X".repeat(4097));
    await again.closed;
    assert.equal((await watcher.p.get("lobby")).players.length, 1);
    const released = await joinRoom("AniWeb");
    released.p.s.end(); await released.p.closed;
    watcher.p.s.end(); await watcher.p.closed;
    console.log("Dayanıklılık 9 OK: WebSocket kopması ve aşırı büyük çerçevede TCP/ad temizliği");

    const active = await joinRoom("SonOyuncu"), other = await joinRoom("SonArkadas", active.room.code);
    await active.p.get("lobby");
    active.p.send({ type: "start" });
    await active.p.get("question"); await other.p.get("question");
    active.p.s.resetAndDestroy(); await other.p.get("players");
    other.p.s.end(); await other.p.closed;
    const probe = tcp();
    probe.send({ type: "join", kind: "join", name: "Yoklama", code: active.room.code });
    assert.match((await probe.get("error")).message, /Oda bulunamadı/);
    probe.s.end(); await probe.closed;
    const stdout = once(proc.stdout, "data");
    proc.stdin.write("list\n");
    assert.equal((await stdout)[0].toString().trim(), "[]");
    const reused = await joinRoom("SonOyuncu");
    reused.p.s.end(); await reused.p.closed;
    console.log("Dayanıklılık 10 OK: son oyuncu ayrılınca oyun odası siliniyor, ad yeniden kullanılabiliyor");
  } finally {
    for (const s of sockets) {
      if (s instanceof WebSocket) s.terminate(); else s.destroy();
    }
  }
}
