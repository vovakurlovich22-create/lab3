/* ============================================================
   Лабораторная работа №5. ИС «Фотостудия»
   schema.pg.sql — схема БД для облачной СУБД PostgreSQL (Render)
   Аналог schema.sql (MS SQL Server), структура в 3НФ сохранена.
   Скрипт можно запускать повторно (IF NOT EXISTS).
   ============================================================ */
CREATE SCHEMA IF NOT EXISTS photostudio;

/* ---------- справочник статусов зала ---------- */
CREATE TABLE IF NOT EXISTS photostudio.hall_statuses (
    id   INT GENERATED ALWAYS AS IDENTITY CONSTRAINT pk_hall_statuses PRIMARY KEY,
    code VARCHAR(20) NOT NULL CONSTRAINT uq_hall_statuses_code UNIQUE,
    name VARCHAR(50) NOT NULL
);

/* ---------- справочник статусов бронирования ---------- */
CREATE TABLE IF NOT EXISTS photostudio.booking_statuses (
    id   INT GENERATED ALWAYS AS IDENTITY CONSTRAINT pk_booking_statuses PRIMARY KEY,
    code VARCHAR(20) NOT NULL CONSTRAINT uq_booking_statuses_code UNIQUE,
    name VARCHAR(50) NOT NULL
);

/* ---------- учётные записи (USER / OPERATOR / ADMIN) ---------- */
CREATE TABLE IF NOT EXISTS photostudio.accounts (
    id                UUID NOT NULL CONSTRAINT pk_accounts PRIMARY KEY DEFAULT gen_random_uuid(),
    email             VARCHAR(255) NOT NULL CONSTRAINT uq_accounts_email UNIQUE,
    password_hash     VARCHAR(100) NOT NULL,
    full_name         VARCHAR(150) NOT NULL,
    phone             VARCHAR(20)  NULL,
    role              VARCHAR(10)  NOT NULL
                      CONSTRAINT ck_accounts_role CHECK (role IN ('USER','OPERATOR','ADMIN')),
    email_confirmed   BOOLEAN NOT NULL DEFAULT FALSE,
    is_logged_in      BOOLEAN NOT NULL DEFAULT FALSE,
    is_blocked        BOOLEAN NOT NULL DEFAULT FALSE,
    verification_code VARCHAR(6) NULL,
    created_at        TIMESTAMP(0) NOT NULL DEFAULT (now() AT TIME ZONE 'utc')
);

/* ---------- залы ---------- */
CREATE TABLE IF NOT EXISTS photostudio.halls (
    id             UUID NOT NULL CONSTRAINT pk_halls PRIMARY KEY DEFAULT gen_random_uuid(),
    status_id      INT  NOT NULL CONSTRAINT fk_halls_status REFERENCES photostudio.hall_statuses(id),
    name           VARCHAR(100) NOT NULL CONSTRAINT uq_halls_name UNIQUE,
    description    VARCHAR(500) NULL,
    area_m2        SMALLINT NOT NULL CONSTRAINT ck_halls_area     CHECK (area_m2 BETWEEN 5 AND 1000),
    capacity       SMALLINT NOT NULL CONSTRAINT ck_halls_capacity CHECK (capacity BETWEEN 1 AND 100),
    price_per_hour DECIMAL(10,2) NOT NULL CONSTRAINT ck_halls_price CHECK (price_per_hour > 0)
);

/* ---------- дополнительные услуги и оборудование ---------- */
CREATE TABLE IF NOT EXISTS photostudio.additional_services (
    id           UUID NOT NULL CONSTRAINT pk_services PRIMARY KEY DEFAULT gen_random_uuid(),
    name         VARCHAR(100) NOT NULL CONSTRAINT uq_services_name UNIQUE,
    description  VARCHAR(500) NULL,
    price        DECIMAL(10,2) NOT NULL CONSTRAINT ck_services_price CHECK (price > 0),
    is_available BOOLEAN NOT NULL DEFAULT TRUE
);

/* ---------- бронирования (price_per_hour — цена зала на момент брони) ---------- */
CREATE TABLE IF NOT EXISTS photostudio.bookings (
    id             UUID NOT NULL CONSTRAINT pk_bookings PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id     UUID NOT NULL CONSTRAINT fk_bookings_account REFERENCES photostudio.accounts(id),
    hall_id        UUID NOT NULL CONSTRAINT fk_bookings_hall    REFERENCES photostudio.halls(id),
    status_id      INT  NOT NULL CONSTRAINT fk_bookings_status  REFERENCES photostudio.booking_statuses(id),
    start_at       TIMESTAMP(0) NOT NULL,
    end_at         TIMESTAMP(0) NOT NULL,
    price_per_hour DECIMAL(10,2) NOT NULL CONSTRAINT ck_bookings_price CHECK (price_per_hour > 0),
    comment        VARCHAR(500) NULL,
    created_at     TIMESTAMP(0) NOT NULL DEFAULT (now() AT TIME ZONE 'utc'),
    updated_at     TIMESTAMP(0) NOT NULL DEFAULT (now() AT TIME ZONE 'utc'),
    CONSTRAINT ck_bookings_period CHECK (end_at > start_at)
);

/* ---------- услуги в бронировании (unit_price — цена на момент брони) ---------- */
CREATE TABLE IF NOT EXISTS photostudio.booking_services (
    booking_id UUID NOT NULL CONSTRAINT fk_bs_booking REFERENCES photostudio.bookings(id) ON DELETE CASCADE,
    service_id UUID NOT NULL CONSTRAINT fk_bs_service REFERENCES photostudio.additional_services(id),
    quantity   INT  NOT NULL CONSTRAINT ck_bs_qty   CHECK (quantity BETWEEN 1 AND 20),
    unit_price DECIMAL(10,2) NOT NULL CONSTRAINT ck_bs_price CHECK (unit_price > 0),
    CONSTRAINT pk_booking_services PRIMARY KEY (booking_id, service_id)
);

CREATE INDEX IF NOT EXISTS ix_bookings_hall_period ON photostudio.bookings(hall_id, start_at, end_at);
CREATE INDEX IF NOT EXISTS ix_bookings_account     ON photostudio.bookings(account_id);
CREATE INDEX IF NOT EXISTS ix_bookings_status      ON photostudio.bookings(status_id);
