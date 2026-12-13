# Sugar Rage 🍪

A cookie shop **demo**. Plain HTML, CSS and JavaScript with simulated data: no database, server or environment variables.

Data lives in your own browser (localStorage). "Reset demo data" in the footer restores the sample data.

## Demo accounts
| Role | Email | Password |
|---|---|---|
| Customer | jane@sugarrage.demo | user1234 |
| Admin | admin@sugarrage.demo | admin1234 |

## Features
- Product list with search, category and price filters, sorting and pagination
- Cart, checkout, totals and delivery fee ($2.00, free over $25.00)
- Stock control, order statuses, order history and cancellation
- Intro with a large, slowly spinning cookie
- Owner dashboard (sign in as admin): sales, orders, stock and customers, all from invented data
- Home page with promo carousel, weekly flavors, locations and FAQ
- Customer and admin roles; admin dashboard for orders, products, stock and users

Roles and checks run in the browser, so this is not secure enough for a real shop.

## Run locally
    npm run dev    # http://localhost:3000
    npm test
