const express = require('express');
const { authorize } = require('../middleware/authAndForbidden');
const { asyncHandler: h } = require('../utils/errors');
const auth = require('../controllers/auth.controller');
const halls = require('../controllers/halls.controller');
const services = require('../controllers/services.controller');
const bookings = require('../controllers/bookings.controller');
const { users, operators } = require('../controllers/accounts.controller');
const stats = require('../controllers/statistics.controller');

const r = express.Router();
const ALL_AUTH = ['USER', 'OPERATOR', 'ADMIN'];

// ---- Auth (гость) ----
r.post('/auth/register', authorize('GUEST'), h(auth.register));
r.post('/auth/confirm-email', authorize('GUEST'), h(auth.confirmEmail));
r.post('/auth/login', authorize('GUEST'), h(auth.login));
r.post('/auth/password-reset/request', authorize('GUEST'), h(auth.passwordResetRequest));
r.post('/auth/password-reset', authorize('GUEST'), h(auth.passwordReset));
// ---- Auth / Account (авторизованные) ----
r.post('/auth/logout', authorize(...ALL_AUTH), h(auth.logout));
r.get('/account', authorize(...ALL_AUTH), h(auth.getAccount));

// ---- Залы ----
r.get('/halls', authorize('ANY'), h(halls.listHalls));
r.get('/halls/:id', authorize('ANY'), h(halls.getHall));
r.get('/halls/:id/slots', authorize('ANY'), h(halls.getSlots));
r.post('/halls', authorize('ADMIN'), h(halls.createHall));
r.patch('/halls/:id', authorize('OPERATOR', 'ADMIN'), h(halls.updateHall));
r.delete('/halls/:id', authorize('ADMIN'), h(halls.deleteHall));

// ---- Дополнительные услуги ----
r.get('/services', authorize('ANY'), h(services.listServices));
r.post('/services', authorize('ADMIN'), h(services.createService));
r.patch('/services/:id', authorize('OPERATOR', 'ADMIN'), h(services.updateService));
r.delete('/services/:id', authorize('ADMIN'), h(services.deleteService));

// ---- Бронирования ----
r.get('/bookings', authorize(...ALL_AUTH), h(bookings.listBookings));
r.get('/bookings/:id', authorize(...ALL_AUTH), h(bookings.getBooking));
r.post('/bookings', authorize(...ALL_AUTH), h(bookings.createBooking));
r.patch('/bookings/:id', authorize(...ALL_AUTH), h(bookings.updateBooking));
r.delete('/bookings/:id', authorize('ADMIN'), h(bookings.deleteBooking));

// ---- Клиенты ----
r.get('/users', authorize('OPERATOR', 'ADMIN'), h(users.list));
r.get('/users/:id', authorize('OPERATOR', 'ADMIN'), h(users.get));
r.patch('/users/:id', authorize('OPERATOR', 'ADMIN'), h(users.update));

// ---- Операторы ----
r.get('/operators', authorize('ADMIN'), h(operators.list));
r.get('/operators/:id', authorize('ADMIN'), h(operators.get));
r.post('/operators', authorize('ADMIN'), h(operators.create));
r.patch('/operators/:id', authorize('ADMIN'), h(operators.update));

// ---- Статистика ----
r.get('/statistics', authorize('ADMIN'), h(stats.getStatistics));

module.exports = r;
