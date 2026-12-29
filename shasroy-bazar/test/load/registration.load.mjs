// Load test for registration and login, on your own computer only.
//
//   1. start the built backend with high request limits and a separate email folder:
//      REGISTER_EMAILS_PER_HOUR=100000 REGISTER_TRIES_PER_MINUTE=100000 MAIL_OUTBOX_DIR=dev-mails/load npm run start:prod
//   2. in a second terminal: MAIL_OUTBOX_DIR=dev-mails/load node test/load/registration.load.mjs 1 5 10 25 50
//
// The numbers are the users working at the same time in each stage.
// Use a test database: every request creates a real row in it.
import fs from 'node:fs';
import path from 'node:path';

const api = process.env.API_URL || 'http://localhost:3000';
const folder = process.env.MAIL_OUTBOX_DIR || 'dev-mails';
const perUser = Number(process.env.REQUESTS_PER_USER || 8);
const stages = process.argv.slice(2).map(Number);

if (!['localhost', '127.0.0.1'].includes(new URL(api).hostname)) {
  console.log('This script only runs against your own computer.');
  process.exit(1);
}

async function post(url, body) {
  const started = performance.now();
  let status = 0;
  let data = {};
  try {
    const res = await fetch(api + url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    status = res.status;
    data = await res.json();
  } catch {
    // status 0 = no answer
  }
  return { status, data, ms: performance.now() - started };
}

// `users` workers take jobs from one list until it is empty
async function run(name, users, jobs, work) {
  const waiting = [...jobs];
  const results = [];
  const started = performance.now();
  await Promise.all(Array.from({ length: users }, async () => {
    while (waiting.length > 0) results.push(await work(waiting.shift()));
  }));
  const seconds = (performance.now() - started) / 1000;
  const times = results.map((r) => r.ms).sort((a, b) => a - b);
  const at = (part) => Math.round(times[Math.min(times.length - 1, Math.ceil(times.length * part) - 1)]);
  console.log([
    name.padEnd(9), String(users).padStart(5), String(results.length).padStart(8), (results.length / seconds).toFixed(1).padStart(7),
    String(Math.round(times.reduce((a, b) => a + b, 0) / times.length)).padStart(7), String(at(0.95)).padStart(7), String(at(0.99)).padStart(7),
    `${((results.filter((r) => r.status !== 201).length / results.length) * 100).toFixed(1)}%`.padStart(7),
  ].join(' '));
}

function readCodes() {
  const codes = new Map();
  for (const file of fs.readdirSync(folder)) {
    const text = fs.readFileSync(path.join(folder, file), 'utf8');
    codes.set(text.match(/^To: (.+)$/m)[1], text.match(/code is (\d+)/)[1]);
  }
  return codes;
}

let next = Date.now() % 100000000;
console.log('step      users requests   req/s  avg ms  p95 ms  p99 ms  errors');
for (const users of stages) {
  const people = Array.from({ length: Math.max(20, users * perUser) }, () => {
    next += 1;
    const number = String(next % 100000000).padStart(8, '0');
    return { fullName: 'Load Test', mobileNumber: `019${number}`, email: `load${number}@example.com`, dateOfBirth: '1995-05-05', pin: '739164', termsConsent: true };
  });
  await run('register', users, people, async (person) => {
    const res = await post('/auth/register', person);
    person.registrationId = res.data.registrationId;
    return res;
  });
  const codes = readCodes();
  await run('verify', users, people, (p) => post('/auth/register/verify', { registrationId: p.registrationId, code: codes.get(p.email) }));
  await run('login', users, people, (p) => post('/auth/login', { mobileNumber: p.mobileNumber, pin: p.pin }));
}
