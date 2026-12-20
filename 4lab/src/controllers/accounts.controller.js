/**
 * Управление клиентами (роль USER) и операторами (роль OPERATOR).
 * Фабрика создаёт набор обработчиков для заданной роли.
 */
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const db = require('../config/db');
const {
  ApiError, requireBody, requireString, requireUuid, requireEmail, requirePassword,
  optionalPhone, optionalBool, pagination,
} = require('../utils/errors');

const COLS = 'id, email, full_name, phone, role, email_confirmed, is_blocked, created_at';

function make(role, label) {
  async function find(id) {
    const r = await db.query(`SELECT ${COLS} FROM photostudio.accounts WHERE id = @id AND role = @role`, { id, role });
    return r[0];
  }

  async function list(req, res) {
    const { limit, offset } = pagination(req.query);
    const params = { role, limit, offset };
    let extra = '';
    if (req.query.blocked !== undefined) {
      if (!['true', 'false'].includes(req.query.blocked)) throw new ApiError(400, 'VALIDATION_ERROR', 'blocked: true | false');
      extra = 'AND is_blocked = @blocked';
      params.blocked = req.query.blocked === 'true' ? 1 : 0;
    }
    res.json(await db.query(
      `SELECT ${COLS} FROM photostudio.accounts WHERE role = @role ${extra}
        ORDER BY created_at, email OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY`, params));
  }

  async function get(req, res) {
    const a = await find(requireUuid(req.params.id, 'id'));
    if (!a) throw new ApiError(404, 'NOT_FOUND', `${label} не найден`);
    res.json(a);
  }

  async function create(req, res) { // только для операторов
    const b = requireBody(req);
    const email = requireEmail(b);
    const password = requirePassword(b);
    const full_name = requireString(b, 'full_name', { min: 2, max: 150 });
    const phone = optionalPhone(b);
    const dup = await db.query('SELECT 1 AS x FROM photostudio.accounts WHERE email = @email', { email });
    if (dup.length) throw new ApiError(409, 'CONFLICT', 'Пользователь с таким email уже существует');
    const id = crypto.randomUUID();
    await db.query(
      `INSERT INTO photostudio.accounts (id, email, password_hash, full_name, phone, role, email_confirmed)
       VALUES (@id, @email, @hash, @full_name, @phone, @role, @confirmed)`,
      { id, email, hash: bcrypt.hashSync(password, 10), full_name, phone: phone ?? null, role, confirmed: 1 });
    res.status(201).json(await find(id));
  }

  async function update(req, res) {
    const id = requireUuid(req.params.id, 'id');
    const b = requireBody(req);
    const keys = Object.keys(b);
    if (!keys.length) throw new ApiError(400, 'VALIDATION_ERROR', 'Нет полей для изменения');
    const isAdmin = req.user.role === 'ADMIN';
    const allowed = isAdmin ? ['full_name', 'phone', 'is_blocked'] : ['full_name', 'phone'];
    const bad = keys.filter((k) => !allowed.includes(k));
    if (bad.length) {
      if (!isAdmin && bad.includes('is_blocked')) throw new ApiError(403, 'FORBIDDEN', 'Блокировка доступна только администратору');
      throw new ApiError(400, 'VALIDATION_ERROR', `Недопустимые поля: ${bad.join(', ')}`);
    }
    if (!(await find(id))) throw new ApiError(404, 'NOT_FOUND', `${label} не найден`);
    const sets = [];
    const params = { id };
    if (b.full_name !== undefined) { sets.push('full_name = @full_name'); params.full_name = requireString(b, 'full_name', { min: 2, max: 150 }); }
    if (b.phone !== undefined) {
      if (b.phone === null) { sets.push('phone = NULL'); }
      else { sets.push('phone = @phone'); params.phone = optionalPhone(b); }
    }
    if (b.is_blocked !== undefined) {
      const blocked = optionalBool(b, 'is_blocked');
      sets.push('is_blocked = @blocked');
      params.blocked = blocked ? 1 : 0;
      if (blocked) sets.push('is_logged_in = 0'); // заблокированный теряет сессию
    }
    await db.query(`UPDATE photostudio.accounts SET ${sets.join(', ')} WHERE id = @id`, params);
    res.json(await find(id));
  }

  return { list, get, create, update };
}

module.exports = { users: make('USER', 'Клиент'), operators: make('OPERATOR', 'Оператор') };
