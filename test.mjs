import { spawn } from "node:child_process";
import { createConnection } from "node:net";
import { createInterface } from "node:readline";
import assert from "node:assert/strict";
import { deck } from "./quiz.mjs";
import fs from "node:fs";
import { once } from "node:events";
for (let i = -1; i < 41; i++)
  for (let j = 0; j <= 6; j++)
    for (const q of deck(i, j)) {
      assert.equal(new Set(q.options).size, 4);
      if (j === 2) assert.ok(q.prompt.includes("_____"));
      if (i >= 0) assert.equal(Math.floor(q.audio / 10), i);
      assert.ok(fs.statSync("public/audio/" + q.audio + ".mp3").size > 3000);
    }
const proc = spawn(process.execPath, ["server.mjs"], {
  env: {
    ...process.env,
    HOST: "127.0.0.1",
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
  function player(name) {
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
    });
    s.write(join.slice(0, 10));
    s.write(join.slice(10) + "\n");
    return { s, send, get };
  }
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
  a.s.end();
  b.s.end();
} finally {
  clearTimeout(timeout);
  proc.kill();
}
