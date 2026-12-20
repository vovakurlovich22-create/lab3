/**
 * Middleware 429 TOO MANY REQUESTS.
 * Ручная реализация ограничения частоты: скользящее окно (по умолчанию 30 запросов / 60 с)
 * на клиента. Ключ клиента — заголовок X-User-Id, а при его отсутствии — IP-адрес.
 */
const MAX = Number(process.env.RATE_LIMIT_MAX || 30);
const WINDOW_MS = Number(process.env.RATE_LIMIT_WINDOW_MS || 60000);

const hits = new Map(); // key -> массив меток времени (мс)

function rateLimit(req, res, next) {
  const key = req.get('X-User-Id') || req.ip || 'unknown';
  const now = Date.now();
  const recent = (hits.get(key) || []).filter((t) => now - t < WINDOW_MS);

  if (recent.length >= MAX) {
    const retryAfter = Math.max(1, Math.ceil((recent[0] + WINDOW_MS - now) / 1000));
    hits.set(key, recent);
    res.set('Retry-After', String(retryAfter));
    res.set('X-RateLimit-Limit', String(MAX));
    res.set('X-RateLimit-Remaining', '0');
    return res.status(429).json({
      error: {
        code: 'TOO_MANY_REQUESTS',
        message: `Превышен лимит ${MAX} запросов за ${WINDOW_MS / 1000} с. Повторите через ${retryAfter} с.`,
      },
    });
  }

  recent.push(now);
  hits.set(key, recent);
  res.set('X-RateLimit-Limit', String(MAX));
  res.set('X-RateLimit-Remaining', String(MAX - recent.length));
  next();
}

// периодическая очистка устаревших записей
setInterval(() => {
  const now = Date.now();
  for (const [k, arr] of hits) {
    const fresh = arr.filter((t) => now - t < WINDOW_MS);
    if (fresh.length) hits.set(k, fresh);
    else hits.delete(k);
  }
}, WINDOW_MS).unref();

rateLimit._reset = () => hits.clear();
module.exports = rateLimit;
