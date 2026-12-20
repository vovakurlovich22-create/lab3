require('dotenv').config();
const express = require('express');
const swaggerUi = require('swagger-ui-express');
const rateLimit = require('./src/middleware/rateLimit');
const { notFound, errorHandler } = require('./src/middleware/errorHandler');
const routes = require('./src/routes/api.routes');
const { spec, writeOpenapiFile } = require('./src/config/swagger');

const app = express();
// за прокси Render реальный IP клиента передаётся в X-Forwarded-For
app.set('trust proxy', process.env.DATABASE_URL ? 1 : false);
app.use(express.json({ limit: '100kb' }));

// Автогенерация openapi.yaml и интерактивная документация (Swagger UI)
writeOpenapiFile();
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(spec));
app.get('/openapi.json', (req, res) => res.json(spec));

// middleware №2: 429 Too Many Requests — до любой бизнес-логики
app.use('/api/v1', rateLimit);
// middleware №1: 401/403 подключается на каждом маршруте через authorize(...)
app.use('/api/v1', routes);

app.use(notFound);
app.use(errorHandler);

const PORT = Number(process.env.PORT || 3000);
if (require.main === module) {
  app.listen(PORT, () => console.log(`Photostudio API: http://localhost:${PORT}  |  Swagger UI: http://localhost:${PORT}/api-docs`));
}
module.exports = app;
