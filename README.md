# BuildLedger — Home Construction Expense Tracker

A full-stack web app for homeowners and small project managers to track every
paisa of their construction, renovation, interiors, electrical, plumbing,
fabrication and miscellaneous project spend.

> **Note**: the repository directory is still named `k8s_capacity_planner` for
> historical reasons. The code inside is now a completely separate product
> (BuildLedger).

## What you get

- **Authentication** — email + password with bcrypt hashing, JWT sessions,
  forgot/reset password, change password, editable profile with currency.
- **Expenses** — full CRUD with vendor/category/date/amount/mode plus optional
  invoice number, work description, project area, verified flag, tags, and
  bill/receipt attachment upload.
- **Vendors** — directory with search, totals, last payment, contact details,
  and per-vendor payment history.
- **Dashboard** — summary cards (lifetime, monthly, weekly, averages, top
  category, top vendor, largest payment), monthly trend line chart, payment
  mode pie chart, top categories and top vendors bar charts, recent expenses.
- **Budgets** — total project budget plus category-level budgets with
  actual-vs-plan progress bars and overspend alerts.
- **Analytics** — filterable deep-dive with drill-down links into the expense
  list, including by-project-area breakdown.
- **Search & filter** — case-insensitive text search plus structured filters
  (date range, amount range, category, vendor, payment mode, verified,
  manual/imported, project area) and six sort orders.
- **Imports** — upload `.xlsx`, `.xls`, `.csv`; auto-detect column mapping;
  preview with per-row validation, duplicate detection and error highlighting;
  confirm import with skip controls; import history; downloadable template.
- **Reports** — CSV or Excel export for: expense register, monthly summary,
  category summary, vendor ledger, payment mode summary, budget vs actual.
- **Responsive UX** — desktop sidebar, mobile bottom nav, drawer menu, floating
  add-expense button, card-based mobile list, sticky filters, empty/loading
  states, confirmation dialogs.

## Tech stack

| Layer    | Tech                                                |
|----------|-----------------------------------------------------|
| Frontend | React 18 + Vite + React Router + Tailwind CSS       |
| Charts   | Lightweight pure-SVG line/bar/pie components        |
| Backend  | Node.js 18+ with Express                            |
| Database | SQLite (via `better-sqlite3`, WAL mode)             |
| Auth     | JWT (bcryptjs password hashing)                     |
| Imports  | SheetJS (`xlsx`) + `csv-parse`                      |
| Uploads  | `multer` with local disk storage                    |
| Reports  | `xlsx` + `csv-stringify`                            |
| Deploy   | Dockerfiles + `docker-compose.yml` (nginx + node)   |

## Project structure

```
backend/
  src/
    server.js              # Express bootstrap
    db.js                  # SQLite + migrations
    middleware/auth.js     # JWT verify + sign
    routes/                # auth, meta, vendors, expenses, budgets,
                           # analytics, imports, reports
    services/
      importParser.js      # xlsx/csv parsing + column auto-detect
    utils/
      constants.js         # default categories + payment modes
      validation.js        # input validation helpers
    seed.js                # demo data seeder
  Dockerfile
  package.json

frontend/
  src/
    main.jsx
    App.jsx                # route graph
    api.js                 # fetch client with JWT
    auth.jsx               # auth context
    components/
      Layout.jsx           # sidebar, bottom nav, drawer, FAB
      ProtectedRoute.jsx
      Toast.jsx
      ConfirmDialog.jsx
      SummaryCard.jsx
      PageHeader.jsx
      charts/Charts.jsx    # SVG line/bar/pie
    pages/                 # Login, Register, ForgotPassword,
                           # Dashboard, Expenses, ExpenseEdit,
                           # Vendors, VendorDetail, Analytics,
                           # ImportPage, Reports, Settings
    utils/format.js
  index.html
  vite.config.js
  tailwind.config.js
  postcss.config.js
  nginx.conf
  Dockerfile
  package.json
```

## Getting started

### Prerequisites
- Node.js ≥ 18
- npm

