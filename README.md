# Bill SaaS Backend (`bill-saas-backend`)

Node.js, Express 5, and MongoDB (Mongoose 9) REST API for managing companies, product catalogs, and Purchase Orders / Invoices.

## Tech Stack

- **Runtime:** Node.js (ES Modules, `"type": "module"`)
- **Framework:** Express `^5.2.1`
- **Database:** MongoDB via Mongoose `^9.4.1`
- **Middleware:** `cors`, `dotenv`, `express.json` (15 MB limit for base64 logos/stamps/signatures)

## Project Structure

```text
bill_backend/
├── index.js            # Local HTTP server entry point (also serves ../dist if present)
├── app.js              # Express app, middleware, /api mount, error handler
├── api/
│   └── index.js        # Vercel serverless function entry point
├── config/
│   └── db.js           # Cached MongoDB connection helper
├── models/
│   ├── Company.js      # Company, branding, templateConfig, bank, signatories schema
│   ├── Product.js      # Product catalog item schema
│   └── Invoice.js      # Purchase Order / Invoice schema
├── routes/
│   └── api.js          # REST API endpoints
├── seed.js             # Idempotent seeder + CLI runner
├── seedData.js         # Demo data (Glam Sugga Enterprises & Rasan Agro Pvt. Ltd.)
├── vercel.json         # Vercel serverless rewrite config
└── .env.example
```

## Setup & Scripts

```powershell
npm install
copy .env.example .env
# Edit .env with your MongoDB connection string
```

Available npm scripts:

| Script | Command | Description |
| :--- | :--- | :--- |
| `npm start` | `node index.js` | Start production server |
| `npm run dev` | `node --watch index.js` | Start dev server with auto-reload |
| `npm run seed` | `node seed.js` | Seed demo companies if not already present |
| `npm run seed:reset` | `node seed.js --force` | Reset seeded demo companies, products, and demo invoices |

## Environment Variables

Configured in `.env` (see `.env.example`):

| Variable | Default | Description |
| :--- | :--- | :--- |
| `MONGODB_URI` | *(required)* | MongoDB connection string |
| `PORT` | `5001` | Port for local server (`index.js`) |

## Data Models

- **`Company`**: `slug` (unique), `name`, branding (`subtitle`, `secondaryBrand`, `tagline`, `logo`, `stampImg`, `theme`, `accent`), address/tax info (`addr`, `shopAddr`, `gstin`, `pan`, `state`, `stateCode`, `phone`, `email`, `website`), `templateType` (`"glam_po"` | `"detailed_4page_po"`), `templateConfig`, `bank`, `defaultVendor`, `defaultConsignee`, `defaultPoMeta`, `signatories`.
- **`Product`**: `companyId` (ref `Company`), `name`, `code`, `category`, `categoryKey`, `hsn`, `unit`, `rate`, `gst`, `taxIncl`, `demoQty`, `italic`, `sortOrder`.
- **`Invoice`**: `companyId` (ref `Company`), `templateType`, `invoiceNumber`, `invoiceDate`, `documentTitle`, `buyer`, `vendor`, `consignee`, `poMeta`, `signatories`, `lines`, `total`, `isDemoSeed`.

## API Endpoints

All endpoints are prefixed with `/api`.

### Health & Seeding

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Returns `{ ok, dbState, dbName }` |
| `POST` | `/api/seed` | Runs idempotent seed; pass `?force=true` or `{ "force": true }` to reset demo data |

### Companies

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/companies` | List all companies |
| `GET` | `/api/companies/:id` | Get a single company by ID |
| `POST` | `/api/companies` | Create a new company (`name` required) |
| `PUT` | `/api/companies/:id` | Update company details and template configuration |
| `DELETE` | `/api/companies/:id` | Delete a company and its associated products and invoices |
| `POST` | `/api/companies/:id/reset-seed` | Reset a seeded company (`glam-sugga` or `rasan-agro`) to demo defaults |

### Products

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/companies/:companyId/products` | List products for a company (sorted by `sortOrder`) |
| `POST` | `/api/companies/:companyId/products` | Create one product or bulk-insert an array of products |
| `PUT` | `/api/companies/:companyId/products/replace` | Replace all products for a company |
| `PUT` | `/api/products/:id` | Update a product |
| `DELETE` | `/api/products/:id` | Delete a product |

### Invoices / Purchase Orders

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/companies/:companyId/invoices` | List invoices/POs for a company (newest updated first) |
| `GET` | `/api/invoices/:id` | Get a single invoice/PO by ID |
| `POST` | `/api/companies/:companyId/invoices` | Create a new invoice/PO |
| `PUT` | `/api/invoices/:id` | Update an invoice/PO |
| `DELETE` | `/api/invoices/:id` | Delete an invoice/PO |

## Deployment (Vercel)

`vercel.json` rewrites all incoming requests to `/api`, handled by `api/index.js` which exports the Express `app` from `app.js`. Database connection and initial seeding run automatically on cold starts via middleware in `app.js`.
