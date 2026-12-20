/**
 * Автогенерация спецификации OpenAPI 3.0.3.
 * Спецификация собирается программно из описания маршрутов и схем и при запуске сервера
 * записывается в openapi.yaml (а также отдаётся через Swagger UI: /api-docs).
 */
const fs = require('fs');
const path = require('path');
const YAML = require('yaml');

// ---------- общие компоненты ----------
const uuid = (description, example) => ({ type: 'string', format: 'uuid', description, example });
const str = (description, example, extra = {}) => ({ type: 'string', description, example, ...extra });
const num = (description, example, extra = {}) => ({ type: 'number', description, example, ...extra });
const int = (description, example, extra = {}) => ({ type: 'integer', description, example, ...extra });
const bool = (description, example) => ({ type: 'boolean', description, example });
const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const arr = (items, description) => ({ type: 'array', description, items });
const obj = (properties, required = [], description) => ({ type: 'object', description, ...(required.length ? { required } : {}), properties });

const ADMIN_ID = '11111111-1111-4111-8111-111111111101';
const HALL_ID = 'cccccccc-0000-4000-8000-000000000001';
const SERVICE_ID = 'dddddddd-0000-4000-8000-000000000001';
const BOOKING_ID = 'eeeeeeee-0000-4000-8000-000000000001';
const USER_ID = '44444444-4444-4444-8444-444444444401';