### 1. Install & seed the backend
```bash
cd backend
npm install
npm run seed          # creates demo user + 85 seeded expenses
npm run dev           # starts http://localhost:3001
```

### 2. Run the frontend
```bash
cd frontend
npm install
npm run dev           # starts http://localhost:3000
```
The Vite dev server proxies `/api` and `/uploads` to the backend.

### 3. Sign in
Demo credentials (after `npm run seed`):
- **Email**: `demo@example.com`
- **Password**: `DemoPass123`

Or register a fresh account from `/register`.

## Run with Docker
```bash
docker compose up --build
```
- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:3001/api/health`

The SQLite database and uploaded receipts persist in the named volume
`buildledger-data`. Set `JWT_SECRET` to a strong value before exposing the
stack publicly.

## API overview

| Area      | Endpoints                                                             |
|-----------|-----------------------------------------------------------------------|
| Auth      | `POST /api/auth/register\|login\|logout\|forgot-password\|reset-password\|change-password`, `GET/PATCH /api/auth/me` |
| Meta      | `GET /api/meta/defaults`                                              |
| Vendors   | `GET/POST /api/vendors`, `GET/PUT/DELETE /api/vendors/:id`            |
| Expenses  | `GET/POST /api/expenses`, `GET/PUT/DELETE /api/expenses/:id`, `POST /api/expenses/bulk\|:id/duplicate\|:id/attachment` |
| Budgets   | `GET /api/budgets`, `PUT /api/budgets/total`, `PUT /api/budgets/category`, `DELETE /api/budgets/category/:name` |
| Analytics | `GET /api/analytics/summary\|monthly-trend\|by-category\|by-vendor\|by-payment-mode\|by-project-area\|recent` |
| Imports   | `POST /api/imports/upload\|preview\|confirm`, `GET /api/imports/history\|template` |
| Reports   | `GET /api/reports/register\|monthly\|category-summary\|vendor-ledger\|payment-mode\|budget-vs-actual` (`?format=csv\|xlsx`) |

All data routes require a JWT in `Authorization: Bearer <token>`.

## Data model

```
users(id, name, email, password_hash, currency, reset_token,
      reset_token_expires, created_at, updated_at)
vendors(id, user_id, name, service_type, contact_phone, contact_email,
        address, notes, created_at, updated_at)
expenses(id, user_id, vendor_id, vendor_name_snapshot, category,
         payment_date, amount, payment_mode, comments, invoice_number,
         work_description, project_area, verified, source_type,
         source_file_name, attachment_url, tags, created_at, updated_at)
budgets(id, user_id, total_budget, category, category_budget,
        created_at, updated_at)
import_jobs(id, user_id, file_name, stored_file, status, total_rows,
            imported_rows, skipped_rows, failed_rows, mapping_json,
            error_report_json, created_at)
```

## Validation rules

- Vendor name, category, payment date, amount (> 0), payment mode are required
  on every expense.
- Passwords must be ≥ 8 chars with letters and numbers.
- Imports flag missing vendor names, invalid dates, non-positive amounts, and
  duplicates (same vendor + date + amount). Invalid rows are reported with
  per-row error messages; missing payment mode / category default to sensible
  values with a warning.

## Security notes

- Passwords are hashed with bcrypt (10 rounds).
- JWTs are signed with `JWT_SECRET` (set via env; defaults to a dev value).
- All data is scoped by `user_id`; every query verifies ownership.
- Uploads are limited by size and extension (10 MB for receipts, 20 MB and
  `.xlsx|.xls|.csv` only for imports).
- SQL uses parameterised `better-sqlite3` prepared statements throughout.

## Scripts

| Location | Command            | Purpose                       |
|----------|--------------------|-------------------------------|
| backend  | `npm run dev`      | Nodemon watcher on port 3001  |
| backend  | `npm start`        | Production server             |
| backend  | `npm run seed`     | Seed demo user + sample data  |
| frontend | `npm run dev`      | Vite dev server, port 3000    |
| frontend | `npm run build`    | Production bundle to `dist/`  |
| frontend | `npm run preview`  | Preview the built bundle      |
