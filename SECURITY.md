# Security

Found a problem? Tell Maisha privately. Do not write it in a public issue. Test attacks only on your own computer.

## Rules

1. The backend decides. A hidden button or a check on the page is not protection.
2. Take the user from the login token, never from the request body.
3. Passwords, PINs and codes are stored only as hashes and never appear in a response or a log.
4. Secrets live only in `.env`. A secret that reached Git must be replaced, because deleting it is not enough.
5. Error messages show no internal details.

## Checklist for every new endpoint

- [ ] Login needed? Which roles? Test with no login and with the wrong role
- [ ] Can a person open or change someone else's data by changing the id?
- [ ] Every field has a type, a length and a format in the DTO
- [ ] Database queries use TypeORM or `$1` values, never text joined with `+`
- [ ] The response has no hashes, and no personal data the person should not see
- [ ] Two requests at the same moment cannot break a limit, a stock count or a payment
- [ ] Prices, amounts and statuses come from the database, never from the page
- [ ] Open to everyone? Then it needs a rate limit
- [ ] Logs hold no codes, PINs, tokens, emails or phone numbers

## eKYC: attacks we tried

Each one has a test in `test/ekyc.e2e-spec.ts`.

| Attack | Protection |
| --- | --- |
| Use the 13 and the 17 digit form of one NID for two accounts, or change the birth year in front | Only the last 13 digits are compared, and a unique index in the database does the same |
| Many accounts send one NID at the same moment | The unique index lets one in, the others get a clear message |
| Send the form many times at the same moment | The user's row is locked, so only the first one is accepted |
| Read or decide an application without being an admin | Login and role are checked, and the list has no NID |

## Registration: attacks we tried

Each one has a test in `test/registration.e2e-spec.ts` or in the `*.spec.ts` files.

| Attack | Protection |
| --- | --- |
| Create an account without a code | No account exists before the right code |
| Guess the code, also 50 guesses at once | 5 tries counted one by one in the database, then a 15 minute block |
| Skip the block with a new registration | The block follows the email address |
| Use a code twice, or an old code | One use only, and only the newest code of a registration |
| Fill a stranger's inbox | 60 seconds between codes, 5 codes an hour for one email, a limit for each IP address |
| Send spam through the name field | The name is never in the email |
| Read codes from the database | Only a hash made with the server's secret is stored |
| Send an impossible date of birth, so that the database error writes the form and the PIN hash into the log | Only a real date is accepted, before the database is used |
| Two people take one number at the same moment | Unique columns, and the second person gets a clear message |

## Known risks

| Risk | Level | Plan |
| --- | --- | --- |
| An email code does not prove that the mobile number belongs to the person | Medium | Accepted by the team lead for this release. SMS later |
| The register form says when a number or email already has an account (needed by FR-01) | Low | Limited requests for each IP address |
| Someone can use up the 5 codes an hour of another person's email | Low | Accepted. It ends after an hour |
| One person can still use the 10 digit smart card number for one account and the 13 or 17 digit number for another. The numbers have nothing in common, so only the national NID server can connect them | Medium | The admin compares name, date of birth and photos. A real NID check later |
| Behind a hosting proxy, all visitors look like one IP address, so 30 forms an hour would be the limit for everyone | High when hosted | Set `trust proxy` in the hosting task (S15) |
| The free email plan has 200 emails a month. An attacker with many IP addresses could use them up, and nobody could register | Medium when hosted | Watch the usage in EmailJS. A paid plan or a CAPTCHA if it happens |
| The EmailJS private key can send any email from our Gmail | High if it leaks | Only in `.env`, never in the frontend. Make a new one if it leaks |
| When the database itself fails (for example it is full), NestJS writes the values of that query into the log, for every module | Medium | Separate Pull Request: one error filter that logs only the error code |
| Limits are counted in memory, for one running backend | Low | Use a shared store if there is ever more than one |
| CORS allows only `localhost:3001` | Setup | Change it in the hosting task (S15) |
| No security headers (for example with `helmet`) | Low | Hosting task (S15) |
| `npm audit`: `mysql2` (high, installed but not used, we use PostgreSQL) and `axios` (moderate) | Low | Separate Pull Request |

## When hosted

- `NODE_ENV=production`, a new long `JWT_SECRET` and the four `EMAILJS_` settings
- No demo accounts, HTTPS only