const schemas = {
  Error: obj({
    error: obj({
      code: str('Машинный код ошибки', 'FORBIDDEN', { enum: ['VALIDATION_ERROR', 'UNAUTHORIZED', 'FORBIDDEN', 'NOT_FOUND', 'CONFLICT', 'TOO_MANY_REQUESTS', 'INTERNAL_ERROR'] }),
      message: str('Описание ошибки', 'Недостаточно прав: роль USER не имеет доступа к ресурсу'),
    }, ['code', 'message']),
  }, ['error'], 'Единый формат ответа при ошибке'),
  Message: obj({ message: str('Сообщение', 'Выход выполнен') }, ['message']),

  RegisterRequest: obj({
    email: str('Email (уникальный)', 'client@example.com', { format: 'email', maxLength: 255 }),
    password: str('Пароль: 8–64 символа, минимум одна буква и одна цифра', 'Passw0rdX', { minLength: 8, maxLength: 64 }),
    full_name: str('ФИО', 'Сидоров Пётр Петрович', { minLength: 2, maxLength: 150 }),
    phone: str('Телефон: 9–15 цифр, допускается ведущий +', '+375291112233'),
  }, ['email', 'password', 'full_name']),
  RegisterResponse: obj({
    id: uuid('Идентификатор новой учётной записи', USER_ID),
    email: str('Email', 'client@example.com'),
    role: str('Роль', 'USER'),
    verification_code: str('Код подтверждения email (6 цифр; в учебной работе письмо не отправляется)', '482913'),
    message: str('Сообщение', 'Учётная запись создана.'),
  }, ['id', 'email', 'role', 'verification_code', 'message']),
  ConfirmEmailRequest: obj({
    email: str('Email', 'client@example.com', { format: 'email' }),
    code: str('Код подтверждения (6 цифр)', '482913', { minLength: 6, maxLength: 6 }),
  }, ['email', 'code']),
  LoginRequest: obj({
    email: str('Email', 'admin@photostudio.example', { format: 'email' }),
    password: str('Пароль', 'Admin12345!'),
  }, ['email', 'password']),
  LoginResponse: obj({
    user_id: uuid('UUID пользователя — передаётся в заголовке X-User-Id', ADMIN_ID),
    full_name: str('ФИО', 'Администратор Системы'),
    role: str('Роль', 'ADMIN', { enum: ['USER', 'OPERATOR', 'ADMIN'] }),
    message: str('Подсказка', 'Передавайте user_id в заголовке X-User-Id'),
  }, ['user_id', 'full_name', 'role']),
  PasswordResetRequestBody: obj({ email: str('Email', 'client@example.com', { format: 'email' }) }, ['email']),
  PasswordResetCode: obj({
    verification_code: str('Код сброса пароля (6 цифр)', '105377'),
    message: str('Сообщение', 'Код сброса сформирован'),
  }, ['verification_code']),
  PasswordResetBody: obj({
    email: str('Email', 'client@example.com', { format: 'email' }),
    code: str('Код сброса (6 цифр)', '105377'),
    new_password: str('Новый пароль: 8–64 символа, буква и цифра', 'NewPassw0rd', { minLength: 8, maxLength: 64 }),
  }, ['email', 'code', 'new_password']),

  Account: obj({
    id: uuid('Идентификатор', USER_ID),
    email: str('Email', 'ivanov@photostudio.example'),
    full_name: str('ФИО', 'Иванов Иван Иванович'),
    phone: { ...str('Телефон', '+375291000003'), nullable: true },
    role: str('Роль', 'USER', { enum: ['USER', 'OPERATOR', 'ADMIN'] }),
    email_confirmed: bool('Email подтверждён', true),
    is_blocked: bool('Учётная запись заблокирована', false),
    created_at: str('Дата создания (UTC)', '2026-12-01T09:30:00', { format: 'date-time' }),
  }, ['id', 'email', 'full_name', 'role', 'email_confirmed', 'is_blocked', 'created_at']),
  AccountUpdate: obj({
    full_name: str('ФИО', 'Иванов Иван Петрович', { minLength: 2, maxLength: 150 }),
    phone: { ...str('Телефон (null — очистить)', '+375291000099'), nullable: true },
    is_blocked: bool('Блокировка (только ADMIN; при блокировке сессия сбрасывается)', true),
  }),
  OperatorCreate: obj({
    email: str('Email', 'operator2@photostudio.example', { format: 'email' }),
    password: str('Пароль (8–64, буква и цифра)', 'Oper2Passw0rd'),
    full_name: str('ФИО', 'Кузнецов Алексей Иванович'),
    phone: str('Телефон', '+375291000010'),
  }, ['email', 'password', 'full_name']),

  Hall: obj({
    id: uuid('Идентификатор зала', HALL_ID),
    name: str('Название', 'Белый лофт'),
    description: { ...str('Описание', 'Светлый зал с белой циклорамой'), nullable: true },
    area_m2: int('Площадь, м²', 60),
    capacity: int('Вместимость, чел.', 10),
    price_per_hour: num('Цена за час, BYN', 35),
    status: str('Статус зала', 'AVAILABLE', { enum: ['AVAILABLE', 'MAINTENANCE', 'CLOSED'] }),
  }, ['id', 'name', 'area_m2', 'capacity', 'price_per_hour', 'status']),
  HallCreate: obj({
    name: str('Название (уникально)', 'Розовая студия', { maxLength: 100 }),
    description: str('Описание', 'Зал в пастельных тонах', { maxLength: 500 }),
    area_m2: int('Площадь, м² (5–1000)', 50),
    capacity: int('Вместимость (1–100)', 8),
    price_per_hour: num('Цена за час, BYN (0.01–9999.99)', 32),
    status: str('Статус (по умолчанию AVAILABLE)', 'AVAILABLE', { enum: ['AVAILABLE', 'MAINTENANCE', 'CLOSED'] }),
  }, ['name', 'area_m2', 'capacity', 'price_per_hour']),
  HallUpdate: obj({
    name: str('Название', 'Розовая студия'),
    description: { ...str('Описание (null — очистить)', 'Пастельные тона'), nullable: true },
    area_m2: int('Площадь, м²', 55),
    capacity: int('Вместимость', 9),
    price_per_hour: num('Цена за час, BYN', 34),
    status: str('Статус зала (единственное поле, доступное OPERATOR)', 'MAINTENANCE', { enum: ['AVAILABLE', 'MAINTENANCE', 'CLOSED'] }),
  }),
  Slot: obj({
    start_hour: int('Час начала (09–21)', 9),
    end_hour: int('Час окончания', 10),
    available: bool('Слот свободен для бронирования', true),
  }, ['start_hour', 'end_hour', 'available']),
  Slots: obj({
    hall_id: uuid('Зал', HALL_ID),
    date: str('Дата', '2026-12-25', { format: 'date' }),
    slots: arr(ref('Slot'), 'Часовые слоты с 09:00 до 22:00'),
  }, ['hall_id', 'date', 'slots']),

  Service: obj({
    id: uuid('Идентификатор услуги', SERVICE_ID),
    name: str('Название', 'Импульсный свет (комплект)'),
    description: { ...str('Описание', 'Три моноблока с софтбоксами'), nullable: true },
    price: num('Цена за единицу, BYN', 15),
    is_available: bool('Доступна для бронирования', true),
  }, ['id', 'name', 'price', 'is_available']),
  ServiceCreate: obj({
    name: str('Название (уникально)', 'Гримёрка', { maxLength: 100 }),
    description: str('Описание', 'Аренда гримёрной зоны', { maxLength: 500 }),
    price: num('Цена, BYN (0.01–9999.99)', 8),
    is_available: bool('Доступна (по умолчанию true)', true),
  }, ['name', 'price']),
  ServiceUpdate: obj({
    name: str('Название', 'Гримёрка'),
    description: { ...str('Описание (null — очистить)', 'Гримёрная зона'), nullable: true },
    price: num('Цена, BYN', 9),
    is_available: bool('Доступна (единственное поле, доступное OPERATOR)', false),
  }),

  BookingServiceInput: obj({
    service_id: uuid('Идентификатор услуги', SERVICE_ID),
    quantity: int('Количество (1–20)', 1, { minimum: 1, maximum: 20 }),
  }, ['service_id', 'quantity']),
  BookingCreate: obj({
    hall_id: uuid('Зал', HALL_ID),
    date: str('Дата съёмки (не в прошлом)', '2026-12-25', { format: 'date' }),
    start_hour: int('Час начала (9–21)', 12, { minimum: 9, maximum: 21 }),
    duration_hours: int('Длительность, часов (1–8); окончание не позже 22:00', 2, { minimum: 1, maximum: 8 }),
    comment: str('Комментарий', 'Семейная фотосессия', { maxLength: 500 }),
    services: arr(ref('BookingServiceInput'), 'Дополнительные услуги (до 20 позиций; повторы суммируются)'),
    account_id: uuid('Клиент, на которого оформляется бронь (только OPERATOR/ADMIN; по умолчанию — текущий пользователь)', USER_ID),
  }, ['hall_id', 'date', 'start_hour', 'duration_hours']),
  BookingService: obj({
    service_id: uuid('Услуга', SERVICE_ID),
    service_name: str('Название услуги', 'Фотограф'),
    quantity: int('Количество', 2),
    unit_price: num('Цена за единицу на момент брони, BYN', 50),
    line_total: num('Стоимость позиции, BYN', 100),
  }, ['service_id', 'service_name', 'quantity', 'unit_price']),
  Booking: obj({
    id: uuid('Идентификатор бронирования', BOOKING_ID),
    account_id: uuid('Клиент', USER_ID),
    customer_name: str('ФИО клиента', 'Иванов Иван Иванович'),
    customer_phone: { ...str('Телефон клиента', '+375291000003'), nullable: true },
    hall_id: uuid('Зал', HALL_ID),
    hall_name: str('Название зала', 'Белый лофт'),
    status: str('Статус', 'NEW', { enum: ['NEW', 'CONFIRMED', 'COMPLETED', 'CANCELLED'] }),
    start_at: str('Начало (время студии)', '2026-12-25T12:00:00.000Z', { format: 'date-time' }),
    end_at: str('Окончание (время студии)', '2026-12-25T14:00:00.000Z', { format: 'date-time' }),
    duration_hours: int('Длительность, ч', 2),
    price_per_hour: num('Цена зала за час на момент брони, BYN', 35),
    comment: { ...str('Комментарий', 'Семейная фотосессия'), nullable: true },
    total_price: num('Итого (зал + услуги), BYN', 85),
    created_at: str('Создано (UTC)', '2026-12-20T10:15:00', { format: 'date-time' }),
    updated_at: str('Изменено (UTC)', '2026-12-20T10:20:00', { format: 'date-time' }),
    services: arr(ref('BookingService'), 'Услуги (только в карточке и в ответах POST/PATCH)'),
  }, ['id', 'account_id', 'hall_id', 'status', 'start_at', 'end_at', 'duration_hours', 'total_price']),
  BookingUpdate: obj({
    status: str('Новый статус. USER: только CANCELLED (до начала брони). Персонал: NEW→CONFIRMED→COMPLETED, отмена из NEW/CONFIRMED', 'CONFIRMED',
      { enum: ['NEW', 'CONFIRMED', 'COMPLETED', 'CANCELLED'] }),
    comment: { ...str('Новый комментарий (для NEW/CONFIRMED; null — очистить)', 'Нужен белый фон'), nullable: true },
  }),

  Statistics: obj({
    from: str('Начало периода', '2026-11-21', { format: 'date' }),
    to: str('Конец периода (включительно)', '2026-12-20', { format: 'date' }),
    bookings_by_status: arr(obj({ status: str('Статус', 'COMPLETED'), bookings: int('Количество', 12) }, ['status', 'bookings']), 'Бронирования по статусам'),
    completed_bookings: int('Выполненных бронирований', 12),
    revenue: num('Выручка по выполненным бронированиям, BYN', 1240.5),
    average_check: num('Средний чек, BYN', 103.38),
    halls_load: arr(obj({
      hall_id: uuid('Зал', HALL_ID), name: str('Название', 'Белый лофт'),
      bookings: int('Бронирований (без отменённых)', 9), booked_hours: int('Забронировано часов', 24),
    }, ['hall_id', 'name', 'bookings', 'booked_hours']), 'Загрузка залов'),
    top_services: arr(obj({
      service_id: uuid('Услуга', SERVICE_ID), name: str('Название', 'Фотограф'),
      quantity: int('Заказано, шт.', 14), revenue: num('Выручка, BYN', 700),
    }, ['service_id', 'name', 'quantity', 'revenue']), 'Топ-5 услуг по количеству'),
  }, ['from', 'to', 'bookings_by_status', 'completed_bookings', 'revenue', 'average_check', 'halls_load', 'top_services']),
};

