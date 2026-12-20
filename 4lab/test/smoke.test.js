/**
 * Дымовой тест middleware и валидации БЕЗ подключения к SQL Server:
 * модуль db подменяется заглушкой. Запуск: npm test
 */
process.env.RATE_LIMIT_MAX = '30';
const assert = require('assert');
const db = require('../src/config/db');

const ACC = {
  '44444444-4444-4444-8444-444444444401': { id: '44444444-4444-4444-8444-444444444401', role: 'USER', email_confirmed: 1, is_logged_in: 1, is_blocked: 0 },
  '11111111-1111-4111-8111-111111111101': { id: '11111111-1111-4111-8111-111111111101', role: 'ADMIN', email_confirmed: 1, is_logged_in: 1, is_blocked: 0 },
  '44444444-4444-4444-8444-444444444402': { id: '44444444-4444-4444-8444-444444444402', role: 'USER', email_confirmed: 1, is_logged_in: 1, is_blocked: 1 },
  '44444444-4444-4444-8444-444444444403': { id: '44444444-4444-4444-8444-444444444403', role: 'USER', email_confirmed: 1, is_logged_in: 0, is_blocked: 0 },
};
db.query = async (text, params = {}) => {
  if (/FROM photostudio\.accounts WHERE id = @id/.test(text) && /is_logged_in/.test(text)) return ACC[params.id] ? [ACC[params.id]] : [];
  return [];
};

const app = require('../server');
const rateLimit = require('../src/middleware/rateLimit');

(async () => {
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}/api/v1`;
  const call = async (method, url, headers = {}, body) => {
    const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, json: await r.json().catch(() => null), headers: r.headers };
  };
  const USER = { 'X-User-Id': '44444444-4444-4444-8444-444444444401' };
  const ADMIN = { 'X-User-Id': '11111111-1111-4111-8111-111111111101' };
  const t = (name, ok) => console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`) || assert(ok, name);

  let r = await call('GET', '/bookings');
  t('401: закрытый маршрут без X-User-Id', r.status === 401 && r.json.error.code === 'UNAUTHORIZED');
  r = await call('GET', '/bookings', { 'X-User-Id': 'not-a-uuid' });
  t('401: X-User-Id не UUID', r.status === 401);
  r = await call('GET', '/bookings', { 'X-User-Id': '99999999-9999-4999-8999-999999999999' });
  t('401: неизвестный пользователь', r.status === 401);
  r = await call('GET', '/bookings', { 'X-User-Id': '44444444-4444-4444-8444-444444444403' });
  t('401: сессия не открыта', r.status === 401);
  r = await call('GET', '/bookings', { 'X-User-Id': '44444444-4444-4444-8444-444444444402' });
  t('403: заблокированный пользователь', r.status === 403 && r.json.error.code === 'FORBIDDEN');
  r = await call('GET', '/operators', USER);
  t('403: USER → GET /operators (роль не подходит)', r.status === 403 && r.json.error.code === 'FORBIDDEN');
  r = await call('POST', '/halls', USER, {});
  t('403: USER → POST /halls', r.status === 403);
  r = await call('GET', '/statistics', USER);
  t('403: USER → GET /statistics', r.status === 403);
  r = await call('POST', '/auth/login', USER, { email: 'a@b.cc', password: 'x' });
  t('403: авторизованный → гостевой метод login', r.status === 403);
  r = await call('POST', '/auth/login', {}, { email: 'bad' });
  t('400: валидация login', r.status === 400 && r.json.error.code === 'VALIDATION_ERROR');
  r = await call('POST', '/auth/register', {}, { email: 'x@y.zz', password: 'short', full_name: 'Аб' });
  t('400: валидация register (слабый пароль)', r.status === 400);
  r = await call('GET', '/bookings/abc', ADMIN);
  t('400: id не UUID', r.status === 400);
  r = await call('POST', '/bookings', ADMIN, { hall_id: 'cccccccc-0000-4000-8000-000000000001', date: '2030-01-10', start_hour: 21, duration_hours: 3 });
  t('400: бронь выходит за 22:00', r.status === 400 && r.json.error.code === 'VALIDATION_ERROR');
  r = await call('POST', '/bookings', ADMIN, { hall_id: 'cccccccc-0000-4000-8000-000000000001', date: '2020-01-10', start_hour: 10, duration_hours: 2 });
  t('400: бронь в прошлом', r.status === 400);
  r = await call('POST', '/bookings', ADMIN, { hall_id: 'bad', date: '2030-01-10', start_hour: 10, duration_hours: 2 });
  t('400: hall_id не UUID', r.status === 400);
  r = await call('GET', '/halls/cccccccc-0000-4000-8000-000000000001/slots?date=31-12-2026');
  t('400: slots — неверный формат даты', r.status === 400);
  r = await call('GET', '/halls');
  t('200: гость видит список залов', r.status === 200 && Array.isArray(r.json));
  r = await call('GET', '/nothing');
  t('404: неизвестный маршрут', r.status === 404 && r.json.error.code === 'NOT_FOUND');

  // --- 429 ---
  rateLimit._reset();
  const codes = [];
  for (let i = 0; i < 32; i++) codes.push((await call('GET', '/halls', { 'X-User-Id': '11111111-1111-4111-8111-111111111101' })).status);
  t('429: первые 30 запросов проходят', codes.slice(0, 30).every((c) => c !== 429));
  t('429: 31-й и 32-й запросы отклонены', codes[30] === 429 && codes[31] === 429);
  r = await call('GET', '/halls', ADMIN);
  t('429: заголовок Retry-After и тело ошибки', r.status === 429 && Number(r.headers.get('retry-after')) > 0 && r.json.error.code === 'TOO_MANY_REQUESTS');
  r = await call('GET', '/halls', USER);
  t('429: лимит считается отдельно для каждого клиента', r.status !== 429);

  server.close();
  console.log('\nВсе проверки пройдены');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
