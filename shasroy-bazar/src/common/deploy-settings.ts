// Settings that change between a laptop and a hosted server. The values come from .env

// Address of the website. Only this address may call the API from a browser (CORS)
export function frontendUrl(): string {
  const url = process.env.FRONTEND_URL || 'http://localhost:3001';
  // Browsers send the address without a / at the end, so https://site.com/ would never match
  return url.replace(/\/+$/, '');
}

// Hosted databases need an encrypted connection, a local PostgreSQL does not.
// With true, the certificate of the database is checked too
export function databaseSsl(): boolean {
  const value = process.env.DB_SSL || 'false';
  if (value !== 'true' && value !== 'false') {
    // A typing mistake must not turn the encryption off without anyone noticing
    throw new Error('DB_SSL in .env must be true or false');
  }
  return value === 'true';
}

// How many proxies of the host stand in front of the API. Without it, all visitors look like
// one IP address, and the limits for one visitor would stop everyone. 0 = none (your own laptop)
export function trustedProxies(): number {
  const value = process.env.TRUST_PROXY || '0';
  if (!/^\d$/.test(value)) {
    // "true" would let a visitor invent an IP address and escape the limits
    throw new Error('TRUST_PROXY in .env must be a number from 0 to 9');
  }
  return Number(value);
}
