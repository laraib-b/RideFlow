# RideFlow

Database Systems Lab (AI & DS) — Spring 2026 semester project.

A ride-hailing web app inspired by Uber/Careem covering the full trip lifecycle:
ride request → fare calculation → driver matching → payment → rating —
backed by a MySQL relational database and a Node.js/Express REST API.

## Tech stack

- **Database:** MySQL (hosted on Aiven cloud — qualifies for the +5 bonus marks)
- **Backend:** Node.js + Express + `mysql2`
- **Frontend:** HTML, CSS, vanilla JavaScript

## Project structure

```
rideflow/
├── index.js                   # Express server — all REST endpoints
├── database.sql               # Full DDL for all tables
├── package.json
├── frontend/
│   ├── index.html             # Login / register
│   ├── rider.html             # Rider dashboard (book, history, wallet)
│   ├── driver.html            # Driver dashboard (incoming, earnings)
│   ├── driver_register.html   # Driver onboarding (profile + vehicle)
│   └── admin.html             # Admin panel (users, drivers, vehicles, rides, fare rules, complaints, reports)
└── que_and_cmd/
    ├── insertions.sql         # Seed data (locations, fare rules, promos, distance matrix)
    ├── fare_calculation.sql   # `calculate_fare()` stored procedure
    ├── triggers.sql           # 6 triggers
    ├── views.sql              # 4 views
    ├── event.sql              # Daily promo expiry event
    └── users_priv.sql         # DCL: 4 roles with GRANT/REVOKE
```

## Setup

```bash
# 1. Install Node deps
npm install

# 2. Create a .env file in the project root:
#    DB_HOST=your-aiven-host.aivencloud.com
#    DB_PORT=3306
#    DB_USER=avnadmin
#    DB_PASSWORD=your_password
#    DB_NAME=ride_system

# 3. Build the database (run files in this order):
mysql -h <host> -P <port> -u <user> -p < database.sql
mysql -h <host> -P <port> -u <user> -p ride_system < que_and_cmd/insertions.sql
mysql -h <host> -P <port> -u <user> -p ride_system < que_and_cmd/fare_calculation.sql
mysql -h <host> -P <port> -u <user> -p ride_system < que_and_cmd/views.sql
mysql -h <host> -P <port> -u <user> -p ride_system < que_and_cmd/triggers.sql
mysql -h <host> -P <port> -u <user> -p ride_system < que_and_cmd/event.sql
mysql -h <host> -P <port> -u <user> -p ride_system < que_and_cmd/users_priv.sql

# 4. Run the server
node index.js

# 5. Open http://localhost:3000/
```

## Default admin login

```
email:    admin@rideflow.com
password: admin2616
```

(Hardcoded in `index.js`. Riders and drivers must register through the UI.)

## Database concepts demonstrated

- **DDL:** 13 tables, NOT NULL / UNIQUE / CHECK / DEFAULT / FOREIGN KEY constraints, junction table (`payment_promo`)
- **Basic SQL:** `/queries/rider-completed/:rider_id`, `/queries/drivers-in-city/:city`
- **Aggregates + HAVING:** SUM in `/reports/revenue`, AVG+HAVING in `/reports/low-rated-drivers`, COUNT in `/reports/driver-trips`
- **Joins:** INNER JOIN `/reports/trips`, LEFT JOIN `/reports/riders-activity`, JOIN `/reports/promo-usage`
- **Views:** `ride_summary`, `active_rides_view`, `top_drivers_view`, `top_rated_drivers`
- **Indexes:** `rider_id`, `driver_id`, `ride_status`, `city`, `is_read`
- **Stored procedure:** `calculate_fare(ride_id)` with peak-hour surge multiplier
- **Triggers:** rating recalc + flag-and-alert, trip count, ride completion on payment, promo decrement, free busy driver
- **Event:** `expire_promo_codes` runs daily at midnight
- **DCL:** 4 MySQL users (`rider_user`, `driver_user`, `admin_user`, `support_user`) with role-appropriate GRANT/REVOKE

## Notes

- Passwords are stored as plain text (academic project — not for production).
- Session state lives in browser `sessionStorage`; the backend trusts the `user_id` sent by the client.
- The MySQL Event Scheduler must be `ON` for the daily promo-expiry event to run automatically.
