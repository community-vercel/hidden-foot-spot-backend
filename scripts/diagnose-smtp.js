'use strict';

// Diagnose SMTP settings: DNS, TCP reachability, TLS cert and login.
// Usage: node scripts/diagnose-smtp.js

const dns = require('dns').promises;
const net = require('net');
const tls = require('tls');
const env = require('../src/config/env');
const nodemailer = require('nodemailer');

const host = env.email.host;
const user = env.email.user;
const pass = env.email.pass;

const log = (msg) => console.log(msg);

const connectTcp = (port, timeoutMs = 8000) =>
  new Promise((resolve) => {
    const started = Date.now();
    const socket = net.createConnection({ host, port });
    const done = (ok, error) => {
      socket.destroy();
      resolve({ ok, error, ms: Date.now() - started });
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false, 'timeout'));
    socket.once('error', (err) => done(false, err.code || err.message));
  });

const checkTls = (port, timeoutMs = 8000) =>
  new Promise((resolve) => {
    const socket = tls.connect({
      host,
      port,
      servername: host,
      rejectUnauthorized: false,
      timeout: timeoutMs,
    });
    socket.once('secureConnect', () => {
      const cert = socket.getPeerCertificate();
      const subject = cert && cert.subject ? cert.subject.CN : '';
      const san = cert ? cert.subjectaltname : '';
      socket.destroy();
      resolve({ ok: true, subject, san });
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve({ ok: false, error: 'timeout' });
    });
    socket.once('error', (err) => {
      socket.destroy();
      resolve({ ok: false, error: err.code || err.message });
    });
  });

const verifyLogin = (port, secure) =>
  new Promise((resolve) => {
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: user ? { user, pass } : undefined,
      family: env.email.family || undefined,
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
      tls: { rejectUnauthorized: env.email.rejectUnauthorized },
    });
    const started = Date.now();
    transporter
      .verify()
      .then(() => resolve({ ok: true, ms: Date.now() - started }))
      .catch((err) =>
        resolve({
          ok: false,
          code: err.code || 'none',
          response: err.response || '',
          message: err.message,
          ms: Date.now() - started,
        }),
      );
  });

const main = async () => {
  log('==== SMTP diagnose ====');
  log(`host=${host || '(empty)'} port=${env.email.port} secure=${env.email.secure}`);
  log(`user=${user || '(empty)'} pass=${pass ? 'set' : 'EMPTY'} from=${env.email.from}`);
  log(`tlsRejectUnauthorized=${env.email.rejectUnauthorized} family=${env.email.family}`);
  log('');

  if (!host) {
    log('SMTP_HOST is empty. Set it in .env.');
    return;
  }

  try {
    const records = await dns.lookup(host, { all: true });
    log(`DNS ${host} -> ${records.map((r) => `${r.address} (IPv${r.family})`).join(', ')}`);
  } catch (err) {
    log(`DNS lookup failed: ${err.message}`);
    return;
  }

  const ports = [
    [465, true],
    [587, false],
    [2525, false],
  ];

  for (const [port, secure] of ports) {
    log('');
    log(`---- Port ${port} (secure=${secure}) ----`);
    const tcp = await connectTcp(port);
    if (!tcp.ok) {
      log(`TCP connect: FAIL (${tcp.error}) after ${tcp.ms}ms`);
      log('  This port is blocked or the mail server is not listening on it.');
      continue;
    }
    log(`TCP connect: OK in ${tcp.ms}ms`);

    if (port === 465) {
      const cert = await checkTls(port);
      if (cert.ok) {
        log(`TLS cert: CN=${cert.subject}`);
        log(`TLS SAN: ${cert.san}`);
        const names = (cert.san || '').split(',').map((s) => s.replace(/^DNS:/, '').trim());
        if (!names.includes(host)) {
          log(`  WARNING: cert does not cover ${host}. Set SMTP_TLS_REJECT_UNAUTHORIZED=false or fix the cert.`);
        }
      } else {
        log(`TLS handshake: FAIL (${cert.error})`);
      }
    }

    const auth = await verifyLogin(port, secure);
    if (auth.ok) {
      log(`Login: OK in ${auth.ms}ms`);
    } else {
      log(`Login: FAIL code=${auth.code} in ${auth.ms}ms`);
      log(`  message: ${auth.message}`);
      if (auth.response) log(`  response: ${auth.response}`);
    }
  }

  log('');
  log('==== Done ====');
};

main().catch((err) => {
  console.error('Diagnose script error:', err);
  process.exit(1);
});
