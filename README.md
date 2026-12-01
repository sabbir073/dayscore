# DayScore

A Bangla-first daily life companion: a Flutter app for Android and iOS, a NestJS + PostgreSQL API, and a web admin.

| Folder | What it is |
| --- | --- |
| `server/` | NestJS API (TypeScript, Prisma, PostgreSQL) |
| `app/` | Flutter app |
| `admin/` | Admin dashboard (Next.js) |
| `deploy/` | Docker Compose for the VPS |

## Run the API locally

Set `DATABASE_URL` to a PostgreSQL database, then:

```
cd server
pnpm install
pnpm build && pnpm db:migrate && pnpm db:seed && pnpm start
```

The API listens on `http://localhost:3000/v1`. `GET /v1/health` answers without signing in.
Test accounts are created by the seed only when `ADMIN_PASSWORD` and `DEMO_PASSWORD` are set.

## Deploy

On the server the app lives in `/opt/dayscore`. Copy `deploy/env.example` to `deploy/.env`, fill it in, then run
`docker compose up -d --build` from `deploy/`. Migrations and the content seed run on every start and are safe to repeat.
