import { spawn } from "node:child_process";
import { createConnection } from "node:net";
import { createInterface } from "node:readline";
import assert from "node:assert/strict";
import { deck, loadQuestionBank } from "./quiz.mjs";
import { testQuestionBank } from "./test-questions.mjs";
import { testStartupAndScores, testNetworkFailures } from "./test-resilience.mjs";
import { testNavigation } from "./test-navigation.mjs";
import { testSecurity } from "./test-security.mjs";
import fs from "node:fs";
import { once, on } from "node:events";
import WebSocket from "ws";
testNavigation();
const questionBank = loadQuestionBank();
await testQuestionBank(questionBank);
await testStartupAndScores();
await testSecurity(questionBank);
for (let i = -1; i < 41; i++)
  for (let j = 0; j <= 6; j++)
    for (const q of deck(i, j, questionBank)) {
      assert.equal(new Set(q.options).size, 4);
      if (j === 2) assert.ok(q.prompt.includes("_____"));
      if (i >= 0) assert.equal(Math.floor(q.audio / 10), i);
      assert.ok(fs.statSync("public/audio/" + q.audio + ".mp3").size > 3000);
    }
const proc = spawn(process.execPath, ["server.mjs"], {
  env: {
    ...process.env,
    HOST: "127.0.0.1",
    WEB_HOST: "127.0.0.1",
    TCP_PORT: 17940,
    PORT: 17941,
    SCORES: "off",
  },
});
proc.stderr.pipe(process.stderr);
const timeout = setTimeout(() => {
  proc.kill();
  process.exit(1);
}, 80000);
try {
  await once(proc.stdout, "data");
  assert.equal((await fetch("http://127.0.0.1:17941/questions.json")).status, 404);
  console.log("Soru 12 OK: cevapları içeren banka HTTP üzerinden paylaşılmıyor");
  await testNetworkFailures(proc);
  function player(name, settings = {}) {
    const s = createConnection(17940, "127.0.0.1"),
      lines = createInterface({ input: s })[Symbol.asyncIterator]();
    const send = (m) => s.write(JSON.stringify(m) + "\n");
    async function get(type) {
      const m = JSON.parse((await lines.next()).value);
      assert.equal(m.type, type);
      return m;
    }
    const join = JSON.stringify({
      type: "join",
      name,
      kind: "class",
      avatar: 9,
      skill: 1,
      ...settings,
    });
    s.write(join.slice(0, 10));
    s.write(join.slice(10) + "\n");
    return { s, send, get };
  }
  function browserPlayer(name, settings = {}) {
    const s = new WebSocket("ws://127.0.0.1:17941", {
      origin: "http://127.0.0.1:17941",
    });
    const messages = on(s, "message");
    const send = (m) => s.send(JSON.stringify(m));
    s.on("open", () => send({ type: "join", name, ...settings }));
    async function get(type) {
      const m = JSON.parse((await messages.next()).value[0].toString());
      assert.equal(m.type, type);
      if (type === "question") {
        assert.equal(Object.hasOwn(m, "answer"), false);
        assert.equal(Object.hasOwn(m, "note"), false);
        assert.ok(questionBank.questions.some((q) => q.id === m.questionId));
        assert.equal(m.options.length, 4);
      }
      return m;
    }
    return { s, send, get };
  }
  async function connectionChecks() {
    const sockets = [];
    let terminal;
    const tcp = (name, settings) => {
      const p = player(name, settings);
      sockets.push(p.s);
      return p;
    };
    const web = (name, settings) => {
      const p = browserPlayer(name, settings);
      sockets.push(p.s);
      return p;
    };
    try {
      const owner = tcp("  İpek  ", { kind: "private" });
      const room = await owner.get("lobby");
      assert.equal(room.players[0].name, "İpek");
      const same = tcp("ipek", { kind: "join", code: room.code });
      assert.match((await same.get("error")).message, /isim kullanımda/);
      same.s.end();
      console.log("Bağlantı 1 OK: boşluk, Türkçe harf ve aynı oda");

      for (const kind of ["private", "solo", "quick", "class"]) {
        const duplicate = tcp("  İPEK  ", { kind });
        assert.match((await duplicate.get("error")).message, /isim kullanımda/);
        duplicate.s.end();
      }
      const unicode = tcp("I\u0307pek", { kind: "private" });
      assert.match((await unicode.get("error")).message, /isim kullanımda/);
      unicode.s.end();
      const light = tcp("IŞIK", { kind: "private" });
      await light.get("lobby");
      const lowerLight = tcp("ışık", { kind: "private" });
      assert.match((await lowerLight.get("error")).message, /isim kullanımda/);
      lowerLight.s.end();
      console.log("Bağlantı 2 OK: farklı odalar ve bütün oyun türleri");

      const failed = tcp("BosAd", { kind: "join", code: "gecersiz" });
      assert.match((await failed.get("error")).message, /Oda bulunamadı/);
      const retry = tcp("BosAd", { kind: "private" });
      await retry.get("lobby");
      // Reddedilmiş bağlantının kapanması, yeni oyuncunun adını silmemeli.
      const failedClosed = once(failed.s, "close");
      failed.s.end();
      await failedClosed;
      const stillTaken = tcp("BosAd", { kind: "solo" });
      assert.match((await stillTaken.get("error")).message, /isim kullanımda/);
      stillTaken.s.end();
      console.log("Bağlantı 3 OK: başarısız katılım ad ayırmıyor");

      const peer = tcp("OdaArkadasi", { kind: "join", code: room.code });
      await owner.get("lobby");
      await peer.get("lobby");
      owner.s.end();
      const remaining = await peer.get("lobby");
      assert.equal(remaining.players.length, 1);
      assert.equal(remaining.owner, "OdaArkadasi");
      const replacement = tcp("ipek", { kind: "join", code: room.code });
      await replacement.get("lobby");
      assert.equal((await peer.get("lobby")).players.length, 2);
      console.log("Bağlantı 4 OK: kapanınca ad serbest, oda devam ediyor");

      peer.send({ type: "start" });
      const q = await peer.get("question");
      assert.equal((await replacement.get("question")).id, q.id);
      const late = tcp("GecGelen", { kind: "join", code: room.code });
      assert.equal((await late.get("error")).message, "Yarışma başladı.");
      late.send({ type: "join", kind: "solo", name: "GecGelen" });
      await late.get("lobby");
      await late.get("question");
      console.log("Bağlantı 5 OK: başlayan odaya katılım reddediliyor");

      const bridge = web("KopruOyuncu", { kind: "private" });
      const webRoom = await bridge.get("lobby");
      const webDuplicate = web("ODAARKADASİ", { kind: "solo" });
      assert.match((await webDuplicate.get("error")).message, /isim kullanımda/);
      webDuplicate.s.close();
      const tcpDuplicate = tcp("kopruoyuncu", { kind: "quick" });
      assert.match((await tcpDuplicate.get("error")).message, /isim kullanımda/);
      tcpDuplicate.s.end();
      const observer = tcp("KopruGozlemci", { kind: "join", code: webRoom.code });
      await bridge.get("lobby");
      await observer.get("lobby");
      bridge.s.close();
      assert.equal((await observer.get("lobby")).players.length, 1);
      const webAgain = web("KopruOyuncu", { kind: "join", code: webRoom.code });
      await webAgain.get("lobby");
      assert.equal((await observer.get("lobby")).players.length, 2);
      console.log("Bağlantı 6 OK: WebSocket–TCP ortak ad kontrolü ve kapanış");

      const quickA = tcp("HizliBir", { kind: "quick" });
      await quickA.get("lobby");
      const quickB = web("HizliIki", { kind: "quick", skill: 1 });
      await quickA.get("lobby");
      await quickB.get("lobby");
      assert.equal((await quickA.get("question")).id, (await quickB.get("question")).id);
      console.log("Bağlantı 7 OK: TCP ve WebSocket oyuncuları hızlı eşleşiyor");

      const terminalOwner = tcp("TerminalGozlemci", { kind: "private" });
      const terminalRoom = await terminalOwner.get("lobby");
      terminal = spawn(process.execPath, [
        "client.mjs", "127.0.0.1", "17940", "TerminalOyuncu", terminalRoom.code,
      ]);
      let output = "";
      terminal.stdout.on("data", (chunk) => { output += chunk; });
      async function terminalOutput(pattern) {
        while (!pattern.test(output)) await once(terminal.stdout, "data");
      }
      assert.ok((await terminalOwner.get("lobby")).players.some((p) => p.name === "TerminalOyuncu"));
      terminalOwner.send({ type: "start" });
      const terminalQuestion = await terminalOwner.get("question");
      await terminalOutput(/1\/10/);
      terminal.stdin.write("A\n");
      terminalOwner.send({ type: "answer", id: terminalQuestion.id, choice: 0 });
      await terminalOwner.get("accepted");
      await terminalOwner.get("result");
      await terminalOutput(/Doğru cevap/);
      const terminalExit = once(terminal, "exit");
      terminal.kill();
      await terminalExit;
      assert.equal((await terminalOwner.get("players")).players.filter((p) => !p.left).length, 1);
      console.log("Bağlantı 8 OK: mevcut terminal istemcisi ve bağlantı kapanışı");
    } finally {
      terminal?.kill();
      for (const s of sockets) {
        if (s instanceof WebSocket) s.terminate();
        else s.destroy();
      }
    }
  }
  await connectionChecks();
  const a = player("Ada");
  await a.get("lobby");
  const b = player("Ece");
  await a.get("lobby");
  await b.get("lobby");
  const c = player("Can");
  const all = [a, b, c];
  const read = (t) => Promise.all(all.map((x) => x.get(t)));
  await read("lobby");
  const d = player("Ada");
  await d.get("error");
  d.s.end();
  proc.stdin.write("start SINIF\n");
  const rows = fs.readFileSync("questions.txt", "utf8").split("\n");
  for (let n = 1; n <= 10; n++) {
    const qs = await read("question"),
      q = qs[0];
    assert.ok(qs.every((x) => x.id === q.id));
    assert.notEqual(q.id, q.questionId);
    assert.ok(questionBank.questions.some((x) => x.id === q.questionId));
    for (const question of qs) {
      assert.equal(Object.hasOwn(question, "answer"), false);
      assert.equal(Object.hasOwn(question, "note"), false);
      assert.deepEqual(Object.keys(question).sort(),
        ["type", "id", "n", "questionId", "prompt", "options", "audio", "mode", "video", "deadline", "now", "players"].sort());
      assert.ok(question.deadline - question.now <= 20000 && question.deadline - question.now > 19000);
    }
    assert.ok(q.players.every((p) => p.avatar === 9));
    const choice = q.options.indexOf(rows[q.audio].split("|")[0]);
    const m = { type: "answer", choice, id: q.id };
    if (n === 1) {
      const late = player("Ela");
      await late.get("error");
      late.s.end();
      a.s.write(
        "not json\n" +
          JSON.stringify({ ...m, id: "old" }) +
          "\n" +
          JSON.stringify({ ...m, choice: 7 }) +
          "\n",
      );
      for (let i = 0; i < 3; i++) await a.get("error");
    }
    a.send(m);
    await a.get("accepted");
    if (n === 1) {
      a.send(m);
      await a.get("error");
    }
    b.send({ ...m, choice: n === 1 ? (choice + 1) % 4 : choice });
    await b.get("accepted");
    if (n === 2) {
      all.pop();
      c.s.destroy();
      await read("players");
      const reconnected = player("Can", { kind: "private" });
      await reconnected.get("lobby");
      reconnected.s.end();
    }
    const [result] = await read("result");
    assert.equal(result.players[0].score, n * 10);
    assert.equal(result.players[1].score, (n - 1) * 10);
    if (n === 1) {
      assert.equal(result.players[2].rank, 2);
      c.send(m);
      await c.get("error");
    }
    console.log(n, "OK");
  }
  const [end] = await read("end");
  assert.equal(end.players[2].left, true);
  console.log(end);
  // Finalde ad serbest kalır; eski soketin kapanışı yeni kaydı silemez.
  const replay = player("Ada", { kind: "solo" });
  await replay.get("lobby");
  await replay.get("question");
  a.s.end();
  const replayDuplicate = player("ADA", { kind: "private" });
  assert.match((await replayDuplicate.get("error")).message, /isim kullanımda/);
  replayDuplicate.s.end();
  replay.s.end();
  b.send({ type: "join", kind: "solo", name: "Ece" });
  await b.get("lobby");
  await b.get("question");
  console.log("Bağlantı 9 OK: final sonrası yeni bağlantıyla ve aynı soketle yeniden oyun");
  b.s.end();
} finally {
  clearTimeout(timeout);
  proc.kill();
}
