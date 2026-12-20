/**
 * Middleware аутентификации и ролевого контроля доступа (401 / 403 FORBIDDEN).
 *
 * Идентификация — по заголовку X-User-Id (UUID, выдаётся при POST /auth/login).
 * Роли: GUEST (заголовка нет), USER, OPERATOR, ADMIN.
 *
 * authorize(...allowed) — фабрика middleware для конкретного маршрута:
 *   'GUEST'  — маршрут доступен гостю (если указан только он, авторизованному → 403);
 *   'ANY'    — маршрут доступен всем, включая гостей (публичное меню);
 *   'USER' | 'OPERATOR' | 'ADMIN' — перечень допустимых ролей.
 *
 *   401 UNAUTHORIZED — заголовка нет на закрытом маршруте, id неизвестен или сессия не открыта;
 *   403 FORBIDDEN    — роль не подходит, учётная запись заблокирована, email не подтверждён,
 *                      либо авторизованный пользователь вызывает гостевой метод.
 */
const db = require('../config/db');
const { ApiError, isUuid } = require('../utils/errors');

function authorize(...allowed) {
  const guestOnly = allowed.length === 1 && allowed[0] === 'GUEST';
  const open = allowed.includes('ANY');

  return async function authMiddleware(req, res, next) {
    try {
      const header = req.get('X-User-Id');

      // --- гость ---
      if (!header) {
        if (open || allowed.includes('GUEST')) {
          req.user = { role: 'GUEST' };
          return next();
        }
        throw new ApiError(401, 'UNAUTHORIZED', 'Требуется авторизация: передайте заголовок X-User-Id');
      }

      // --- заголовок передан: проверяем учётную запись ---
      if (!isUuid(header)) throw new ApiError(401, 'UNAUTHORIZED', 'Заголовок X-User-Id должен быть UUID');
      const rows = await db.query(
        `SELECT id, email, full_name, role, email_confirmed, is_logged_in, is_blocked
           FROM photostudio.accounts WHERE id = @id`,
        { id: header.toLowerCase() }
      );
      const acc = rows[0];
      if (!acc) throw new ApiError(401, 'UNAUTHORIZED', 'Пользователь не найден');
      if (!acc.is_logged_in) throw new ApiError(401, 'UNAUTHORIZED', 'Сессия не открыта: выполните вход');

      req.user = { id: String(acc.id).toLowerCase(), email: acc.email, full_name: acc.full_name, role: acc.role };

      if (acc.is_blocked) throw new ApiError(403, 'FORBIDDEN', 'Учётная запись заблокирована');
      if (!acc.email_confirmed) throw new ApiError(403, 'FORBIDDEN', 'Email не подтверждён');
      if (guestOnly) throw new ApiError(403, 'FORBIDDEN', 'Метод доступен только неавторизованным пользователям');
      if (!open && !allowed.includes(acc.role))
        throw new ApiError(403, 'FORBIDDEN', `Недостаточно прав: роль ${acc.role} не имеет доступа к ресурсу`);
      next();
    } catch (e) {
      next(e);
    }
  };
}

module.exports = { authorize };
