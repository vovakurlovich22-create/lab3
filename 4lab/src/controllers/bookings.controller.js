const crypto = require('crypto');
const db = require('../config/db');
const {
  ApiError, requireBody, requireString, requireUuid, pagination, numberField,
} = require('../utils/errors');
const { parseDate, studioNowMs, OPEN_HOUR, CLOSE_HOUR } = require('./halls.controller');

const STATUSES = ['NEW', 'CONFIRMED', 'COMPLETED', 'CANCELLED'];
const TRANSITIONS = { NEW: ['CONFIRMED', 'CANCELLED'], CONFIRMED: ['COMPLETED', 'CANCELLED'], COMPLETED: [], CANCELLED: [] };
const isStaff = (u) => u.role === 'OPERATOR' || u.role === 'ADMIN';
const MAX_HOURS = 8;

const SELECT_BOOKING = `
  SELECT b.id, b.account_id, a.full_name AS customer_name, a.phone AS customer_phone,
         b.hall_id, h.name AS hall_name, s.code AS status,
         b.start_at, b.end_at, DATEDIFF(HOUR, b.start_at, b.end_at) AS duration_hours,
         b.price_per_hour, b.comment, b.created_at, b.updated_at,
         b.price_per_hour * DATEDIFF(HOUR, b.start_at, b.end_at)
           + (SELECT COALESCE(SUM(bs.quantity * bs.unit_price), 0)
                FROM photostudio.booking_services bs WHERE bs.booking_id = b.id) AS total_price
    FROM photostudio.bookings b
    JOIN photostudio.accounts a ON a.id = b.account_id
    JOIN photostudio.halls h ON h.id = b.hall_id
    JOIN photostudio.booking_statuses s ON s.id = b.status_id`;

const lower = (r) => ({ ...r, account_id: String(r.account_id).toLowerCase(), hall_id: String(r.hall_id).toLowerCase() });

async function loadBooking(id, withServices = true) {
  const rows = await db.query(`${SELECT_BOOKING} WHERE b.id = @id`, { id });
  if (!rows[0]) return null;
  const booking = lower(rows[0]);
  if (withServices) {
    booking.services = await db.query(
      `SELECT bs.service_id, sv.name AS service_name, bs.quantity, bs.unit_price,
              bs.quantity * bs.unit_price AS line_total
         FROM photostudio.booking_services bs JOIN photostudio.additional_services sv ON sv.id = bs.service_id
        WHERE bs.booking_id = @id ORDER BY sv.name`, { id });
    booking.services = booking.services.map((x) => ({ ...x, service_id: String(x.service_id).toLowerCase() }));
  }
  return booking;
}

function assertAccess(booking, user) {
  if (!booking) throw new ApiError(404, 'NOT_FOUND', 'Бронирование не найдено');
  if (!isStaff(user) && booking.account_id !== user.id)
    throw new ApiError(403, 'FORBIDDEN', 'Нельзя просматривать и изменять чужие бронирования');
}

// GET /bookings
async function listBookings(req, res) {
  const { limit, offset } = pagination(req.query);
  const where = [];
  const params = { limit, offset };
  if (!isStaff(req.user)) { where.push('b.account_id = @acc'); params.acc = req.user.id; }
  else if (req.query.account_id !== undefined) { where.push('b.account_id = @acc'); params.acc = requireUuid(req.query.account_id, 'account_id'); }
  if (req.query.status !== undefined) {
    if (!STATUSES.includes(req.query.status)) throw new ApiError(400, 'VALIDATION_ERROR', `status: ${STATUSES.join(' | ')}`);
    where.push('s.code = @status'); params.status = req.query.status;
  }
  if (req.query.hall_id !== undefined) { where.push('b.hall_id = @hall'); params.hall = requireUuid(req.query.hall_id, 'hall_id'); }
  if (req.query.date !== undefined) {
    const { dt } = parseDate(req.query.date, 'date');
    where.push('b.start_at >= @day AND b.start_at < @next');
    params.day = dt; params.next = new Date(dt.getTime() + 86400000);
  }
  const rows = await db.query(
    `${SELECT_BOOKING} ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY b.start_at DESC OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY`, params);
  res.json(rows.map(lower));
}

