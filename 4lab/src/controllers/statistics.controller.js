const db = require('../config/db');
const { ApiError } = require('../utils/errors');

function parseDate(v, name, endOfDay) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v || '')) throw new ApiError(400, 'VALIDATION_ERROR', `${name}: дата в формате YYYY-MM-DD`);
  const d = new Date(`${v}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) throw new ApiError(400, 'VALIDATION_ERROR', `${name}: некорректная дата`);
  if (endOfDay) d.setUTCDate(d.getUTCDate() + 1);
  return d;
}

// GET /statistics?from=YYYY-MM-DD&to=YYYY-MM-DD
async function getStatistics(req, res) {
  const now = new Date();
  const toStr = req.query.to || now.toISOString().slice(0, 10);
  const fromStr = req.query.from || new Date(now.getTime() - 29 * 86400000).toISOString().slice(0, 10);
  const from = parseDate(fromStr, 'from', false);
  const to = parseDate(toStr, 'to', true);
  if (from >= to) throw new ApiError(400, 'VALIDATION_ERROR', 'from должна быть не позже to');
  const p = { from, to };

  const byStatus = await db.query(
    `SELECT s.code AS status, COUNT(b.id) AS bookings
       FROM photostudio.booking_statuses s
       LEFT JOIN photostudio.bookings b ON b.status_id = s.id AND b.start_at >= @from AND b.start_at < @to
      GROUP BY s.code, s.id ORDER BY s.id`, p);

  const revenue = await db.query(
    `SELECT COUNT(*) AS completed_bookings, COALESCE(SUM(t.total), 0) AS revenue
       FROM (SELECT b.price_per_hour * DATEDIFF(HOUR, b.start_at, b.end_at)
                    + (SELECT COALESCE(SUM(bs.quantity * bs.unit_price), 0)
                         FROM photostudio.booking_services bs WHERE bs.booking_id = b.id) AS total
               FROM photostudio.bookings b
               JOIN photostudio.booking_statuses s ON s.id = b.status_id AND s.code = 'COMPLETED'
              WHERE b.start_at >= @from AND b.start_at < @to) t`, p);

  const halls = await db.query(
    `SELECT h.id AS hall_id, h.name,
            COUNT(b.id) AS bookings,
            COALESCE(SUM(DATEDIFF(HOUR, b.start_at, b.end_at)), 0) AS booked_hours
       FROM photostudio.halls h
       LEFT JOIN photostudio.bookings b ON b.hall_id = h.id AND b.start_at >= @from AND b.start_at < @to
            AND b.status_id IN (SELECT id FROM photostudio.booking_statuses WHERE code <> 'CANCELLED')
      GROUP BY h.id, h.name ORDER BY booked_hours DESC, h.name`, p);

  const services = await db.query(
    `SELECT TOP 5 sv.id AS service_id, sv.name, SUM(bs.quantity) AS quantity, SUM(bs.quantity * bs.unit_price) AS revenue
       FROM photostudio.booking_services bs
       JOIN photostudio.bookings b ON b.id = bs.booking_id
       JOIN photostudio.booking_statuses s ON s.id = b.status_id AND s.code <> 'CANCELLED'
       JOIN photostudio.additional_services sv ON sv.id = bs.service_id
      WHERE b.start_at >= @from AND b.start_at < @to
      GROUP BY sv.id, sv.name ORDER BY SUM(bs.quantity) DESC, sv.name`, p);

  const completed = revenue[0].completed_bookings;
  const total = Number(revenue[0].revenue);
  const low = (r) => ({ ...r, hall_id: r.hall_id && String(r.hall_id).toLowerCase(), service_id: r.service_id && String(r.service_id).toLowerCase() });
  res.json({
    from: fromStr, to: toStr,
    bookings_by_status: byStatus,
    completed_bookings: completed,
    revenue: total,
    average_check: completed ? Math.round((total / completed) * 100) / 100 : 0,
    halls_load: halls.map((h) => { const x = low(h); delete x.service_id; return x; }),
    top_services: services.map((s) => { const x = low(s); delete x.hall_id; return x; }),
  });
}

module.exports = { getStatistics };
