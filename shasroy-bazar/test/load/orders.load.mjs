// Load test for placing orders on one popular product, on your own computer only.
//
//   1. start the built backend with a seeded test database: npm run start:prod
//   2. in a second terminal: node test/load/orders.load.mjs 1 5 10 25 50
//
// The numbers are the customers ordering at the same time in each stage.
// There is stock for only half of the orders, so the script also checks that not one unit too many is sold.
// It adds its own customers and product, and deletes them and their orders at the end.
import fs from 'node:fs';
import bcrypt from 'bcrypt';
import pg from 'pg';

const api = process.env.API_URL || 'http://localhost:3000';
const perUser = Number(process.env.REQUESTS_PER_USER || 8);
const stages = process.argv.slice(2).map(Number);

if (fs.existsSync('.env')) process.loadEnvFile('.env');
const { DB_HOST, DB_PORT, DB_USERNAME, DB_PASSWORD, DB_DATABASE } = process.env;
if (!['localhost', '127.0.0.1'].includes(new URL(api).hostname) || !['localhost', '127.0.0.1'].includes(DB_HOST)) {
  console.log('This script only runs against your own computer.');
  process.exit(1);
}
if (!/test/i.test(DB_DATABASE)) {
  console.log('The database name in .env must contain "test", because this script writes to it.');
  process.exit(1);
}

const db = new pg.Pool({ host: DB_HOST, port: Number(DB_PORT), user: DB_USERNAME, password: DB_PASSWORD, database: DB_DATABASE, max: 2 });
const q = async (sql, values) => (await db.query(sql, values)).rows;

async function post(url, body, token) {
  const started = performance.now();
  let status = 0;
  let data = {};
  try {
    const headers = { 'content-type': 'application/json', authorization: `Bearer ${token}` };
    const res = await fetch(api + url, { method: 'POST', headers, body: JSON.stringify(body) });
    status = res.status;
    data = await res.json();
  } catch {
    // status 0 = no answer
  }
  return { status, data, ms: performance.now() - started };
}

const [shop] = await q('select pl.*, mz.zone_id from product_listing pl join merchant_zone mz using (merchant_id) order by pl.listing_id limit 1');
if (!shop) {
  console.log('No products found. Run npm run db:seed first.');
  process.exit(1);
}
const [{ listing_id: listingId }] = await q(
  `insert into product_listing (product_name, category, quantity_available, unit, expiry_date, expiry_photo_url, system_price, listing_status, moderation_status, merchant_id)
   values ('Load Test Product', $1, 0, 'pack', current_date + 30, 'https://example.com/label.jpg', 10, 'ACTIVE', 'APPROVED', $2) returning listing_id`,
  [shop.category, shop.merchant_id],
);
const pinHash = await bcrypt.hash('1234', 10);
const customers = [];
const first = Date.now() % 100000000;
for (let i = 0; i < Math.max(...stages); i++) {
  const mobileNumber = `018${String((first + i) % 100000000).padStart(8, '0')}`;
  const [user] = await q(
    `insert into users (full_name, mobile_number, email, date_of_birth, pin_hash, terms_consent, registration_status, ekyc_status, selected_zone_id)
     values ('Load Test', $1, $2, '1995-05-05', $3, true, 'registered', 'verified', $4) returning user_id`,
    [mobileNumber, `order${mobileNumber}@load.test`, pinHash, shop.zone_id],
  );
  customers.push({ userId: user.user_id, token: (await post('/auth/login', { mobileNumber, pin: '1234' })).data.accessToken });
}

console.log('users requests   req/s  avg ms  p95 ms  p99 ms  errors  stock  sold  left');
for (const users of stages) {
  const total = Math.max(20, users * perUser);
  const stock = total / 2;
  await q('update product_listing set quantity_available = $1 where listing_id = $2', [stock, listingId]);
  let waiting = total;
  const results = [];
  const started = performance.now();
  await Promise.all(customers.slice(0, users).map(async (customer) => {
    while (waiting-- > 0) {
      results.push(await post('/orders/place-order', { zone_id: shop.zone_id, items: [{ listing_id: listingId, quantity: 1 }] }, customer.token));
    }
  }));
  const seconds = (performance.now() - started) / 1000;
  const times = results.map((r) => r.ms).sort((a, b) => a - b);
  const at = (part) => Math.round(times[Math.min(times.length - 1, Math.ceil(times.length * part) - 1)]);
  // 201 = ordered, 400 = sold out. Everything else is an error
  const errors = results.filter((r) => r.status !== 201 && r.status !== 400).length;
  const sold = results.filter((r) => r.status === 201).length;
  const [{ quantity_available: left }] = await q('select quantity_available from product_listing where listing_id = $1', [listingId]);
  console.log([
    String(users).padStart(5), String(results.length).padStart(8), (results.length / seconds).toFixed(1).padStart(7),
    String(Math.round(times.reduce((a, b) => a + b, 0) / times.length)).padStart(7), String(at(0.95)).padStart(7), String(at(0.99)).padStart(7),
    `${((errors / results.length) * 100).toFixed(1)}%`.padStart(7), String(stock).padStart(6), String(sold).padStart(5), String(Number(left)).padStart(5),
  ].join(' '));
  if (sold !== stock || Number(left) !== 0) {
    console.log('WRONG: the number of orders does not match the stock.');
    process.exitCode = 1;
  }
}

// delete everything this script added
const userIds = customers.map((c) => c.userId);
const orderIds = (await q('select order_id from "Order" where user_id = any($1)', [userIds])).map((o) => o.order_id);
await q('delete from notifications where related_order_id = any($1)', [orderIds]);
await q('delete from "Order_Item" where order_id = any($1)', [orderIds]);
await q('delete from "Order" where order_id = any($1)', [orderIds]);
await q('delete from inventory_adjustments where listing_id = $1', [listingId]);
await q('delete from product_listing where listing_id = $1', [listingId]);
await q('delete from users where user_id = any($1)', [userIds]);
await db.end();
