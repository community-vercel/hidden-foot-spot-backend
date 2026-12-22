'use strict';

const nodemailer = require('nodemailer');
const env = require('../config/env');

let transporter = null;

const isConfigured = () => Boolean(env.email.host || env.email.brevoApiKey);

const parseFrom = () => {
  const raw = env.email.from || '';
  const match = raw.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  if (match) return { name: match[1] || undefined, email: match[2] };
  return { email: raw.trim() };
};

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
    });
  }
  return transporter;
};

/** Send one email through Brevo's HTTPS API. Uses port 443, so no SMTP port is needed. */
const sendViaBrevo = async ({ to, subject, text, html }) => {
  let response;
  try {
    response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'api-key': env.email.brevoApiKey,
      },
      body: JSON.stringify({
        sender: parseFrom(),
        to: [{ email: to }],
        subject,
        htmlContent: html,
        textContent: text,
      }),
      signal: AbortSignal.timeout(env.email.connectionTimeoutMs),
    });
  } catch (error) {
    console.error(
      `[email] Brevo API request failed code=${error.name || 'none'} message=${error.message}`,
    );
    throw error;
  }

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    console.error(
      `[email] Brevo API rejected the message status=${response.status} body=${body.slice(0, 300)}`,
    );
    throw new Error(`Brevo API error ${response.status}`);
  }
  return { delivered: true, preview: false };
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

  if (env.email.brevoApiKey) {
    return sendViaBrevo({ to, subject, text, html });
  }

  const transport = getTransporter();
  try {
    await transport.sendMail({ from: env.email.from, to, subject, text, html });
  } catch (error) {
    console.error(
      `[email] send failed host=${env.email.host} port=${env.email.port} secure=${env.email.secure} family=${env.email.family} code=${error.code || 'none'} message=${error.message}`,
    );
    throw error;
  }
  return { delivered: true, preview: false };
};

module.exports = { sendEmail, isConfigured };