const parameters = {
  XUserId: { name: 'X-User-Id', in: 'header', required: true, description: 'UUID пользователя, полученный в ответе POST /auth/login. Сессия должна быть открыта.', schema: { type: 'string', format: 'uuid', example: ADMIN_ID } },
  XUserIdOptional: { name: 'X-User-Id', in: 'header', required: false, description: 'UUID пользователя (необязателен: без заголовка запрос выполняется как гость).', schema: { type: 'string', format: 'uuid', example: USER_ID } },
  IdPath: { name: 'id', in: 'path', required: true, description: 'Идентификатор ресурса (UUID)', schema: { type: 'string', format: 'uuid' } },
  Limit: { name: 'limit', in: 'query', required: false, description: 'Размер страницы (1–200, по умолчанию 50)', schema: { type: 'integer', minimum: 1, maximum: 200, default: 50 } },
  Offset: { name: 'offset', in: 'query', required: false, description: 'Смещение (≥ 0, по умолчанию 0)', schema: { type: 'integer', minimum: 0, default: 0 } },
};
const P = (n) => ({ $ref: `#/components/parameters/${n}` });

// ---------- описания ответов ----------
const json = (schema) => ({ 'application/json': { schema } });
const ok = (description, schema) => ({ description, content: json(schema) });
const errDesc = {
  400: ['VALIDATION_ERROR — ошибка валидации входных данных', 'Поле email обязательно'],
  401: ['UNAUTHORIZED — не передан/неверный X-User-Id или сессия не открыта', 'Требуется авторизация: передайте заголовок X-User-Id'],
  403: ['FORBIDDEN — недостаточно прав, учётная запись заблокирована, email не подтверждён (middleware 403)', 'Недостаточно прав: роль USER не имеет доступа к ресурсу'],
  404: ['NOT_FOUND — ресурс не найден', 'Бронирование не найдено'],
  409: ['CONFLICT — конфликт состояния/уникальности данных', 'Выбранное время уже занято'],
  429: ['TOO_MANY_REQUESTS — превышен лимит 30 запросов в минуту (middleware 429)', 'Превышен лимит 30 запросов за 60 с. Повторите через 12 с.'],
  500: ['INTERNAL_ERROR — внутренняя ошибка сервера', 'Внутренняя ошибка сервера'],
};
function errors(codes) {
  const out = {};
  for (const c of [...codes, 429, 500]) {
    const [description, message] = errDesc[c];
    const codeName = description.split(' ')[0];
    out[c] = {
      description,
      ...(c === 429 ? { headers: { 'Retry-After': { description: 'Через сколько секунд повторить запрос', schema: { type: 'integer', example: 12 } } } } : {}),
      content: { 'application/json': { schema: ref('Error'), example: { error: { code: codeName, message } } } },
    };
  }
  return out;
}

