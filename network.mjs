import { isIP } from "node:net";

export function validateHost(value, label = "IP") {
  if (value === "localhost") return "127.0.0.1";
  if (typeof value !== "string" || !isIP(value))
    throw new Error(`${label}: geçerli bir IPv4/IPv6 adresi veya localhost yazın.`);
  return value;
}

export function validatePort(value, label = "Port") {
  if (!/^\d+$/.test(String(value)) || !Number.isInteger(+value) || +value < 1 || +value > 65535)
    throw new Error(`${label}: 1–65535 arasında bir tam sayı yazın.`);
  return +value;
}

export const urlHost = (host) => isIP(host) === 6 ? `[${host}]` : host;

export function networkError(e, label, host, port) {
  const address = `${urlHost(host)}:${port}`;
  if (e.code === "EADDRINUSE") return `${label}: ${address} kullanımda. Önce eski sunucuyu durdurun veya farklı port seçin.`;
  if (e.code === "EADDRNOTAVAIL") return `${label}: ${host} bu bilgisayara ait bir IP adresi değil.`;
  if (e.code === "ECONNREFUSED") return `${label}: ${address} bağlantıyı reddetti. Sunucunun açık olduğunu ve IP/portu kontrol edin.`;
  if (e.code === "EACCES" || e.code === "EPERM") return `${label}: ${address} için erişim izni yok. IP/port ayarlarını kontrol edin.`;
  return `${label}: ${address} bağlantı hatası (${e.code || "bilinmeyen hata"}).`;
}
