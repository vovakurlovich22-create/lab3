/** Централизованная обработка ошибок: единый формат {"error": {"code","message"}} */
function notFound(req, res) {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: `Маршрут ${req.method} ${req.originalUrl} не найден` } });
}

function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  if (res.headersSent) return next(err);
  if (err.type === 'entity.parse.failed')
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Некорректный JSON в теле запроса' } });
  if (err.status && err.code)
    return res.status(err.status).json({ error: { code: err.code, message: err.message } });

  // ошибки SQL Server (number) и PostgreSQL (code)
  const n = err.number || (err.originalError && err.originalError.number);
  if (n === 2627 || n === 2601 || err.code === '23505')
    return res.status(409).json({ error: { code: 'CONFLICT', message: 'Запись с такими уникальными данными уже существует' } });
  if (n === 547 || err.code === '23503' || err.code === '23514')
    return res.status(409).json({ error: { code: 'CONFLICT', message: 'Операция нарушает ограничения целостности данных (связанные записи)' } });

  console.error(err);
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Внутренняя ошибка сервера' } });
}

module.exports = { notFound, errorHandler };
