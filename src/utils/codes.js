'use strict';

const crypto = require('crypto');

const randomBlock = (length) =>
  crypto.randomBytes(length).toString('hex').toUpperCase().slice(0, length);

const reservationCode = () => `HFS-R-${randomBlock(6)}`;
const eventBookingCode = () => `HFS-E-${randomBlock(6)}`;

module.exports = { reservationCode, eventBookingCode };