// ---------- маршруты ----------
const body = (schema, description) => ({ required: true, description, content: json(ref(schema)) });
const secured = [P('XUserId')];
const optional = [P('XUserIdOptional')];

const paths = {
  '/auth/register': { post: {
    tags: ['Auth'], summary: 'Регистрация клиента', description: 'Доступно гостю. Создаёт учётную запись с ролью USER; требуется подтверждение email. Авторизованному пользователю — 403.',
    requestBody: body('RegisterRequest', 'Данные нового клиента'),
    responses: { 201: ok('Учётная запись создана', ref('RegisterResponse')), ...errors([400, 403, 409]) } } },
  '/auth/confirm-email': { post: {
    tags: ['Auth'], summary: 'Подтверждение email', description: 'Доступно гостю. Подтверждает email кодом из ответа регистрации.',
    requestBody: body('ConfirmEmailRequest', 'Email и код подтверждения'),
    responses: { 200: ok('Email подтверждён', ref('Message')), ...errors([400, 403, 404, 409]) } } },
  '/auth/login': { post: {
    tags: ['Auth'], summary: 'Вход в систему', description: 'Доступно гостю. Открывает сессию и возвращает UUID для заголовка X-User-Id.',
    requestBody: body('LoginRequest', 'Email и пароль'),
    responses: { 200: ok('Вход выполнен', ref('LoginResponse')), ...errors([400, 401, 403]) } } },
  '/auth/logout': { post: {
    tags: ['Auth'], summary: 'Выход из системы', description: 'USER, OPERATOR, ADMIN. Закрывает сессию.', parameters: secured,
    responses: { 200: ok('Выход выполнен', ref('Message')), ...errors([401, 403]) } } },
  '/auth/password-reset/request': { post: {
    tags: ['Auth'], summary: 'Запрос кода сброса пароля', description: 'Доступно гостю. Формирует код сброса (в учебной работе возвращается в ответе).',
    requestBody: body('PasswordResetRequestBody', 'Email учётной записи'),
    responses: { 200: ok('Код сформирован', ref('PasswordResetCode')), ...errors([400, 403, 404]) } } },
  '/auth/password-reset': { post: {
    tags: ['Auth'], summary: 'Установка нового пароля', description: 'Доступно гостю. Меняет пароль по коду сброса и закрывает активную сессию.',
    requestBody: body('PasswordResetBody', 'Email, код и новый пароль'),
    responses: { 200: ok('Пароль изменён', ref('Message')), ...errors([400, 403, 404]) } } },
  '/account': { get: {
    tags: ['Account'], summary: 'Профиль текущего пользователя', description: 'USER, OPERATOR, ADMIN.', parameters: secured,
    responses: { 200: ok('Профиль', ref('Account')), ...errors([401, 403]) } } },

  '/halls': {
    get: { tags: ['Halls'], summary: 'Список залов', description: 'Все роли, включая гостя. Гости и клиенты видят только залы AVAILABLE; персонал — все.',
      parameters: [...optional, { name: 'status', in: 'query', description: 'Фильтр по статусу (только OPERATOR/ADMIN)', schema: { type: 'string', enum: ['AVAILABLE', 'MAINTENANCE', 'CLOSED'] } },
        { name: 'min_capacity', in: 'query', description: 'Минимальная вместимость', schema: { type: 'integer', minimum: 1 } },
        { name: 'max_price', in: 'query', description: 'Максимальная цена за час, BYN', schema: { type: 'number' } }, P('Limit'), P('Offset')],
      responses: { 200: ok('Залы', arr(ref('Hall'))), ...errors([400, 401, 403]) } },
    post: { tags: ['Halls'], summary: 'Добавление зала', description: 'Только ADMIN.', parameters: secured,
      requestBody: body('HallCreate', 'Новый зал'),
      responses: { 201: ok('Зал создан', ref('Hall')), ...errors([400, 401, 403, 409]) } } },
  '/halls/{id}': {
    get: { tags: ['Halls'], summary: 'Карточка зала', description: 'Все роли, включая гостя. Недоступные залы видит только персонал.', parameters: [...optional, P('IdPath')],
      responses: { 200: ok('Зал', ref('Hall')), ...errors([400, 401, 403, 404]) } },
    patch: { tags: ['Halls'], summary: 'Изменение зала', description: 'OPERATOR — только status; ADMIN — все поля.', parameters: [...secured, P('IdPath')],
      requestBody: body('HallUpdate', 'Изменяемые поля'),
      responses: { 200: ok('Обновлённый зал', ref('Hall')), ...errors([400, 401, 403, 404, 409]) } },
    delete: { tags: ['Halls'], summary: 'Удаление зала', description: 'Только ADMIN. Нельзя удалить зал, у которого есть бронирования (409).', parameters: [...secured, P('IdPath')],
      responses: { 204: { description: 'Удалено, тело ответа пустое' }, ...errors([400, 401, 403, 404, 409]) } } },
  '/halls/{id}/slots': { get: { tags: ['Halls'], summary: 'Свободные слоты зала на дату', description: 'Все роли, включая гостя. Часовые слоты с 09:00 до 22:00; занятые, прошедшие и слоты недоступного зала помечаются available = false.',
    parameters: [...optional, P('IdPath'), { name: 'date', in: 'query', required: true, description: 'Дата YYYY-MM-DD', schema: { type: 'string', format: 'date' } }],
    responses: { 200: ok('Слоты', ref('Slots')), ...errors([400, 401, 403, 404]) } } },

  '/services': {
    get: { tags: ['Services'], summary: 'Список дополнительных услуг', description: 'Все роли, включая гостя. Гости и клиенты видят только доступные услуги.',
      parameters: [...optional, P('Limit'), P('Offset')],
      responses: { 200: ok('Услуги', arr(ref('Service'))), ...errors([400, 401, 403]) } },
    post: { tags: ['Services'], summary: 'Добавление услуги', description: 'Только ADMIN.', parameters: secured,
      requestBody: body('ServiceCreate', 'Новая услуга'),
      responses: { 201: ok('Услуга создана', ref('Service')), ...errors([400, 401, 403, 409]) } } },
  '/services/{id}': {
    patch: { tags: ['Services'], summary: 'Изменение услуги', description: 'OPERATOR — только is_available; ADMIN — все поля.', parameters: [...secured, P('IdPath')],
      requestBody: body('ServiceUpdate', 'Изменяемые поля'),
      responses: { 200: ok('Обновлённая услуга', ref('Service')), ...errors([400, 401, 403, 404, 409]) } },
    delete: { tags: ['Services'], summary: 'Удаление услуги', description: 'Только ADMIN. Нельзя удалить услугу, использованную в бронированиях (409).', parameters: [...secured, P('IdPath')],
      responses: { 204: { description: 'Удалено, тело ответа пустое' }, ...errors([400, 401, 403, 404, 409]) } } },

  '/bookings': {
    get: { tags: ['Bookings'], summary: 'Список бронирований', description: 'USER — только свои; OPERATOR/ADMIN — все.',
      parameters: [...secured, { name: 'status', in: 'query', description: 'Фильтр по статусу', schema: { type: 'string', enum: ['NEW', 'CONFIRMED', 'COMPLETED', 'CANCELLED'] } },
        { name: 'hall_id', in: 'query', description: 'Фильтр по залу', schema: { type: 'string', format: 'uuid' } },
        { name: 'date', in: 'query', description: 'Фильтр по дате начала YYYY-MM-DD', schema: { type: 'string', format: 'date' } },
        { name: 'account_id', in: 'query', description: 'Фильтр по клиенту (только персонал)', schema: { type: 'string', format: 'uuid' } }, P('Limit'), P('Offset')],
      responses: { 200: ok('Бронирования (без услуг)', arr(ref('Booking'))), ...errors([400, 401, 403]) } },
    post: { tags: ['Bookings'], summary: 'Создание бронирования', description: 'USER, OPERATOR, ADMIN. Проверяет рабочие часы (09:00–22:00), время не в прошлом, доступность зала, отсутствие пересечений с другими бронированиями, фиксирует цены; статус NEW.', parameters: secured,
      requestBody: body('BookingCreate', 'Зал, дата, время и услуги'),
      responses: { 201: ok('Бронирование создано', ref('Booking')), ...errors([400, 401, 403, 404, 409]) } } },
  '/bookings/{id}': {
    get: { tags: ['Bookings'], summary: 'Карточка бронирования', description: 'USER — только своё (чужое → 403); персонал — любое.', parameters: [...secured, P('IdPath')],
      responses: { 200: ok('Бронирование с услугами', ref('Booking')), ...errors([400, 401, 403, 404]) } },
    patch: { tags: ['Bookings'], summary: 'Изменение бронирования / смена статуса', description: 'USER: отмена своей брони до её начала и правка комментария. Персонал: продвижение статуса NEW → CONFIRMED → COMPLETED, отмена.', parameters: [...secured, P('IdPath')],
      requestBody: body('BookingUpdate', 'Изменяемые поля'),
      responses: { 200: ok('Обновлённое бронирование', ref('Booking')), ...errors([400, 401, 403, 404, 409]) } },
    delete: { tags: ['Bookings'], summary: 'Удаление бронирования', description: 'Только ADMIN. Услуги удаляются каскадно.', parameters: [...secured, P('IdPath')],
      responses: { 204: { description: 'Удалено, тело ответа пустое' }, ...errors([400, 401, 403, 404]) } } },

  '/users': { get: { tags: ['Users'], summary: 'Список клиентов', description: 'OPERATOR, ADMIN.',
    parameters: [...secured, { name: 'blocked', in: 'query', description: 'Фильтр по блокировке', schema: { type: 'boolean' } }, P('Limit'), P('Offset')],
    responses: { 200: ok('Клиенты', arr(ref('Account'))), ...errors([400, 401, 403]) } } },
  '/users/{id}': {
    get: { tags: ['Users'], summary: 'Карточка клиента', description: 'OPERATOR, ADMIN.', parameters: [...secured, P('IdPath')],
      responses: { 200: ok('Клиент', ref('Account')), ...errors([400, 401, 403, 404]) } },
    patch: { tags: ['Users'], summary: 'Редактирование / блокировка клиента', description: 'OPERATOR — full_name, phone; ADMIN — ещё и is_blocked.', parameters: [...secured, P('IdPath')],
      requestBody: body('AccountUpdate', 'Изменяемые поля'),
      responses: { 200: ok('Обновлённый клиент', ref('Account')), ...errors([400, 401, 403, 404]) } } },

  '/operators': {
    get: { tags: ['Operators'], summary: 'Список операторов', description: 'Только ADMIN.',
      parameters: [...secured, { name: 'blocked', in: 'query', description: 'Фильтр по блокировке', schema: { type: 'boolean' } }, P('Limit'), P('Offset')],
      responses: { 200: ok('Операторы', arr(ref('Account'))), ...errors([400, 401, 403]) } },
    post: { tags: ['Operators'], summary: 'Создание оператора', description: 'Только ADMIN. Email считается подтверждённым.', parameters: secured,
      requestBody: body('OperatorCreate', 'Данные оператора'),
      responses: { 201: ok('Оператор создан', ref('Account')), ...errors([400, 401, 403, 409]) } } },
  '/operators/{id}': {
    get: { tags: ['Operators'], summary: 'Карточка оператора', description: 'Только ADMIN.', parameters: [...secured, P('IdPath')],
      responses: { 200: ok('Оператор', ref('Account')), ...errors([400, 401, 403, 404]) } },
    patch: { tags: ['Operators'], summary: 'Редактирование / блокировка оператора', description: 'Только ADMIN.', parameters: [...secured, P('IdPath')],
      requestBody: body('AccountUpdate', 'Изменяемые поля'),
      responses: { 200: ok('Обновлённый оператор', ref('Account')), ...errors([400, 401, 403, 404]) } } },

  '/statistics': { get: { tags: ['Statistics'], summary: 'Отчёт по бронированиям, загрузке залов и выручке', description: 'Только ADMIN. Период по умолчанию — последние 30 дней.',
    parameters: [...secured, { name: 'from', in: 'query', description: 'Начало периода YYYY-MM-DD', schema: { type: 'string', format: 'date' } },
      { name: 'to', in: 'query', description: 'Конец периода YYYY-MM-DD (включительно)', schema: { type: 'string', format: 'date' } }],
    responses: { 200: ok('Статистика', ref('Statistics')), ...errors([400, 401, 403]) } } },
};

const spec = {
  openapi: '3.0.3',
  info: {
    title: 'API информационной системы «Фотостудия»',
    version: '1.0.0',
    description: 'Серверное ПО ИС «Фотостудия» (лабораторные работы №4–5, ТРПО). Аутентификация — заголовок X-User-Id (UUID из POST /auth/login). ' +
      'Роли: GUEST, USER, OPERATOR, ADMIN. Ограничение: 30 запросов в минуту на клиента (429). Ошибки возвращаются в формате {"error":{"code","message"}}.',
  },
  servers: [{ url: '/api/v1', description: 'Текущий сервер (локальный или облачный Render)' }],
  tags: ['Auth', 'Account', 'Halls', 'Services', 'Bookings', 'Users', 'Operators', 'Statistics'].map((name) => ({ name })),
  paths,
  components: { schemas, parameters },
};

function writeOpenapiFile(file = path.join(__dirname, '..', '..', 'openapi.yaml')) {
  fs.writeFileSync(file, YAML.stringify(spec, { lineWidth: 0 }), 'utf8');
  return file;
}

module.exports = { spec, writeOpenapiFile };
