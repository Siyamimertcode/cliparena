// Mevcut özgün alıştırmaları kalıcı, dört seçenekli sorulara dönüştürür.
import { readFileSync, writeFileSync } from "node:fs";
import { categoryFor, validateQuestionBank } from "../quiz.mjs";

const root = new URL("../", import.meta.url);
const rows = readFileSync(new URL("questions.txt", root), "utf8").trim().split(/\r?\n/).map((s) => s.split("|"));
const titles = readFileSync(new URL("Katalog.md", root), "utf8").split(/\r?\n/)
  .filter((s) => /^\|.*\|\s*\d+–\d+\s*\|$/.test(s)).map((s) => s.split("|")[1].trim());
if (rows.length !== 410 || titles.length !== 41 || rows.some((r) => r.length !== 4 || r.some((s) => !s.trim())))
  throw new Error("410 geçerli alıştırma ve katalogda 41 içerik gerekli.");
const rules = [
  "Geniş zaman (eylem fiili)", "Şimdiki zaman", "Geçmiş zaman", "Will ile gelecek",
  "Can ile soru", "Be ile geniş zaman", "Must ile zorunluluk",
  "Geniş zaman (eylem fiili)", "Geçmiş zaman", "Present perfect",
];
const questions = [];
for (const [audio, [en, tr, word, meaning]] of rows.entries()) {
  for (let mode = 1; mode <= 6; mode++) {
    const prompt = ["", "Hangi cümleyi duydun?", en.replace(word, "_____"),
      "Türkçe karşılığı hangisi? • " + en, `“${word}” bu cümlede ne anlama geliyor?`,
      "Hangi yapı kullanıldı? • " + en, "Doğru kelime sırasını seç."][mode];
    const key = [0, 0, 2, 1, 3][mode];
    const correct = mode === 5 ? rules[audio % 10] : mode === 6 ? en : rows[audio][key];
    let pool = mode === 5 ? rules : mode === 6 ? [] : rows.map((r) => r[key]);
    if (mode === 6) {
      const words = en.split(" ");
      for (let j = 1; j < words.length; j++) pool.push([...words.slice(j), ...words.slice(0, j)].join(" "));
      pool.push([...words].reverse().join(" "));
    }
    const normalize = (s) => s.trim().normalize("NFC").toLocaleLowerCase("tr");
    const seen = new Set([normalize(correct)]), wrong = [];
    const offset = (audio * 7 + mode * 11) % pool.length;
    for (let j = 0; j < pool.length && wrong.length < 3; j++) {
      const option = pool[(offset + j) % pool.length];
      if (!seen.has(normalize(option))) { seen.add(normalize(option)); wrong.push(option); }
    }
    const options = [correct, ...wrong];
    options.push(...options.splice(0, (audio + mode) % 4));
    const source = Math.floor(audio / 10);
    questions.push({
      id: `q-${String(audio).padStart(3, "0")}-${mode}`,
      source, title: titles[source], category: categoryFor(source), mode, audio,
      prompt, options, answer: options.indexOf(correct),
      note: `${en} — ${tr} · ${word} = ${meaning} · ${rules[audio % 10]}`,
    });
  }
}
const bank = validateQuestionBank({ version: 1, questions });
writeFileSync(new URL("questions.json", root), JSON.stringify(bank, null, 2) + "\n", "utf8");
console.log(`${questions.length} soru kaydedildi; 410 ses, 41 içerik ve 6 beceri korundu.`);
