const crypto = require('crypto');
const db = require('../config/db');
const {
  ApiError, requireBody, requireString, requireUuid, numberField, optionalBool, pagination,
} = require('../utils/errors');

const isStaff = (u) => u.role === 'OPERATOR' || u.role === 'ADMIN';
const SELECT = 'SELECT id, name, description, price, is_available FROM photostudio.additional_services';
const find = async (id) => (await db.query(`${SELECT} WHERE id = @id`, { id }))[0];

// GET /services
async function listServices(req, res) {
  const { limit, offset } = pagination(req.query);
  res.json(await db.query(
    `${SELECT} ${isStaff(req.user) ? '' : 'WHERE is_available = 1'}
      ORDER BY name OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY`, { limit, offset }));
}

// POST /services (ADMIN)
async function createService(req, res) {
  const b = requireBody(req);
  const name = requireString(b, 'name', { max: 100 });
  const description = requireString(b, 'description', { optional: true, max: 500 });
  const price = numberField(b, 'price', { min: 0.01, max: 9999.99 });
  const is_available = optionalBool(b, 'is_available');
  const id = crypto.randomUUID();
  await db.query(
    `INSERT INTO photostudio.additional_services (id, name, description, price, is_available)
     VALUES (@id, @name, @description, @price, @av)`,
    { id, name, description: description ?? null, price: Math.round(price * 100) / 100, av: is_available === false ? 0 : 1 });
  res.status(201).json(await find(id));
}

// PATCH /services/:id (OPERATOR — только is_available; ADMIN — все поля)
async function updateService(req, res) {
  const id = requireUuid(req.params.id, 'id');
  const b = requireBody(req);
  const keys = Object.keys(b);
  if (!keys.length) throw new ApiError(400, 'VALIDATION_ERROR', 'Нет полей для изменения');
  const operator = req.user.role === 'OPERATOR';
  const allowed = operator ? ['is_available'] : ['name', 'description', 'price', 'is_available'];
  const bad = keys.filter((k) => !allowed.includes(k));
  if (bad.length) {
    if (operator) throw new ApiError(403, 'FORBIDDEN', 'Оператор может изменять только поле is_available');
    throw new ApiError(400, 'VALIDATION_ERROR', `Недопустимые поля: ${bad.join(', ')}`);
  }
  if (!(await find(id))) throw new ApiError(404, 'NOT_FOUND', 'Услуга не найдена');
  const sets = [];
  const params = { id };
  if (b.name !== undefined) { sets.push('name = @name'); params.name = requireString(b, 'name', { max: 100 }); }
  if (b.description !== undefined) {
    sets.push('description = @description');
    params.description = b.description === null ? null : requireString(b, 'description', { max: 500 });
  }
  if (b.price !== undefined) { sets.push('price = @price'); params.price = Math.round(numberField(b, 'price', { min: 0.01, max: 9999.99 }) * 100) / 100; }
  if (b.is_available !== undefined) { sets.push('is_available = @av'); params.av = optionalBool(b, 'is_available') ? 1 : 0; }
  await db.query(`UPDATE photostudio.additional_services SET ${sets.join(', ')} WHERE id = @id`, params);
  res.json(await find(id));
}

// DELETE /services/:id (ADMIN)
async function deleteService(req, res) {
  const id = requireUuid(req.params.id, 'id');
  if (!(await find(id))) throw new ApiError(404, 'NOT_FOUND', 'Услуга не найдена');
  const used = await db.query('SELECT TOP 1 1 AS x FROM photostudio.booking_services WHERE service_id = @id', { id });
  if (used.length) throw new ApiError(409, 'CONFLICT', 'Услуга использована в бронированиях; снимите её с продажи (is_available = false)');
  await db.query('DELETE FROM photostudio.additional_services WHERE id = @id', { id });
  res.status(204).end();
}

module.exports = { listServices, createService, updateService, deleteService };
