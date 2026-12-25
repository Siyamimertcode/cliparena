import fs from "node:fs";
import { resolve } from "node:path";
import { randomBytes } from "node:crypto";

function validateScores(rows) {
  if (!Array.isArray(rows) || rows.some((r) =>
    !r || typeof r.name !== "string" || !r.name.trim() ||
    !["solo", "quick", "private", "class"].includes(r.kind) ||
    !Number.isInteger(r.score) || r.score < 0 || r.score > 100 ||
    !Number.isFinite(r.date) || r.date < 0 ||
    (r.avatar !== undefined && (!Number.isInteger(r.avatar) || r.avatar < 0 || r.avatar > 9))))
    throw new Error("Puan dosyasının kayıt yapısı geçersiz. Mevcut dosya değiştirilmedi.");
  return rows;
}

export function readScores(file, report = console.warn) {
  let contents;
  try { contents = fs.readFileSync(file, "utf8"); }
  catch (e) {
    if (e.code === "ENOENT") {
      report("Puan dosyası bulunamadı; ilk tamamlanan oyunda yeni dosya oluşturulacak.");
      return [];
    }
    throw new Error(`Puan dosyası okunamadı (${e.code}). Mevcut dosya değiştirilmedi.`);
  }
  let rows;
  try { rows = JSON.parse(contents); }
  catch { throw new Error("Puan dosyası bozuk JSON içeriyor. Mevcut dosya değiştirilmedi; dosyayı düzeltip yeniden başlatın."); }
  return validateScores(rows);
}

export function writeScores(file, rows) {
  validateScores(rows);
  const target = resolve(file);
  // Aynı klasörde yazıp tek rename işlemiyle değiştir: eski dosya yarım yazılmaz.
  const temp = `${target}.tmp-${process.pid}-${randomBytes(4).toString("hex")}`;
  let fd;
  try {
    fd = fs.openSync(temp, "wx");
    fs.writeFileSync(fd, JSON.stringify(rows), "utf8");
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    fs.renameSync(temp, target);
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
    try { fs.unlinkSync(temp); }
    catch (e) { if (e.code !== "ENOENT") console.warn(`Geçici puan dosyası temizlenemedi (${e.code}).`); }
  }
}
