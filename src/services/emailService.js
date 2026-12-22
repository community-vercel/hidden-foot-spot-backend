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
      family: env.email.family || undefined,
      connectionTimeout: env.email.connectionTimeoutMs,
      greetingTimeout: env.email.greetingTimeoutMs,
      socketTimeout: env.email.socketTimeoutMs,
      tls: { rejectUnauthorized: env.email.rejectUnauthorized },
      logger: env.email.debug ? console : false,
      debug: env.email.debug,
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
  if (!isConfigured()) {
    if (!env.isProduction) {
      console.log(`[email:dev] To: ${to}\nSubject: ${subject}\n${text}`);
      return { delivered: false, preview: true };
    }
    throw new Error('SMTP is not configured');
  }

  const transport = getTransporter();
  console.log(
    `[email] sending to=${to} from=${env.email.from} host=${env.email.host} port=${env.email.port} secure=${env.email.secure}`,
  );
  try {
    const info = await transport.sendMail({ from: env.email.from, to, subject, text, html });
    console.log(`[email] sent messageId=${info.messageId || 'none'} response=${info.response || ''}`);
  } catch (error) {
    console.error(
      `[email] send failed host=${env.email.host} port=${env.email.port} secure=${env.email.secure} family=${env.email.family} code=${error.code || 'none'} message=${error.message}`,
    );
    throw error;
  }
  return { delivered: true, preview: false };
};

module.exports = { sendEmail, isConfigured };
