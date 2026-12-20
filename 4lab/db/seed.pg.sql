/* ============================================================
   seed.pg.sql — начальное заполнение БД (PostgreSQL)
   Пароли: admin — Admin12345!, operator — Oper12345!, клиенты — User12345!
   (в БД хранятся только bcrypt-хеши). Повторный запуск безопасен.
   ============================================================ */
INSERT INTO photostudio.hall_statuses (code, name) VALUES
 ('AVAILABLE',   'Доступен'),
 ('MAINTENANCE', 'На обслуживании'),
 ('CLOSED',      'Закрыт')
ON CONFLICT (code) DO NOTHING;

INSERT INTO photostudio.booking_statuses (code, name) VALUES
 ('NEW',       'Новое'),
 ('CONFIRMED', 'Подтверждено'),
 ('COMPLETED', 'Выполнено'),
 ('CANCELLED', 'Отменено')
ON CONFLICT (code) DO NOTHING;

INSERT INTO photostudio.accounts
 (id, email, password_hash, full_name, phone, role, email_confirmed, is_logged_in, is_blocked) VALUES
 ('11111111-1111-4111-8111-111111111101', 'admin@photostudio.example',
  '$2a$10$z1PHkuhc3txEkSkxWJoRkefl5ID2M.HUO.8eqmEAxC773hhVvo56C',
  'Администратор Системы', '+375291000001', 'ADMIN', TRUE, FALSE, FALSE),
 ('22222222-2222-4222-8222-222222222201', 'operator@photostudio.example',
  '$2a$10$x2U1odMSTUqOfY.5u8Hl8OmSc8DuiYigFm8jJLuFH2YmYWqOrMg.W',
  'Оператор Смены', '+375291000002', 'OPERATOR', TRUE, FALSE, FALSE),
 ('44444444-4444-4444-8444-444444444401', 'ivanov@photostudio.example',
  '$2a$10$/xY70ciVMVBWCrIKc.WzfuHTdHunb19Wm4KtZtcWLRNrROH21VPEe',
  'Иванов Иван Иванович', '+375291000003', 'USER', TRUE, FALSE, FALSE),
 ('44444444-4444-4444-8444-444444444402', 'petrova@photostudio.example',
  '$2a$10$/xY70ciVMVBWCrIKc.WzfuHTdHunb19Wm4KtZtcWLRNrROH21VPEe',
  'Петрова Анна Сергеевна', '+375291000004', 'USER', TRUE, FALSE, FALSE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO photostudio.halls (id, status_id, name, description, area_m2, capacity, price_per_hour)
SELECT v.id::uuid, s.id, v.name, v.descr, v.area::smallint, v.cap::smallint, v.price::numeric
FROM (VALUES
 ('cccccccc-0000-4000-8000-000000000001', 'AVAILABLE',   'Белый лофт',      'Светлый зал с белым циклорамой и окнами в пол',        60, 10, 35.00),
 ('cccccccc-0000-4000-8000-000000000002', 'AVAILABLE',   'Чёрный куб',      'Тёмный зал для студийного и контрастного света',       45,  8, 30.00),
 ('cccccccc-0000-4000-8000-000000000003', 'AVAILABLE',   'Интерьерный зал', 'Три интерьерные локации: гостиная, кухня, спальня',    80, 15, 45.00),
 ('cccccccc-0000-4000-8000-000000000004', 'MAINTENANCE', 'Зимний сад',      'Зал с растениями и естественным светом (идёт ремонт)', 70, 12, 40.00)
) AS v(id, st, name, descr, area, cap, price)
JOIN photostudio.hall_statuses s ON s.code = v.st
ON CONFLICT (id) DO NOTHING;

INSERT INTO photostudio.additional_services (id, name, description, price, is_available) VALUES
 ('dddddddd-0000-4000-8000-000000000001', 'Импульсный свет (комплект)', 'Три моноблока с софтбоксами',          15.00, TRUE),
 ('dddddddd-0000-4000-8000-000000000002', 'Бумажный фон',               'Цветной фон 2,7 × 11 м, цена за рулон', 12.00, TRUE),
 ('dddddddd-0000-4000-8000-000000000003', 'Визажист',                   'Работа визажиста, цена за час',         30.00, TRUE),
 ('dddddddd-0000-4000-8000-000000000004', 'Фотограф',                   'Работа фотографа студии, цена за час',  50.00, TRUE),
 ('dddddddd-0000-4000-8000-000000000005', 'Дым-машина',                 'Генератор дыма',                        10.00, TRUE),
 ('dddddddd-0000-4000-8000-000000000006', 'Реквизит (набор)',           'Мебель и декор для съёмки',             20.00, FALSE)
ON CONFLICT (id) DO NOTHING;

/* ---------- демонстрационные бронирования (даты относительно сегодняшнего дня) ---------- */
INSERT INTO photostudio.bookings (id, account_id, hall_id, status_id, start_at, end_at, price_per_hour, comment)
SELECT v.id::uuid, v.acc::uuid, v.hall::uuid, s.id,
       d.today + make_interval(days => v.day_shift, hours => v.h_from),
       d.today + make_interval(days => v.day_shift, hours => v.h_to),
       v.price::numeric, v.comment
FROM (SELECT date_trunc('day', now() AT TIME ZONE 'utc') AS today) d,
     (VALUES
 ('eeeeeeee-0000-4000-8000-000000000001', '44444444-4444-4444-8444-444444444401', 'cccccccc-0000-4000-8000-000000000001', 'COMPLETED', -3, 12, 14, 35.00, 'Семейная фотосессия'),
 ('eeeeeeee-0000-4000-8000-000000000002', '44444444-4444-4444-8444-444444444402', 'cccccccc-0000-4000-8000-000000000002', 'COMPLETED', -1, 15, 18, 30.00, 'Портретная съёмка'),
 ('eeeeeeee-0000-4000-8000-000000000003', '44444444-4444-4444-8444-444444444401', 'cccccccc-0000-4000-8000-000000000003', 'CONFIRMED',  2, 10, 13, 45.00, 'Съёмка lookbook')
) AS v(id, acc, hall, st, day_shift, h_from, h_to, price, comment)
JOIN photostudio.booking_statuses s ON s.code = v.st
ON CONFLICT (id) DO NOTHING;

INSERT INTO photostudio.booking_services (booking_id, service_id, quantity, unit_price) VALUES
 ('eeeeeeee-0000-4000-8000-000000000001', 'dddddddd-0000-4000-8000-000000000001', 1, 15.00),
 ('eeeeeeee-0000-4000-8000-000000000002', 'dddddddd-0000-4000-8000-000000000003', 3, 30.00),
 ('eeeeeeee-0000-4000-8000-000000000002', 'dddddddd-0000-4000-8000-000000000002', 1, 12.00),
 ('eeeeeeee-0000-4000-8000-000000000003', 'dddddddd-0000-4000-8000-000000000004', 3, 50.00)
ON CONFLICT (booking_id, service_id) DO NOTHING;
