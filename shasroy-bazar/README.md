<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Project setup

```bash
$ npm install
```

## Database setup

1. Copy `.env.example` to `.env` and fill in your PostgreSQL username and password.
2. Run these in order:

```bash
$ npm run db:create       # creates the database named in .env
$ npm run migration:run   # creates all tables
$ npm run start:dev       # starts the backend
$ npm run db:seed         # adds demo data (run it in a second terminal)
```

If you already have tables from before migrations, run `npm run db:reset` first. It deletes all data in your local database.

### Demo accounts (local use only)

| Role | Login | Password or PIN |
| --- | --- | --- |
| Customer | 01711111111 | 1234 |
| Merchant (Merchant login) | 01822222222 | 739164 |
| The merchant's own customer account | 01722222222 | 5678 |
| Admin | admin@shasroy.com | Admin@123 |

### Online payment (SSLCommerz sandbox)

Test payments only, no real money. Add `SSLCZ_STORE_ID` and `SSLCZ_STORE_PASSWORD` to `.env` (free account: https://developer.sslcommerz.com) and restart the backend. Without them, only the demo payment works. Never commit these values.

| Test detail | Value |
| --- | --- |
| Card | 4111 1111 1111 1111, CVV 111, any future expiry date |
| OTP | 123456 or 111111 |

On the last page, choose **Success**, **Failed** or **Success with risk** (the order stays on hold). Never use a real card.

### Email code at registration

A new customer types a code from their email before the account is created.

- **On your own laptop:** nothing to set up. The email is saved in the `dev-mails` folder. Open the newest file to see the code.
- **Real emails:** use EmailJS, which sends from your own Gmail. It is free for 200 emails a month:
  1. Make an account at https://www.emailjs.com. No card or phone number is needed.
  2. **Email Services**: add Gmail, connect your account and allow it to send email on your behalf.
  3. **Email Templates**: make a template with **To Email** `{{to_email}}`, **Subject** `{{subject}}` and **Content** `{{message}}`. Click **Save** first, then copy the template ID.
  4. **Account > Security > API Settings**: choose **Server-side** and click **Save Changes**.
  5. Put the service ID, template ID, public key and private key in `.env`, then restart the backend. Never commit them.

If the terminal says `Email could not be sent`, look at the number after it:

| Number | What to do |
| --- | --- |
| 400 or 404 | An ID or key in `.env` is wrong, or the template was not saved |
| 403 | Do step 4 again |
| 412 | Connect Gmail again and allow it to send email |
| 422 | **To Email** in the template must be `{{to_email}}` |
| 429 | Wait a minute, or the 200 emails of this month are used |

After you pull this change, run `npm install` and `npm run migration:run`. Accounts made before it keep working without an email.

### Market prices

The selling price is a market price minus the discount. The first source with a price is used:

1. The price printed on the pack (MRP), sent by the merchant with a photo and checked by the admin.
2. The market price on the admin's Pricing page: imported from a CSV file or typed by an admin.
3. No price: the listing waits on hold until an admin adds one.

Make the CSV file from the TCB daily report. The middle of the lowest and the highest price is used:

```csv
category,productName,unit,lowestPrice,highestPrice
Grains,Basmati Rice,kg,160,180
```

Category, product name and unit must be written like in the listing (capital letters do not matter). An imported price
is marked old after 7 days, but it is still used. A change of more than 30% must be confirmed.

### Changing a table

Tables change only through migrations. After you edit an entity:

```bash
$ npm run migration:generate -- src/database/migrations/ShortNameOfChange
$ npm run migration:run
```

Commit the new migration file in the same Pull Request as the entity. `npm run migration:revert` undoes the last migration.

### Settings for a hosted server

All steps for Neon, Render and Vercel are in `HOSTING.md` (repository root).

Nothing to set on your own laptop. On a server, set these too:

| Setting | Where | Value |
| --- | --- | --- |
| `FRONTEND_URL` | Backend | Live address of the website. Only this address may call the API (CORS) |
| `BACKEND_URL` | Backend | Live address of the API |
| `DB_SSL` | Backend | `true`. The certificate of the database is checked |
| `TRUST_PROXY` | Backend | How many proxies of the host are in front of the API. Without it, all visitors share one limit |
| `FIRST_ADMIN_EMAIL`, `FIRST_ADMIN_PASSWORD` | Backend | Makes the first admin when there is none. Delete the password after the first start |
| `TZ` | Backend | `Asia/Dhaka`, together with the same time zone in the database (see `HOSTING.md`) |
| `NEXT_PUBLIC_API_URL` | Frontend | Live address of the API. Set it before `npm run build`, because the build saves it into the pages |

`npm run db:create`, `db:reset` and `db:seed` refuse to run when `DB_SSL` is `true`: they are only for a local database.

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Run tests

```bash
# unit tests
$ npm run test

# integration tests (real database from .env, run the migrations first)
$ npm run test:e2e

# test coverage
$ npm run test:cov
```

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ npm install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Observability

In production applications, observability is essential for understanding how your system behaves, detecting issues early, and maintaining reliable performance.

[NestJS Observe](https://observe.nestjs.com) automatically instruments your NestJS application, giving you deep visibility into your system with minimal setup:

- **Distributed tracing:** Follow requests across services and understand how they flow through your system.
- **Waterfall analysis:** Visualize request execution and identify slow operations, bottlenecks, and unexpected delays.
- **Performance analysis:** Analyze application performance in real time and quickly pinpoint areas that need optimization.
- **Metrics:** Track key application and infrastructure metrics to understand system health and performance trends.
- **Logging:** Centralize and correlate logs with traces and other telemetry to make debugging easier.
- **Error tracking:** Detect errors quickly and investigate their root causes with the surrounding context.
- **SLA monitoring:** Track service-level objectives and identify when your application is approaching or exceeding defined thresholds.
- **Alarms and alerts:** Set up alerts for critical errors, performance degradation, SLA violations, and other anomalies so your team can react quickly.

To add it to this project:

```bash
$ npm install @nestjs/observe
```

Then follow the [setup guide](https://docs.nestjs.com/observability/overview) - it takes a single import and an app key.

The free plan needs no payment details and covers 300,000 events a month. You can also browse the [live demo](https://www.observe-demo.nestjs.com/dashboard) first - the whole dashboard over a busy service's data, with nothing to install.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Auto-instrument your application with [NestJS Observe](https://observe.nestjs.com). Distributed tracing, metrics, and logging made easy. Error tracking and performance monitoring for your NestJS applications.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).
