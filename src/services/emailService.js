'use strict';

const nodemailer = require('nodemailer');
const env = require('../config/env');

let transporter = null;

const isConfigured = () => Boolean(env.email.host);

const getTransporter = () => {
  if (!isConfigured()) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.email.host,
      port: env.email.port,
      secure: env.email.secure,
      auth: env.email.user
        ? { user: env.email.user, pass: env.email.pass }
        : undefined,
    });
  }
  return transporter;
};

/**
 * Send a plain-text + HTML email. In development, when SMTP is not configured,
 * the message is written to the server log and `delivered: false` is returned
 * so the caller can show a preview link instead.
 */
const sendEmail = async ({ to, subject, text, html }) => {
  const transport = getTransporter();
  if (!transport) {
    if (!env.isProduction) {
      console.log(`[email:dev] To: ${to}\nSubject: ${subject}\n${text}`);
      return { delivered: false, preview: true };
    }
    throw new Error('SMTP is not configured');
  }

  await transport.sendMail({ from: env.email.from, to, subject, text, html });
  return { delivered: true, preview: false };
};

module.exports = { sendEmail, isConfigured };
