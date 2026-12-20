/* ============================================================
   Лабораторная работа №4. ИС «Фотостудия»
   schema.sql — создание БД, схемы и таблиц (Microsoft SQL Server)
   Запуск: sqlcmd -S localhost -U sa -P <пароль> -i db/schema.sql
   ============================================================ */
USE master;
GO
IF DB_ID(N'PhotostudioDB') IS NULL
    CREATE DATABASE PhotostudioDB;
GO
USE PhotostudioDB;
GO
IF SCHEMA_ID(N'photostudio') IS NULL
    EXEC(N'CREATE SCHEMA photostudio');
GO

/* ---------- очистка (повторный запуск скрипта) ---------- */
IF OBJECT_ID(N'photostudio.booking_services', N'U') IS NOT NULL DROP TABLE photostudio.booking_services;
IF OBJECT_ID(N'photostudio.bookings',         N'U') IS NOT NULL DROP TABLE photostudio.bookings;
IF OBJECT_ID(N'photostudio.additional_services', N'U') IS NOT NULL DROP TABLE photostudio.additional_services;
IF OBJECT_ID(N'photostudio.halls',            N'U') IS NOT NULL DROP TABLE photostudio.halls;
IF OBJECT_ID(N'photostudio.booking_statuses', N'U') IS NOT NULL DROP TABLE photostudio.booking_statuses;
IF OBJECT_ID(N'photostudio.hall_statuses',    N'U') IS NOT NULL DROP TABLE photostudio.hall_statuses;
IF OBJECT_ID(N'photostudio.accounts',         N'U') IS NOT NULL DROP TABLE photostudio.accounts;
GO

/* ---------- справочник статусов зала ---------- */
CREATE TABLE photostudio.hall_statuses (
    id   INT IDENTITY(1,1) CONSTRAINT PK_hall_statuses PRIMARY KEY,
    code VARCHAR(20)  NOT NULL CONSTRAINT UQ_hall_statuses_code UNIQUE,
    name NVARCHAR(50) NOT NULL
);

/* ---------- справочник статусов бронирования ---------- */
CREATE TABLE photostudio.booking_statuses (
    id   INT IDENTITY(1,1) CONSTRAINT PK_booking_statuses PRIMARY KEY,
    code VARCHAR(20)  NOT NULL CONSTRAINT UQ_booking_statuses_code UNIQUE,
    name NVARCHAR(50) NOT NULL
);
GO

/* ---------- учётные записи (USER / OPERATOR / ADMIN) ---------- */
CREATE TABLE photostudio.accounts (
    id                UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_accounts PRIMARY KEY
                                       CONSTRAINT DF_accounts_id DEFAULT NEWID(),
    email             NVARCHAR(255) NOT NULL CONSTRAINT UQ_accounts_email UNIQUE,
    password_hash     NVARCHAR(100) NOT NULL,
    full_name         NVARCHAR(150) NOT NULL,
    phone             NVARCHAR(20)  NULL,
    role              VARCHAR(10)   NOT NULL
                      CONSTRAINT CK_accounts_role CHECK (role IN ('USER','OPERATOR','ADMIN')),
    email_confirmed   BIT NOT NULL CONSTRAINT DF_accounts_confirmed DEFAULT 0,
    is_logged_in      BIT NOT NULL CONSTRAINT DF_accounts_logged    DEFAULT 0,
    is_blocked        BIT NOT NULL CONSTRAINT DF_accounts_blocked   DEFAULT 0,
    verification_code VARCHAR(6) NULL,
    created_at        DATETIME2(0) NOT NULL CONSTRAINT DF_accounts_created DEFAULT SYSUTCDATETIME()
);
GO

/* ---------- залы ---------- */
CREATE TABLE photostudio.halls (
    id             UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_halls PRIMARY KEY
                                    CONSTRAINT DF_halls_id DEFAULT NEWID(),
    status_id      INT NOT NULL CONSTRAINT FK_halls_status REFERENCES photostudio.hall_statuses(id),
    name           NVARCHAR(100) NOT NULL CONSTRAINT UQ_halls_name UNIQUE,
    description    NVARCHAR(500) NULL,
    area_m2        SMALLINT NOT NULL CONSTRAINT CK_halls_area     CHECK (area_m2 BETWEEN 5 AND 1000),
    capacity       SMALLINT NOT NULL CONSTRAINT CK_halls_capacity CHECK (capacity BETWEEN 1 AND 100),
    price_per_hour DECIMAL(10,2) NOT NULL CONSTRAINT CK_halls_price CHECK (price_per_hour > 0)
);
GO

/* ---------- дополнительные услуги и оборудование ---------- */
CREATE TABLE photostudio.additional_services (
    id           UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_services PRIMARY KEY
                                  CONSTRAINT DF_services_id DEFAULT NEWID(),
    name         NVARCHAR(100) NOT NULL CONSTRAINT UQ_services_name UNIQUE,
    description  NVARCHAR(500) NULL,
    price        DECIMAL(10,2) NOT NULL CONSTRAINT CK_services_price CHECK (price > 0),
    is_available BIT NOT NULL CONSTRAINT DF_services_available DEFAULT 1
);
GO

/* ---------- бронирования (price_per_hour — цена зала на момент брони) ---------- */
CREATE TABLE photostudio.bookings (
    id             UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_bookings PRIMARY KEY
                                    CONSTRAINT DF_bookings_id DEFAULT NEWID(),
    account_id     UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_bookings_account REFERENCES photostudio.accounts(id),
    hall_id        UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_bookings_hall    REFERENCES photostudio.halls(id),
    status_id      INT NOT NULL CONSTRAINT FK_bookings_status REFERENCES photostudio.booking_statuses(id),
    start_at       DATETIME2(0) NOT NULL,
    end_at         DATETIME2(0) NOT NULL,
    price_per_hour DECIMAL(10,2) NOT NULL CONSTRAINT CK_bookings_price CHECK (price_per_hour > 0),
    comment        NVARCHAR(500) NULL,
    created_at     DATETIME2(0) NOT NULL CONSTRAINT DF_bookings_created DEFAULT SYSUTCDATETIME(),
    updated_at     DATETIME2(0) NOT NULL CONSTRAINT DF_bookings_updated DEFAULT SYSUTCDATETIME(),
    CONSTRAINT CK_bookings_period CHECK (end_at > start_at)
);
GO

/* ---------- услуги в бронировании (unit_price — цена на момент брони) ---------- */
CREATE TABLE photostudio.booking_services (
    booking_id UNIQUEIDENTIFIER NOT NULL
               CONSTRAINT FK_bs_booking REFERENCES photostudio.bookings(id) ON DELETE CASCADE,
    service_id UNIQUEIDENTIFIER NOT NULL
               CONSTRAINT FK_bs_service REFERENCES photostudio.additional_services(id),
    quantity   INT NOT NULL CONSTRAINT CK_bs_qty   CHECK (quantity BETWEEN 1 AND 20),
    unit_price DECIMAL(10,2) NOT NULL CONSTRAINT CK_bs_price CHECK (unit_price > 0),
    CONSTRAINT PK_booking_services PRIMARY KEY (booking_id, service_id)
);
GO

CREATE INDEX IX_bookings_hall_period ON photostudio.bookings(hall_id, start_at, end_at);
CREATE INDEX IX_bookings_account     ON photostudio.bookings(account_id);
CREATE INDEX IX_bookings_status      ON photostudio.bookings(status_id);
GO
