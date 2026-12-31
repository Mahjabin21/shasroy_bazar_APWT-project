import { Transform } from 'class-transformer';

// "  New   Market " becomes "New Market", so a value of only spaces counts as empty
export const Trim = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim().replace(/ +/g, ' ') : (value as unknown)));
