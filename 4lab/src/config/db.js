require('dotenv').config();
const sql = require('mssql');

const config = {
  server: process.env.DB_SERVER || 'localhost',
  port: Number(process.env.DB_PORT || 1433),
  database: process.env.DB_NAME || 'PhotostudioDB',
  user: process.env.DB_USER || 'sa',
  password: process.env.DB_PASSWORD || 'YourStrong!Passw0rd',
  options: { encrypt: false, trustServerCertificate: true },
  pool: { max: 10, min: 0, idleTimeoutMillis: 30000 },
};

let poolPromise;
function getPool() {
  if (!poolPromise) {
    poolPromise = new sql.ConnectionPool(config).connect().catch((e) => {
      poolPromise = undefined;
      throw e;
    });
  }
  return poolPromise;
}

function bind(request, params) {
  for (const [name, value] of Object.entries(params)) request.input(name, value);
  return request;
}

/** Выполнить параметризованный запрос, вернуть массив строк. */
async function query(text, params = {}) {
  const pool = await getPool();
  const result = await bind(pool.request(), params).query(text);
  return result.recordset || [];
}

/** Выполнить набор запросов в одной транзакции. fn получает функцию run(text, params). */
async function withTransaction(fn) {
  const pool = await getPool();
  const tx = new sql.Transaction(pool);
  await tx.begin();
  const run = async (text, params = {}) => {
    const result = await bind(new sql.Request(tx), params).query(text);
    return result.recordset || [];
  };
  try {
    const out = await fn(run);
    await tx.commit();
    return out;
  } catch (e) {
    await tx.rollback().catch(() => {});
    throw e;
  }
}

module.exports = { query, withTransaction, getPool };
