# Family Tree — Vietnamese Genealogy Management & Visualization Platform

![Next.js](https://img.shields.io/badge/Next.js-16.5-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19.3-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.x-06B6D4?logo=tailwindcss&logoColor=white)
![Turso](https://img.shields.io/badge/Turso-libSQL-4FF8D2?logo=turso&logoColor=black)
![License](https://img.shields.io/badge/License-MIT-yellow.svg)

A modern web application for visualizing, exploring, and managing a **Vietnamese family tree** featuring Central Vietnam (Ha Tinh) kinship resolution, interactive multi-spouse tree layout, server-verified admin authentication, soft deletion, Gruvbox Light/Dark theming, and multi-format export (PDF, CSV, JSON).

---

## Table of Contents

- [1. Key Features](#1-key-features)
- [2. System Architecture](#2-system-architecture)
- [3. Tech Stack](#3-tech-stack)
- [4. Project Structure](#4-project-structure)
- [5. Prerequisites & Local Setup](#5-prerequisites--local-setup)
- [6. Environment Variables](#6-environment-variables)
- [7. Database Schema & Administration (Turso)](#7-database-schema--administration-turso)
- [8. API Reference](#8-api-reference)
- [9. Scripts & Quality Checks](#9-scripts--quality-checks)
- [10. Security & Operational Notes](#10-security--operational-notes)
- [11. Deployment](#11-deployment)
- [12. License](#12-license)

---

## 1. Key Features

| Area | Capabilities |
| :--- | :--- |
| **Interactive Tree Canvas** | Smooth pan/zoom, auto-centering, rounded SVG branch connectors, and multi-spouse layout that separates children by parent couple without crossing lines. |
| **Genogram Marriage & Life Status** | Solid golden line for active marriages, dashed line with `//` markers for divorced marriages, automatic divorce transition on remarriage (when the prior spouse is living), and living/deceased badges directly on member avatars. |
| **Ha Tinh Kinship Engine** | Lowest Common Ancestor (LCA) + marriage-aware resolver supporting multi-generation direct, collateral, and in-law titles (*Cu, Ong/Ba noi-ngoai, Bo/Me, Bac, Chu/Thim, O/Duong, Cau/Mo, Di, Anh/Chi/Em ho, Bo/Me chong-vo, Con dau/re, Vo/Chong cu, Chau, Chat*). |
| **Inline Admin Editing** | Server-authenticated admin mode with contextual on-tree `+` buttons (`+ Add child` on marriage midpoints, `+ Add spouse`, `+ Add parent`), dual avatar input (client-side cropped/compressed upload or image URL), and safe soft deletion (`deleted_at`). |
| **Theming & UX** | Full **Gruvbox Light / Dark** theme toggle persisted in `localStorage`, slide-over member detail drawer, smooth kinship label animations, and a blurred Dong Son Lac Bird loading overlay. |
| **Multi-Format Export** | **Tree PDF** (vector SVG, auto-paginated A4 landscape by clan branch), **Tabular PDF** (grouped by generation), **UTF-8 BOM CSV** (Excel & Google Sheets compatible with Vietnamese diacritics), and **JSON** backup. |

---

## 2. System Architecture

```text
Browser (React 19 Client Components)
  ├── FamilyTree.tsx        (Pan/zoom canvas, detail drawer, Gruvbox theme)
  ├── AdminModals.tsx       (Login, CRUD form, client-side image compression)
  └── lib/tree-layout.ts    (Pure layout engine) + lib/kinship.ts (LCA resolver)
          │
          │  SSR Initial Load (Suspense) / REST JSON API
          ▼
Next.js 16 App Router (Server Components & Route Handlers)
  ├── lib/auth.ts           (scrypt password verification + HMAC-SHA256 cookie)
  ├── app/api/auth/*        (Login / Logout / Session check)
  ├── app/api/people/*      (CRUD + Soft Delete / Restore)
  └── app/api/marriages/*   (Marriage status management)
          │
          │  @libsql/client (TLS)
          ▼
Turso Database (SQLite / libSQL)
  └── Tables: people, marriages, users
```

---

## 3. Tech Stack

| Layer | Technology | Version |
| :--- | :--- | :--- |
| Framework | Next.js (App Router, Turbopack) | `16.5.3` |
| UI Library | React / React DOM | `19.3.1` |
| Language | TypeScript (`strict: true`) | `5.x` |
| Styling | Tailwind CSS + CSS Custom Properties | `4.3.3` |
| Database | Turso (`@libsql/client`) | `0.18.0` |
| Linting | ESLint (`eslint-config-next`) | `10.x` |

---

## 4. Project Structure

```text
.
├── app/
│   ├── api/
│   │   ├── auth/
│   │   │   ├── login/route.ts
│   │   │   ├── logout/route.ts
│   │   │   └── me/route.ts
│   │   ├── marriages/
│   │   │   └── [id]/route.ts
│   │   └── people/
│   │       ├── route.ts
│   │       └── [id]/
│   │           ├── route.ts
│   │           └── restore/route.ts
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
├── next.config.ts
├── package.json
└── tsconfig.json
```

---

## 5. Prerequisites & Local Setup

### Prerequisites
- **Node.js** `>= 20.9`
- **npm** `>= 10`
- A **Turso** database ([turso.tech](https://turso.tech))

### Quick Start

```bash
# 1. Clone the repository
git clone <repository-url>
cd family-tree

# 2. Install dependencies
npm install

# 3. Configure environment variables
cp .env.example .env.local
# -> Populate TURSO_DATABASE_URL, TURSO_AUTH_TOKEN, and AUTH_SECRET

# 4. Start the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 6. Environment Variables

See [`.env.example`](.env.example). **Never commit `.env.local` to version control.**

| Variable | Required | Description | Example |
| :--- | :---: | :--- | :--- |
| `TURSO_DATABASE_URL` | Yes | Turso libSQL connection URL | `libsql://family-tree-org.turso.io` |
| `TURSO_AUTH_TOKEN` | Yes | Turso database authentication token | `eyJhbGciOi...` |
| `AUTH_SECRET` | Recommended | 32-byte hex secret used to sign session cookies | `baeed0687bd25b47...` |

Generate a cryptographically secure `AUTH_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

---

## 7. Database Schema & Administration (Turso)

### 7.1. Schema Initialization (DDL)

```sql
CREATE TABLE IF NOT EXISTS people (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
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
```

### 7.2. Creating an Admin Account

Generate a `scrypt` password hash:

```bash
node -e "const c=require('crypto'), s=c.randomBytes(16).toString('hex'); console.log('scrypt$'+s+'$'+c.scryptSync('YOUR_STRONG_PASSWORD',s,64).toString('hex'))"
```

Insert the admin user into Turso:

```sql
INSERT INTO users (username, password_hash, full_name, role)
VALUES ('admin', '<GENERATED_PASSWORD_HASH>', 'Administrator', 'admin');
```

### 7.3. Resetting Family Data (Preserving Admin Users)

```sql
DELETE FROM marriages;
DELETE FROM people;
DELETE FROM sqlite_sequence WHERE name IN ('people', 'marriages');
```

---

## 8. API Reference

| Method | Endpoint | Auth Required | Description |
| :--- | :--- | :---: | :--- |
| `POST` | `/api/auth/login` | No | Verifies credentials and issues an HTTP-only HMAC-signed `ft_session` cookie (7-day TTL). |
| `POST` | `/api/auth/logout` | No | Clears the active session cookie. |
| `GET` | `/api/auth/me` | No | Returns the authenticated session user or `null`. |
| `GET` | `/api/people` | No | Fetches all active members (`deleted_at IS NULL`) and marriages. |
| `POST` | `/api/people` | **Yes** | Creates a new member; supports `spouse_of_id` (auto-creates marriage and marks prior living marriage as `divorced`) and `parent_of_id` (links parent and shifts generations when expanding above generation 1). |
| `PATCH` | `/api/people/:id` | **Yes** | Updates member profile fields. |
| `DELETE` | `/api/people/:id` | **Yes** | Soft-deletes a member (`SET deleted_at = datetime('now')`). |
| `POST` | `/api/people/:id/restore` | **Yes** | Restores a soft-deleted member (`SET deleted_at = NULL`). |
| `PATCH` | `/api/marriages/:id` | **Yes** | Updates marriage status (`married` / `divorced`). |

---

## 9. Scripts & Quality Checks

```bash
npm run dev        # Start local development server (Turbopack)
npm run build      # Create optimized production build
npm run start      # Start production server
npm run lint       # Run ESLint checks
npx tsc --noEmit   # Run TypeScript type check
```

---

## 10. Security & Operational Notes

- **Server-Side Authorization:** Every mutating API route validates the `ft_session` cookie using constant-time HMAC comparison (`crypto.timingSafeEqual`).
- **Password Hashing:** Uses `crypto.scryptSync` with a unique 16-byte random salt per user; plaintext passwords are never stored.
- **Data Safety (Soft Delete):** Deletions only populate `deleted_at`, preserving historical integrity and allowing recovery via SQL or `/api/people/:id/restore`.
- **Serverless-Friendly Avatar Storage:** Uploaded images are center-cropped and compressed client-side to `256×256` WebP/JPEG (~10–25 KB) with a `500 KB` server-side cap, requiring no external object storage or writable filesystem.

---

## 11. Deployment

Recommended hosting platform: **Vercel** + **Turso**.

1. Import this repository into Vercel.
2. Add the environment variables in **Project Settings → Environment Variables**:
   - `TURSO_DATABASE_URL`
   - `TURSO_AUTH_TOKEN`
   - `AUTH_SECRET`
3. Deploy — `Secure` cookie flags activate automatically in production (`NODE_ENV=production`).

---

## 12. License

Distributed under the terms specified in [`LICENSE`](LICENSE).
