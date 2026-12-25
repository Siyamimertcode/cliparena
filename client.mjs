import { spawn } from "node:child_process";
import net from "node:net";
import { createInterface } from "node:readline";
import { validateHost, validatePort, networkError, urlHost } from "./network.mjs";
const [hostArg = "127.0.0.1", portArg = "7140", name, code] = process.argv.slice(2);
if (!name) {
  console.log("node client.mjs IP PORT AD [ODA]");
  process.exit(1);
}
let host, port, mediaPort;
try {
  host = validateHost(hostArg);
  port = validatePort(portArg);
  mediaPort = validatePort(process.env.PORT ?? 7141, "Medya portu");
} catch (e) { console.error(e.message); process.exit(1); }
const s = net.connect(port, host);
const send = (m) => { if (!s.destroyed && !s.writableEnded) s.write(JSON.stringify(m) + "\n"); };
s.on("connect", () =>
  send({ type: "join", name, kind: code ? "join" : "class", code }),
);
let id;
// Soket hatası readline'a da yayılır; açıklamayı aşağıdaki s.on("error") verir.
createInterface({ input: s }).on("error", () => {}).on("line", (line) => {
  const m = JSON.parse(line);
  if (m.players) console.table(m.players);
  if (m.type === "question") {
    id = m.id;
    console.log(m.n + "/10 • 20 sn", m.prompt);
    console.log(
      "Medya http://" +
        urlHost(host) +
        ":" +
        mediaPort +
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
s.on("error", (e) => { console.error(networkError(e, "TCP istemcisi", host, port)); process.exitCode = 1; });
s.on("close", () => process.exit(process.exitCode || 0));
