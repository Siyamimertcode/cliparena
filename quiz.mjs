import { readFileSync, statSync } from "node:fs";

export const categoryFor = (source) =>
  ["Film", "Dizi", "Müzik"][source < 18 ? source % 3 : source < 27 ? 1 : source < 33 ? 0 : 2];

export function validateQuestionBank(bank) {
  const fail = (message) => { throw new Error("Soru bankası: " + message); };
  const text = (value) => typeof value === "string" && value.trim().length > 0;
  if (!bank || bank.version !== 1 || !Array.isArray(bank.questions))
    fail("version: 1 ve questions dizisi gerekli.");
  if (bank.questions.length < 10) fail("En az 10 soru gerekli.");
  const ids = new Set(), exercises = new Set(), counts = new Map(), titles = new Map();
  for (const [i, q] of bank.questions.entries()) {
    const label = `${i + 1}. kayıt`;
    if (!q || typeof q !== "object" || !text(q.id) || !/^[\w-]{1,64}$/.test(q.id))
      fail(`${label}: geçerli bir id gerekli.`);
    if (ids.has(q.id)) fail(`${label}: tekrarlanan soru kimliği (${q.id}).`);
    ids.add(q.id);
    if (!text(q.prompt) || !text(q.note)) fail(`${label}: soru metni ve açıklama gerekli.`);
    if (!Array.isArray(q.options) || q.options.length !== 4 || !q.options.every(text))
      fail(`${label}: dört dolu seçenek gerekli.`);
    const options = q.options.map((s) => s.trim().normalize("NFC").toLocaleLowerCase("tr"));
    if (new Set(options).size !== 4) fail(`${label}: dört farklı seçenek gerekli.`);
    if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3)
      fail(`${label}: doğru cevap 0–3 arasında tek bir tam sayı olmalı.`);
    if (!Number.isInteger(q.source) || q.source < 0 || q.source > 40 ||
        !Number.isInteger(q.mode) || q.mode < 1 || q.mode > 6 ||
        !Number.isInteger(q.audio) || q.audio < 0 || q.audio > 409 ||
        Math.floor(q.audio / 10) !== q.source)
      fail(`${label}: içerik, beceri veya ses numarası geçersiz.`);
    if (!text(q.title) || q.category !== categoryFor(q.source))
      fail(`${label}: içerik başlığı veya kategori geçersiz.`);
    if (titles.has(q.source) && titles.get(q.source) !== q.title)
      fail(`${label}: aynı içeriğin başlıkları farklı.`);
    titles.set(q.source, q.title);
    const exercise = `${q.audio}:${q.mode}`;
    if (exercises.has(exercise)) fail(`${label}: aynı ses/beceri birden fazla tanımlanmış.`);
    exercises.add(exercise);
    const group = `${q.source}:${q.mode}`;
    counts.set(group, (counts.get(group) || 0) + 1);
  }
  // Arayüzdeki 41 içeriğin ve altı becerinin tamamı oynanabilir kalmalı.
  for (let source = 0; source < 41; source++)
    for (let mode = 1; mode <= 6; mode++)
      if ((counts.get(`${source}:${mode}`) || 0) < 10)
        fail(`İçerik ${source}, beceri ${mode}: en az 10 soru gerekli.`);
  return bank;
}

export function loadQuestionBank(file = process.env.QUESTIONS_FILE || new URL("./questions.json", import.meta.url)) {
  let contents;
  try { contents = readFileSync(file, "utf8"); }
  catch { throw new Error("Soru bankası okunamadı. Dosya yolunu ve okuma iznini kontrol edin."); }
  let bank;
  try { bank = JSON.parse(contents); }
  catch { throw new Error("Soru bankası geçerli JSON değil."); }
  validateQuestionBank(bank);
  for (const audio of new Set(bank.questions.map((q) => q.audio))) {
    try {
      if (!statSync(new URL(`./public/audio/${audio}.mp3`, import.meta.url)).isFile()) throw new Error();
    } catch { throw new Error(`Soru bankası: ${audio}.mp3 ses dosyası bulunamadı.`); }
  }
  return bank;
}

function shuffle(a) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function deck(source, skill, bank) {
  if (!Number.isInteger(source) || source < -1 || source > 40 ||
      !Number.isInteger(skill) || skill < 0 || skill > 6)
    throw new Error("Geçersiz soru seçimi.");
  const byExercise = new Map(bank.questions.map((q) => [`${q.audio}:${q.mode}`, q]));
  return shuffle(bank.questions.filter((q) => q.mode === 1 && (source === -1 || q.source === source)))
    .slice(0, 10)
    .map((base, i) => {
      const q = byExercise.get(`${base.audio}:${skill || 1 + (i % 6)}`);
      return { ...q, options: [...q.options] };
    });
}
