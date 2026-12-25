// IP başlıklarına güvenmeden, bütün oyunculara uygulanan kaynak sınırları.
export function loadLimits(env = process.env) {
  const defaults = {
    MAX_CONNECTIONS: 100,
    MAX_WEB_CONNECTIONS: 200,
    MAX_ROOMS: 20,
    MESSAGES_PER_SECOND: 10,
    MESSAGE_BURST: 20,
    ROOMS_PER_MINUTE: 60,
    ROOMS_PER_CONNECTION_MINUTE: 5,
    WS_UPGRADES_PER_MINUTE: 120,
    QR_PER_MINUTE: 120,
    JOIN_TIMEOUT_MS: 15000,
    WS_HEARTBEAT_MS: 30000,
  };
  for (const key of Object.keys(defaults)) {
    const value = env[key] ?? defaults[key];
    if (!/^\d+$/.test(String(value)) || !Number.isSafeInteger(+value) || +value < 1 || +value > 1000000)
      throw new Error(`${key}: 1–1000000 arasında bir tam sayı yazın.`);
    defaults[key] = +value;
  }
  return defaults;
}

// Başlangıçta capacity işlem hakkı vardır; haklar zamanla tekrar dolar.
// Tek bir kısa aralığın sınırında iki kat işlem yapılmasına izin vermez.
export function rateLimit(capacity, periodMs, now = Date.now) {
  let available = capacity, last = now();
  return () => {
    const time = now();
    available = Math.min(capacity, available + Math.max(0, time - last) * capacity / periodMs);
    last = time;
    if (available < 1) return false;
    available--;
    return true;
  };
}
