# Full Stack Web App: Spreadsheet-Style Data Tool

A web app where users create and manage their own data tables, edit data and save custom views. It works like a lightweight Airtable: you sign in with Google, create a base, add tables and columns, and work with your data in a fast spreadsheet-style grid.

Deployed on Vercel, with the PostgreSQL database hosted on Supabase.

## Tech stack

- **Next.js** (App Router) and **TypeScript**
- **tRPC** for a type-safe API between the browser and the server
- **Prisma** with **PostgreSQL**
- **NextAuth.js** for Google sign-in
- **TanStack Query, Table and Virtual** for data fetching and the virtualised grid
- **Tailwind CSS**

## Key features

- **Google sign-in.** Every page except the login page requires an account.
- **Bases and tables.** Each user creates their own bases and adds tables to them. New tables start with a set of default columns.
- **Columns and inline editing.** Add, rename and change columns between text and number, and edit any cell directly in the grid.
- **Saved views.** Each table can have several views, and each view saves its own filters (combined with and/or), sort order and hidden columns.
- **Search** across all rows in a table.
- **Large tables.** The grid is virtualised and loads rows with infinite scrolling, so it stays responsive with thousands of rows.
- **Sample data.** Generate up to 1,000 rows of realistic test data at a time with Faker.

## Run it locally

You need **Node.js 20 or later** and **Docker** (for the local database).

```bash
git clone https://github.com/Matiimov/Airtable.git
cd Airtable
npm ci
```

Create a `.env` file in the project root:

```bash
DATABASE_URL="postgresql://postgres:password@localhost:5432/airtable"
AUTH_SECRET="any-long-random-string"
GOOGLE_CLIENT_ID="your-google-oauth-client-id"
GOOGLE_CLIENT_SECRET="your-google-oauth-client-secret"
```

Start the database, apply the migrations and run the app:

```bash
./start-database.sh        # answer "y" to generate a database password (it updates .env)
npx prisma migrate deploy
npm run dev                # http://localhost:3000
```

To sign in locally you need your own Google OAuth client (Google Cloud Console, "OAuth client ID", type "Web application") with this redirect URI:

```
http://localhost:3000/api/auth/callback/google
```

Without the Google keys the app still starts, but you will not be able to sign in.

## Project structure

```
prisma/              Database schema and migrations
src/app/             Pages (login, bases, table grid) and API route handlers
src/server/api/      tRPC routers: base, table, column, row, view
src/server/auth/     NextAuth configuration (Google provider)
src/trpc/            tRPC client setup for React and server components
src/middleware.ts    Redirects signed-out users to the login page
start-database.sh    Starts a local PostgreSQL container with Docker
```
