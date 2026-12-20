const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const db = require('../config/db');
const {
  ApiError, requireBody, requireEmail, requirePassword, requireString, optionalPhone,
} = require('../utils/errors');

const code6 = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');

// POST /auth/register
async function register(req, res) {
  const b = requireBody(req);
  const email = requireEmail(b);
  const password = requirePassword(b);
  const full_name = requireString(b, 'full_name', { min: 2, max: 150 });
  const phone = optionalPhone(b);

  const exists = await db.query('SELECT 1 AS x FROM photostudio.accounts WHERE email = @email', { email });
  if (exists.length) throw new ApiError(409, 'CONFLICT', 'Пользователь с таким email уже зарегистрирован');

  const id = crypto.randomUUID();
  const code = code6();
  await db.query(
    `INSERT INTO photostudio.accounts (id, email, password_hash, full_name, phone, role, verification_code)
     VALUES (@id, @email, @hash, @full_name, @phone, 'USER', @code)`,
    { id, email, hash: bcrypt.hashSync(password, 10), full_name, phone: phone ?? null, code }
  );
  // В учебной работе письмо не отправляется: код возвращается в ответе.
  res.status(201).json({ id, email, role: 'USER', verification_code: code,
    message: 'Учётная запись создана. Подтвердите email кодом из verification_code.' });
}

// POST /auth/confirm-email
async function confirmEmail(req, res) {
  const b = requireBody(req);
  const email = requireEmail(b);
  const code = requireString(b, 'code', { min: 6, max: 6 });
  const rows = await db.query('SELECT id, email_confirmed, verification_code FROM photostudio.accounts WHERE email = @email', { email });
  const acc = rows[0];
  if (!acc) throw new ApiError(404, 'NOT_FOUND', 'Учётная запись не найдена');
  if (acc.email_confirmed) throw new ApiError(409, 'CONFLICT', 'Email уже подтверждён');
  if (acc.verification_code !== code) throw new ApiError(400, 'VALIDATION_ERROR', 'Неверный код подтверждения');
  await db.query('UPDATE photostudio.accounts SET email_confirmed = 1, verification_code = NULL WHERE id = @id', { id: acc.id });
  res.json({ message: 'Email подтверждён' });
}

// POST /auth/login
async function login(req, res) {
  const b = requireBody(req);
  const email = requireEmail(b);
  if (typeof b.password !== 'string' || !b.password) throw new ApiError(400, 'VALIDATION_ERROR', 'Поле password обязательно');
  const rows = await db.query(
    'SELECT id, password_hash, full_name, role, email_confirmed, is_blocked FROM photostudio.accounts WHERE email = @email', { email });
  const acc = rows[0];
  if (!acc || !bcrypt.compareSync(b.password, acc.password_hash))
    throw new ApiError(401, 'UNAUTHORIZED', 'Неверный email или пароль');
  if (acc.is_blocked) throw new ApiError(403, 'FORBIDDEN', 'Учётная запись заблокирована');
  if (!acc.email_confirmed) throw new ApiError(403, 'FORBIDDEN', 'Email не подтверждён');
  await db.query('UPDATE photostudio.accounts SET is_logged_in = 1 WHERE id = @id', { id: acc.id });
  res.json({ user_id: String(acc.id).toLowerCase(), full_name: acc.full_name, role: acc.role,
    message: 'Передавайте user_id в заголовке X-User-Id' });
}

// POST /auth/logout
async function logout(req, res) {
  await db.query('UPDATE photostudio.accounts SET is_logged_in = 0 WHERE id = @id', { id: req.user.id });
  res.json({ message: 'Выход выполнен' });
}

// POST /auth/password-reset/request
async function passwordResetRequest(req, res) {
  const email = requireEmail(requireBody(req));
  const rows = await db.query('SELECT id FROM photostudio.accounts WHERE email = @email', { email });
  if (!rows[0]) throw new ApiError(404, 'NOT_FOUND', 'Учётная запись не найдена');
  const code = code6();
  await db.query('UPDATE photostudio.accounts SET verification_code = @code WHERE id = @id', { code, id: rows[0].id });
  res.json({ verification_code: code, message: 'Код сброса сформирован (в учебной работе возвращается в ответе)' });
}

// POST /auth/password-reset
async function passwordReset(req, res) {
  const b = requireBody(req);
  const email = requireEmail(b);
  const code = requireString(b, 'code', { min: 6, max: 6 });
  const newPassword = requirePassword(b, 'new_password');
  const rows = await db.query('SELECT id, verification_code FROM photostudio.accounts WHERE email = @email', { email });
  const acc = rows[0];
  if (!acc) throw new ApiError(404, 'NOT_FOUND', 'Учётная запись не найдена');
  if (!acc.verification_code || acc.verification_code !== code)
    throw new ApiError(400, 'VALIDATION_ERROR', 'Неверный код сброса');
  await db.query(
    'UPDATE photostudio.accounts SET password_hash = @hash, verification_code = NULL, is_logged_in = 0 WHERE id = @id',
    { hash: bcrypt.hashSync(newPassword, 10), id: acc.id });
  res.json({ message: 'Пароль изменён. Выполните вход заново.' });
}

// GET /account
async function getAccount(req, res) {
  const rows = await db.query(
    `SELECT id, email, full_name, phone, role, email_confirmed, is_blocked, created_at
       FROM photostudio.accounts WHERE id = @id`, { id: req.user.id });
  res.json(rows[0]);
}

module.exports = { register, confirmEmail, login, logout, passwordResetRequest, passwordReset, getAccount };
