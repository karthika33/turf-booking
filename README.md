# Boundary Turf Booking

A dark, premium cricket-turf booking experience built with React, Node.js's native HTTP server, and MySQL. No Express or MongoDB.

The homepage banner uses a locally bundled [Mixkit stadium-field video](https://mixkit.co/free-stock-video/flying-over-the-grass-of-a-stadium-waiting-for-the-game-14190/) under the [Mixkit Free License](https://mixkit.co/license/#videoFree), with a poster image fallback.

## Requirements

- Node.js 20+
- MySQL 8+

## Run locally

1. Copy `.env.example` to `.env`, configure MySQL, then run `npm run db:setup` to create the database, schema, and Boundary Club sample turf.
2. Set a random `SESSION_SECRET` (at least 32 characters).
3. Run `npm install`, then `npm run dev`.
4. Open `http://localhost:5173`. The API listens on `http://localhost:4000`.

The UI can display its sample turf before the API/database is available. Booking, account, and admin actions require a working MySQL connection. This app exposes the first configured turf as its single bookable venue.
Players can reserve any number of consecutive available one-hour slots (from 06:00 through 23:00). Reservations are confirmed instantly and payment is collected at the venue. Slot conflicts are checked again on the server when a reservation is created.
Set `APP_TIME_ZONE` to the turf's local IANA time zone (defaults to `Asia/Kolkata`) so same-day past slots are hidden and rejected consistently.

## First admin

Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` (at least 12 characters) before starting the API. On startup, the API creates that account if it does not already exist. Registration never grants admin privileges.

## Roles and bookings

Players create an account, choose a date and available start time, and reserve consecutive hours. Their booking is immediately confirmed; the outstanding amount is paid at the turf. Admins sign in on the same site and use `/admin` to review and cancel bookings, view player accounts, and update the turf's hourly price. Configure the first admin with `ADMIN_EMAIL` and `ADMIN_PASSWORD`.

## API contract

The OpenAPI contract is in `postman/openapi.yaml`. The server uses parameterized SQL for database values and serializes reservations per turf/date to prevent overlapping bookings.