// GET /bookings/:id
async function getBooking(req, res) {
  const booking = await loadBooking(requireUuid(req.params.id, 'id'));
  assertAccess(booking, req.user);
  res.json(booking);
}

// POST /bookings
async function createBooking(req, res) {
  const b = requireBody(req);
  const hall_id = requireUuid(b.hall_id, 'hall_id');
  const { y, mo, d } = parseDate(b.date, 'date');
  const start_hour = numberField(b, 'start_hour', { min: OPEN_HOUR, max: CLOSE_HOUR - 1, integer: true });
  const duration = numberField(b, 'duration_hours', { min: 1, max: MAX_HOURS, integer: true });
  if (start_hour + duration > CLOSE_HOUR)
    throw new ApiError(400, 'VALIDATION_ERROR', `Бронирование должно заканчиваться не позже ${CLOSE_HOUR}:00`);
  const comment = requireString(b, 'comment', { optional: true, max: 500 });

  const startMs = Date.UTC(y, mo - 1, d, start_hour);
  if (startMs <= studioNowMs()) throw new ApiError(400, 'VALIDATION_ERROR', 'Нельзя забронировать время в прошлом');
  const start_at = new Date(startMs);
  const end_at = new Date(startMs + duration * 3600000);

  const services = new Map();
  if (b.services !== undefined) {
    if (!Array.isArray(b.services) || b.services.length > 20) throw new ApiError(400, 'VALIDATION_ERROR', 'services: массив до 20 позиций');
    for (const it of b.services) {
      if (!it || typeof it !== 'object') throw new ApiError(400, 'VALIDATION_ERROR', 'Некорректная позиция услуги');
      const sid = requireUuid(it.service_id, 'services[].service_id');
      const q = numberField(it, 'quantity', { min: 1, max: 20, integer: true });
      services.set(sid, (services.get(sid) || 0) + q);
    }
    for (const q of services.values()) if (q > 20) throw new ApiError(400, 'VALIDATION_ERROR', 'Количество одной услуги не более 20');
  }

  let account_id = req.user.id;
  if (b.account_id !== undefined) {
    if (!isStaff(req.user)) throw new ApiError(403, 'FORBIDDEN', 'Поле account_id доступно только персоналу');
    account_id = requireUuid(b.account_id, 'account_id');
  }

  const id = crypto.randomUUID();
  await db.withTransaction(async (run) => {
    if (account_id !== req.user.id) {
      const a = await run('SELECT 1 AS x FROM photostudio.accounts WHERE id = @id', { id: account_id });
      if (!a.length) throw new ApiError(404, 'NOT_FOUND', 'Клиент не найден');
    }
    // блокировка зала на время проверки, чтобы исключить двойное бронирование
    const hall = await run(
      `SELECT h.id, h.price_per_hour, s.code AS status
         FROM photostudio.halls h WITH (UPDLOCK, HOLDLOCK)
         JOIN photostudio.hall_statuses s ON s.id = h.status_id WHERE h.id = @id`, { id: hall_id });
    if (!hall[0]) throw new ApiError(404, 'NOT_FOUND', 'Зал не найден');
    if (hall[0].status !== 'AVAILABLE') throw new ApiError(409, 'CONFLICT', 'Зал недоступен для бронирования');

    const clash = await run(
      `SELECT TOP 1 1 AS x FROM photostudio.bookings bk
         JOIN photostudio.booking_statuses s ON s.id = bk.status_id
        WHERE bk.hall_id = @hall AND s.code IN ('NEW','CONFIRMED') AND bk.start_at < @end AND bk.end_at > @start`,
      { hall: hall_id, start: start_at, end: end_at });
    if (clash.length) throw new ApiError(409, 'CONFLICT', 'Выбранное время уже занято');

    const items = [];
    for (const [service_id, quantity] of services) {
      const sv = await run('SELECT name, price, is_available FROM photostudio.additional_services WHERE id = @id', { id: service_id });
      if (!sv[0]) throw new ApiError(404, 'NOT_FOUND', `Услуга ${service_id} не найдена`);
      if (!sv[0].is_available) throw new ApiError(409, 'CONFLICT', `Услуга «${sv[0].name}» временно недоступна`);
      items.push({ service_id, quantity, unit_price: sv[0].price });
    }
    await run(
      `INSERT INTO photostudio.bookings (id, account_id, hall_id, status_id, start_at, end_at, price_per_hour, comment)
       SELECT @id, @acc, @hall, s.id, @start, @end, @price, @comment
         FROM photostudio.booking_statuses s WHERE s.code = 'NEW'`,
      { id, acc: account_id, hall: hall_id, start: start_at, end: end_at, price: hall[0].price_per_hour, comment: comment ?? null });
    for (const it of items)
      await run('INSERT INTO photostudio.booking_services (booking_id, service_id, quantity, unit_price) VALUES (@b, @s, @q, @p)',
        { b: id, s: it.service_id, q: it.quantity, p: it.unit_price });
  });
  res.status(201).json(await loadBooking(id));
}

