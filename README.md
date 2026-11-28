# UBUTUMIRE PLUS

**Tegura. Tumira. Twishimane.** — *Create. Invite. Celebrate.*

A production-oriented digital invitation and event management SaaS platform built for Rwanda and Africa, supporting English, Kinyarwanda and French, RWF/multi-currency billing, custom invitation design, CSV/Excel guest imports, personalized guest links, RSVP management, QR code event check-in, analytics, contributions, and Super Admin governance.

It also includes a complete event ecosystem: public mini-websites with section controls, a smart planner with tasks and budgets, an event team workspace with per-event roles, a notification center, a verified-only service marketplace, a moderated live gallery, a private gift registry, and digital tickets with QR passes and verified payment confirmation.

Every marketplace template uses one universal editable frame engine (`shared/templateFrames.ts`): title, category, celebrant/host/guest names, headings, messages, date/time, venue/map, programme, dress code, RSVP, QR, photos, gallery, gifts, support family and footer frames are all structured JSON. The designer, live preview and guest invitation render the same frame definitions, with automatic text fitting, overlap detection and one-click auto-arrangement, mobile/print overrides, safe-margin guides, undo/redo, autosave, saved versions and guest-specific personalization that never mutates the master template.

## Architecture Overview

- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS v4, React Router, TanStack Query, React Hook Form + Zod, Lucide icons, Recharts, `html2canvas`, `jspdf`, `html5-qrcode`, `xlsx`.
- **Backend**: Node.js, Express, TypeScript (`server.ts` + `server/src/`), JWT + secure session cookie authentication, `bcryptjs` password hashing, Zod validation, `helmet`, `express-rate-limit`, `multer` uploads, `qrcode`.
- **Database**: Dual-engine relational database layer supporting **MariaDB (`mysql2/promise`)** for production/Zorin OS deployments (`ubutumire_plus_db`) and **SQLite (`node:sqlite`)** for zero-config instant local execution, with normalized schema, foreign keys, indexes, migrations, and seed scripts.

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

See `docs/INSTALLATION.md` for MariaDB setup on Zorin OS, administrator bootstrap, and environment configuration.
