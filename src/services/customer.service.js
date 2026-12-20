const prisma = require("../lib/prisma");

function createError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function parsePagination(value, defaultValue, maxValue) {
  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed < 1) {
    return defaultValue;
  }

  return Math.min(parsed, maxValue);
}

async function getCustomers(query = {}) {
  const page = parsePagination(query.page, 1, 100000);
  const limit = parsePagination(query.limit, 10, 100);

  let search = "";

  if (query.search !== undefined) {
    if (typeof query.search !== "string") {
      throw createError("عبارت جست‌وجو معتبر نیست.");
    }

    search = query.search.trim();

    if (search.length > 100) {
      throw createError("عبارت جست‌وجو نباید بیشتر از ۱۰۰ کاراکتر باشد.");
    }
  }

  const where = {
    role: "USER",
    ...(search
      ? {
          OR: [
            {
              name: {
                contains: search,
                mode: "insensitive",
              },
            },
            {
              email: {
                contains: search,
                mode: "insensitive",
              },
            },
          ],
        }
      : {}),
  };

  const [customers, total] = await prisma.$transaction([
    prisma.user.findMany({
      where,
      orderBy: {
        createdAt: "desc",
      },
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true,
        _count: {
          select: {
            orders: true,
          },
        },
        orders: {
          take: 1,
          orderBy: {
            createdAt: "desc",
          },
          select: {
            createdAt: true,
          },
        },
      },
    }),

    prisma.user.count({ where }),
  ]);

  const customerIds = customers.map((customer) => customer.id);

  const purchaseAggregates =
    customerIds.length > 0
      ? await prisma.order.groupBy({
          by: ["userId"],
          where: {
            userId: {
              in: customerIds,
            },
            paymentStatus: "SUCCESS",
          },
          _sum: {
            totalAmount: true,
          },
        })
      : [];

  const purchaseTotals = new Map(
    purchaseAggregates.map((item) => [item.userId, item._sum.totalAmount ?? 0]),
  );

  const data = customers.map((customer) => ({
    id: customer.id,
    name: customer.name,
    email: customer.email,
    createdAt: customer.createdAt,
    totalOrders: customer._count.orders,
    totalPurchases: purchaseTotals.get(customer.id) ?? 0,
    lastOrderAt: customer.orders[0]?.createdAt ?? null,
  }));

  return {
    customers: data,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

module.exports = {
  getCustomers,
};
