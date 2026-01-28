# Junk Yard Inventory

Full-stack starter for a junk yard inventory system.

## Stack
- Backend: Node.js + Express + Prisma (SQLite)
- Frontend: React + Vite + Tailwind CSS

## Backend
- Location: `backend`
- Env: set `DATABASE_URL` (default `file:./dev.db` in `.env`)
- Commands (from `backend`):
  - `npm install`
  - `npm test` (Jest + Supertest; usa SQLite temporal `dev.test.db`)
  - `npx prisma migrate dev --name init` (creates `dev.db`)
  - `npm run dev` (API on http://localhost:4000)
  - `npm run build` then `npm start` for production build

## Frontend
- Location: `frontend`
- Commands (from `frontend`):
  - `npm install`
  - `npm run dev` (frontend on http://localhost:5173)
  - `npm run build` for production assets

## API routes
- `GET /health`
- `GET /parts`
- `POST /parts` `{ name: string, description?: string, quantity?: number, location?: string }`
- `PUT /parts/:id`
- `DELETE /parts/:id`

## Notes
- Prisma schema lives in `backend/prisma/schema.prisma`.
- Tailwind is configured via `tailwind.config.js` and `src/index.css`.
