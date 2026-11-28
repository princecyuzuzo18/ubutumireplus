# UBUTUMIRE PLUS — Installation & Zorin OS Setup Guide

## 1. Prerequisites

- **Node.js** v20+ (v22 recommended) and **npm** v10+
- **MariaDB** 10.6+ (for production / Zorin OS MariaDB mode) or zero-config SQLite mode (default in preview)

## 2. Installing Dependencies

```bash
npm install
```

## 3. Environment Variables

Copy `.env.example` to `.env` and configure your values:

```bash
cp .env.example .env
```

Never commit `.env` to Git.

## 4. MariaDB Setup on Zorin OS / Ubuntu

1. Install and start MariaDB:
   ```bash
   sudo apt update
   sudo apt install -y mariadb-server
   sudo systemctl enable --now mariadb
   sudo mysql_secure_installation
   ```
2. Create the database and user:
   ```sql
   CREATE DATABASE ubutumire_plus_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   CREATE USER 'ubutumire_user'@'localhost' IDENTIFIED BY 'your_strong_password';
   GRANT ALL PRIVILEGES ON ubutumire_plus_db.* TO 'ubutumire_user'@'localhost';
   FLUSH PRIVILEGES;
   ```
3. Update `.env`:
   ```env
   DB_DRIVER="mariadb"
   DB_HOST="127.0.0.1"
   DB_PORT="3306"
   DB_USER="ubutumire_user"
   DB_PASSWORD="your_strong_password"
   DB_NAME="ubutumire_plus_db"
   ```
4. Run migrations and seed initial data:
   ```bash
   npm run db:migrate
   npm run db:seed
   ```

## 5. First Platform Super Admin Setup

For security, no default hardcoded password is shipped in frontend code. You can create or claim the initial Super Admin in two ways:

1. **Interactive First-Run Setup (Recommended for first launch)**:
   Start the server (`npm run dev`), visit `/admin-setup` (or click the first-run setup prompt on `/login`), and choose your Super Admin email, name, and password. Once claimed, the setup route automatically locks.
2. **CLI Setup**:
   ```bash
   npx tsx server/scripts/create-admin.ts
   ```
   Or set `ADMIN_BOOTSTRAP_PASSCODE` in `.env` before starting the server.

## 6. Running the Application

- **Development**: `npm run dev` (starts Express + Vite on `http://localhost:3000`)
- **Production Build**: `npm run build`
- **Production Start**: `npm start`
- **Automated Tests**: `npm test`

## 7. Database Backup (MariaDB)

```bash
mysqldump -u ubutumire_user -p ubutumire_plus_db > backup_$(date +%F).sql
```
