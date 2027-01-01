// Shasroy Bazar - FR-01..FR-71 API + database audit harness (Release 1, pickup-only).
//
// Runs real HTTP calls against a running server and checks the database
// directly with SQL. It must only ever be pointed at a dedicated, empty
// TEST database (see test/api/run-audit.sh, which recreates that database).
//
// Usage: node test/api/fr-audit.e2e.mjs <outputJsonPath>
// Env:   API_URL (default http://127.0.0.1:3100)
//        PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE (the TEST database)

import pg from 'pg';
import bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const API = process.env.API_URL ?? 'http://127.0.0.1:3100';
const OUT = process.argv[2] ?? 'audit-results.json';

if (!/test/i.test(process.env.PGDATABASE ?? '')) {
  console.error('Refusing to run: PGDATABASE must be a dedicated *test* database.');
  process.exit(2);
}

const db = new pg.Pool();
const results = [];
let seq = 0;

async function q(sql, params = []) {
  const r = await db.query(sql, params);
  return r.rows;
}
async function one(sql, params = []) {
  const rows = await q(sql, params);
  return rows[0] ?? null;
}

async function api(method, path, { token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(API + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, body: json };
}

function short(v) {
  const s = typeof v === 'string' ? v : JSON.stringify(v);
  return s && s.length > 220 ? s.slice(0, 220) + '…' : s;
}

// One API test. expect = status or array of acceptable statuses.
// dbCheck(res) may return {ok, detail} to add a database verification.
async function T(fr, scenario, method, path, opts, expect, dbCheck) {
  const expected = Array.isArray(expect) ? expect : [expect];
  let res;
  try {
    res = await api(method, path, opts ?? {});
  } catch (e) {
    res = { status: 'ERROR', body: String(e) };
  }
  let dbv = null;
  if (dbCheck) {
    try {
      dbv = await dbCheck(res);
    } catch (e) {
      dbv = { ok: false, detail: 'DB check error: ' + e.message };
    }
  }
  const statusOk = expected.includes(res.status);
  const pass = statusOk && (dbv ? dbv.ok : true);
  results.push({
    n: ++seq,
    fr,
    method,
    endpoint: path,
    scenario,
    expected: expected.join('/'),
    actual: res.status,
    response: short(res.body),
    db: dbv,
    pass,
  });
  const mark = pass ? 'PASS' : 'FAIL';
  console.log(`${mark} [${fr}] ${method} ${path} - ${scenario} (exp ${expected.join('/')}, got ${res.status})${dbv ? ' DB:' + (dbv.ok ? 'ok' : 'NOT OK ' + dbv.detail) : ''}`);
  return res;
}

// A database-only verification.
async function D(fr, scenario, fn) {
  let r;
  try {
    r = await fn();
  } catch (e) {
    r = { ok: false, detail: 'error: ' + e.message };
  }
  results.push({
    n: ++seq,
    fr,
    method: 'SQL',
    endpoint: '(database)',
    scenario,
    expected: 'true',
    actual: r.ok ? 'true' : 'false',
    response: r.detail ?? '',
    db: r,
    pass: !!r.ok,
  });
  console.log(`${r.ok ? 'PASS' : 'FAIL'} [${fr}] DB - ${scenario}${r.detail ? ' :: ' + r.detail : ''}`);
  return r;
}

const ok = (cond, detail) => ({ ok: !!cond, detail });
const day = (n) => {
  const d = new Date(Date.now() + n * 86400000);
  return d.toISOString().slice(0, 10);
};
const stockOf = async (id) =>
  Number((await one('SELECT quantity_available FROM product_listing WHERE listing_id=$1', [id]))?.quantity_available);
const tok = (r) => r?.body?.accessToken;

async function main() {
  // ------------------------------------------------------------------
  // Seed one administrator directly (there is no admin sign-up API).
  // ------------------------------------------------------------------
  const adminHash = await bcrypt.hash('Admin@12345', 10);
  await q(
    `INSERT INTO administrator (full_name,email,password_hash,role_tier,admin_status)
     VALUES ('Audit Admin','admin@audit.test',$1,'senior','active')
     ON CONFLICT (email) DO NOTHING`,
    [adminHash],
  );

  // ================= FR-05 admin auth =================
  await T('FR-05', 'Admin login wrong password', 'POST', '/auth/admin-login', { body: { email: 'admin@audit.test', password: 'wrong' } }, 401);
  const adminLogin = await T('FR-05', 'Admin login valid', 'POST', '/auth/admin-login', { body: { email: 'admin@audit.test', password: 'Admin@12345' } }, [200, 201]);
  const A = tok(adminLogin);

  // ================= FR-08 Zone management =================
  await T('FR-08', 'Admin creates zone Dhanmondi', 'POST', '/service-zones/create-service-zone', { token: A, body: { zoneName: 'Dhanmondi', boundaryDefinition: 'Dhanmondi R/A' } }, 201,
    async () => ok(await one(`SELECT 1 FROM service_zone WHERE zone_name='Dhanmondi'`), 'row in service_zone'));
  await T('FR-08', 'Admin creates zone Mirpur', 'POST', '/service-zones/create-service-zone', { token: A, body: { zoneName: 'Mirpur', boundaryDefinition: 'Mirpur 1-12' } }, 201);
  await T('FR-08', 'Admin creates zone Uttara', 'POST', '/service-zones/create-service-zone', { token: A, body: { zoneName: 'Uttara', boundaryDefinition: 'Uttara sectors' } }, 201);
  const Z1 = (await one(`SELECT zone_id FROM service_zone WHERE zone_name='Dhanmondi'`))?.zone_id;
  const Z2 = (await one(`SELECT zone_id FROM service_zone WHERE zone_name='Mirpur'`))?.zone_id;
  const Z3 = (await one(`SELECT zone_id FROM service_zone WHERE zone_name='Uttara'`))?.zone_id;
  await T('FR-08', 'Create zone with missing name -> 400', 'POST', '/service-zones/create-service-zone', { token: A, body: { boundaryDefinition: 'x' } }, 400);
  await T('FR-08', 'Edit zone boundary', 'PATCH', `/service-zones/${Z3}`, { token: A, body: { boundaryDefinition: 'Uttara sectors 1-18' } }, 200,
    async () => ok((await one('SELECT boundary_definition b FROM service_zone WHERE zone_id=$1', [Z3]))?.b === 'Uttara sectors 1-18', 'boundary updated'));
  await T('FR-08', 'Deactivate zone Uttara', 'PATCH', `/service-zones/${Z3}/status`, { token: A, body: { zoneStatus: 'inactive' } }, 200,
    async () => ok((await one('SELECT zone_status s FROM service_zone WHERE zone_id=$1', [Z3]))?.s === 'inactive', 'zone_status=inactive'));
  await T('FR-08', 'Invalid zone status value -> 400', 'PATCH', `/service-zones/${Z3}/status`, { token: A, body: { zoneStatus: 'deleted' } }, 400);
  await T('FR-08', 'Unknown zone -> 404', 'GET', '/service-zones/99999', { token: A }, 404);

  // ================= FR-01 Registration =================
  const form = (mobile, name, extra = {}) => ({ fullName: name, mobileNumber: mobile, email: `u${mobile}@audit.test`, dateOfBirth: '1995-05-05', pin: '852073', termsConsent: true, ...extra });
  // the newest code that was emailed to this address
  const codeFor = (email) => {
    const mails = readdirSync(process.env.MAIL_OUTBOX_DIR).sort().map((f) => readFileSync(join(process.env.MAIL_OUTBOX_DIR, f), 'utf8'));
    return mails.findLast((m) => m.startsWith(`To: ${email}\n`))?.match(/code is (\d+)/)?.[1];
  };
  const reg = async (mobile, name) => {
    const r = await api('POST', '/auth/register', { body: form(mobile, name) });
    return api('POST', '/auth/register/verify', { body: { registrationId: r.body.registrationId, code: codeFor(`u${mobile}@audit.test`) } });
  };
  const r1 = await T('FR-01', 'Register customer U1 (step 1: code sent)', 'POST', '/auth/register', { body: form('01710000001', 'Customer One') }, 201,
    async () => ok(!(await one(`SELECT 1 FROM users WHERE mobile_number='01710000001'`)), 'no account before the code is verified'));
  const id1 = r1.body?.registrationId;
  const code1 = codeFor('u01710000001@audit.test');
  await T('FR-01.1', 'Wrong code -> 400 and tries left', 'POST', '/auth/register/verify', { body: { registrationId: id1, code: code1 === '000000' ? '111111' : '000000' } }, 400,
    async (r) => ok(/4 tries left/.test(r.body?.message), r.body?.message));
  await T('FR-01.1', 'Code stored only as a hash', 'POST', '/auth/register/resend', { body: { registrationId: id1 } }, 429,
    async () => ok((await one('SELECT code_hash h FROM pending_registrations WHERE registration_id=$1', [id1]))?.h?.length === 64, 'hash only; resend refused within 60 seconds'));
  await T('FR-01.1', 'Correct code creates U1', 'POST', '/auth/register/verify', { body: { registrationId: id1, code: code1 } }, 201,
    async () => {
      const u = await one(`SELECT pin_hash, registration_status, ekyc_status, email_verified_at FROM users WHERE mobile_number='01710000001'`);
      return ok(u && u.pin_hash.startsWith('$2') && u.registration_status === 'registered' && u.email_verified_at, `pin stored hashed; registration_status=${u?.registration_status}, ekyc_status=${u?.ekyc_status}`);
    });
  await T('FR-01.1', 'Used code -> 404', 'POST', '/auth/register/verify', { body: { registrationId: id1, code: code1 } }, 404);
  await T('FR-01', 'Duplicate mobile number -> 409', 'POST', '/auth/register', { body: { fullName: 'Dup', mobileNumber: '01710000001', email: 'bad01710000001@audit.test', dateOfBirth: '1995-05-05', pin: '852073', termsConsent: true } }, 409,
    async () => ok(Number((await one(`SELECT count(*) c FROM users WHERE mobile_number='01710000001'`)).c) === 1, 'still exactly one row'));
  await T('FR-01', 'Invalid Bangladeshi mobile -> 400', 'POST', '/auth/register', { body: { fullName: 'Bad', mobileNumber: '12345', email: 'bad12345@audit.test', dateOfBirth: '1995-05-05', pin: '852073', termsConsent: true } }, 400);
  await T('FR-01', 'PIN too short -> 400', 'POST', '/auth/register', { body: { fullName: 'Bad', mobileNumber: '01710000099', email: 'bad01710000099@audit.test', dateOfBirth: '1995-05-05', pin: '12', termsConsent: true } }, 400);
  await T('FR-01', 'PIN of 4 digits -> 400', 'POST', '/auth/register', { body: form('01710000094', 'Short PIN', { pin: '7391' }) }, 400);
  await T('FR-01', 'Easy PIN 123456 -> 400', 'POST', '/auth/register', { body: form('01710000093', 'Easy PIN', { pin: '123456' }) }, 400);
  await T('FR-01', 'Date of birth as PIN -> 400', 'POST', '/auth/register', { body: form('01710000092', 'Birthday PIN', { pin: '050595' }) }, 400);
  await T('FR-01', 'Terms not accepted -> 400', 'POST', '/auth/register', { body: { fullName: 'NoTerms', mobileNumber: '01710000098', email: 'bad01710000098@audit.test', dateOfBirth: '1995-05-05', pin: '852073', termsConsent: false } }, 400,
    async () => ok(!(await one(`SELECT 1 FROM users WHERE mobile_number='01710000098'`)), 'no row created'));
  await T('FR-01', 'Applicant under minimum age (18) -> 400', 'POST', '/auth/register', { body: { fullName: 'Kid', mobileNumber: '01710000097', email: 'bad01710000097@audit.test', dateOfBirth: day(-365 * 12), pin: '852073', termsConsent: true } }, 400,
    async () => ok(!(await one(`SELECT 1 FROM users WHERE mobile_number='01710000097'`)), 'no row created'));
  await T('FR-01', 'Duplicate email -> 409', 'POST', '/auth/register', { body: form('01710000096', 'Dup Email', { email: 'U01710000001@AUDIT.test' }) }, 409);
  await T('FR-01', 'Invalid email -> 400', 'POST', '/auth/register', { body: form('01710000095', 'Bad Email', { email: 'not-an-email' }) }, 400);
  await T('FR-01', 'Missing fields -> 400', 'POST', '/auth/register', { body: {} }, 400);
  for (const [m, n] of [['01710000002', 'Customer Two'], ['01710000003', 'Customer Three (no eKYC)'], ['01720000001', 'Merchant One Owner'], ['01720000002', 'Merchant Two Owner'], ['01720000003', 'Merchant Three Owner'], ['01730000001', 'NGO Owner']]) {
    await reg(m, n);
  }

  // ================= FR-05 Authentication =================
  await T('FR-05', 'User login wrong PIN -> 401', 'POST', '/auth/login', { body: { mobileNumber: '01710000001', pin: '9999' } }, 401);
  await T('FR-05', 'Login unknown account -> 401 (same message)', 'POST', '/auth/login', { body: { mobileNumber: '01799999999', pin: '852073' } }, 401);
  const u1 = await T('FR-05', 'User login valid', 'POST', '/auth/login', { body: { mobileNumber: '01710000001', pin: '852073' } }, [200, 201]);
  const U1 = tok(u1);
  const U2 = tok(await api('POST', '/auth/login', { body: { mobileNumber: '01710000002', pin: '852073' } }));
  const U3 = tok(await api('POST', '/auth/login', { body: { mobileNumber: '01710000003', pin: '852073' } }));
  const MU1 = tok(await api('POST', '/auth/login', { body: { mobileNumber: '01720000001', pin: '852073' } }));
  const MU2 = tok(await api('POST', '/auth/login', { body: { mobileNumber: '01720000002', pin: '852073' } }));
  const MU3 = tok(await api('POST', '/auth/login', { body: { mobileNumber: '01720000003', pin: '852073' } }));
  const NGO = tok(await api('POST', '/auth/login', { body: { mobileNumber: '01730000001', pin: '852073' } }));
  await T('FR-05', 'Protected route without token -> 401', 'GET', '/users/profile', {}, 401);
  await T('FR-05', 'Protected route with forged token -> 401', 'GET', '/users/profile', { token: 'abc.def.ghi' }, 401);
  await T('FR-05', 'Profile with valid token', 'GET', '/users/profile', { token: U1 }, 200);
  // logout must invalidate the token
  await reg('01710000050', 'Logout Tester');
  const LT = tok(await api('POST', '/auth/login', { body: { mobileNumber: '01710000050', pin: '852073' } }));
  await T('FR-05', 'Logout', 'POST', '/auth/logout', { token: LT }, [200, 201]);
  await T('FR-05', 'Token rejected after logout -> 401', 'GET', '/users/profile', { token: LT }, 401);
  // failed-login lockout (illustrative policy: 5 failures)
  await reg('01710000051', 'Lockout Tester');
  for (let i = 0; i < 5; i++) await api('POST', '/auth/login', { body: { mobileNumber: '01710000051', pin: '0000' } });
  await T('FR-05', 'Correct PIN refused after 5 failed attempts (temporary lock) -> 401', 'POST', '/auth/login', { body: { mobileNumber: '01710000051', pin: '852073' } }, 401,
    async (r) => ok(/lock/i.test(JSON.stringify(r.body)), 'response mentions lock'));
  // forgotten PIN: a code by email, a new PIN, and the block is gone
  const fp = await T('FR-05', 'Forgot PIN sends a code', 'POST', '/auth/forgot-pin', { body: { loginType: 'user', mobileNumber: '01710000051' } }, 200);
  await new Promise((resolve) => setTimeout(resolve, 500)); // the email is sent in the background
  const fpCode = codeFor('u01710000051@audit.test');
  await T('FR-05', 'Reset PIN with a wrong code -> 400', 'POST', '/auth/reset-pin', { body: { resetId: fp.body?.resetId, code: fpCode === '000000' ? '111111' : '000000', pin: '640275' } }, 400);
  await T('FR-05', 'Reset PIN with the right code', 'POST', '/auth/reset-pin', { body: { resetId: fp.body?.resetId, code: fpCode, pin: '640275' } }, 200);
  await T('FR-05', 'New PIN works at once', 'POST', '/auth/login', { body: { mobileNumber: '01710000051', pin: '640275' } }, [200, 201]);
  await T('FR-05', 'Forgot PIN for an unknown number looks the same -> 200', 'POST', '/auth/forgot-pin', { body: { loginType: 'user', mobileNumber: '01799999999' } }, 200);

  // ================= FR-02/03/04 eKYC =================
  const ekyc = (nid) => ({ nidNumber: nid, nidFrontUrl: 'https://img.test/f.jpg', nidBackUrl: 'https://img.test/b.jpg', selfieUrl: 'https://img.test/s.jpg', consent: true });
  await T('FR-02', 'eKYC without consent -> 400', 'POST', '/ekyc/submit', { token: U1, body: { ...ekyc('1234567890'), consent: false } }, 400);
  await T('FR-02', 'eKYC invalid NID length -> 400', 'POST', '/ekyc/submit', { token: U1, body: ekyc('12345') }, 400);
  await T('FR-02', 'U1 submits eKYC', 'POST', '/ekyc/submit', { token: U1, body: ekyc('1234567890') }, 201,
    async () => ok((await one(`SELECT e.verification_status s FROM "EKYC_Verification" e JOIN users u ON u.user_id=e.user_id WHERE u.mobile_number='01710000001'`))?.s === 'pending', 'EKYC row pending'));
  await T('FR-04', 'Same NID on another account -> 409', 'POST', '/ekyc/submit', { token: U2, body: ekyc('1234567890') }, 409);
  await T('FR-02', 'U1 resubmits while pending -> 409', 'POST', '/ekyc/submit', { token: U1, body: ekyc('1234567890') }, 409);
  await T('FR-03', 'U1 views eKYC status', 'GET', '/ekyc/status', { token: U1 }, 200, async (r) => ok(r.body?.verificationStatus === 'pending', 'status pending'));
  const E1 = (await one(`SELECT e.ekyc_id id FROM "EKYC_Verification" e JOIN users u ON u.user_id=e.user_id WHERE u.mobile_number='01710000001'`))?.id;
  await T('FR-02', 'Admin lists pending eKYC', 'GET', '/administrator/ekyc/pending', { token: A }, 200);
  await T('FR-02', 'Non-admin cannot review eKYC -> 403', 'PATCH', `/administrator/ekyc/${E1}/status`, { token: U1, body: { status: 'verified' } }, 403);
  await T('FR-02', 'Admin verifies U1 eKYC', 'PATCH', `/administrator/ekyc/${E1}/status`, { token: A, body: { status: 'verified' } }, 200,
    async () => {
      const u = await one(`SELECT ekyc_status, registration_status FROM users WHERE mobile_number='01710000001'`);
      return ok(u?.ekyc_status === 'verified', `users.ekyc_status=${u?.ekyc_status}, registration_status=${u?.registration_status}`);
    });
  await D('FR-69', 'eKYC verified notification saved for U1', async () =>
    ok(await one(`SELECT 1 FROM notifications n JOIN users u ON u.user_id=n.user_id WHERE u.mobile_number='01710000001' AND n.type ILIKE '%EKYC%'`), 'notification row exists'));
  // U2: rejected then resubmitted
  await api('POST', '/ekyc/submit', { token: U2, body: ekyc('2234567890') });
  const E2 = (await one(`SELECT e.ekyc_id id FROM "EKYC_Verification" e JOIN users u ON u.user_id=e.user_id WHERE u.mobile_number='01710000002'`))?.id;
  await T('FR-02', 'Admin rejects U2 eKYC', 'PATCH', `/administrator/ekyc/${E2}/status`, { token: A, body: { status: 'rejected' } }, 200);
  await T('FR-02', 'Invalid eKYC decision value -> 400', 'PATCH', `/administrator/ekyc/${E2}/status`, { token: A, body: { status: 'approved' } }, 400);
  await T('FR-02', 'U2 may resubmit after rejection', 'POST', '/ekyc/submit', { token: U2, body: ekyc('2234567891') }, 201,
    async () => ok((await one(`SELECT ekyc_status s FROM users WHERE mobile_number='01710000002'`))?.s === 'pending', 'users.ekyc_status back to pending'));
  const E2b = (await one(`SELECT e.ekyc_id id FROM "EKYC_Verification" e JOIN users u ON u.user_id=e.user_id WHERE u.mobile_number='01710000002' ORDER BY e.ekyc_id DESC`))?.id;
  await api('PATCH', `/administrator/ekyc/${E2b}/status`, { token: A, body: { status: 'verified' } });
  // NGO owner verified too
  await api('POST', '/ekyc/submit', { token: NGO, body: ekyc('3234567890') });
  const E3 = (await one(`SELECT e.ekyc_id id FROM "EKYC_Verification" e JOIN users u ON u.user_id=e.user_id WHERE u.mobile_number='01730000001'`))?.id;
  await api('PATCH', `/administrator/ekyc/${E3}/status`, { token: A, body: { status: 'verified' } });

  // ================= FR-10..13 Merchant registration & approval =================
  const mreg = (businessName, extra = {}) => ({ businessName, businessCategory: 'Restaurant', contactPerson: 'Owner', contactPhone: '01820000001', pin: '739164', tradeLicenseRef: 'TL-001', ...extra });
  await T('FR-10', 'Merchant application missing fields -> 400', 'POST', '/merchants/register', { token: MU1, body: { businessName: 'X' } }, 400);
  await reg('01720000009', 'Throwaway Applicant');
  const MU9 = tok(await api('POST', '/auth/login', { body: { mobileNumber: '01720000009', pin: '852073' } }));
  await T('FR-10', 'Merchant application invalid phone -> 400', 'POST', '/merchants/register', { token: MU9, body: mreg('Bad Phone Ltd', { contactPhone: 'abc' }) }, 400);
  await T('FR-10', 'Customer number as store number -> 400', 'POST', '/merchants/register', { token: MU1, body: mreg('Same Number', { contactPhone: '01720000001' }) }, 400);
  await T('FR-10', 'Merchant PIN of 4 digits -> 400', 'POST', '/merchants/register', { token: MU1, body: mreg('Short PIN', { pin: '1234' }) }, 400);
  await T('FR-10', 'Merchant 1 applies', 'POST', '/merchants/register', { token: MU1, body: mreg('Fresh Bakery') }, 201,
    async () => ok((await one(`SELECT status FROM merchants WHERE business_name='Fresh Bakery'`))?.status === 'pending', 'merchants.status=pending'));
  await T('FR-10', 'Duplicate merchant application -> 409', 'POST', '/merchants/register', { token: MU1, body: mreg('Fresh Bakery 2') }, 409);
  await api('POST', '/merchants/register', { token: MU2, body: mreg('Mirpur Mart', { contactPhone: '01820000002', businessCategory: 'Supermarket' }) });
  await api('POST', '/merchants/register', { token: MU3, body: mreg('Shady Shop', { contactPhone: '01820000003' }) });
  const M1 = (await one(`SELECT merchant_id id FROM merchants WHERE business_name='Fresh Bakery'`))?.id;
  const M2 = (await one(`SELECT merchant_id id FROM merchants WHERE business_name='Mirpur Mart'`))?.id;
  const M3 = (await one(`SELECT merchant_id id FROM merchants WHERE business_name='Shady Shop'`))?.id;
  await T('FR-11', 'Pending merchant submits credential document', 'POST', '/merchants/documents', { token: MU1, body: { documentType: 'TRADE_LICENSE', documentUrl: 'https://docs.test/tl.pdf' } }, 201,
    async () => ok(await one(`SELECT 1 FROM merchant_document WHERE merchant_id=$1`, [M1]), 'merchant_document row'));
  await T('FR-11', 'Document with invalid URL -> 400', 'POST', '/merchants/documents', { token: MU1, body: { documentType: 'TRADE_LICENSE', documentUrl: 'not a url' } }, 400);
  await T('FR-11', 'Admin views merchant documents', 'GET', `/administrator/merchants/${M1}/documents`, { token: A }, 200, async (r) => ok(Array.isArray(r.body?.documents ?? r.body) && (r.body?.documents ?? r.body).length >= 1, 'documents listed'));
  await T('FR-13', 'Pending merchant cannot log in as merchant -> 401', 'POST', '/auth/merchant-login', { body: { mobileNumber: '01820000001', pin: '739164' } }, 401);
  await T('FR-12', 'Admin lists pending merchants', 'GET', '/administrator/merchants/pending', { token: A }, 200);
  await T('FR-12', 'Admin approves merchant 1', 'PATCH', `/administrator/merchants/${M1}/approve`, { token: A }, 200,
    async () => ok((await one(`SELECT status, reviewed_by_admin_id a FROM merchants WHERE merchant_id=$1`, [M1]))?.status === 'approved', 'status approved'));
  await T('FR-12', 'Approve already-approved merchant -> 400/409', 'PATCH', `/administrator/merchants/${M1}/approve`, { token: A }, [400, 409]);
  await api('PATCH', `/administrator/merchants/${M2}/approve`, { token: A });
  await T('FR-12', 'Reject without reason -> 400', 'PATCH', `/administrator/merchants/${M3}/reject`, { token: A, body: {} }, 400);
  await T('FR-12', 'Admin rejects merchant 3 with reason', 'PATCH', `/administrator/merchants/${M3}/reject`, { token: A, body: { reason: 'Invalid trade license' } }, 200,
    async () => ok((await one(`SELECT status, review_reason r FROM merchants WHERE merchant_id=$1`, [M3]))?.status === 'rejected', 'status rejected'));
  await T('FR-12', 'Unknown merchant -> 404', 'PATCH', '/administrator/merchants/99999/approve', { token: A }, 404);
  await D('FR-69', 'Merchant approval notification saved', async () => ok(await one(`SELECT 1 FROM notifications WHERE merchant_id=$1 OR user_id=(SELECT user_id FROM merchants WHERE merchant_id=$1)`, [M1]), 'notification row'));
  const m1 = await T('FR-13', 'Approved merchant login', 'POST', '/auth/merchant-login', { body: { mobileNumber: '01820000001', pin: '739164' } }, [200, 201]);
  await T('FR-13', 'Customer number does not open the store -> 401', 'POST', '/auth/merchant-login', { body: { mobileNumber: '01720000001', pin: '852073' } }, 401);
  const M1T = tok(m1);
  const M2T = tok(await api('POST', '/auth/merchant-login', { body: { mobileNumber: '01820000002', pin: '739164' } }));
  await T('FR-13', 'Rejected merchant login -> 401', 'POST', '/auth/merchant-login', { body: { mobileNumber: '01820000003', pin: '739164' } }, 401);
  await T('FR-13', 'Customer token cannot create listing -> 403', 'POST', '/products', { token: U1, body: {} }, 403);
  await T('FR-43', 'Merchant sets pickup location & instructions', 'PATCH', '/merchants/pickup-info', { token: M1T, body: { pickupAddress: 'House 5, Road 7, Dhanmondi', pickupInstructions: 'Counter 2, show pickup code' } }, 200,
    async () => ok((await one(`SELECT pickup_address a FROM merchants WHERE merchant_id=$1`, [M1]))?.a === 'House 5, Road 7, Dhanmondi', 'pickup_address saved'));

  // ================= FR-09 zone association =================
  await T('FR-09', 'Admin assigns merchant 1 to Dhanmondi', 'POST', '/merchant-zones/assign', { token: A, body: { merchantId: M1, zoneId: Z1 } }, 201,
    async () => ok(await one(`SELECT 1 FROM merchant_zone WHERE merchant_id=$1 AND zone_id=$2`, [M1, Z1]), 'merchant_zone row'));
  await T('FR-09', 'Duplicate assignment -> 409', 'POST', '/merchant-zones/assign', { token: A, body: { merchantId: M1, zoneId: Z1 } }, 409);
  await T('FR-09', 'Assign to inactive zone -> 400', 'POST', '/merchant-zones/assign', { token: A, body: { merchantId: M1, zoneId: Z3 } }, 400);
  await api('POST', '/merchant-zones/assign', { token: A, body: { merchantId: M2, zoneId: Z2 } });

  // ================= FR-23..26 pricing configuration =================
  await T('FR-26', 'Discount rule outside 70-80% -> 400', 'POST', '/pricing/discount-rules', { token: A, body: { category: 'Bakery', discountPercent: 50 } }, 400);
  await T('FR-24', 'Admin sets discount rule Bakery 75%', 'POST', '/pricing/discount-rules', { token: A, body: { category: 'Bakery', discountPercent: 75 } }, 201,
    async () => ok(await one(`SELECT 1 FROM discount_rule WHERE lower(category)='bakery' AND is_active`), 'discount_rule row'));
  await T('FR-23', 'Admin records market price reference (Croissant, Bakery/pcs = 200)', 'POST', '/pricing/market-prices', { token: A, body: { category: 'Bakery', productName: 'Croissant', unit: 'pcs', marketPrice: 200 } }, 201,
    async () => ok(await one(`SELECT 1 FROM market_price_reference WHERE lower(category)='bakery'`), 'market_price_reference row'));
  await T('FR-23', 'Merchant cannot set market price -> 403', 'POST', '/pricing/market-prices', { token: M1T, body: { category: 'Bakery', unit: 'pcs', marketPrice: 1 } }, 403);

  // ================= FR-14..17 listings =================
  const prod = (name, extra = {}) => ({ productName: name, category: 'Bakery', description: 'Fresh surplus', quantityAvailable: 20, unit: 'pcs', productPhotoUrl: 'https://img.test/p.jpg', expiryDate: day(30), expiryPhotoUrl: 'https://img.test/e.jpg', merchantOriginalPrice: 200, ...extra });
  await T('FR-15', 'Listing without expiry photo -> 400', 'POST', '/products', { token: M1T, body: { ...prod('NoPhoto'), expiryPhotoUrl: undefined } }, 400);
  await T('FR-14', 'Listing with negative quantity -> 400', 'POST', '/products', { token: M1T, body: prod('Neg', { quantityAvailable: -1 }) }, 400);
  await T('FR-14', 'Listing already expired -> 400', 'POST', '/products', { token: M1T, body: prod('Old', { expiryDate: day(-1) }) }, 400);
  await T('FR-20', 'Listing inside 7-day expiry threshold -> 400 (BR-04)', 'POST', '/products', { token: M1T, body: prod('TooClose', { expiryDate: day(3) }) }, 400,
    async () => ok(!(await one(`SELECT 1 FROM product_listing WHERE product_name='TooClose'`)), 'no row created'));
  await T('FR-09', 'Listing for a zone merchant does not serve -> 400', 'POST', '/products', { token: M1T, body: prod('WrongZone', { zoneIds: [Z2] }) }, 400);
  await T('FR-14', 'Merchant 1 creates listing Croissant (merchant original price 240)', 'POST', '/products', { token: M1T, body: prod('Croissant', { merchantOriginalPrice: 240 }) }, 201,
    async () => {
      const r = await one(`SELECT * FROM product_listing WHERE product_name='Croissant'`);
      return ok(r && r.moderation_status === 'PENDING' && r.expiry_photo_url && r.expiry_date, `moderation=${r?.moderation_status}, expiry_date stored`);
    });
  const P1 = (await one(`SELECT listing_id id FROM product_listing WHERE product_name='Croissant'`))?.id;
  await D('FR-16', 'Expiry date and expiry photograph stored together on the listing', async () => {
    const r = await one(`SELECT expiry_date, expiry_photo_url FROM product_listing WHERE product_name='Croissant'`);
    return ok(r?.expiry_date && r?.expiry_photo_url === 'https://img.test/e.jpg', `expiry_date=${r?.expiry_date ? 'set' : 'missing'} photo=${r?.expiry_photo_url}`);
  });
  await D('FR-09', 'Listing associated with zone (listing_zone)', async () => ok(await one(`SELECT 1 FROM listing_zone WHERE listing_id=$1 AND zone_id=$2`, [P1, Z1]), 'listing_zone row'));
  await D('FR-25/26', 'System price = market reference x (1-75%) = 50.00, within 70-80% band', async () => {
    const r = await one(`SELECT system_price, merchant_original_price FROM product_listing WHERE listing_id=$1`, [P1]);
    const disc = 1 - Number(r?.system_price) / 200;
    return ok(Number(r?.system_price) === 50 && disc >= 0.7 && disc <= 0.8, `system_price=${r?.system_price} discount=${(disc * 100).toFixed(1)}%`);
  });
  await D('FR-24', 'Pricing calculation audited (reference + rule)', async () => ok(await one(`SELECT 1 FROM pricing_calculation WHERE listing_id=$1`, [P1]), 'pricing_calculation row'));
  await T('FR-25', 'Merchant cannot send systemPrice -> 400', 'POST', '/products', { token: M1T, body: prod('Cheat', { systemPrice: 1 }) }, 400);
  await api('POST', '/products', { token: M1T, body: prod('Bagel', { quantityAvailable: 10, merchantOriginalPrice: 100 }) });
  const P2 = (await one(`SELECT listing_id id FROM product_listing WHERE product_name='Bagel'`))?.id;
  await D('FR-23', 'No market price for Bagel: the listing is on hold without a price', async () => {
    const r = await one(`SELECT system_price FROM product_listing WHERE listing_id=$1`, [P2]);
    return ok(r && r.system_price === null, `system_price=${r?.system_price}`);
  });
  await T('FR-23', 'Admin cannot approve a listing on hold -> 409', 'PATCH', `/administrator/products/${P2}/approve`, { token: A }, 409);
  await T('FR-23', 'Admin adds a market price of 100 for Bagel', 'POST', '/pricing/market-prices', { token: A, body: { category: 'Bakery', productName: 'Bagel', unit: 'pcs', marketPrice: 100, sourceName: 'Shop visit' } }, 201);
  await D('FR-24', 'Bagel leaves the hold: 100 with the 75% rule -> 25.00', async () => {
    const r = await one(`SELECT system_price FROM product_listing WHERE listing_id=$1`, [P2]);
    return ok(Number(r?.system_price) === 25, `system_price=${r?.system_price}`);
  });
  // market prices for the listings below, which are not about pricing
  await T('FR-23', 'Admin imports a price list, the middle price is used', 'POST', '/pricing/market-prices/import', { token: A, body: { sourceName: 'TCB daily report', priceDate: day(0), csv: 'category,productName,unit,lowestPrice,highestPrice\nBakery,Donut,pcs,190,210\nBakery,Muffin,pcs,190,210\nGrocery,Rice 5kg,bag,380,420' } }, 201,
    async () => ok(Number((await one(`SELECT market_price m FROM market_price_reference WHERE product_name='Rice 5kg' AND is_active`))?.m) === 400, 'market_price=400'));
  await T('FR-09', 'Listing with explicit zoneIds', 'POST', '/products', { token: M1T, body: prod('Donut', { zoneIds: [Z1] }) }, 201,
    async () => ok(await one(`SELECT 1 FROM listing_zone lz JOIN product_listing p ON p.listing_id=lz.listing_id WHERE p.product_name='Donut' AND lz.zone_id=$1`, [Z1]), 'listing_zone row'));
  await api('POST', '/products', { token: M2T, body: prod('Rice 5kg', { category: 'Grocery', unit: 'bag', merchantOriginalPrice: 400 }) });
  const P3 = (await one(`SELECT listing_id id FROM product_listing WHERE product_name='Rice 5kg'`))?.id;
  await api('POST', '/products', { token: M1T, body: prod('Muffin', { quantityAvailable: 5 }) });
  const P4 = (await one(`SELECT listing_id id FROM product_listing WHERE product_name='Muffin'`))?.id;

  await T('FR-07', 'Unapproved listing by direct link (no zone selected yet) -> 400/404, no data', 'GET', `/products/${P1}`, { token: U1 }, [400, 404]);
  await T('FR-17', 'Admin lists pending listings', 'GET', '/administrator/products/pending', { token: A }, 200);
  await T('FR-17', 'Admin approves Croissant', 'PATCH', `/administrator/products/${P1}/approve`, { token: A }, 200,
    async () => ok((await one(`SELECT moderation_status s FROM product_listing WHERE listing_id=$1`, [P1]))?.s === 'APPROVED', 'APPROVED'));
  await api('PATCH', `/administrator/products/${P2}/approve`, { token: A });
  await api('PATCH', `/administrator/products/${P3}/approve`, { token: A });
  await api('PATCH', `/administrator/products/${P4}/approve`, { token: A });
  await T('FR-17', 'Reject listing without reason -> 400', 'PATCH', `/administrator/products/${P4}/reject`, { token: A, body: {} }, 400);
  await D('FR-69', 'Listing approval notification to merchant', async () => ok(await one(`SELECT 1 FROM notifications WHERE merchant_id=$1`, [M1]), 'merchant notification row'));
  await T('FR-14', 'Merchant updates own listing description', 'PATCH', `/products/${P2}`, { token: M1T, body: { description: 'Sesame bagel' } }, 200);
  await api('PATCH', `/administrator/products/${P2}/approve`, { token: A });
  await T('FR-14', 'Merchant cannot update another merchant listing -> 404/403', 'PATCH', `/products/${P3}`, { token: M1T, body: { description: 'hack' } }, [403, 404]);
  await T('FR-25', 'Merchant cannot edit price via update -> 400', 'PATCH', `/products/${P2}`, { token: M1T, body: { systemPrice: 1 } }, 400);

  // ================= FR-06/07/29..31 discovery =================
  await T('FR-06', 'Customer lists active zones', 'GET', '/users/zones', { token: U1 }, 200, async (r) => {
    const names = JSON.stringify(r.body);
    return ok(names.includes('Dhanmondi') && !names.includes('Uttara'), 'inactive zone hidden');
  });
  await T('FR-06', 'Browsing before selecting a zone -> 400', 'GET', '/products', { token: U1 }, 400);
  await T('FR-06', 'Select inactive zone -> 400', 'PATCH', '/users/select-zone', { token: U1, body: { zoneId: Z3 } }, 400);
  await T('FR-06', 'Customer selects Dhanmondi', 'PATCH', '/users/select-zone', { token: U1, body: { zoneId: Z1 } }, 200,
    async () => ok((await one(`SELECT selected_zone_id z FROM users WHERE mobile_number='01710000001'`))?.z === Z1, 'selected_zone_id saved'));
  await api('PATCH', '/users/select-zone', { token: U2, body: { zoneId: Z1 } });
  await api('PATCH', '/users/select-zone', { token: U3, body: { zoneId: Z1 } });
  await api('POST', '/products', { token: M1T, body: prod('Scone') });
  const P5 = (await one(`SELECT listing_id id FROM product_listing WHERE product_name='Scone'`))?.id;
  await T('FR-17', 'Unapproved (PENDING) listing by direct link -> 404', 'GET', `/products/${P5}`, { token: U1 }, 404);
  await T('FR-17', 'Unapproved listing not in browse results', 'GET', '/products', { token: U1 }, 200, async (r) => ok(!(r.body?.items ?? []).some((p) => p.listingId === P5), 'hidden'));
  await T('FR-29', 'Customer browses products in selected zone', 'GET', '/products', { token: U1 }, 200, async (r) => {
    const ids = (r.body?.items ?? []).map((p) => p.listingId);
    return ok(ids.includes(P1) && !ids.includes(P3), `items=${JSON.stringify(ids)} (Mirpur listing must be hidden)`);
  });
  await T('FR-07', 'Customer cannot see other-zone products by passing zoneId', 'GET', `/products?zoneId=${Z2}`, { token: U1 }, 200, async (r) => ok(!(r.body?.items ?? []).some((p) => p.listingId === P3), 'Mirpur item hidden'));
  await T('FR-07', 'Direct link to other-zone product -> 404', 'GET', `/products/${P3}`, { token: U1 }, 404);
  await T('FR-30', 'Search by keyword', 'GET', '/products?q=crois', { token: U1 }, 200, async (r) => ok((r.body?.items ?? []).length === 1, `${(r.body?.items ?? []).length} hit(s)`));
  await T('FR-30', 'Filter by price range', 'GET', '/products?minPrice=0&maxPrice=30', { token: U1 }, 200, async (r) => ok((r.body?.items ?? []).every((p) => Number(p.systemPrice) <= 30), 'all <= 30'));
  await T('FR-30', 'Invalid price range -> 400', 'GET', '/products?minPrice=50&maxPrice=10', { token: U1 }, 400);
  await T('FR-30', 'Invalid sort field -> 400', 'GET', '/products?sortBy=hack', { token: U1 }, 400);
  await T('FR-31', 'Product details', 'GET', `/products/${P1}`, { token: U1 }, 200, async (r) => ok(r.body?.systemPrice !== undefined && r.body?.expiryDate && r.body?.quantityAvailable !== undefined, 'price/expiry/quantity present'));
  await T('FR-31', 'Unknown product -> 404', 'GET', '/products/99999', { token: U1 }, 404);

  // ================= FR-27/28 bundles =================
  await T('FR-27', 'Merchant creates bundle', 'POST', '/bundles', { token: M1T, body: { bundleName: 'Breakfast Box' } }, 201);
  const B1 = (await one(`SELECT bundle_id id FROM product_bundle WHERE bundle_name='Breakfast Box'`))?.id;
  await T('FR-27', 'Add Croissant x2 to bundle', 'POST', `/bundles/${B1}/items`, { token: M1T, body: { listingId: P1, quantity: 2 } }, 201);
  await T('FR-27', 'Add Bagel x1 to bundle', 'POST', `/bundles/${B1}/items`, { token: M1T, body: { listingId: P2, quantity: 1 } }, 201);
  await T('FR-27', 'Cannot add other merchant product to bundle -> 400/403/404', 'POST', `/bundles/${B1}/items`, { token: M1T, body: { listingId: P3, quantity: 1 } }, [400, 403, 404]);
  await D('FR-28', 'Bundle price derived from component system prices', async () => {
    const r = await one(`SELECT bundle_price FROM product_bundle WHERE bundle_id=$1`, [B1]);
    const comp = await one(`SELECT sum(bi.quantity*pl.system_price) s FROM bundle_item bi JOIN product_listing pl ON pl.listing_id=bi.listing_id WHERE bi.bundle_id=$1`, [B1]);
    return ok(Number(r?.bundle_price) > 0 && Math.abs(Number(r?.bundle_price) - Number(comp?.s)) < 0.01, `bundle_price=${r?.bundle_price} components=${comp?.s}`);
  });
  await api('PATCH', `/bundles/${B1}`, { token: M1T, body: { bundleStatus: 'ACTIVE' } });
  await T('FR-27', 'Customer browses bundles in selected zone', 'GET', '/bundles/available', { token: U1 }, 200, async (r) => ok(JSON.stringify(r.body).includes('Breakfast Box'), 'bundle visible'));

  // ================= FR-34/35 purchase limits =================
  await T('FR-34', 'Admin sets limit 3/day on Bagel', 'POST', '/purchase-limits/set-limit', { token: A, body: { listing_id: P2, max_quantity: 3, period_type: 'daily' } }, 201,
    async () => ok(await one(`SELECT 1 FROM "Purchase_Limit" WHERE listing_id=$1`, [P2]), 'Purchase_Limit row'));
  await T('FR-34', 'Limit for unknown listing -> 404', 'POST', '/purchase-limits/set-limit', { token: A, body: { listing_id: 99999, max_quantity: 3 } }, 404);
  await T('FR-34', 'Limit with max_quantity 0 -> 400', 'POST', '/purchase-limits/set-limit', { token: A, body: { listing_id: P2, max_quantity: 0 } }, 400);

  // ================= FR-32/33/42 orders =================
  const before = await stockOf(P1);
  await T('FR-02', 'Customer without verified eKYC cannot order -> 403', 'POST', '/orders/place-order', { token: U3, body: { zone_id: Z1, items: [{ listing_id: P1, quantity: 1 }] } }, 403,
    async () => ok((await stockOf(P1)) === before, 'stock unchanged'));
  await T('FR-42', 'Delivery fulfilment rejected (pickup-only) -> 400', 'POST', '/orders/place-order', { token: U1, body: { zone_id: Z1, fulfillment_type: 'delivery', items: [{ listing_id: P1, quantity: 1 }] } }, 400);
  await T('FR-42', 'Delivery address field rejected (no delivery in R1) -> 400', 'POST', '/orders/place-order', { token: U1, body: { zone_id: Z1, delivery_address: 'X', items: [{ listing_id: P1, quantity: 1 }] } }, 400);
  await T('FR-32', 'Empty items -> 400', 'POST', '/orders/place-order', { token: U1, body: { zone_id: Z1, items: [] } }, 400);
  await T('FR-32', 'Both listing_id and bundle_id -> 400', 'POST', '/orders/place-order', { token: U1, body: { zone_id: Z1, items: [{ listing_id: P1, bundle_id: B1, quantity: 1 }] } }, 400);
  await T('FR-32', 'Quantity 0 -> 400', 'POST', '/orders/place-order', { token: U1, body: { zone_id: Z1, items: [{ listing_id: P1, quantity: 0 }] } }, 400);
  await T('FR-07', 'Order in a zone other than the selected zone -> 400', 'POST', '/orders/place-order', { token: U1, body: { zone_id: Z2, items: [{ listing_id: P3, quantity: 1 }] } }, 400,
    async () => ok((await stockOf(P3)) === 20, 'stock unchanged'));
  await T('FR-33', 'Order more than stock -> 400 and rollback', 'POST', '/orders/place-order', { token: U1, body: { zone_id: Z1, items: [{ listing_id: P1, quantity: 2 }, { listing_id: P4, quantity: 999 }] } }, 400,
    async () => ok((await stockOf(P1)) === before && (await stockOf(P4)) === 5 && Number((await one('SELECT count(*) c FROM "Order"')).c) === 0, 'stock and Order table unchanged (transaction rolled back)'));
  await T('FR-32', 'Mixed merchants in one order -> 400', 'POST', '/orders/place-order', { token: U1, body: { zone_id: Z1, items: [{ listing_id: P1, quantity: 1 }, { listing_id: P3, quantity: 1 }] } }, 400);
  const o1 = await T('FR-32', 'U1 places pickup order Croissant x2', 'POST', '/orders/place-order', { token: U1, body: { zone_id: Z1, items: [{ listing_id: P1, quantity: 2 }] } }, 201,
    async (r) => {
      const o = await one(`SELECT * FROM "Order" WHERE order_id=$1`, [r.body?.order_id]);
      const items = await q(`SELECT * FROM "Order_Item" WHERE order_id=$1`, [r.body?.order_id]);
      return ok(o && o.order_status === 'Pending Payment' && /^\d{6}$/.test(o.pickup_code ?? '') && o.reservation_expires_at && items.length === 1 && (await stockOf(P1)) === before - 2 && Number(o.total_amount) === 100,
        `status=${o?.order_status} code=${o?.pickup_code} total=${o?.total_amount} stock ${before}->${await stockOf(P1)} fulfilment=${o?.fulfillment_type}`);
    });
  const O1 = o1.body?.order_id;
  await D('FR-42', 'Order stores fulfilment type = pickup', async () => ok((await one(`SELECT fulfillment_type f FROM "Order" WHERE order_id=$1`, [O1]))?.f === 'pickup', 'fulfillment_type column'));
  await D('FR-18', 'Inventory audit row for order reservation', async () => ok(await one(`SELECT 1 FROM inventory_adjustments WHERE listing_id=$1 AND reason ILIKE '%order%'`, [P1]), 'inventory_adjustments row'));
  await D('FR-71', 'ORDER_PLACED notification to customer and NEW_ORDER to merchant', async () => ok(
    (await one(`SELECT 1 FROM notifications WHERE related_order_id=$1 AND type='ORDER_PLACED'`, [O1])) && (await one(`SELECT 1 FROM notifications WHERE related_order_id=$1 AND type='NEW_ORDER' AND merchant_id=$2`, [O1, M1])), 'both rows'));
  await T('FR-34', 'Purchase limit exceeded (4 > 3) -> 400', 'POST', '/orders/place-order', { token: U1, body: { zone_id: Z1, items: [{ listing_id: P2, quantity: 4 }] } }, 400, async () => ok((await stockOf(P2)) === 10, 'stock unchanged'));
  const o2 = await T('FR-35', 'Within purchase limit (3) succeeds', 'POST', '/orders/place-order', { token: U1, body: { zone_id: Z1, items: [{ listing_id: P2, quantity: 3 }] } }, 201,
    async () => ok(await one(`SELECT 1 FROM "Purchase_Limit_Tracking" t WHERE t.listing_id=$1`, [P2]), 'tracking row'));
  const O2 = o2.body?.order_id;
  await T('FR-35', 'Further purchase over the period limit -> 400', 'POST', '/orders/place-order', { token: U1, body: { zone_id: Z1, items: [{ listing_id: P2, quantity: 1 }] } }, 400);
  await T('FR-32', 'Order bundle', 'POST', '/orders/place-order', { token: U2, body: { zone_id: Z1, items: [{ bundle_id: B1, quantity: 1 }] } }, 201);
  await T('FR-32', 'Customer views own orders', 'GET', '/orders/my', { token: U1 }, 200);
  await T('FR-32', 'Customer cannot view another customer order -> 403', 'GET', `/orders/${O1}`, { token: U2 }, 403);
  await T('FR-32', 'Merchant lists orders for own listings', 'GET', '/orders/merchant/my', { token: M1T }, 200, async (r) => ok(JSON.stringify(r.body).includes(`"order_id":${O1}`), 'contains O1'));

  // ================= FR-47..53 payments =================
  await T('FR-47', 'Merchant 2 cannot change merchant 1 order -> 403', 'PATCH', `/orders/update-status/${O1}`, { token: M2T, body: { order_status: 'Preparing' } }, 403);
  await T('FR-49', 'Merchant cannot mark unpaid order Confirmed -> 400', 'PATCH', `/orders/update-status/${O1}`, { token: M1T, body: { order_status: 'Confirmed' } }, 400,
    async () => ok((await one(`SELECT order_status s FROM "Order" WHERE order_id=$1`, [O1]))?.s === 'Pending Payment', 'still Pending Payment'));
  await T('FR-45', 'Merchant cannot jump unpaid order to Ready for Pickup -> 400', 'PATCH', `/orders/update-status/${O1}`, { token: M1T, body: { order_status: 'Ready for Pickup' } }, 400);
  await T('FR-48', 'Unsupported payment method -> 400', 'POST', `/payments/orders/${O1}/simulate`, { token: U1, body: { payment_method: 'Cash', simulation_result: 'success', idempotency_ref: randomUUID() } }, 400);
  await T('FR-47', 'Pay someone else\'s order -> 404', 'POST', `/payments/orders/${O1}/simulate`, { token: U2, body: { payment_method: 'bKash', simulation_result: 'success', idempotency_ref: randomUUID() } }, 404);
  const failRef = randomUUID();
  await T('FR-51', 'Payment failure recorded, order stays Pending Payment', 'POST', `/payments/orders/${O1}/simulate`, { token: U1, body: { payment_method: 'Nagad', simulation_result: 'failure', idempotency_ref: failRef } }, 201,
    async () => {
      const p = await one(`SELECT * FROM "Payment" WHERE idempotency_ref=$1`, [failRef]);
      const o = await one(`SELECT order_status s FROM "Order" WHERE order_id=$1`, [O1]);
      return ok(p?.payment_status === 'Failed' && o?.s === 'Pending Payment', `payment=${p?.payment_status} order=${o?.s}`);
    });
  await D('FR-69', 'Payment failure notification to customer', async () => ok(await one(`SELECT 1 FROM notifications WHERE related_order_id=$1 AND type ILIKE 'PAYMENT%FAIL%'`, [O1]), 'PAYMENT_FAILED row'));
  const payRef = randomUUID();
  await T('FR-49', 'Retry payment succeeds -> order Confirmed', 'POST', `/payments/orders/${O1}/simulate`, { token: U1, body: { payment_method: 'bKash', simulation_result: 'success', idempotency_ref: payRef } }, 201,
    async () => {
      const p = await one(`SELECT * FROM "Payment" WHERE idempotency_ref=$1`, [payRef]);
      const o = await one(`SELECT order_status s, total_amount t FROM "Order" WHERE order_id=$1`, [O1]);
      return ok(p?.payment_status === 'Success' && o?.s === 'Confirmed' && p?.provider_txn_id && p?.confirmed_at && Number(p.amount) === Number(o.t),
        `payment=${p?.payment_status} amount=${p?.amount} order=${o?.s} txn=${p?.provider_txn_id}`);
    });
  await T('FR-51', 'Same idempotency ref replayed -> same payment, no duplicate', 'POST', `/payments/orders/${O1}/simulate`, { token: U1, body: { payment_method: 'bKash', simulation_result: 'success', idempotency_ref: payRef } }, [200, 201],
    async () => ok(Number((await one(`SELECT count(*) c FROM "Payment" WHERE order_id=$1 AND payment_status='Success'`, [O1])).c) === 1, 'exactly one Success row'));
  await D('FR-50', 'Transaction record has order ref, amount, method, provider ref, status and timestamps', async () => {
    const p = await one(`SELECT * FROM "Payment" WHERE idempotency_ref=$1`, [payRef]);
    return ok(p && p.order_id === O1 && Number(p.amount) > 0 && p.payment_method === 'bKash' && p.provider_txn_id && p.payment_status === 'Success' && p.initiated_at && p.confirmed_at, `payment_id=${p?.payment_id}`);
  });
  await T('FR-51', 'Second payment with new ref -> 409', 'POST', `/payments/orders/${O1}/simulate`, { token: U1, body: { payment_method: 'bKash', simulation_result: 'success', idempotency_ref: randomUUID() } }, 409);
  await T('FR-53', 'Charged amount equals item total (no extra fee)', 'GET', `/payments/orders/${O1}`, { token: U1 }, 200, async () => {
    const s = await one(`SELECT sum(quantity*unit_price) s FROM "Order_Item" WHERE order_id=$1`, [O1]);
    const p = await one(`SELECT amount FROM "Payment" WHERE order_id=$1 AND payment_status='Success'`, [O1]);
    return ok(Number(s.s) === Number(p.amount), `items=${s.s} charged=${p.amount}`);
  });
  await D('FR-71', 'Payment confirmation notifications (customer + merchant)', async () => ok(
    (await one(`SELECT 1 FROM notifications WHERE related_order_id=$1 AND type ILIKE 'PAYMENT%SUCC%' AND user_id IS NOT NULL`, [O1])) &&
    (await one(`SELECT 1 FROM notifications WHERE related_order_id=$1 AND type ILIKE 'PAYMENT%' AND merchant_id=$2`, [O1, M1])), 'rows'));
  await T('FR-48', 'Bank transfer is an accepted channel', 'POST', `/payments/orders/${O2}/simulate`, { token: U1, body: { payment_method: 'Bank Transfer', simulation_result: 'success', idempotency_ref: randomUUID() } }, 201);
  await T('FR-47', 'Customer payment history', 'GET', '/payments/my-payments', { token: U1 }, 200, async (r) => ok(r.body?.total >= 3, `total=${r.body?.total}`));

  // reservation expiry: order then force its reservation into the past
  const o3 = await api('POST', '/orders/place-order', { token: U2, body: { zone_id: Z1, items: [{ listing_id: P4, quantity: 2 }] } });
  const O3 = o3.body?.order_id;
  await q(`UPDATE "Order" SET reservation_expires_at = now() - interval '1 minute' WHERE order_id=$1`, [O3]);
  await T('FR-46', 'Payment after reservation expired -> 409, stock released', 'POST', `/payments/orders/${O3}/simulate`, { token: U2, body: { payment_method: 'bKash', simulation_result: 'success', idempotency_ref: randomUUID() } }, [400, 409],
    async () => {
      const o = await one(`SELECT order_status s FROM "Order" WHERE order_id=$1`, [O3]);
      return ok(o?.s === 'Cancelled' && (await stockOf(P4)) === 5 && !(await one(`SELECT 1 FROM "Payment" WHERE order_id=$1 AND payment_status='Success'`, [O3])), `order=${o?.s} stock=${await stockOf(P4)}`);
    });
  const o3b = await api('POST', '/orders/place-order', { token: U2, body: { zone_id: Z1, items: [{ listing_id: P4, quantity: 1 }] } });
  await q(`UPDATE "Order" SET reservation_expires_at = now() - interval '1 minute' WHERE order_id=$1`, [o3b.body?.order_id]);
  await T('FR-46', 'Admin/scheduler releases expired reservations', 'POST', '/orders/release-expired-reservations', { token: A }, [200, 201],
    async () => ok((await one(`SELECT order_status s FROM "Order" WHERE order_id=$1`, [o3b.body?.order_id]))?.s === 'Cancelled' && (await stockOf(P4)) === 5, 'cancelled + stock restored'));

  // ================= FR-43..46 pickup =================
  await T('FR-43', 'Customer gets pickup location & instructions', 'GET', `/orders/${O1}/pickup-info`, { token: U1 }, 200,
    async (r) => ok(JSON.stringify(r.body).includes('Dhanmondi') && JSON.stringify(r.body).includes('Counter 2') && /\d{6}/.test(JSON.stringify(r.body)), 'address, instructions, code'));
  await T('FR-43', 'Other customer cannot read pickup info -> 403/404', 'GET', `/orders/${O1}/pickup-info`, { token: U2 }, [403, 404]);
  await T('FR-45', 'Confirmed -> Preparing', 'PATCH', `/orders/update-status/${O1}`, { token: M1T, body: { order_status: 'Preparing' } }, 200);
  await T('FR-45', 'Pickup before Ready for Pickup -> 400', 'POST', `/orders/${O1}/confirm-pickup`, { token: M1T, body: { pickup_code: '000000' } }, 400);
  await T('FR-45', 'Preparing -> Ready for Pickup', 'PATCH', `/orders/update-status/${O1}`, { token: M1T, body: { order_status: 'Ready for Pickup' } }, 200,
    async () => ok(await one(`SELECT 1 FROM notifications WHERE related_order_id=$1 AND type='ORDER_STATUS' AND message ILIKE '%Ready for Pickup%'`, [O1]), 'customer notified'));
  const code = (await one(`SELECT pickup_code c FROM "Order" WHERE order_id=$1`, [O1]))?.c;
  await T('FR-44', 'Wrong pickup code -> 400', 'POST', `/orders/${O1}/confirm-pickup`, { token: M1T, body: { pickup_code: code === '111111' ? '222222' : '111111' } }, 400,
    async () => ok((await one(`SELECT order_status s FROM "Order" WHERE order_id=$1`, [O1]))?.s === 'Ready for Pickup', 'still Ready'));
  await T('FR-44', 'Malformed pickup code -> 400', 'POST', `/orders/${O1}/confirm-pickup`, { token: M1T, body: { pickup_code: '12ab' } }, 400);
  await T('FR-45', 'Other merchant cannot confirm handover -> 403', 'POST', `/orders/${O1}/confirm-pickup`, { token: M2T, body: { pickup_code: code } }, 403);
  await T('FR-44,FR-45', 'Merchant confirms handover with valid code', 'POST', `/orders/${O1}/confirm-pickup`, { token: M1T, body: { pickup_code: code } }, [200, 201],
    async () => {
      const o = await one(`SELECT * FROM "Order" WHERE order_id=$1`, [O1]);
      return ok(o?.order_status === 'Picked Up' && o.pickup_code === null && o.merchant_handover_at && o.pickup_time, `status=${o?.order_status}`);
    });
  await T('FR-45', 'Duplicate pickup confirmation -> 400', 'POST', `/orders/${O1}/confirm-pickup`, { token: M1T, body: { pickup_code: code } }, 400);
  await T('FR-45', 'Cannot change status of Picked Up order -> 400', 'PATCH', `/orders/update-status/${O1}`, { token: M1T, body: { order_status: 'Cancelled' } }, 400);
  // no-show
  await T('FR-46', 'No Show only from Ready for Pickup -> 400 on Confirmed order', 'PATCH', `/orders/update-status/${O2}`, { token: M1T, body: { order_status: 'No Show' } }, 400);
  await api('PATCH', `/orders/update-status/${O2}`, { token: M1T, body: { order_status: 'Preparing' } });
  await api('PATCH', `/orders/update-status/${O2}`, { token: M1T, body: { order_status: 'Ready for Pickup' } });
  const bagelBefore = await stockOf(P2);
  await T('FR-46', 'Merchant records No Show -> stock returned', 'PATCH', `/orders/update-status/${O2}`, { token: M1T, body: { order_status: 'No Show' } }, 200,
    async () => {
      const o = await one(`SELECT * FROM "Order" WHERE order_id=$1`, [O2]);
      return ok(o?.order_status === 'No Show' && o.no_show_at && o.pickup_code === null && (await stockOf(P2)) === bagelBefore + 3, `status=${o?.order_status} stock ${bagelBefore}->${await stockOf(P2)}`);
    });
  await D('FR-18', 'Inventory audit row for no-show return', async () => ok(await one(`SELECT 1 FROM inventory_adjustments WHERE listing_id=$1 AND "quantityChange" > 0 AND reason ILIKE '%show%'`, [P2]), 'row'));
  // cancellation
  const o4 = await api('POST', '/orders/place-order', { token: U1, body: { zone_id: Z1, items: [{ listing_id: P4, quantity: 1 }] } });
  const O4 = o4.body?.order_id;
  await T('FR-18', 'Merchant cancels unpaid order -> stock returned', 'PATCH', `/orders/update-status/${O4}`, { token: M1T, body: { order_status: 'Cancelled' } }, 200, async () => ok((await stockOf(P4)) === 5, `stock=${await stockOf(P4)}`));

  // ================= FR-52 refunds =================
  await T('FR-52', 'Refund for unpaid cancelled order -> 400', 'POST', '/refunds/request-refund', { token: U1, body: { order_id: O4, reason: 'Changed my mind' } }, 400,
    async () => ok(!(await one(`SELECT 1 FROM "Refund" WHERE order_id=$1`, [O4])), 'no refund row'));
  await T('FR-52', 'Refund reason too short -> 400', 'POST', '/refunds/request-refund', { token: U1, body: { order_id: O1, reason: 'bad' } }, 400);
  await T('FR-52', 'Refund for another customer order -> 400/403', 'POST', '/refunds/request-refund', { token: U2, body: { order_id: O1, reason: 'Not my order really' } }, [400, 403]);
  await T('FR-52', 'Customer requests refund for paid & picked-up order', 'POST', '/refunds/request-refund', { token: U1, body: { order_id: O1, reason: 'Product was stale' } }, 201,
    async () => ok((await one(`SELECT refund_status s, refund_amount a FROM "Refund" WHERE order_id=$1`, [O1]))?.s === 'Pending', 'Pending row'));
  const RF = (await one(`SELECT refund_id id FROM "Refund" WHERE order_id=$1`, [O1]))?.id;
  await T('FR-52', 'Duplicate refund request -> 400/409', 'POST', '/refunds/request-refund', { token: U1, body: { order_id: O1, reason: 'Product was stale' } }, [400, 409]);
  await T('FR-52', 'Complete before approve -> 400', 'PATCH', `/refunds/complete/${RF}`, { token: A, body: {} }, 400);
  await T('FR-52', 'Admin approves refund', 'PATCH', `/refunds/approve/${RF}`, { token: A, body: { admin_note: 'ok' } }, 200);
  await T('FR-52', 'Admin completes refund -> payment marked Refunded', 'PATCH', `/refunds/complete/${RF}`, { token: A, body: {} }, 200,
    async () => ok((await one(`SELECT payment_status s FROM "Payment" WHERE order_id=$1 AND idempotency_ref=$2`, [O1, payRef]))?.s === 'Refunded', 'payment_status=Refunded'));
  await T('FR-52', 'Customer cannot view other user refunds -> 403', 'GET', `/refunds/user/999`, { token: U1 }, 403);

  // ================= FR-18 inventory =================
  await T('FR-18', 'Merchant adjusts stock +5', 'POST', `/inventory/${P4}/adjust`, { token: M1T, body: { quantity: 5, reason: 'restock' } }, 201, async () => ok((await stockOf(P4)) === 10, `stock=${await stockOf(P4)}`));
  await T('FR-18', 'Adjust below zero -> 400', 'POST', `/inventory/${P4}/adjust`, { token: M1T, body: { quantity: -1000, reason: 'damage' } }, 400, async () => ok((await stockOf(P4)) === 10, 'unchanged'));
  await T('FR-18', 'Other merchant cannot adjust -> 403/404', 'POST', `/inventory/${P4}/adjust`, { token: M2T, body: { quantity: 1, reason: 'restock' } }, [403, 404]);
  await T('FR-18', 'Inventory history', 'GET', `/inventory/${P4}/history`, { token: M1T }, 200);

  // ================= FR-36..41 donations =================
  await T('FR-54', 'Customer applies for organization account', 'POST', '/organizations/create-organization', { token: NGO, body: { org_name: 'Food For All', contact_person: 'Rahim', contact_phone: '01730000001' } }, 201,
    async () => ok((await one(`SELECT organization_status s FROM organization WHERE org_name='Food For All'`))?.s === 'pending', 'pending'));
  const ORG = (await one(`SELECT org_id id FROM organization WHERE org_name='Food For All'`))?.id;
  await T('FR-54', 'Organization owner views own organization', 'GET', '/organizations/my', { token: NGO }, 200);
  await api('POST', '/organizations/create-organization', { token: U2, body: { org_name: 'Fake Org', contact_person: 'Nobody', contact_phone: '01710000002' } });
  const ORG2 = (await one(`SELECT org_id id FROM organization WHERE org_name='Fake Org'`))?.id;
  await T('FR-55', 'Admin rejects organization with reason', 'PATCH', `/organizations/reject-organization/${ORG2}`, { token: A, body: { reason: 'Unverifiable credentials' } }, 200,
    async () => ok((await one(`SELECT organization_status s FROM organization WHERE org_id=$1`, [ORG2]))?.s === 'rejected', 'rejected'));
  await T('FR-55', 'Admin verifies organization', 'PATCH', `/organizations/verify-organization/${ORG}`, { token: A }, 200,
    async () => ok((await one(`SELECT organization_status s FROM organization WHERE org_id=$1`, [ORG]))?.s === 'verified', 'verified'));
  await T('FR-36', 'Unverified (no eKYC) customer cannot donate -> 403', 'POST', '/donations/user-donate', { token: U3, body: { listing_id: P1, zone_id: Z1, quantity: 1 } }, 403);
  await T('FR-39', 'Donation exceeding stock -> 400', 'POST', '/donations/user-donate', { token: U1, body: { listing_id: P1, zone_id: Z1, quantity: 9999 } }, 400);
  await T('FR-39', 'Donation for unknown zone -> 404', 'POST', '/donations/user-donate', { token: U1, body: { listing_id: P1, zone_id: 99999, quantity: 1 } }, 404);
  await T('FR-39', 'Donation in a zone where the product is not available -> 400', 'POST', '/donations/user-donate', { token: U1, body: { listing_id: P1, zone_id: Z2, quantity: 1 } }, 400);
  await T('FR-36', 'Verified customer donates', 'POST', '/donations/user-donate', { token: U1, body: { listing_id: P1, zone_id: Z1, quantity: 1 } }, 201,
    async () => ok(await one(`SELECT 1 FROM donation WHERE listing_id=$1 AND user_id IS NOT NULL AND donation_status='pending'`, [P1]), 'pending donation row'));
  const croBefore = await stockOf(P1);
  await T('FR-37', 'Merchant cannot donate another merchant product -> 403', 'POST', '/donations/merchant-donate', { token: M2T, body: { listing_id: P1, zone_id: Z1, quantity: 1 } }, 403);
  await T('FR-37', 'Merchant donates 2 Croissants -> stock reduced', 'POST', '/donations/merchant-donate', { token: M1T, body: { listing_id: P1, zone_id: Z1, quantity: 2 } }, 201,
    async () => ok((await stockOf(P1)) === croBefore - 2, `stock ${croBefore}->${await stockOf(P1)}`));
  const DM = (await one(`SELECT donation_id id FROM donation WHERE merchant_id=$1 ORDER BY donation_id DESC`, [M1]))?.id;
  const DU = (await one(`SELECT donation_id id FROM donation WHERE user_id IS NOT NULL ORDER BY donation_id DESC`))?.id;
  await D('FR-18', 'Inventory audit row for merchant donation', async () => ok(await one(`SELECT 1 FROM inventory_adjustments WHERE listing_id=$1 AND reason ILIKE '%donat%'`, [P1]), 'row'));
  await T('FR-38', 'Donor lists own donations', 'GET', '/donations/my-donations', { token: U1 }, 200);
  await T('FR-38', 'Admin lists all donations', 'GET', '/donations', { token: A }, 200);
  await T('FR-39', 'Admin rejects merchant donation -> stock restored', 'PATCH', `/donations/reject/${DM}`, { token: A, body: { rejection_reason: 'Packaging damaged' } }, 200,
    async () => ok((await stockOf(P1)) === croBefore && (await one(`SELECT donation_status s FROM donation WHERE donation_id=$1`, [DM]))?.s === 'rejected', `stock=${await stockOf(P1)}`));
  await T('FR-40', 'Allocate to unverified organization -> 400', 'PATCH', `/donations/allocate/${DU}`, { token: A, body: { org_id: ORG2 } }, 400);
  await T('FR-40', 'Allocate donation to verified organization', 'PATCH', `/donations/allocate/${DU}`, { token: A, body: { org_id: ORG } }, 200,
    async () => ok((await one(`SELECT donation_status s, allocated_org_id o FROM donation WHERE donation_id=$1`, [DU]))?.s === 'allocated', 'allocated'));
  await T('FR-41', 'Allocate twice -> 400', 'PATCH', `/donations/allocate/${DU}`, { token: A, body: { org_id: ORG } }, 400);
  await T('FR-41', 'Mark donation collected/handed over', 'PATCH', `/donations/deliver/${DU}`, { token: A }, 200,
    async () => ok(['delivered', 'collected'].includes((await one(`SELECT donation_status s FROM donation WHERE donation_id=$1`, [DU]))?.s), 'final status'));
  await D('FR-69', 'Donor notified of allocation', async () => ok(await one(`SELECT 1 FROM notifications WHERE type='DONATION_ALLOCATED'`), 'row'));

  // ================= FR-56..59 advertising =================
  await T('FR-56', 'Ad with end before start -> 400', 'POST', '/advertisements/create-advertisement', { token: NGO, body: { campaign_name: 'Bad Dates', content_url: 'https://ads.test/a.png', start_date: day(10), end_date: day(5), budget: 1000 } }, 400);
  await T('FR-56', 'Ad starting in the past -> 400', 'POST', '/advertisements/create-advertisement', { token: NGO, body: { campaign_name: 'Past Ad', content_url: 'https://ads.test/a.png', start_date: day(-5), end_date: day(10), budget: 1000 } }, 400);
  await T('FR-56', 'Ad with zero budget -> 400', 'POST', '/advertisements/create-advertisement', { token: NGO, body: { campaign_name: 'Zero', content_url: 'https://ads.test/a.png', start_date: day(1), end_date: day(10), budget: 0 } }, 400);
  await T('FR-56', 'Organization submits advertisement', 'POST', '/advertisements/create-advertisement', { token: NGO, body: { campaign_name: 'Eid Food Drive', content_url: 'https://ads.test/eid.png', start_date: day(1), end_date: day(20), budget: 5000 } }, 201);
  const AD = (await one(`SELECT ad_id id FROM advertisement WHERE campaign_name='Eid Food Drive'`))?.id;
  await T('FR-58', 'Owner lists own advertisements', 'GET', '/advertisements/my', { token: NGO }, 200, async (r) => ok(JSON.stringify(r.body).includes('Eid Food Drive'), 'listed'));
  await T('FR-58', 'Ad payment simulation returns the payment record', 'POST', `/advertisements/${AD}/simulate-payment`, { token: NGO, body: { payment_method: 'bKash', simulation_result: 'success', idempotency_ref: randomUUID() } }, 201,
    async (r) => ok(r.body && JSON.stringify(r.body).length > 10 && (await one(`SELECT 1 FROM advertising_payment WHERE advertisement_id=$1`, [AD])), `body=${short(r.body)}`));
  await T('FR-57', 'Admin approves advertisement', 'PATCH', `/advertisements/approve-advertisement/${AD}`, { token: A, body: { reason: 'OK' } }, 200,
    async () => ok(await one(`SELECT 1 FROM advertisement_review WHERE ad_id=$1`, [AD]), 'review history row'));
  await T('FR-57', 'Admin suspends advertisement', 'PATCH', `/advertisements/suspend-advertisement/${AD}`, { token: A, body: { reason: 'Policy check' } }, 200);
  await T('FR-59', 'Admin views advertising revenue records', 'GET', '/advertising-revenue', { token: A }, 200, async () => ok(await one(`SELECT 1 FROM advertising_revenue_record`), 'revenue row'));
  await T('FR-57', 'Non-admin cannot approve ad -> 403', 'PATCH', `/advertisements/approve-advertisement/${AD}`, { token: NGO, body: { reason: 'x' } }, 403);

  // ================= FR-60..62 complaints =================
  await T('FR-60', 'Complaint with invalid category -> 400', 'POST', '/complaints', { token: U1, body: { category: 'DELIVERY', subject: 'Late', description: 'Courier was late again' } }, 400);
  await T('FR-60', 'Customer submits complaint', 'POST', '/complaints', { token: U1, body: { category: 'ORDER', subject: 'Stale croissant', description: 'The croissant I picked up was stale.', relatedEntityType: 'ORDER', relatedEntityId: O1 } }, 201);
  const C1 = (await one(`SELECT complaint_id id FROM complaints ORDER BY complaint_id DESC`))?.id;
  await T('FR-62', 'Customer views own complaint status', 'GET', '/complaints/my-complaints', { token: U1 }, 200);
  await T('FR-62', 'Another customer cannot read it -> 404/403', 'GET', `/complaints/my-complaints/${C1}`, { token: U2 }, [403, 404]);
  await T('FR-61', 'SUBMITTED -> RESOLVED directly -> 400', 'PATCH', `/complaints/admin/${C1}/status`, { token: A, body: { status: 'RESOLVED', resolutionNotes: 'done' } }, 400);
  await T('FR-61', 'Admin assigns complaint', 'PATCH', `/complaints/admin/${C1}/assign`, { token: A, body: {} }, 200);
  await T('FR-61', 'ASSIGNED -> IN_PROGRESS', 'PATCH', `/complaints/admin/${C1}/status`, { token: A, body: { status: 'IN_PROGRESS' } }, 200);
  await T('FR-61', 'IN_PROGRESS -> RESOLVED with notes', 'PATCH', `/complaints/admin/${C1}/status`, { token: A, body: { status: 'RESOLVED', resolutionNotes: 'Refund issued' } }, 200,
    async () => ok(Number((await one(`SELECT count(*) c FROM complaint_history`)).c) >= 3, 'history rows'));
  await T('FR-61', 'RESOLVED -> CLOSED', 'PATCH', `/complaints/admin/${C1}/status`, { token: A, body: { status: 'CLOSED' } }, 200);
  await D('FR-69', 'Complaint status notifications to customer', async () => ok(await one(`SELECT 1 FROM notifications WHERE message ILIKE '%complaint%' AND user_id IS NOT NULL`), 'row'));

  // ================= FR-19..22 expiry =================
  await T('FR-20', 'Admin reads expiry threshold (default 7)', 'GET', '/expiry/settings', { token: A }, 200, async (r) => ok(JSON.stringify(r.body).includes('7'), short(r.body)));
  await T('FR-20', 'Invalid threshold -> 400', 'PATCH', '/expiry/settings', { token: A, body: { thresholdDays: 0 } }, 400);
  await T('FR-20', 'Admin changes threshold to 8 then back to 7', 'PATCH', '/expiry/settings', { token: A, body: { thresholdDays: 8 } }, 200);
  await api('PATCH', '/expiry/settings', { token: A, body: { thresholdDays: 7 } });
  await q(`UPDATE product_listing SET expiry_date = current_date + 2 WHERE listing_id=$1`, [P4]);
  await T('FR-19', 'Expiry monitoring run removes listing within threshold', 'POST', '/expiry/check', { token: A }, [200, 201],
    async () => ok((await one(`SELECT listing_status s FROM product_listing WHERE listing_id=$1`, [P4]))?.s === 'REMOVED', 'listing REMOVED'));
  await D('FR-21', 'Expiry removal record stored', async () => ok(await one(`SELECT 1 FROM expiry_removal_record WHERE listing_id=$1`, [P4]), 'expiry_removal_record row'));
  await D('FR-22', 'Merchant notified of expiry removal', async () => ok(await one(`SELECT 1 FROM notifications WHERE merchant_id=$1 AND (type ILIKE '%EXPIR%')`, [M1]), 'row'));
  await T('FR-20', 'Removed listing no longer browsable', 'GET', `/products/${P4}`, { token: U1 }, 404);
  await T('FR-21', 'Admin lists expiry removals', 'GET', '/expiry/removals', { token: A }, 200);

  // ================= FR-63..68 administration =================
  await T('FR-63', 'Admin lists users', 'GET', '/administrator/users', { token: A }, 200, async (r) => ok(JSON.stringify(r.body).includes('01710000001') && !JSON.stringify(r.body).includes('pin_hash') && !JSON.stringify(r.body).includes('pinHash'), 'listed, no PIN hash'));
  const U2ID = (await one(`SELECT user_id id FROM users WHERE mobile_number='01710000002'`))?.id;
  await T('FR-63', 'Admin suspends user', 'PATCH', `/administrator/users/${U2ID}/suspend`, { token: A, body: { reason: 'Abuse' } }, 200,
    async () => ok((await one(`SELECT account_status s FROM users WHERE user_id=$1`, [U2ID]))?.s === 'suspended', 'suspended'));
  await T('FR-63', 'Suspended user token rejected -> 401', 'GET', '/users/profile', { token: U2 }, 401);
  await T('FR-63', 'Admin reactivates user', 'PATCH', `/administrator/users/${U2ID}/reactivate`, { token: A }, 200,
    async () => ok((await one(`SELECT account_status s FROM users WHERE user_id=$1`, [U2ID]))?.s === 'active', 'active'));
  await T('FR-64', 'Admin suspends merchant 2', 'PATCH', `/administrator/merchants/${M2}/suspend`, { token: A, body: { reason: 'Hygiene complaint' } }, 200,
    async () => ok((await one(`SELECT status FROM merchants WHERE merchant_id=$1`, [M2]))?.status === 'suspended', 'suspended'));
  await T('FR-13', 'Suspended merchant token rejected -> 401', 'GET', '/products/my', { token: M2T }, 401);
  await T('FR-13', 'Suspended merchant products hidden from browsing', 'GET', `/products?zoneId=${Z2}`, { token: A }, 200, async (r) => ok(!(r.body?.items ?? []).some((p) => p.listingId === P3), 'hidden'));
  await T('FR-64', 'Admin reactivates merchant 2', 'PATCH', `/administrator/merchants/${M2}/reactivate`, { token: A }, 200);
  await T('FR-64', 'Admin deactivates merchant 3', 'PATCH', `/administrator/merchants/${M3}/deactivate`, { token: A, body: { reason: 'Closed' } }, 200);
  await T('FR-65', 'Admin suspends listing Bagel', 'PATCH', `/administrator/products/${P2}/suspend`, { token: A, body: { reason: 'Reported' } }, 200,
    async () => ok((await one(`SELECT listing_status s FROM product_listing WHERE listing_id=$1`, [P2]))?.s === 'SUSPENDED', 'SUSPENDED'));
  await T('FR-65', 'Suspended listing hidden from customer', 'GET', `/products/${P2}`, { token: U1 }, 404);
  await T('FR-65', 'Admin restores listing Bagel', 'PATCH', `/administrator/products/${P2}/restore`, { token: A }, 200,
    async () => ok((await one(`SELECT listing_status s FROM product_listing WHERE listing_id=$1`, [P2]))?.s === 'ACTIVE', 'ACTIVE'));
  await T('FR-65', 'Admin removes listing Rice', 'PATCH', `/administrator/products/${P3}/remove`, { token: A, body: { reason: 'Policy violation' } }, 200,
    async () => ok((await one(`SELECT listing_status s FROM product_listing WHERE listing_id=$1`, [P3]))?.s === 'REMOVED', 'REMOVED'));
  await T('FR-66', 'Admin monitors payment transactions', 'GET', '/administrator/payments', { token: A }, 200, async (r) => ok(JSON.stringify(r.body).includes('Success'), 'payments listed'));
  await T('FR-66', 'Filter payments by status', 'GET', '/administrator/payments?status=Failed', { token: A }, 200, async (r) => ok(!JSON.stringify(r.body?.payments ?? []).includes('"Success"'), 'only failed'));
  await T('FR-67', 'Admin views payment channel status', 'GET', '/administrator/payments/channels', { token: A }, 200, async (r) => ok(['SSLCommerz', 'bKash'].every((m) => r.body?.channels?.some((c) => c.paymentMethod === m)), short(r.body)));
  await T('FR-66', 'Customer cannot access payment monitoring -> 403', 'GET', '/administrator/payments', { token: U1 }, 403);
  await T('FR-68', 'Admin summary report', 'GET', '/administrator/reports/summary', { token: A }, 200, async (r) => ok(r.body && JSON.stringify(r.body).includes('orders') && JSON.stringify(r.body).includes('donations'), short(r.body)));
  await T('FR-63', 'Customer cannot list users -> 403', 'GET', '/administrator/users', { token: U1 }, 403);

  // ================= FR-69..71 notifications =================
  const myN = await T('FR-69', 'Customer reads notifications', 'GET', '/notification/my-notifications', { token: U1 }, 200);
  const list = Array.isArray(myN.body) ? myN.body : myN.body?.notifications ?? myN.body?.data ?? [];
  const nid = list[0]?.notificationId ?? list[0]?.notification_id;
  await T('FR-69', 'Unread count', 'GET', '/notification/unread-count', { token: U1 }, 200);
  await T('FR-69', 'Mark one read', 'PATCH', `/notification/${nid}/read`, { token: U1 }, 200, async () => ok((await one(`SELECT is_read r FROM notifications WHERE notification_id=$1`, [nid]))?.r === true, 'is_read=true'));
  await T('FR-69', 'Cannot mark another user notification -> 404', 'PATCH', `/notification/${nid}/read`, { token: U2 }, [403, 404]);
  await T('FR-69', 'Mark all read', 'PATCH', '/notification/read-all', { token: U1 }, 200,
    async () => ok(Number((await one(`SELECT count(*) c FROM notifications n JOIN users u ON u.user_id=n.user_id WHERE u.mobile_number='01710000001' AND NOT n.is_read`)).c) === 0, 'none unread'));
  await T('FR-70', 'Merchant reads notifications (incl. expiry)', 'GET', '/notification/my-notifications', { token: M1T }, 200, async (r) => ok(/expir/i.test(JSON.stringify(r.body)), 'expiry notice present'));

  // ================= database integrity =================
  await D('DB', 'No negative stock anywhere', async () => ok(Number((await one(`SELECT count(*) c FROM product_listing WHERE quantity_available < 0`)).c) === 0, 'count=0'));
  await D('DB', 'No order without items', async () => ok(Number((await one(`SELECT count(*) c FROM "Order" o WHERE NOT EXISTS (SELECT 1 FROM "Order_Item" i WHERE i.order_id=o.order_id)`)).c) === 0, 'count=0'));
  await D('DB', 'At most one Success payment per order', async () => ok(Number((await one(`SELECT count(*) c FROM (SELECT order_id FROM "Payment" WHERE payment_status='Success' GROUP BY order_id HAVING count(*)>1) x`)).c) === 0, 'count=0'));
  await D('DB', 'Unique constraint on users.mobile_number enforced by DB', async () => {
    try {
      await q(`INSERT INTO users (full_name,mobile_number,date_of_birth,pin_hash) VALUES ('x','01710000001','1990-01-01','x')`);
      return ok(false, 'duplicate insert succeeded');
    } catch (e) {
      return ok(/unique|duplicate/i.test(e.message), e.message);
    }
  });
  await D('DB', 'FK: Order_Item.order_id references Order', async () => {
    try {
      await q(`INSERT INTO "Order_Item" (order_id, listing_id, quantity, unit_price) VALUES (999999, ${P1}, 1, 1)`);
      return ok(false, 'orphan insert succeeded');
    } catch (e) {
      return ok(/foreign key/i.test(e.message), e.message);
    }
  });
  await D('DB', 'Every Picked Up order had a successful (or refunded) payment', async () => ok(Number((await one(`SELECT count(*) c FROM "Order" o WHERE o.order_status='Picked Up' AND NOT EXISTS (SELECT 1 FROM "Payment" p WHERE p.order_id=o.order_id AND p.payment_status IN ('Success','Refunded'))`)).c) === 0, 'count=0'));
  await D('FR-72..80', 'No delivery/volunteer tables exist', async () => {
    const t = await q(`SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND (table_name ILIKE '%deliver%' OR table_name ILIKE '%volunteer%')`);
    return ok(t.length === 0, JSON.stringify(t));
  });
}

try {
  await main();
} catch (e) {
  console.error('HARNESS ERROR', e);
  results.push({ n: ++seq, fr: 'HARNESS', method: '-', endpoint: '-', scenario: 'Harness crashed: ' + e.message, expected: '-', actual: 'ERROR', pass: false });
}
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
writeFileSync(OUT, JSON.stringify({ ranAt: new Date().toISOString(), api: API, database: process.env.PGDATABASE, passed, total: results.length, results }, null, 2));
await db.end();
