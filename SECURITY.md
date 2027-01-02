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
- [ ] Changes something as admin? Then it needs a line in `src/action-log/action-list.ts`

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

## Admin pages: attacks we tried

Each one has a test in `test/admin-pages.e2e-spec.ts`.

| Attack | Protection |
| --- | --- |
| An administrator reads a customer's pickup code from the order list and collects the order | The code is removed from every order an administrator can read. Only the customer gets it |
| Open orders, refunds, payments, limits or reports without a login, or as a customer | Refused by the login and role guards |
| Save a purchase limit for one product 8 times at once (most got a server error) | The product row is locked, so there is one limit and no error |
| Send a limit or a product id that is too large for the database | Refused by the DTO before the database is used |

## Admin decisions: attacks we tried

Donations, organisations, advertisements and complaints. Each one has a test in `test/admin-decisions.e2e-spec.ts`.

| Attack | Protection |
| --- | --- |
| Allocate and reject one donation at the same moment (both counted, and the store got the stock of given food back) | The donation row is locked, so the first decision counts |
| Two administrators decide about one organisation or take one complaint at once | The same lock, one history row and one notification |
| Give food to an organisation after it expired while the donation was waiting | The expiry date is checked again when it is allocated |
| Delete an organisation that has donations or advertisements, also while a donation is given to it | Refused with a message, the records stay |
| A review reason that is a number, a list, only spaces or very long (some gave a server error) | Refused by the DTO before the database is used |
| A complaint with an evidence link that is not a web page, for the administrator to click on | Only `http://` and `https://` links are accepted |
| Decide or read the admin lists as a customer, as a merchant or without a login | Refused by the login and role guards |

## Admin action log (NFR-13)

- Every action of an admin that changes something is recorded: who, what, when, the status before and after, and the reason
- The record is written before the action. Without a record the action does not run
- The API can only read the log. The reason is stored, but no NID number, password or phone number
- A new admin route needs a line in `src/action-log/action-list.ts`. A test fails when it is missing

## Orders: attacks we tried

Each one has a test in `test/last-unit.e2e-spec.ts`. The purchase limit has its own file, `test/purchase-limit.e2e-spec.ts`.

| Attack | Protection |
| --- | --- |
| 2 or 20 customers order the last unit at the same moment | The product row is locked, so the orders go one by one. One order, the others see "Insufficient stock" |
| One customer sends the same order 10 times at once | The same lock: only as many orders as there is stock |
| The last unit is ordered alone and inside a bundle | Bundles lock their products too. A refused order keeps nothing |
| One customer sends many orders at once to buy more than the purchase limit, alone or inside bundles | The limit is checked and counted while the product is locked, in the same transaction as the order |
| Orders with the same products in opposite order (they blocked each other, and most got a server error) | Bundles and products are always locked from the lowest id |
| Cancel, late payment and the clean-up of unpaid orders at the same moment | The order row is locked, so the stock goes back only once |

## Refunds and wrong input: attacks we tried

Each one has a test in `test/refunds.e2e-spec.ts`.

| Attack | Protection |
| --- | --- |
| Ask 6 times at once for a refund of one order | The order row is locked, so there is one refund. The others see "A refund request already exists" |
| Approve and reject one refund at the same moment | The refund row is locked. The first decision counts, and the customer gets one notification |
| Ask for, read or approve someone else's refund | The customer comes from the login token, and only an administrator decides |
| Send ids that are too large, negative, or not a number in an order or a refund | Refused by the DTO before the database is used |

## Merchant login: attacks we tried

One person has two separate logins: the customer number and PIN, and the store number and 6-digit merchant PIN. Each attack has a test in `test/merchant-login.e2e-spec.ts`.

| Attack | Protection |
| --- | --- |
| Open the store with the customer number or PIN | The store is found only by its own number, and has its own PIN hash |
| Change the merchant PIN with a stolen customer login | A store login can be chosen only once |
| Choose a PIN that a stranger tries first | New PINs have 6 digits. Repeated digits, digits in order, the person's own numbers and date of birth are refused, for customers and stores |
| Guess a PIN, also 30 guesses at once | Tries are counted one by one. 3 wrong PINs block the login for 5 minutes, every 3 more for 30 minutes. Customer and store are counted separately |
| Use the apply form to find out the customer PIN | The PIN is compared last, after every other check |
| Two people take one number at the same moment, as a customer or as a store | Requests for one number wait for each other, and store numbers are unique |
| Use an open login after the store is suspended | The store status is checked on every request |

## Handover: attacks we tried

Each one has a test in `test/handover.e2e-spec.ts`.

| Attack | Protection |
| --- | --- |
| A store tries every pickup code, to hand over an order without the customer | 5 tries for one order, then a 10 minute block. `/orders/007` counts as `/orders/7` |
| Another store tries codes, and the answer tells which one is right | The owner of the order is checked before the code. Its tries do not block the real store |
| The right code is sent 5 times at once, or together with "No Show" and "Cancel" | The order row is locked, so only the first one counts and the stock is right |
| A store reads the code from its order list | The code is removed from every order the store can read |

## Forgotten PIN: attacks we tried

Each one has a test in `test/pin-reset.e2e-spec.ts`.

