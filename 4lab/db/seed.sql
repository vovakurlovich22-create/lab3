/* ============================================================
   seed.sql — начальное заполнение БД PhotostudioDB
   Пароли: admin — Admin12345!, operator — Oper12345!, клиенты — User12345!
   (в БД хранятся только bcrypt-хеши)
   ============================================================ */
USE PhotostudioDB;
GO

INSERT INTO photostudio.hall_statuses (code, name) VALUES
 ('AVAILABLE',   N'Доступен'),
 ('MAINTENANCE', N'На обслуживании'),
 ('CLOSED',      N'Закрыт');

INSERT INTO photostudio.booking_statuses (code, name) VALUES
 ('NEW',       N'Новое'),
 ('CONFIRMED', N'Подтверждено'),
 ('COMPLETED', N'Выполнено'),
 ('CANCELLED', N'Отменено');

INSERT INTO photostudio.accounts
 (id, email, password_hash, full_name, phone, role, email_confirmed, is_logged_in, is_blocked) VALUES
 ('11111111-1111-4111-8111-111111111101', N'admin@photostudio.example',
  N'$2a$10$z1PHkuhc3txEkSkxWJoRkefl5ID2M.HUO.8eqmEAxC773hhVvo56C',
  N'Администратор Системы', N'+375291000001', 'ADMIN', 1, 0, 0),
 ('22222222-2222-4222-8222-222222222201', N'operator@photostudio.example',
  N'$2a$10$x2U1odMSTUqOfY.5u8Hl8OmSc8DuiYigFm8jJLuFH2YmYWqOrMg.W',
  N'Оператор Смены', N'+375291000002', 'OPERATOR', 1, 0, 0),
 ('44444444-4444-4444-8444-444444444401', N'ivanov@photostudio.example',
  N'$2a$10$/xY70ciVMVBWCrIKc.WzfuHTdHunb19Wm4KtZtcWLRNrROH21VPEe',
  N'Иванов Иван Иванович', N'+375291000003', 'USER', 1, 0, 0),
 ('44444444-4444-4444-8444-444444444402', N'petrova@photostudio.example',
  N'$2a$10$/xY70ciVMVBWCrIKc.WzfuHTdHunb19Wm4KtZtcWLRNrROH21VPEe',
  N'Петрова Анна Сергеевна', N'+375291000004', 'USER', 1, 0, 0);

INSERT INTO photostudio.halls (id, status_id, name, description, area_m2, capacity, price_per_hour)
SELECT v.id, s.id, v.name, v.descr, v.area, v.cap, v.price
FROM (VALUES
 ('cccccccc-0000-4000-8000-000000000001', 'AVAILABLE',   N'Белый лофт',      N'Светлый зал с белым циклорамой и окнами в пол',           60, 10, 35.00),
 ('cccccccc-0000-4000-8000-000000000002', 'AVAILABLE',   N'Чёрный куб',      N'Тёмный зал для студийного и контрастного света',          45,  8, 30.00),
 ('cccccccc-0000-4000-8000-000000000003', 'AVAILABLE',   N'Интерьерный зал', N'Три интерьерные локации: гостиная, кухня, спальня',       80, 15, 45.00),
 ('cccccccc-0000-4000-8000-000000000004', 'MAINTENANCE', N'Зимний сад',      N'Зал с растениями и естественным светом (идёт ремонт)',    70, 12, 40.00)
) AS v(id, st, name, descr, area, cap, price)
JOIN photostudio.hall_statuses s ON s.code = v.st;

INSERT INTO photostudio.additional_services (id, name, description, price, is_available) VALUES
 ('dddddddd-0000-4000-8000-000000000001', N'Импульсный свет (комплект)', N'Три моноблока с софтбоксами',          15.00, 1),
 ('dddddddd-0000-4000-8000-000000000002', N'Бумажный фон',               N'Цветной фон 2,7 × 11 м, цена за рулон', 12.00, 1),
 ('dddddddd-0000-4000-8000-000000000003', N'Визажист',                   N'Работа визажиста, цена за час',         30.00, 1),
 ('dddddddd-0000-4000-8000-000000000004', N'Фотограф',                   N'Работа фотографа студии, цена за час',  50.00, 1),
 ('dddddddd-0000-4000-8000-000000000005', N'Дым-машина',                 N'Генератор дыма',                        10.00, 1),
 ('dddddddd-0000-4000-8000-000000000006', N'Реквизит (набор)',           N'Мебель и декор для съёмки',             20.00, 0);

/* ---------- демонстрационные бронирования ---------- */
DECLARE @today DATETIME2(0) = CAST(CAST(SYSUTCDATETIME() AS DATE) AS DATETIME2(0));

INSERT INTO photostudio.bookings (id, account_id, hall_id, status_id, start_at, end_at, price_per_hour, comment)
SELECT 'eeeeeeee-0000-4000-8000-000000000001', '44444444-4444-4444-8444-444444444401',
       'cccccccc-0000-4000-8000-000000000001', s.id,
       DATEADD(HOUR, 12, DATEADD(DAY, -3, @today)), DATEADD(HOUR, 14, DATEADD(DAY, -3, @today)), 35.00, N'Семейная фотосессия'
FROM photostudio.booking_statuses s WHERE s.code = 'COMPLETED';

INSERT INTO photostudio.bookings (id, account_id, hall_id, status_id, start_at, end_at, price_per_hour, comment)
SELECT 'eeeeeeee-0000-4000-8000-000000000002', '44444444-4444-4444-8444-444444444402',
       'cccccccc-0000-4000-8000-000000000002', s.id,
       DATEADD(HOUR, 15, DATEADD(DAY, -1, @today)), DATEADD(HOUR, 18, DATEADD(DAY, -1, @today)), 30.00, N'Портретная съёмка'
FROM photostudio.booking_statuses s WHERE s.code = 'COMPLETED';

INSERT INTO photostudio.bookings (id, account_id, hall_id, status_id, start_at, end_at, price_per_hour, comment)
SELECT 'eeeeeeee-0000-4000-8000-000000000003', '44444444-4444-4444-8444-444444444401',
       'cccccccc-0000-4000-8000-000000000003', s.id,
       DATEADD(HOUR, 10, DATEADD(DAY, 2, @today)), DATEADD(HOUR, 13, DATEADD(DAY, 2, @today)), 45.00, N'Съёмка lookbook'
FROM photostudio.booking_statuses s WHERE s.code = 'CONFIRMED';

INSERT INTO photostudio.booking_services (booking_id, service_id, quantity, unit_price) VALUES
 ('eeeeeeee-0000-4000-8000-000000000001', 'dddddddd-0000-4000-8000-000000000001', 1, 15.00),
 ('eeeeeeee-0000-4000-8000-000000000002', 'dddddddd-0000-4000-8000-000000000003', 3, 30.00),
 ('eeeeeeee-0000-4000-8000-000000000002', 'dddddddd-0000-4000-8000-000000000002', 1, 12.00),
 ('eeeeeeee-0000-4000-8000-000000000003', 'dddddddd-0000-4000-8000-000000000004', 3, 50.00);
GO
