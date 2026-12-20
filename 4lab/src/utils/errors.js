class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v) => typeof v === 'string' && UUID_RE.test(v);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function requireUuid(value, name) {
  if (!isUuid(value)) throw new ApiError(400, 'VALIDATION_ERROR', `Параметр ${name} должен быть UUID`);
  return value.toLowerCase();
}
function requireString(body, field, { min = 1, max = 255, optional = false } = {}) {
  const v = body[field];
  if (v === undefined || v === null || v === '') {
    if (optional) return undefined;
    throw new ApiError(400, 'VALIDATION_ERROR', `Поле ${field} обязательно`);
  }
  if (typeof v !== 'string' || v.trim().length < min || v.length > max)
    throw new ApiError(400, 'VALIDATION_ERROR', `Поле ${field} должно быть строкой длиной ${min}–${max} символов`);
  return v.trim();
}
function requireEmail(body) {
  const v = requireString(body, 'email', { max: 255 });
  if (!EMAIL_RE.test(v)) throw new ApiError(400, 'VALIDATION_ERROR', 'Некорректный формат email');
  return v.toLowerCase();
}
function requirePassword(body, field = 'password') {
  const v = body[field];
  if (typeof v !== 'string' || v.length < 8 || v.length > 64 || !/[A-Za-z]/.test(v) || !/\d/.test(v))
    throw new ApiError(400, 'VALIDATION_ERROR', `Поле ${field}: от 8 до 64 символов, минимум одна буква и одна цифра`);
  return v;
}
function optionalPhone(body) {
  const v = requireString(body, 'phone', { optional: true, max: 20 });
  if (v !== undefined && !/^\+?\d{9,15}$/.test(v))
    throw new ApiError(400, 'VALIDATION_ERROR', 'Поле phone: 9–15 цифр, допускается ведущий +');
  return v;
}
function optionalBool(body, field) {
  if (body[field] === undefined) return undefined;
  if (typeof body[field] !== 'boolean') throw new ApiError(400, 'VALIDATION_ERROR', `Поле ${field} должно быть boolean`);
  return body[field];
}
function numberField(body, field, { min, max, integer = false, optional = false }) {
  const v = body[field];
  if (v === undefined || v === null) {
    if (optional) return undefined;
    throw new ApiError(400, 'VALIDATION_ERROR', `Поле ${field} обязательно`);
  }
  if (typeof v !== 'number' || !Number.isFinite(v) || (integer && !Number.isInteger(v)) || v < min || v > max)
    throw new ApiError(400, 'VALIDATION_ERROR', `Поле ${field} должно быть ${integer ? 'целым ' : ''}числом от ${min} до ${max}`);
  return v;
}
function pagination(query) {
  const limit = query.limit === undefined ? 50 : Number(query.limit);
  const offset = query.offset === undefined ? 0 : Number(query.offset);
  if (!Number.isInteger(limit) || limit < 1 || limit > 200 || !Number.isInteger(offset) || offset < 0)
    throw new ApiError(400, 'VALIDATION_ERROR', 'limit: 1–200, offset: ≥ 0');
  return { limit, offset };
}
function requireBody(req) {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body))
    throw new ApiError(400, 'VALIDATION_ERROR', 'Тело запроса должно быть JSON-объектом');
  return req.body;
}

module.exports = {
  ApiError, asyncHandler, isUuid, requireUuid, requireString, requireEmail, requirePassword,
  optionalPhone, optionalBool, numberField, pagination, requireBody,
};
