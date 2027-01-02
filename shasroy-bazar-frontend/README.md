# Shasroy Bazar — Frontend (Next.js)

Frontend for the Shasroy Bazar NestJS backend
(<https://github.com/Mahjabin21/shasroy_bazar_APWT-project>).

Built with the same setup and coding style as the course repository: Next.js 16.5 (App Router, `src/app`,
`cacheComponents`), React 19, TypeScript, Tailwind CSS 4 and Axios.

## 1. Backend changes this frontend needs

Already applied in `shasroy_bazar_APWT-project-main/shasroy-bazar`:

- CORS for the frontend address (`FRONTEND_URL`, `src/main.ts`)
- `GET /merchants/zones` (a merchant's own service zones)
- `item_name` on order items, so orders show names instead of ids
- pickup code removed from the merchant's order list; PIN and password hashes removed from all responses

## 2. Run

```bash
# backend (port 3000)
cd shasroy-bazar
npm install            # the lock file is out of date, so use install, not ci
npm run start:dev

# frontend (port 3001)
cd shasroy-bazar-frontend
npm install
npm run dev            # open http://localhost:3001
```

The backend address is `http://localhost:3000`. For another address, copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_API_URL`.
The code reads it in one place: `src/lib/api.ts` (`API_URL`).

## 3. First administrator

The backend has no route to create an administrator, so add one row to the `administrator` table
(the password must be a bcrypt hash). Example with Node from the backend folder:

```bash
node -e "require('bcrypt').hash('Admin@123',10).then(h=>console.log(h))"
```

```sql
INSERT INTO administrator (full_name, email, password_hash, role_tier, admin_status)
VALUES ('System Admin', 'admin@shasroy.com', '<hash from above>', 'super', 'active');
```

## 4. How to use it (demo order)

1. **Admin** logs in → creates a service zone → adds market prices and a discount rule (Pricing).
2. **Customer** registers → logs in → submits eKYC → selects a zone.
3. A second user opens **Become a merchant** and applies; uploads a document link.
4. **Admin** verifies the eKYC, approves the merchant and assigns it a zone (Merchants → click the store).
5. **Merchant** logs in (Merchant login link, with the store number and the 6-digit merchant PIN chosen when applying) → sets pickup info → adds products.
6. **Admin** approves the products (Product moderation).
7. **Customer** browses, adds to cart, goes to checkout, places the order, pays (simulated), and gets a 6-digit pickup code.
8. **Merchant** marks the order Preparing → Ready for Pickup → enters the customer's code to hand over.
9. Refunds, donations, organizations, advertisements and complaints follow the same pattern.

## 5. Pages

| Role | Route | Rendering |
|---|---|---|
| Public | `/`, `/login`, `/register` | static / CSR |
| Customer | `/customer` dashboard, `ekyc`, `zone`, `products`, `products/[id]`, `bundles`, `cart`, `checkout`, `orders`, `orders/[id]`, `orders/[id]/pay`, `payments`, `refunds`, `donations`, `organization`, `advertisements`, `become-merchant` | CSR, product details **SSR** |
| Merchant | `/merchant` dashboard, `profile`, `products` (with the add form), `products/[id]`, `inventory`, `expiry`, `pricing`, `bundles`, `orders`, `donations` | CSR |
| Admin | `/admin` dashboard, `ekyc`, `merchants`, `products`, `users`, `zones`, `pricing`, `purchase-limits`, `expiry`, `orders`, `payments`, `refunds`, `donations`, `organizations`, `advertisements`, `complaints`, `reports`, `action-log` | CSR, dashboard and reports **SSR** |
| Customer + Merchant | `/complaints` | CSR |
| Everyone logged in | `/notifications` | CSR |

## 6. Project structure

```
src/
  app/               pages (one folder per route)
  components/        Shell (server: reads the login), CustomerFrame and ShellFrame (top bar and sidebar), StatCard, Tabs, StatusBadge, Icon, ...
  lib/api.ts         API_URL, authHeader(), getErrorMessage(), isNotFound()
  lib/auth.ts        saves the login token, role and name in cookies
  lib/cart.ts        cart kept in localStorage until the order is placed
  lib/formRules.ts   rules of the order, payment, refund and limit forms (Zod); the form types come from them
  lib/menu.ts        sidebar links and page titles for each role
  lib/report.ts      type of the admin report
  lib/types.ts       TypeScript types for every backend response
  proxy.ts           redirects to /login when the role does not match the page
```

## 7. Admin charts

The charts are our own components, drawn with plain SVG and Tailwind (no chart package):

| Chart | Component | Used for |
|---|---|---|
| Line | `LineChart` | sales per day (change over time) |
| Bar | `BarChart`, `Bars` | orders per day, orders by status, best-selling products, sales by zone |
| Pie | `PieChart` | parts of a whole: eKYC, payments, products, complaints ... |
| Scatter | `ScatterChart` | days until expiry against stock, one dot for each product |

`src/lib/chartData.ts` prepares the numbers and `src/lib/chartColors.ts` gives every status its colour.

## 8. Screen and text size

The pages use their own layout for every width, from 360 px phones to big screens. On screens wider
than 1920 px, a small script in `src/app/layout.tsx` scales the whole page up. It never scales a page
down, because that makes the text too small to read.

Text sizes are set once, in `@theme` of `src/app/globals.css`. Use only these classes, never
`text-[13px]`:

| Class | Size | For |
|---|---|---|
| `text-xs` | 14px | Notes, table headings, badges |
| `text-sm` | 15px | Labels, tables, buttons |
| `text-base` | 16px | Normal text and inputs |
| `text-lg` and bigger | 18px and more | Headings |

## 9. Light and dark theme

The sun / moon button in the header switches the theme; the choice is saved in the browser
(first visit follows the computer's light/dark setting). All colours are named in
`src/app/globals.css`: the light values in `@theme`, the dark values under `.dark`, so pages use
names like `bg-surface`, `text-ink`, `bg-band` and both themes follow automatically.
The logo has a light version for dark backgrounds (`public/logo-dark.png`, see `components/Logo.tsx`).

## 10. Design

The theme (warm cream, leaf green, yellow accent, serif headings) is kept in one place: `src/app/globals.css`
(`--color-primary`, `--color-cream`, `--color-sun`, `.card`, `.btn`, `.panel`, `.input`, `.table` ...).
Change a colour there to change it on every page.

Products show the merchant's photo link. Without a photo, `src/lib/foodArt.ts` picks a real photo from `public/photos`
(Unsplash, free licence; sources in `public/photos/LICENSE.txt`). The banners and category tiles use the same photos. Fonts: DM Sans and Frank Ruhl Libre (SIL Open Font License).

In Figma but not built, because the backend has no route for them: merchant Payouts, merchant Advertisements
(ads belong to organisations), admin Settings, OTP login, forgot password, "Request changes", zone map.

## 11. Shared parts

Use these on every page, so all pages work and look the same. Working examples: `src/app/admin/users/page.tsx`,
`src/app/admin/zones/page.tsx` and, for a page with two forms, `src/app/merchant/profile/page.tsx`.

| Part | Use it for |
| --- | --- |
| `hooks/useFetch` | Load data when the page opens: gives `data`, `loading`, `error`, `reload` and stops old requests |
| `hooks/useSend` | Send a form or a button action once, even on a double-click: gives `send`, `sending`, `error` |
| `hooks/useCountdown` | Seconds until something is allowed again, for example "Send a new code in 60 s" |
| `hooks/useDebounce` | Wait until the person stops typing before searching |
| `hooks/usePages` + `Pagination` | Split a long list into pages. If the backend already sends pages, use only `Pagination` |
| `Toast` (`useToast`) | Short success message after an action |
| `Message` | Error that stays on the page, for example above a form |
| `ConfirmModal` | Ask before an important action, with or without a reason. Use it in place of `window.confirm` and `window.prompt` |
| `Modal` | Show details in a window |
| `ListState` | Loading, error with "Try again", and empty message under a table or cards |
| `SubmitButton` | Main button of a form; it is off while sending |
| `ShowItem` | Already on every page. Keep `data-item` and `data-item-open` on the rows, so a notification can open its own item. New notification type: add its page in `lib/notificationLinks.ts` |

```tsx
const { data, loading, error, reload } = useFetch<Zone[]>("/service-zones")
const { sending, error: sendError, send } = useSend()
const showToast = useToast()

async function save() {
    const ok = await send(() => axios.post(API_URL + "/service-zones/create-service-zone", body, authHeader()))

    if (ok) {
        showToast("Zone saved.")
        reload()
    }
}
```

## 12. Notes

- Login is stored in cookies (not httpOnly) so both client pages and server pages can read it.
- `prefer-const` is turned off in `eslint.config.mjs` because the course style is `let [x, setX] = useState()`.
- The expiry photo uses a file picker. Other photo and document fields still use links.

## 13. Merchant expiry photos

The Next.js server needs CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET.
Set them in the frontend .env.local or the frontend hosting dashboard, then restart Next.js.
Keep all three server-side. EXPIRY_API_URL optionally overrides the Nest origin for server requests
inside containers. The default uses NEXT_PUBLIC_API_URL or http://localhost:3000.
Use the normal Cloudinary delivery domain. No unsigned preset is needed.

The file picker sends the selected JPEG or PNG (at most 3 MiB) to POST /api/expiry-photo.
The route checks the bearer token through the merchant-only Nest profile endpoint and signs
a Cloudinary upload. Only the returned URL is saved through the existing product API.
An edit can keep the old URL. Uploaded photos are accessible by URL. Upload product labels only.
Abandoned or replaced images remain in the expiry folder. Review unused assets and set storage
alerts and request limits before public use. Existing product API clients can still submit URLs.

## 14. Optimization

| What | How |
| --- | --- |
| Requests start together | The customer home page and the admin dashboard, reports and expiry pages no longer wait for one answer before asking for the next |
| Photos in the right size | `ProductImage` uses `next/image`. Give `sizes` (how wide the photo is on the page), so a small place gets a small copy. Only the visible logo and banner are downloaded |
| Caching | Our own photos and logos are kept for a day (`images.minimumCacheTTL` in `next.config.ts`). Pages and API answers are never kept, because they can hold private data |
| `next/dynamic` | The admin edit and revenue windows load when they are opened; the charts at the bottom of a page load after the rest |
| No jumping | The merchant products and bundles lists keep their place while they load |
| Browser tab titles | `PageTitle`. The two page frames use it with the menu name, so a new menu page gets its title by itself |

Measured on 2 January 2027 with the production build on one computer, demo data, Chrome as a slow phone
(1.6 Mbit/s, 150 ms delay, processor 4 times slower), middle value of 3 runs.

| Page | Value | Before | After |
| --- | --- | --- | --- |
| Customer home | All data loaded | 4.2 s | 3.1 s |
| Customer home | Largest part visible (LCP) | 2.9 s | 2.3 s |
| Product page | All data loaded | 3.0 s | 2.5 s |
| Merchant products | Images | 356 KB | 48 KB |
| Merchant products | Layout shift (CLS, good is below 0.1) | 0.33 | 0.09 |
| Merchant bundles | Layout shift (CLS) | 0.25 | 0.03 |
| Admin dashboard | Complete, backend 150 ms away (added delay) | 1.33 s | 0.25 s |
| Admin reports | Complete, backend 150 ms away (added delay) | 1.01 s | 0.22 s |
| Home page | Lighthouse performance / accessibility | 95 / 98 | 96 / 100 |
| Login | Lighthouse performance / accessibility | 97 / 100 | 100 / 100 |

Not better: the JavaScript per page is about the same (190 to 240 KB), because most of it is React, Next.js and axios.
On merchant bundles the largest part is visible later (0.8 s before, 1.7 s after), because the list now keeps its
place and the form below it is no longer the first thing on a phone screen.
