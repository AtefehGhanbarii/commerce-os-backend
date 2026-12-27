# Commerce OS – Backend

Backend API for **Commerce OS**, a full-stack e-commerce platform designed for an online electronics and gadgets store.

Built with Node.js, Express, PostgreSQL, and Prisma, this backend provides RESTful APIs for authentication, product catalog management, inventory, customer addresses, orders, and payment processing.

## Tech Stack

- Node.js
- Express.js
- PostgreSQL
- Prisma ORM
- JavaScript
- JSON Web Tokens (JWT)
- bcryptjs
- HTTP-only cookie-based authentication

## Features

### Authentication & Authorization

- User registration and login
- Phone-first OTP login and password recovery
- Kavenegar VerifyLookup SMS provider adapter (development mock remains available)
- Password hashing with bcrypt
- JWT authentication stored in HTTP-only cookies
- Role-based access control (`USER` / `ADMIN`)
- Protected user and admin endpoints

### Product Catalog

- Product CRUD operations
- Product variants with SKU and barcode
- Hierarchical product categories
- Brand management
- Product images
- Product specifications and options
- Product status management (`DRAFT`, `PUBLISHED`, `ARCHIVED`)
- Product search and filtering

### Inventory Management

- Variant-level stock management
- Reserved stock tracking
- Inventory movement records
- Stock availability validation

### Orders

- Customer order creation
- Order item snapshots
- Order status management
- Paginated order listing
- Admin order management
- Temporary stock reservation during checkout
- Order cancellation and stock reservation release

### Addresses

- Customer address management
- Address ownership validation

### Payments

- Payment creation and verification flow
- Gateway adapter architecture
- Mock payment gateway for development and testing
- Support structure for integrating Iranian payment providers
- Encrypted payment gateway credentials

### API & Infrastructure

- RESTful API architecture
- Centralized error handling
- Layered Routes / Controllers / Services structure
- PostgreSQL database integration
- Prisma migrations
- Graceful server shutdown

## Project Structure

```text
commerce-os-backend/
├── prisma/
│   ├── migrations/
│   └── schema.prisma
├── src/
│   ├── config/
│   ├── controllers/
│   ├── lib/
│   ├── middlewares/
│   ├── routes/
│   └── services/
├── .env.example
├── .gitignore
├── package.json
├── prisma.config.ts
└── server.js
```

## Getting Started

### Prerequisites

- Node.js 20+
- npm
- PostgreSQL

### Installation

Clone the repository:

```bash
git clone https://github.com/AtefehGhanbarii/commerce-os-backend.git
cd commerce-os-backend
```

Install dependencies:

```bash
npm install
```

### Environment Variables

Create a `.env` file in the project root based on `.env.example`.

Configure the required environment variables:

```env
DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/commerce_os?schema=public"
JWT_SECRET="your-secure-secret"
JWT_EXPIRES_IN="1d"
PORT=4000
CLIENT_URL="http://localhost:3000"
OTP_HASH_SECRET="a-separate-long-random-secret"
SMS_PROVIDER=mock
KAVENEGAR_API_KEY=
KAVENEGAR_VERIFY_TEMPLATE=
```

For local development, keep `SMS_PROVIDER=mock`; the OTP is returned only in the development response.

To enable real SMS delivery, create a Kavenegar account, obtain an API key, and create an approved VerifyLookup template that accepts the OTP in `token`. Then set `SMS_PROVIDER=kavenegar`, `KAVENEGAR_API_KEY`, and the exact approved template name in `KAVENEGAR_VERIFY_TEMPLATE`. Keep these values server-side and never commit them. Production rejects mock delivery.

Never commit your actual `.env` file or production secrets.

### Database Setup

Generate Prisma Client:

```bash
npx prisma generate
```

Apply existing migrations:

```bash
npx prisma migrate deploy
```

### Run the Application

Development:

```bash
npm run dev
```

Production:

```bash
npm start
```

The API runs at:

```text
http://localhost:4000
```

## API Endpoints

All endpoints are prefixed with `/api`.

| Module         | Base Endpoint | Description                                |
| -------------- | ------------- | ------------------------------------------ |
| Authentication | `/auth`       | Registration, login, current user, logout  |
| Products       | `/products`   | Product catalog and product management     |
| Categories     | `/categories` | Category management                        |
| Brands         | `/brands`     | Brand management                           |
| Inventory      | `/inventory`  | Inventory and stock management             |
| Addresses      | `/addresses`  | Customer address management                |
| Orders         | `/orders`     | Customer orders and admin order management |
| Payments       | `/payments`   | Payment creation and verification          |

Access restrictions are enforced by the backend according to the endpoint and user role.

## Authentication & Authorization

Authentication uses JWT tokens stored in HTTP-only cookies.

The backend supports two user roles:

- `USER`: Standard authenticated customer.
- `ADMIN`: Authorized to access administrative endpoints.

Admin authorization is enforced on the backend independently of frontend route protection.

## Payment Architecture

The payment module uses a gateway adapter architecture to keep payment processing separate from business logic.

This design makes it possible to integrate different payment providers without coupling the order service to a specific gateway implementation.

A mock gateway is available for development and testing.

## Related Project

Frontend repository:

https://github.com/AtefehGhanbarii/commerce-os

## Project Status

This project is under active development. Features are being implemented and improved incrementally, with a focus on maintainability, security, and real-world e-commerce workflows.

## Author

**Atefeh Ghanbarii**

GitHub: https://github.com/AtefehGhanbarii
