const crypto = require('crypto');
const db = require('../config/db');
const {
  ApiError, requireBody, requireString, requireUuid, numberField, pagination,
} = require('../utils/errors');

const STATUSES = ['AVAILABLE', 'MAINTENANCE', 'CLOSED'];
const OPEN_HOUR = 9;   // студия работает с 09:00
const CLOSE_HOUR = 22; // до 22:00
const isStaff = (u) => u.role === 'OPERATOR' || u.role === 'ADMIN';

const SELECT_HALL = `
  SELECT h.id, h.name, h.description, h.area_m2, h.capacity, h.price_per_hour, s.code AS status
    FROM photostudio.halls h JOIN photostudio.hall_statuses s ON s.id = h.status_id`;

async function findHall(id) {
  const r = await db.query(`${SELECT_HALL} WHERE h.id = @id`, { id });
  return r[0];
}

/** «Сейчас» в часовом поясе студии без привязки к поясу (naive UTC-компоненты). */
function studioNowMs() {
  return Date.now() + Number(process.env.STUDIO_TZ_OFFSET_HOURS || 3) * 3600000;
}
function parseDate(v, name) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || '');
  if (!m) throw new ApiError(400, 'VALIDATION_ERROR', `${name}: дата в формате YYYY-MM-DD`);
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d)
    throw new ApiError(400, 'VALIDATION_ERROR', `${name}: некорректная дата`);
  return { y, mo, d, dt };
}

// GET /halls
async function listHalls(req, res) {
  const { limit, offset } = pagination(req.query);
  const where = [];
  const params = { limit, offset };
  if (!isStaff(req.user)) where.push("s.code = 'AVAILABLE'");
  else if (req.query.status !== undefined) {
    if (!STATUSES.includes(req.query.status)) throw new ApiError(400, 'VALIDATION_ERROR', `status: ${STATUSES.join(' | ')}`);
    where.push('s.code = @status');
    params.status = req.query.status;
  }
  if (req.query.min_capacity !== undefined) {
    const c = Number(req.query.min_capacity);
    if (!Number.isInteger(c) || c < 1) throw new ApiError(400, 'VALIDATION_ERROR', 'min_capacity: целое число ≥ 1');
    where.push('h.capacity >= @cap'); params.cap = c;
  }
  if (req.query.max_price !== undefined) {
    const p = Number(req.query.max_price);
    if (!Number.isFinite(p) || p <= 0) throw new ApiError(400, 'VALIDATION_ERROR', 'max_price: число > 0');
    where.push('h.price_per_hour <= @price'); params.price = p;
  }
  res.json(await db.query(
    `${SELECT_HALL} ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY h.name OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY`, params));
}

// GET /halls/:id
async function getHall(req, res) {
  const h = await findHall(requireUuid(req.params.id, 'id'));
  if (!h || (h.status !== 'AVAILABLE' && !isStaff(req.user))) throw new ApiError(404, 'NOT_FOUND', 'Зал не найден');
  res.json(h);
}

// GET /halls/:id/slots?date=YYYY-MM-DD
async function getSlots(req, res) {
  const id = requireUuid(req.params.id, 'id');
  const { dt } = parseDate(req.query.date, 'date');
  const hall = await findHall(id);
  if (!hall || (hall.status !== 'AVAILABLE' && !isStaff(req.user))) throw new ApiError(404, 'NOT_FOUND', 'Зал не найден');
  const next = new Date(dt.getTime() + 86400000);
  const busy = await db.query(
    `SELECT b.start_at, b.end_at FROM photostudio.bookings b
       JOIN photostudio.booking_statuses s ON s.id = b.status_id
      WHERE b.hall_id = @id AND s.code IN ('NEW','CONFIRMED') AND b.start_at < @next AND b.end_at > @day`,
    { id, day: dt, next });
  const slots = [];
  for (let hour = OPEN_HOUR; hour < CLOSE_HOUR; hour++) {
    const s = dt.getTime() + hour * 3600000;
    const e = s + 3600000;
    const taken = busy.some((b) => new Date(b.start_at).getTime() < e && new Date(b.end_at).getTime() > s);
    slots.push({ start_hour: hour, end_hour: hour + 1, available: hall.status === 'AVAILABLE' && !taken && s > studioNowMs() });
  }
  res.json({ hall_id: id, date: req.query.date, slots });
}