| Attack | Protection |
| --- | --- |
| Find out which numbers have an account | The same answer, the same limits and the same error for every number. The email is sent in the background, so the time does not tell either |
| Guess the code, also 40 guesses at once | 5 tries counted one by one, then the code ends. 3 codes an hour for one number |
| Use a code twice, an old code, or a code of another person | One use only, 2 minutes, only the newest code, and it belongs to one request |
| Keep using a stolen login after the PIN is changed | Every login from before the change ends |
| Fill a person's inbox | 60 seconds between codes, 3 an hour for one number, a limit for each IP address |
| Read codes from the database | Only a hash made with the server's secret is stored |

## Payments: attacks we tried

Each one has a test in `test/payments.e2e-spec.ts`.

| Attack | Protection |
| --- | --- |
| Pay for an old order after the store is suspended or its owner is blocked (nobody could hand it over) | The store is checked before every payment. Money that is already on its way is saved as "Needs Refund" |
| Send the same payment request 5 times at once | The order row is locked first, so there is one payment, and every request gets the same answer |
| Send 5 different payments for one order at once | The same lock: one is accepted, the others are refused |
| Pay someone else's order, or reuse the reference of their payment | The order is found only together with the customer from the login token |

## One browser for several people

| Attack | Protection |
| --- | --- |
| The next person in the same tab sees the donations, advertisements or cart of the person who logged out | Login and logout load the whole site again, which empties the pages in memory. Every customer has their own cart |

## Known risks

PINs from before the 6-digit rule still work until the person changes them.

| Risk | Level | Plan |
| --- | --- | --- |
| An email code does not prove that the mobile number belongs to the person | Medium | Accepted by the team lead for this release. SMS later |
| The merchant number is not proved with a code | Medium | The admin calls the number before approving. SMS later |
| Customers see the store number on their orders, so someone could block a store's login with wrong PINs | Low | Accepted. An open login keeps working, and Forgot PIN removes the block |
| Someone who can read a person's email can change both PINs | Medium | Accepted. The owner gets an email about every change |
| Accounts without an email cannot use Forgot PIN | Low | They contact support |
| The admin login has no block after wrong passwords | High when hosted | No block for now (team lead). Use a long password that is used nowhere else |
| The register form says when a number or email already has an account (needed by FR-01) | Low | Limited requests for each IP address |
| Someone can use up the 5 codes an hour of another person's email | Low | Accepted. It ends after an hour |
| One person can still use the 10 digit smart card number for one account and the 13 or 17 digit number for another. The numbers have nothing in common, so only the national NID server can connect them | Medium | The admin compares name, date of birth and photos. A real NID check later |
| Behind a hosting proxy, all visitors would look like one IP address and share one limit | High when hosted | `TRUST_PROXY` fixes it. The right number must be checked on the live server |
| The free email plan has 200 emails a month. An attacker with many IP addresses could use them up, and nobody could register | Medium when hosted | Watch the usage in EmailJS. A paid plan or a CAPTCHA if it happens |
| The EmailJS private key can send any email from our Gmail | High if it leaks | Only in `.env`, never in the frontend. Make a new one if it leaks |
| When the database itself fails (for example it is full), NestJS writes the values of that query into the log, for every module | Medium | Separate Pull Request: one error filter that logs only the error code |
| Limits are counted in memory, for one running backend | Low | Use a shared store if there is ever more than one |
| CORS allows only the address in `FRONTEND_URL` | Setup | Set the live address in the hosting task (S15) |
| `npm audit`: `mysql2` (high, installed but not used, we use PostgreSQL) and `axios` (moderate) | Low | Separate Pull Request |

## Market prices: attacks we tried

Each one has a test in `test/market-prices.e2e-spec.ts` or `src/pricing/price-list.spec.ts`.

| Attack | Protection |
| --- | --- |
| A merchant raises the selling price with a high price of their own | That price is never used. Without an MRP or a market price the listing waits, and it cannot be approved |
| A merchant changes the MRP after the review | The MRP cannot be edited. The admin compares it with its photo before approving |
| Add or import prices as a customer, as a merchant or without a login | Refused by the login and role guards |
| Import a file with wrong prices, SQL, HTML or thousands of lines | Every line is checked, 500 lines at most, and one wrong line refuses the whole file |
| A typing mistake makes a price 10 times higher | A change of more than 30% must be confirmed, and the backend checks it, not only the page |
| Confirm a change after another admin changed the price | The confirmation holds the last price that the admin saw, so it is asked again |
| Several admins save prices at once, or a listing is added at the same moment | They wait for each other: one active price, and no listing is forgotten on hold |

## When hosted

All steps are in `HOSTING.md`.

- `NODE_ENV=production`, a new long `JWT_SECRET` and the four `EMAILJS_` settings
- `FRONTEND_URL`, `BACKEND_URL` and `DB_SSL=true`, and `NEXT_PUBLIC_API_URL` for the frontend
- `TRUST_PROXY`, so the limits count each visitor and nobody can escape them with an invented IP address
- The first admin comes from `FIRST_ADMIN_EMAIL` and `FIRST_ADMIN_PASSWORD`. Delete the password after the first start
- No demo accounts, HTTPS only
