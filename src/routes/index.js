'use strict';

const express = require('express');
const authRoutes = require('./authRoutes');
const userRoutes = require('./userRoutes');
const restaurantRoutes = require('./restaurantRoutes');
const eventRoutes = require('./eventRoutes');
const bookingRoutes = require('./bookingRoutes');
const reservationRoutes = require('./reservationRoutes');
const notificationRoutes = require('./notificationRoutes');
const ownerRoutes = require('./ownerRoutes');
const adminRoutes = require('./adminRoutes');
const publicRoutes = require('./publicRoutes');
const onboardingRoutes = require('./onboardingRoutes');

const router = express.Router();

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/restaurants', restaurantRoutes);
router.use('/events', eventRoutes);
router.use('/event-bookings', bookingRoutes);
router.use('/reservations', reservationRoutes);
router.use('/notifications', notificationRoutes);
router.use('/owner', ownerRoutes);
router.use('/admin', adminRoutes);
router.use('/onboarding', onboardingRoutes);
router.use('/', publicRoutes);

module.exports = router;
