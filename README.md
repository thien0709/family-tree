# Family Tree

[![Next.js](https://img.shields.io/badge/Next.js-16.5-000000?style=flat-square&logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19.3-20232A?style=flat-square&logo=react&logoColor=61DAFB)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.x-0F172A?style=flat-square&logo=tailwindcss&logoColor=38BDF8)](https://tailwindcss.com)
[![Turso](https://img.shields.io/badge/Turso-libSQL-111827?style=flat-square&logo=turso&logoColor=4FF8D2)](https://turso.tech)
[![License: MIT](https://img.shields.io/badge/License-MIT-F59E0B?style=flat-square)](LICENSE)

Full-stack Vietnamese genealogy management and interactive visualization platform built with **Next.js 16 App Router** and **Turso (libSQL)**. Designed to manage multi-branch lineages (**Bên Nội** and **Bên Ngoại**) with Central Vietnam (Ha Tinh) kinship resolution, contour-packed SVG rendering, touch-first mobile navigation, and multi-format export.

---

## Table of Contents

- [Key Features](#key-features)
- [System Architecture](#system-architecture)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Database Setup](#database-setup)
- [API Reference](#api-reference)
- [Security & Data Integrity](#security--data-integrity)
- [Deployment](#deployment)
- [License](#license)

---

## Key Features

- **Multi-Tree Workspace** — Manage independent paternal (`Bên Nội`) and maternal (`Bên Ngoại`) family trees under a single admin account with instant tab switching and shareable URLs (`/?tree=ben-noi`, `/?tree=ben-ngoai`).
- **Contour-Packed Tree Layout** — Reingold–Tilford contour packing eliminates horizontal gaps across uneven subtrees and routes multi-spouse relationships without crossing branch lines.
- **Ha Tinh Kinship Engine** — Graph-based Lowest Common Ancestor (LCA) and marriage-aware resolver supporting 5+ generations of direct, collateral, and in-law titles.
- **Genogram Visual Semantics** — Solid connectors for active marriages, dashed connectors with `//` markers for divorces (auto-transitioned on remarriage when a prior spouse is living), and living/deceased status badges on avatars.
- **Contextual On-Tree Editing** — Authenticated inline `+` controls directly on connectors and nodes (`Add Child`, `Add Spouse`, `Add Parent`), client-side `256×256` avatar compression or URL input, and transactional permanent deletion.
- **Mobile-First Navigation** — `touch-none` single-finger panning, two-finger pinch-to-zoom (`25%–180%`), smart mobile auto-fit, floating bottom zoom bar, and a responsive bottom-sheet profile drawer.
- **Gruvbox Light & Dark Theme** — FOUC-free theme initialization via synchronous `<head>` script with preference persisted in `localStorage`.
- **Multi-Format Export** — Vector SVG Tree PDF (auto-paginated A4 landscape by clan branch), tabular generation PDF, UTF-8 BOM CSV (Excel & Google Sheets ready), and JSON backup.

---

## System Architecture

```mermaid
flowchart LR
    Client(["Browser / Mobile<br/>React 19 Interactive Canvas"])

    subgraph App["Next.js 16 App Router"]
        direction TB
        SSR["SSR & Client Engines<br/>Contour Layout • Kinship • Export"]
        API["Route Handlers & Auth<br/>scrypt • HMAC-SHA256 Cookie"]
    end

    DB[("Turso (libSQL)<br/>trees • people<br/>marriages • users")]

    Client <-->|"SSR / ?tree=slug"| SSR
    Client <-->|"REST JSON + Cookie"| API
    SSR -->|"Read (TLS)"| DB
    API <-->|"Read / Write (TLS)"| DB
```

| Module | Responsibility |
| :--- | :--- |
| `lib/tree-layout.ts` | Pure contour-packing layout engine computing node coordinates and rounded SVG connectors |
| `lib/kinship.ts` | BFS/LCA graph traversal and marriage-aware Ha Tinh kinship title resolution |
| `lib/export.ts` | Client-side generators for multi-page branch SVG PDF, tabular PDF, UTF-8 BOM CSV, and JSON |
| `lib/auth.ts` | Password hashing (`node:crypto` `scrypt`) and constant-time HMAC-SHA256 session verification |
| `components/FamilyTree.tsx` | Pan/zoom canvas, tree switcher, detail drawer/bottom-sheet, and inline admin triggers |
| `components/AdminModals.tsx` | Login modal, contextual member form with canvas image compression, and delete confirmation |

---

## Tech Stack

| Layer | Technology | Version |
| :--- | :--- | :--- |
| **Framework** | Next.js (App Router, Turbopack) | `16.5.3` |
| **UI Runtime** | React / React DOM | `19.3.1` |
| **Language** | TypeScript (`strict: true`) | `5.x` |
| **Styling** | Tailwind CSS + CSS Custom Properties | `4.3.3` |
| **Database** | Turso (`@libsql/client`) | `0.18.0` |
| **Code Quality** | ESLint (`eslint-config-next`) | `10.x` |

---

## Project Structure

```text
family-tree/
├── app/
│   ├── api/
│   │   ├── auth/
│   │   │   ├── login/route.ts       # POST /api/auth/login
│   │   │   ├── logout/route.ts      # POST /api/auth/logout
│   │   │   └── me/route.ts          # GET  /api/auth/me
│   │   ├── marriages/
│   │   │   └── [id]/route.ts        # PATCH /api/marriages/:id
│   │   └── people/
│   │       ├── route.ts             # GET, POST /api/people
│   │       └── [id]/route.ts        # PATCH, DELETE /api/people/:id
│   ├── favicon.ico
│   ├── globals.css
│   ├── layout.tsx
│   ├── loading.tsx
│   └── page.tsx
├── components/
│   ├── AdminModals.tsx
│   ├── FamilyTree.tsx
│   ├── LoadingOverlay.tsx
│   └── PersonAvatar.tsx
├── lib/
│   ├── auth.ts
│   ├── export.ts
│   ├── kinship.ts
│   ├── mappers.ts
│   ├── tree-layout.ts
│   └── turso.ts
├── public/
│   └── chim-lac.png
├── .env.example
├── eslint.config.mjs
├── next.config.ts
├── package.json
└── tsconfig.json
```

---

## Getting Started

### Prerequisites

- **Node.js** `>= 20.9` and **npm** `>= 10`
- A **Turso** database instance ([turso.tech](https://turso.tech))

### Installation

```bash
git clone <repository-url>
cd family-tree
npm install
cp .env.example .env.local
```

### Environment Variables

Configure `.env.local` (never commit this file to version control):

| Variable | Required | Description |
| :--- | :---: | :--- |
| `TURSO_DATABASE_URL` | Yes | Turso database URL (`libsql://<db-name>.turso.io`) |
| `TURSO_AUTH_TOKEN` | Yes | Turso database authentication token |
| `AUTH_SECRET` | Yes | 32-byte hex secret used to sign `ft_session` cookies |

Generate a secure `AUTH_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Running Locally

```bash
npm run dev        # Start development server at http://localhost:3000
npm run lint       # Run ESLint checks
npx tsc --noEmit   # Run TypeScript static type check
npm run build      # Build for production
npm run start      # Start production server
```

---

## Database Setup

Execute the following DDL in Turso Studio or via `turso db shell`:

```sql
CREATE TABLE IF NOT EXISTS trees (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  created_at TEXT DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO trees (id, name, slug) VALUES
(1, 'Bên Nội', 'ben-noi'),
(2, 'Bên Ngoại', 'ben-ngoai');

CREATE TABLE IF NOT EXISTS people (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tree_id INTEGER NOT NULL DEFAULT 1 REFERENCES trees(id),
  full_name TEXT NOT NULL,
  gender TEXT NOT NULL CHECK (gender IN ('M', 'F')),
  generation INTEGER NOT NULL,
  birth_order INTEGER NOT NULL DEFAULT 1,
  birth_year TEXT,
  birth_date TEXT,
  death_lunar TEXT,
  avatar TEXT,
  father_id INTEGER REFERENCES people(id),
  mother_id INTEGER REFERENCES people(id),
  note TEXT,
  deleted_at TEXT DEFAULT NULL
);

CREATE TABLE IF NOT EXISTS marriages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tree_id INTEGER NOT NULL DEFAULT 1 REFERENCES trees(id),
  husband_id INTEGER NOT NULL REFERENCES people(id),
  wife_id INTEGER NOT NULL REFERENCES people(id),
  marriage_order INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'married',
  note TEXT
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin',
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_people_tree_id ON people(tree_id);
CREATE INDEX IF NOT EXISTS idx_marriages_tree_id ON marriages(tree_id);
```

### Provisioning an Admin User

Generate a salted `scrypt` password hash:

```bash
node -e "const c=require('crypto'), s=c.randomBytes(16).toString('hex'); console.log('scrypt$'+s+'$'+c.scryptSync('YOUR_STRONG_PASSWORD',s,64).toString('hex'))"
```

Insert the admin record:

```sql
INSERT INTO users (username, password_hash, full_name, role)
VALUES ('admin', '<GENERATED_PASSWORD_HASH>', 'Administrator', 'admin');
```

---

## API Reference

| Method | Endpoint | Auth | Description |
| :--- | :--- | :---: | :--- |
| `POST` | `/api/auth/login` | Public | Validates credentials and issues an HTTP-only `ft_session` cookie (7-day TTL) |
| `POST` | `/api/auth/logout` | Public | Clears the active session cookie |
| `GET` | `/api/auth/me` | Public | Returns the active session user or `null` |
| `GET` | `/api/people?tree_id=1` | Public | Returns members and marriages scoped to `tree_id` |
| `POST` | `/api/people` | Admin | Creates a member; supports `spouse_of_id` and `parent_of_id` relationship linking |
| `PATCH` | `/api/people/:id` | Admin | Updates member attributes |
| `DELETE` | `/api/people/:id` | Admin | Transactionally unlinks children, removes marriages, and permanently deletes the member |
| `PATCH` | `/api/marriages/:id` | Admin | Toggles marriage status between `married` and `divorced` |

---

## Security & Data Integrity

- **Server-Side Authorization** — Every write endpoint verifies the `ft_session` cookie signature on the server using constant-time comparison (`crypto.timingSafeEqual`).
- **Cryptographic Password Storage** — Passwords are hashed using `crypto.scryptSync` with a unique 16-byte random salt per account.
- **Transactional Hard Deletes** — Member deletion executes via `turso.batch(..., "write")` so child foreign keys and marriage records are cleaned atomically without leaving orphaned data.
- **Serverless-Safe Avatars** — Uploaded photos are center-cropped and compressed client-side to `256×256` WebP/JPEG (~10–25 KB) and capped at `500 KB` on the server, requiring no external storage bucket or writable local disk.

---

## Deployment

Recommended production target: **Vercel** + **Turso**.

1. Import the repository into Vercel.
2. Add `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, and `AUTH_SECRET` under **Project Settings → Environment Variables**.
3. Deploy. Session cookies automatically enable the `Secure` attribute when `NODE_ENV=production`.

---

## License

Licensed under the [MIT License](LICENSE). Copyright (c) 2026 Xuan Thien.
