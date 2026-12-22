'use strict';

// Send a test email with the configured SMTP settings.
// Usage: node scripts/test-email.js you@example.com

const env = require('../src/config/env');
const emailService = require('../src/services/emailService');

const to = process.argv[2];
if (!to) {
  console.error('Usage: node scripts/test-email.js you@example.com');
  process.exit(1);
}

console.log(
  `SMTP host=${env.email.host || '(empty)'} port=${env.email.port} secure=${env.email.secure} user=${env.email.user || '(empty)'} from=${env.email.from}`,
);

emailService
  .sendEmail({
    to,
    subject: 'Hidden Food Spots SMTP test',
    text: 'If you received this email, SMTP is configured correctly.',
    html: '<p>If you received this email, SMTP is configured correctly.</p>',
  })
  .then((result) => {
    if (result.preview) {
      console.log('SMTP is not configured (development). The test message was printed to the log.');
    } else {
      console.log(`Test email sent to ${to}.`);
    }
  })
  .catch((error) => {
    console.error(`Test email failed: ${error.message}`);
    process.exit(1);
  });
