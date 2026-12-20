require('dotenv').config();
const fs = require('fs');
const path = require('path');

/**
 * Универсальный слой доступа к данным.
 *  - DATABASE_URL не задана  -> локальный Microsoft SQL Server (драйвер mssql);
 *  - DATABASE_URL задана     -> облачный PostgreSQL (Render), схема и начальные данные
 *                               создаются автоматически при первом запуске.
 * Контроллеры используют единый интерфейс: query(text, params) и withTransaction(fn),
 * где параметры записаны в стиле MS SQL (@name). Для PostgreSQL запрос транслируется.
 */
const USE_PG = Boolean(process.env.DATABASE_URL);

/* ======================= Microsoft SQL Server ======================= */
function createMssql() {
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
  const bind = (request, params) => {
    for (const [name, value] of Object.entries(params)) request.input(name, value);
    return request;
  };
  async function query(text, params = {}) {
    const pool = await getPool();
    const result = await bind(pool.request(), params).query(text);
    return result.recordset || [];
  }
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
  return { query, withTransaction, getPool };
}

/* ============================== PostgreSQL ============================== */
/** Трансляция T-SQL (используемого в контроллерах) в синтаксис PostgreSQL. */
function toPg(text, params) {
  let sqlText = text;

  // SELECT TOP n ...  ->  SELECT ... LIMIT n
  let limit = null;
  sqlText = sqlText.replace(/SELECT\s+TOP\s+(\d+)\s+/i, (m, n) => { limit = n; return 'SELECT '; });

  // DATEDIFF(HOUR, a, b)  ->  число часов между датами
  sqlText = sqlText.replace(/DATEDIFF\(\s*HOUR\s*,\s*([\w.]+)\s*,\s*([\w.]+)\s*\)/gi,
    '(EXTRACT(EPOCH FROM ($2 - $1)) / 3600)::int');

  // SYSUTCDATETIME()  ->  текущее время UTC
  sqlText = sqlText.replace(/SYSUTCDATETIME\(\)/gi, "(now() AT TIME ZONE 'utc')");

  // таблица WITH (UPDLOCK, HOLDLOCK)  ->  SELECT ... FOR UPDATE OF таблица
  let lockAlias = null;
  sqlText = sqlText.replace(/(\w+)\s+WITH\s*\(\s*UPDLOCK[^)]*\)/i, (m, alias) => { lockAlias = alias; return alias; });

  // BIT-столбцы в PostgreSQL имеют тип BOOLEAN: 1/0 -> TRUE/FALSE
  sqlText = sqlText.replace(/\b(email_confirmed|is_logged_in|is_blocked|is_available)\s*=\s*([01])\b/g,
    (m, col, v) => `${col} = ${v === '1' ? 'TRUE' : 'FALSE'}`);

  // именованные параметры @name -> $1, $2, ...
  const names = [];
  sqlText = sqlText.replace(/@([A-Za-z_]\w*)/g, (m, name) => {
    let i = names.indexOf(name);
    if (i === -1) { names.push(name); i = names.length - 1; }
    return `$${i + 1}`;
  });

  if (limit) sqlText = `${sqlText.trimEnd()} LIMIT ${limit}`;
  if (lockAlias) sqlText = `${sqlText.trimEnd()} FOR UPDATE OF ${lockAlias}`;

  const values = names.map((n) => {
    const v = params[n];
    return v instanceof Date ? v.toISOString() : v;
  });
  return { text: sqlText, values };
}

function createPg() {
  const { Pool, types } = require('pg');
  // как и драйвер mssql: DECIMAL/COUNT/SUM -> number, TIMESTAMP -> Date (UTC)
  types.setTypeParser(1700, (v) => parseFloat(v));
  types.setTypeParser(20, (v) => parseInt(v, 10));
  types.setTypeParser(1114, (v) => new Date(`${v.replace(' ', 'T')}Z`));

  const isLocal = /@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL);
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: isLocal || process.env.PGSSL === 'disable' ? false : { rejectUnauthorized: false },
    max: 10,
  });

  let ready;
  /** При первом обращении создаёт схему и начальные данные (если БД пустая). */
  function init() {
    if (!ready) {
      ready = (async () => {
        const exists = await pool.query("SELECT to_regclass('photostudio.accounts') AS t");
        if (exists.rows[0].t) return;
        const dir = path.join(__dirname, '..', '..', 'db');
        await pool.query(fs.readFileSync(path.join(dir, 'schema.pg.sql'), 'utf8'));
        await pool.query(fs.readFileSync(path.join(dir, 'seed.pg.sql'), 'utf8'));
        console.log('PostgreSQL: схема и начальные данные созданы');
      })().catch((e) => { ready = undefined; throw e; });
    }
    return ready;
  }

  async function query(text, params = {}) {
    await init();
    const q = toPg(text, params);
    return (await pool.query(q.text, q.values)).rows;
  }
  async function withTransaction(fn) {
    await init();
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const run = async (text, params = {}) => {
        const q = toPg(text, params);
        return (await client.query(q.text, q.values)).rows;
      };
      const out = await fn(run);
      await client.query('COMMIT');
      return out;
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  }
  return { query, withTransaction, getPool: async () => pool, init };
}

module.exports = USE_PG ? createPg() : createMssql();
module.exports.USE_PG = USE_PG;
module.exports.toPg = toPg;
