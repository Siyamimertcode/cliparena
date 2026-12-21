import { readFileSync } from "node:fs";
const rows = readFileSync("questions.txt", "utf8")
  .trim()
  .split("\n")
  .map((s) => s.split("|"));
function shuffle(a) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) {
    let j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const rules = [
  "Geniş zaman (eylem fiili)",
  "Şimdiki zaman",
  "Geçmiş zaman",
  "Will ile gelecek",
  "Can ile soru",
  "Be ile geniş zaman",
  "Must ile zorunluluk",
  "Geniş zaman (eylem fiili)",
  "Geçmiş zaman",
  "Present perfect",
];
export function deck(source, skill) {
  return shuffle(
    rows
      .map((_, i) => i)
      .filter((i) => source === -1 || Math.floor(i / 10) === source),
  )
    .slice(0, 10)
    .map((audio, i) => {
      let [en, tr, word, meaning] = rows[audio],
        mode = skill || 1 + (i % 6);
      let prompt = [
        "",
        "Hangi cümleyi duydun?",
        en.replace(word, "_____"),
        "Türkçe karşılığı hangisi? • " + en,
        "“" + word + "” bu cümlede ne anlama geliyor?",
        "Hangi yapı kullanıldı? • " + en,
        "Doğru kelime sırasını seç.",
      ][mode];
      let key = [0, 0, 2, 1, 3][mode],
        correct =
          mode === 5 ? rules[audio % 10] : mode === 6 ? en : rows[audio][key];
      let pool = mode === 5 ? rules : mode === 6 ? [] : rows.map((r) => r[key]);
      if (mode === 6) {
        const w = en.split(" ");
        for (let j = 1; j < w.length; j++)
          pool.push([...w.slice(j), ...w.slice(0, j)].join(" "));
        pool.push(w.reverse().join(" "));
      }
      let options = shuffle([
        correct,
        ...shuffle([...new Set(pool)].filter((x) => x !== correct)).slice(0, 3),
      ]);
      return {
        prompt,
        audio,
        mode,
        options,
        answer: options.indexOf(correct),
        note:
          en +
          " — " +
          tr +
          " · " +
          word +
          " = " +
          meaning +
          " · " +
          rules[audio % 10],
      };
    });
}
