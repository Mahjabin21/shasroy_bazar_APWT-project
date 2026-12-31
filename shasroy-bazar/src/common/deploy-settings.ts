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
