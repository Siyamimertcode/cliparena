import { spawn } from "node:child_process";
import net from "node:net";
import { createInterface } from "node:readline";
const [host = "127.0.0.1", port = "7140", name, code] = process.argv.slice(2);
if (!name) {
  console.log("node client.mjs IP PORT AD [ODA]");
  process.exit(1);
}
const s = net.connect(+port, host);
const send = (m) => s.write(JSON.stringify(m) + "\n");
s.on("connect", () =>
  send({ type: "join", name, kind: code ? "join" : "class", code }),
);
let id;
createInterface({ input: s }).on("line", (line) => {
  const m = JSON.parse(line);
  if (m.players) console.table(m.players);
  if (m.type === "question") {
    id = m.id;
    console.log(m.n + "/10 • 20 sn", m.prompt);
    console.log(
      "Medya http://" +
        host +
        ":" +
        (process.env.PORT || 7141) +
        (m.video ? "/video/" + m.audio + ".mp4" : "/audio/" + m.audio + ".mp3"),
    );
    if (!m.video && process.platform === "darwin" && Number.isInteger(m.audio))
      spawn("afplay", ["public/audio/" + m.audio + ".mp3"]).on("error", () =>
        console.log("Medya bağlantısını açın."),
      );
    m.options.forEach((o, i) => console.log("ABCD"[i], o));
  }
  if (m.type === "result") console.log("Doğru cevap", "ABCD"[m.answer], m.note);
  if (m.type === "end") {
    console.log("Final");
    s.end();
  }
  if (m.type === "error") {
    console.log(m.message);
    if (!id) s.end();
  }
  if (m.type === "accepted") console.log("Cevap alındı.");
});
createInterface({ input: process.stdin }).on("line", (a) =>
  send({
    type: "answer",
    id,
    choice: ["A", "B", "C", "D"].indexOf(a.trim().toUpperCase()),
  }),
);
s.on("error", (e) => console.error(e.message));
s.on("close", () => process.exit());
