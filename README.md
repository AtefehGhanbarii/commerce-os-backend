# Commerce OS – Backend

Backend API for **Commerce OS**, a full-stack e-commerce platform built with Node.js, Express, PostgreSQL, and Prisma.

This project provides RESTful APIs for product management, user authentication, and role-based access control.

## Tech Stack

- Node.js
- Express.js
- PostgreSQL
- Prisma ORM
- JSON Web Tokens (JWT)
- bcryptjs
- Cookie-based authentication
- JavaScript

## Features

- RESTful API architecture
- User registration and login
- Password hashing with bcrypt
- JWT-based authentication using HTTP-only cookies
- Role-based access control (USER / ADMIN)
- Product CRUD operations
- Protected admin routes
- PostgreSQL database integration
- Centralized error handling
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

- Node.js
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

Configure the following variables:

```env
DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/commerce_os?schema=public"
JWT_SECRET="your-secure-secret"
JWT_EXPIRES_IN="1d"
PORT=4000
CLIENT_URL="http://localhost:3000"
```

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

`http://localhost:4000`

## API Endpoints

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/register` | Register a new user |
| POST | `/api/auth/login` | Login |
| GET | `/api/auth/me` | Get current authenticated user |
| POST | `/api/auth/logout` | Logout |

### Products

| Method | Endpoint | Access |
|---|---|---|
| GET | `/api/products` | Public |
| GET | `/api/products/:id` | Public |
| POST | `/api/products` | Admin |
| PUT | `/api/products/:id` | Admin |
| DELETE | `/api/products/:id` | Admin |

## Authentication & Authorization

Authentication is implemented using JWT stored in HTTP-only cookies.

The backend supports two user roles:

- `USER`: Standard authenticated user.
- `ADMIN`: Authorized to manage products through protected endpoints.

Admin authorization is enforced on the backend, independently of frontend route protection.

## Related Project

Frontend repository:  
https://github.com/AtefehGhanbarii/commerce-os

## Project Status

This project is under active development. New features, improvements, and tests are being added incrementally.