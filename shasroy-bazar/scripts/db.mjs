// Database helper, so every team member has the same database and the same demo data.
//
// Run these inside the shasroy-bazar folder:
//   npm run db:create   creates the database named in .env (if it is not there yet)
//   npm run db:reset    deletes the database and creates it again (ALL data is lost)
//   npm run db:seed     adds the admin account and demo data (start the backend first)
//
// Order for a fresh database:
//   npm run db:create  ->  npm run migration:run  ->  npm run start:dev  ->  npm run db:seed (second terminal)

import fs from 'fs';
import crypto from 'crypto';
import pg from 'pg';
import bcrypt from 'bcrypt';
import axios from 'axios';

// ---------- settings from .env (read by hand, no extra package needed)
function readEnv() {
  if (!fs.existsSync('.env')) {
    console.log('No .env file found. Copy .env.example to .env and fill in your database details first.');
    process.exit(1);
  }
  let env = {};
  for (let line of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
    let match = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (match) {
      env[match[1]] = match[2].replace(/^["']|["']$/g, '');
    }
  }
  return env;
}

const env = readEnv();

// These commands delete data and add demo accounts with known passwords, so they are only for your own computer
if (env.DB_SSL === 'true') {
  console.log('DB_SSL is true, so .env points to a hosted database. The db: commands are only for a local database.');
  process.exit(1);
}

const api = `http://localhost:${env.PORT || 3000}`;

function connect(database) {
  return new pg.Client({
    host: env.DB_HOST,
    port: Number(env.DB_PORT),
    user: env.DB_USERNAME,
    password: env.DB_PASSWORD,
    database: database,
  });
}

// ---------- create / reset

async function createDatabase() {
  let client = connect('postgres');
  await client.connect();
  let found = await client.query('select 1 from pg_database where datname = $1', [env.DB_DATABASE]);
  if (found.rowCount > 0) {
    console.log(`Database "${env.DB_DATABASE}" already exists.`);
  } else {
    await client.query(`create database "${env.DB_DATABASE}"`);
    console.log(`Database "${env.DB_DATABASE}" created. Now run: npm run migration:run`);
  }
  await client.end();
}

async function resetDatabase() {
  let client = connect('postgres');
  await client.connect();
  await client.query(`drop database if exists "${env.DB_DATABASE}" with (force)`);
  await client.query(`create database "${env.DB_DATABASE}"`);
  await client.end();
  console.log(`Database "${env.DB_DATABASE}" is now empty. Next: npm run migration:run, then npm run start:dev, then npm run db:seed`);
}

// ---------- seed

let tokens = {};

// one API call; stops the whole seed with a clear message if it fails
async function call(step, method, url, body, who) {
  try {
    let headers = (who) ? { Authorization: `Bearer ${tokens[who]}` } : {};
    let response = await axios({ method: method, url: api + url, data: body, headers: headers });
    return response.data;
  } catch (error) {
    let message = error.response?.data?.message ?? error.message;
    console.log(`\nSeed stopped at "${step}": ${JSON.stringify(message)}`);
    process.exit(1);
  }
}

function daysFromToday(days) {
  // the date in Dhaka (UTC+6), like the backend: before 06:00 the UTC date is still yesterday
  return new Date(Date.now() + 6 * 3600000 + days * 86400000).toISOString().slice(0, 10);
}

async function addAdmin() {
  let client = connect(env.DB_DATABASE);
  await client.connect();
  let table = await client.query("select 1 from information_schema.tables where table_name = 'administrator'");
  if (table.rowCount === 0) {
    console.log('The tables are not there yet. Run npm run migration:run first, then npm run db:seed again.');
    process.exit(1);
  }
  let hash = await bcrypt.hash('Admin@123', 10);
  await client.query(
    "insert into administrator (full_name, email, password_hash, role_tier, admin_status) values ($1, $2, $3, 'super', 'active') on conflict (email) do nothing",
    ['System Admin', 'admin@shasroy.com', hash],
  );
  await client.end();
  console.log('Admin account ready');
}

// Demo users go straight into the database, because normal registration needs a code from an email
async function addUser(fullName, mobileNumber, email, dateOfBirth, pin) {
  let client = connect(env.DB_DATABASE);
  await client.connect();
  await client.query(
    "insert into users (full_name, mobile_number, email, email_verified_at, date_of_birth, pin_hash, terms_consent, registration_status) values ($1, $2, $3, now(), $4, $5, true, 'registered')",
    [fullName, mobileNumber, email, dateOfBirth, await bcrypt.hash(pin, 10)],
  );
  await client.end();
}

async function seed() {
  try {
    await axios.get(api + '/api');
  } catch (error) {
    if (!error.response) {
      console.log(`The backend is not running at ${api}. Start it with npm run start:dev, then run npm run db:seed again.`);
      process.exit(1);
    }
  }

  await addAdmin();
  tokens.admin = (await call('admin login', 'post', '/auth/admin-login', { email: 'admin@shasroy.com', password: 'Admin@123' })).accessToken;

  let zones = await call('check zones', 'get', '/service-zones', null, 'admin');
  if (Array.isArray(zones) && zones.length > 0) {
    console.log('This database already has data. To start again: stop the backend, then npm run db:reset, npm run migration:run, npm run start:dev and npm run db:seed.');
    process.exit(0);
  }

  // zones
  let dhanmondi = await call('zone Dhanmondi', 'post', '/service-zones/create-service-zone', { zoneName: 'Dhanmondi', boundaryDefinition: 'Dhanmondi R/A, Dhaka', zoneStatus: 'active' }, 'admin');
  await call('zone Mirpur', 'post', '/service-zones/create-service-zone', { zoneName: 'Mirpur', boundaryDefinition: 'Mirpur 1-14, Dhaka', zoneStatus: 'active' }, 'admin');
  let zoneId = dhanmondi.zone.zoneId;
  console.log('Zones: Dhanmondi, Mirpur');

  // customer: registered, eKYC verified, zone chosen
  await addUser('Rahim Uddin', '01711111111', 'customer@example.com', '1998-05-10', '1234');
  tokens.user = (await call('customer login', 'post', '/auth/login', { mobileNumber: '01711111111', pin: '1234' })).accessToken;
  await call('customer eKYC', 'post', '/ekyc/submit', { nidNumber: '1234739164', nidFrontUrl: 'https://example.com/nid-front.jpg', nidBackUrl: 'https://example.com/nid-back.jpg', selfieUrl: 'https://example.com/selfie.jpg', consent: true }, 'user');
  let pendingEkyc = await call('pending eKYC', 'get', '/administrator/ekyc/pending', null, 'admin');
  await call('verify eKYC', 'patch', `/administrator/ekyc/${pendingEkyc.applications[0].ekycId}/status`, { status: 'verified' }, 'admin');
  await call('customer zone', 'patch', '/users/select-zone', { zoneId: zoneId }, 'user');
  console.log('Customer: Rahim Uddin');

  // merchant: applied, approved, zone assigned
  await addUser('Karim Ahmed', '01722222222', 'merchant@example.com', '1990-02-02', '5678');
  tokens.merchantUser = (await call('merchant user login', 'post', '/auth/login', { mobileNumber: '01722222222', pin: '5678' })).accessToken;
  await call('merchant apply', 'post', '/merchants/register', { businessName: 'Fresh Farm Store', businessCategory: 'Grocery', contactPerson: 'Karim Ahmed', contactPhone: '01822222222', pin: '739164', tradeLicenseRef: 'TL-2026-001', pickupAddress: 'House 5, Road 7, Dhanmondi, Dhaka', pickupInstructions: 'Ring the bell and show your pickup code' }, 'merchantUser');
  await call('merchant document', 'post', '/merchants/documents', { documentType: 'TRADE_LICENSE', documentUrl: 'https://example.com/trade-license.pdf' }, 'merchantUser');
  let pendingMerchants = await call('pending merchants', 'get', '/administrator/merchants/pending', null, 'admin');
  let merchantId = pendingMerchants.merchants[0].merchantId;
  await call('approve merchant', 'patch', `/administrator/merchants/${merchantId}/approve`, {}, 'admin');
  await call('merchant zone', 'post', '/merchant-zones/assign', { merchantId: merchantId, zoneId: zoneId }, 'admin');
  tokens.merchant = (await call('merchant login', 'post', '/auth/merchant-login', { mobileNumber: '01822222222', pin: '739164' })).accessToken;
  console.log('Merchant: Fresh Farm Store');

  // products: market price + discount rule per category, then the listing, approved by admin
  let products = [
    { name: 'Milk', category: 'Dairy', unit: 'litre', market: 100, price: 95, days: 10 },
    { name: 'Bread', category: 'Bakery', unit: 'pack', market: 60, price: 55, days: 8 },
    { name: 'Croissant', category: 'Bakery', unit: 'pack', market: 150, price: 160, days: 9 },
    { name: 'Cheddar Cheese', category: 'Dairy', unit: 'pack', market: 420, price: 450, days: 25 },
    { name: 'Broccoli', category: 'Vegetables', unit: 'piece', market: 100, price: 110, days: 10 },
    { name: 'Orange Juice', category: 'Beverages', unit: 'litre', market: 200, price: 220, days: 15 },
    { name: 'Honey', category: 'Grocery', unit: 'jar', market: 480, price: 520, days: 90 },
    { name: 'Basmati Rice', category: 'Grains', unit: 'kg', market: 170, price: 190, days: 60 },
    { name: 'Fresh Apple', category: 'Fruits', unit: 'kg', market: 300, price: 320, days: 12 },
  ];
  let categories = [];
  let listings = {};
  for (let p of products) {
    await call(`market price ${p.name}`, 'post', '/pricing/market-prices', { category: p.category, productName: p.name, unit: p.unit, marketPrice: p.market, sourceName: 'Demo data' }, 'admin');
    if (!categories.includes(p.category)) {
      await call(`discount rule ${p.category}`, 'post', '/pricing/discount-rules', { category: p.category, discountPercent: 75 }, 'admin');
      categories.push(p.category);
    }
    let created = await call(`product ${p.name}`, 'post', '/products', { productName: p.name, category: p.category, description: `${p.name}, close to its best-before date`, quantityAvailable: 40, unit: p.unit, expiryDate: daysFromToday(p.days), expiryPhotoUrl: 'https://example.com/expiry-label.jpg', merchantOriginalPrice: p.price, zoneIds: [zoneId] }, 'merchant');
    let listingId = created.listingId;
    await call(`approve ${p.name}`, 'patch', `/administrator/products/${listingId}/approve`, {}, 'admin');
    listings[p.name] = listingId;
  }
  console.log(`Products: ${products.length}, approved`);

  // bundle and purchase limit
  let bundle = await call('bundle', 'post', '/bundles', { bundleName: 'Breakfast Pack' }, 'merchant');
  await call('bundle item Milk', 'post', `/bundles/${bundle.bundleId}/items`, { listingId: listings['Milk'], quantity: 1 }, 'merchant');
  await call('bundle item Bread', 'post', `/bundles/${bundle.bundleId}/items`, { listingId: listings['Bread'], quantity: 1 }, 'merchant');
  await call('bundle active', 'patch', `/bundles/${bundle.bundleId}`, { bundleStatus: 'ACTIVE' }, 'merchant');
  await call('purchase limit', 'post', '/purchase-limits/set-limit', { listing_id: listings['Milk'], max_quantity: 5, period_type: 'daily' }, 'admin');
  console.log('Bundle: Breakfast Pack; purchase limit: 5 Milk a day');

  // one order paid and picked up, one waiting for payment
  let order = await call('order 1', 'post', '/orders/place-order', { zone_id: zoneId, fulfillment_type: 'pickup', items: [{ listing_id: listings['Milk'], quantity: 2 }, { listing_id: listings['Bread'], quantity: 1 }] }, 'user');
  let orderId = order.order_id;
  await call('pay order 1', 'post', `/payments/orders/${orderId}/simulate`, { payment_method: 'bKash', simulation_result: 'success', idempotency_ref: crypto.randomUUID() }, 'user');
  let pickup = await call('pickup code', 'get', `/orders/${orderId}/pickup-info`, null, 'user');
  await call('order preparing', 'patch', `/orders/update-status/${orderId}`, { order_status: 'Preparing' }, 'merchant');
  await call('order ready', 'patch', `/orders/update-status/${orderId}`, { order_status: 'Ready for Pickup' }, 'merchant');
  await call('order picked up', 'post', `/orders/${orderId}/confirm-pickup`, { pickup_code: String(pickup.pickup_code) }, 'merchant');
  await call('order 2', 'post', '/orders/place-order', { zone_id: zoneId, fulfillment_type: 'pickup', items: [{ listing_id: listings['Honey'], quantity: 1 }] }, 'user');
  console.log('Orders: 1 picked up, 1 waiting for payment');

  // organisation, donation, advertisement, complaint
  let org = await call('organisation', 'post', '/organizations/create-organization', { org_name: 'Helping Hands NGO', contact_person: 'Rahim Uddin', contact_phone: '01711111111' }, 'user');
  let orgId = org.organization.org_id;
  await call('verify organisation', 'patch', `/organizations/verify-organization/${orgId}`, {}, 'admin');
  let donation = await call('merchant donation', 'post', '/donations/merchant-donate', { listing_id: listings['Croissant'], zone_id: zoneId, quantity: 3 }, 'merchant');
  await call('allocate donation', 'patch', `/donations/allocate/${donation.donation_id}`, { org_id: orgId }, 'admin');
  let ad = await call('advertisement', 'post', '/advertisements/create-advertisement', { campaign_name: 'Winter Food Drive', content_url: 'https://example.com/banner.png', start_date: daysFromToday(1), end_date: daysFromToday(15), budget: 1500 }, 'user');
  let adId = ad.ad_id;
  await call('pay advertisement', 'post', `/advertisements/${adId}/simulate-payment`, { payment_method: 'bKash', simulation_result: 'success', idempotency_ref: crypto.randomUUID() }, 'user');
  await call('approve advertisement', 'patch', `/advertisements/approve-advertisement/${adId}`, { reason: 'Content OK' }, 'admin');
  await call('complaint', 'post', '/complaints', { category: 'ORDER', subject: 'Late pickup', description: 'The store was closed at the pickup time shown.', relatedEntityType: 'ORDER', relatedEntityId: orderId }, 'user');
  console.log('Organisation, donation, advertisement and complaint added');

  console.log(`
Done. Log in at http://localhost:3001 with:
  Customer  01711111111 / PIN 1234
  Merchant  01822222222 / PIN 739164   (Merchant login; the owner's customer login is 01722222222 / 5678)
  Admin     admin@shasroy.com / Admin@123   (Admin login)`);
}

// ---------- which command
let command = process.argv[2];
if (command === 'create') {
  await createDatabase();
} else if (command === 'reset') {
  await resetDatabase();
} else if (command === 'seed') {
  await seed();
} else {
  console.log('Use: npm run db:create, npm run db:reset or npm run db:seed');
}
