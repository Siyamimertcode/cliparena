import assert from "node:assert/strict";
import fs from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { categoryFor, deck, loadQuestionBank, validateQuestionBank } from "./quiz.mjs";

export async function testQuestionBank(bank) {
  const rows = fs.readFileSync("questions.txt", "utf8").trim().split(/\r?\n/).map((s) => s.split("|"));
  assert.equal(bank.questions.length, 2460);
  assert.equal(new Set(bank.questions.map((q) => q.audio)).size, 410);
  for (const q of bank.questions) {
    const [en, tr, word, meaning] = rows[q.audio];
    const grammar = q.note.split(" · ").at(-1);
    const expected = ["", en, word, tr, meaning, grammar, en][q.mode];
    assert.equal(q.options[q.answer], expected);
    assert.equal(q.options.filter((s) => s === expected).length, 1);
    assert.equal(q.category, categoryFor(q.source));
    assert.ok(q.note.startsWith(`${en} — ${tr} · ${word} = ${meaning} · `));
    if (q.mode === 2) assert.equal(q.prompt, en.replace(word, "_____"));
  }
  console.log("Soru 1 OK: 2460 kayıt, 410 alıştırma ve doğru cevap eşleşmeleri");

  for (let source = -1; source < 41; source++)
    for (let skill = 0; skill <= 6; skill++) {
      const selected = deck(source, skill, bank);
      assert.equal(selected.length, 10);
      assert.equal(new Set(selected.map((q) => q.audio)).size, 10);
      for (const [i, q] of selected.entries()) {
        assert.equal(q.mode, skill || 1 + (i % 6));
        assert.deepEqual(q, bank.questions.find((x) => x.id === q.id));
        if (source >= 0) assert.equal(q.source, source);
      }
    }
  const selected = deck(0, 1, bank);
  const stored = bank.questions.find((q) => q.id === selected[0].id);
  selected[0].options[0] = "Test değişikliği";
  assert.notEqual(stored.options[0], "Test değişikliği");
  console.log("Soru 2 OK: bütün içerik/beceri seçimleri ve değişmeyen dosya verisi");

  const bad = (edit, pattern) => {
    const copy = structuredClone(bank);
    edit(copy);
    assert.throws(() => validateQuestionBank(copy), pattern);
  };
  for (const value of [null, [], {}, { version: 2, questions: [] }])
    assert.throws(() => validateQuestionBank(value), /Soru bankası/);
  bad((b) => b.questions.splice(9), /En az 10/);
  console.log("Soru 3 OK: geçersiz yapı, sürüm ve yetersiz soru");
  bad((b) => b.questions[0].options.pop(), /dört dolu seçenek/);
  bad((b) => b.questions[0].options[0] = "  ", /dört dolu seçenek/);
  console.log("Soru 4 OK: eksik veya boş seçenek");
  bad((b) => b.questions[0].options[1] = "  " + b.questions[0].options[0].toLocaleUpperCase("tr") + "  ", /dört farklı seçenek/);
  console.log("Soru 5 OK: tekrarlanan seçenek");
  bad((b) => b.questions[1].id = b.questions[0].id, /tekrarlanan soru kimliği/);
  bad((b) => b.questions[0].id = "", /geçerli bir id/);
  console.log("Soru 6 OK: tekrarlanan veya boş kimlik");
  for (const answer of [-1, 4, 1.5, null, "0", [0, 1]])
    bad((b) => b.questions[0].answer = answer, /doğru cevap/);
  console.log("Soru 7 OK: geçersiz veya birden fazla doğru cevap");
  for (const field of ["prompt", "note", "title"])
    bad((b) => b.questions[0][field] = "", /gerekli|geçersiz/);
  console.log("Soru 8 OK: eksik soru, açıklama veya başlık");
  bad((b) => b.questions[0].source = 1, /ses numarası/);
  bad((b) => b.questions[0].audio = 410, /ses numarası/);
  bad((b) => b.questions[0].mode = 7, /beceri/);
  bad((b) => b.questions[0].category = "Diğer", /kategori/);
  bad((b) => b.questions[6].audio = 0, /aynı ses\/beceri|gerekli/);
  bad((b) => b.questions.pop(), /en az 10 soru/);
  console.log("Soru 9 OK: hatalı eşleştirme ve eksilen içerik/beceri kapsamı");

  const temp = fs.mkdtempSync(join(tmpdir(), "cliparena-questions-"));
  const invalid = join(temp, "invalid.json");
  try {
    assert.throws(() => loadQuestionBank(join(temp, "missing.json")), /okunamadı/);
    fs.writeFileSync(invalid, "{bozuk JSON");
    assert.throws(() => loadQuestionBank(invalid), /geçerli JSON değil/);
    console.log("Soru 10 OK: bulunamayan dosya ve bozuk JSON");

    const broken = structuredClone(bank);
    broken.questions[0].options.pop();
    for (const contents of ["{bozuk JSON", JSON.stringify(broken)]) {
      fs.writeFileSync(invalid, contents);
      const result = spawnSync(process.execPath, ["server.mjs"], {
        env: { ...process.env, QUESTIONS_FILE: invalid, SCORES: "off" },
        encoding: "utf8", timeout: 5000,
      });
      assert.equal(result.error, undefined);
      assert.equal(result.status, 1);
      assert.match(result.stderr, /Soru bankası/);
      assert.doesNotMatch(result.stderr, /at .*\.mjs/);
      assert.equal(result.stdout.trim(), "");
    }
    console.log("Soru 11 OK: hatalı bankayla sunucu port açmadan kontrollü duruyor");
  } finally {
    if (fs.existsSync(invalid)) fs.unlinkSync(invalid);
    fs.rmdirSync(temp);
  }
}
