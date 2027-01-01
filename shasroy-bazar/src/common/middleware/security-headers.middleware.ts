import type { NextFunction, Request, Response } from 'express';

// Tells the browser to be careful with the answers of this API
export function securityHeaders(req: Request, res: Response, next: NextFunction) {
  // Do not guess the file type of an answer
  res.setHeader('X-Content-Type-Options', 'nosniff');
  // Another website cannot show the API docs inside its own page
  res.setHeader('X-Frame-Options', 'DENY');
  // Do not send our addresses to other websites
  res.setHeader('Referrer-Policy', 'no-referrer');
  if (req.secure) {
    // Only when hosted with HTTPS: use HTTPS for the next 180 days
    res.setHeader('Strict-Transport-Security', 'max-age=15552000');
  }
  next();
}