// PATCH /bookings/:id
async function updateBooking(req, res) {
  const id = requireUuid(req.params.id, 'id');
  const b = requireBody(req);
  const keys = Object.keys(b);
  if (!keys.length) throw new ApiError(400, 'VALIDATION_ERROR', 'Нет полей для изменения');
  const bad = keys.filter((k) => !['status', 'comment'].includes(k));
  if (bad.length) throw new ApiError(400, 'VALIDATION_ERROR', `Недопустимые поля: ${bad.join(', ')}`);

  const booking = await loadBooking(id, false);
  assertAccess(booking, req.user);
  const staff = isStaff(req.user);
  const sets = [];
  const params = { id };

  if (b.status !== undefined) {
    if (!STATUSES.includes(b.status)) throw new ApiError(400, 'VALIDATION_ERROR', `status: ${STATUSES.join(' | ')}`);
    if (!staff) {
      if (b.status !== 'CANCELLED') throw new ApiError(403, 'FORBIDDEN', 'Клиент может только отменить бронирование (status = CANCELLED)');
      if (new Date(booking.start_at).getTime() <= studioNowMs())
        throw new ApiError(409, 'CONFLICT', 'Нельзя отменить бронирование, время которого уже наступило');
    }
    if (!TRANSITIONS[booking.status].includes(b.status))
      throw new ApiError(409, 'CONFLICT', `Переход ${booking.status} → ${b.status} недопустим`);
    if (b.status === 'COMPLETED' && new Date(booking.start_at).getTime() > studioNowMs())
      throw new ApiError(409, 'CONFLICT', 'Нельзя завершить бронирование, время которого ещё не наступило');
    sets.push('status_id = (SELECT id FROM photostudio.booking_statuses WHERE code = @status)');
    params.status = b.status;
  }
  if (b.comment !== undefined) {
    if (!['NEW', 'CONFIRMED'].includes(booking.status))
      throw new ApiError(409, 'CONFLICT', 'Комментарий можно менять только у бронирований NEW и CONFIRMED');
    sets.push('comment = @comment');
    params.comment = b.comment === null ? null : requireString(b, 'comment', { max: 500 });
  }
  sets.push('updated_at = SYSUTCDATETIME()');
  await db.query(`UPDATE photostudio.bookings SET ${sets.join(', ')} WHERE id = @id`, params);
  res.json(await loadBooking(id));
}

// DELETE /bookings/:id (ADMIN)
async function deleteBooking(req, res) {
  const id = requireUuid(req.params.id, 'id');
  if (!(await loadBooking(id, false))) throw new ApiError(404, 'NOT_FOUND', 'Бронирование не найдено');
  await db.query('DELETE FROM photostudio.bookings WHERE id = @id', { id }); // услуги удаляются каскадно
  res.status(204).end();
}

module.exports = { listBookings, getBooking, createBooking, updateBooking, deleteBooking };