// POST /halls (ADMIN)
async function createHall(req, res) {
  const b = requireBody(req);
  const name = requireString(b, 'name', { max: 100 });
  const description = requireString(b, 'description', { optional: true, max: 500 });
  const area_m2 = numberField(b, 'area_m2', { min: 5, max: 1000, integer: true });
  const capacity = numberField(b, 'capacity', { min: 1, max: 100, integer: true });
  const price = numberField(b, 'price_per_hour', { min: 0.01, max: 9999.99 });
  const status = b.status === undefined ? 'AVAILABLE' : b.status;
  if (!STATUSES.includes(status)) throw new ApiError(400, 'VALIDATION_ERROR', `status: ${STATUSES.join(' | ')}`);
  const id = crypto.randomUUID();
  await db.query(
    `INSERT INTO photostudio.halls (id, status_id, name, description, area_m2, capacity, price_per_hour)
     SELECT @id, s.id, @name, @description, @area, @cap, @price FROM photostudio.hall_statuses s WHERE s.code = @status`,
    { id, name, description: description ?? null, area: area_m2, cap: capacity, price: Math.round(price * 100) / 100, status });
  res.status(201).json(await findHall(id));
}

// PATCH /halls/:id  (OPERATOR — только status; ADMIN — все поля)
async function updateHall(req, res) {
  const id = requireUuid(req.params.id, 'id');
  const b = requireBody(req);
  const keys = Object.keys(b);
  if (!keys.length) throw new ApiError(400, 'VALIDATION_ERROR', 'Нет полей для изменения');
  const operator = req.user.role === 'OPERATOR';
  const allowed = operator ? ['status'] : ['name', 'description', 'area_m2', 'capacity', 'price_per_hour', 'status'];
  const bad = keys.filter((k) => !allowed.includes(k));
  if (bad.length) {
    if (operator) throw new ApiError(403, 'FORBIDDEN', 'Оператор может изменять только статус зала (status)');
    throw new ApiError(400, 'VALIDATION_ERROR', `Недопустимые поля: ${bad.join(', ')}`);
  }
  if (!(await findHall(id))) throw new ApiError(404, 'NOT_FOUND', 'Зал не найден');
  const sets = [];
  const params = { id };
  if (b.name !== undefined) { sets.push('name = @name'); params.name = requireString(b, 'name', { max: 100 }); }
  if (b.description !== undefined) {
    sets.push('description = @description');
    params.description = b.description === null ? null : requireString(b, 'description', { max: 500 });
  }
  if (b.area_m2 !== undefined) { sets.push('area_m2 = @area'); params.area = numberField(b, 'area_m2', { min: 5, max: 1000, integer: true }); }
  if (b.capacity !== undefined) { sets.push('capacity = @cap'); params.cap = numberField(b, 'capacity', { min: 1, max: 100, integer: true }); }
  if (b.price_per_hour !== undefined)
    { sets.push('price_per_hour = @price'); params.price = Math.round(numberField(b, 'price_per_hour', { min: 0.01, max: 9999.99 }) * 100) / 100; }
  if (b.status !== undefined) {
    if (!STATUSES.includes(b.status)) throw new ApiError(400, 'VALIDATION_ERROR', `status: ${STATUSES.join(' | ')}`);
    sets.push('status_id = (SELECT id FROM photostudio.hall_statuses WHERE code = @status)');
    params.status = b.status;
  }
  await db.query(`UPDATE photostudio.halls SET ${sets.join(', ')} WHERE id = @id`, params);
  res.json(await findHall(id));
}

// DELETE /halls/:id (ADMIN)
async function deleteHall(req, res) {
  const id = requireUuid(req.params.id, 'id');
  if (!(await findHall(id))) throw new ApiError(404, 'NOT_FOUND', 'Зал не найден');
  const used = await db.query('SELECT TOP 1 1 AS x FROM photostudio.bookings WHERE hall_id = @id', { id });
  if (used.length) throw new ApiError(409, 'CONFLICT', 'У зала есть бронирования; вместо удаления переведите его в статус CLOSED');
  await db.query('DELETE FROM photostudio.halls WHERE id = @id', { id });
  res.status(204).end();
}

module.exports = { listHalls, getHall, getSlots, createHall, updateHall, deleteHall, parseDate, studioNowMs, OPEN_HOUR, CLOSE_HOUR };
