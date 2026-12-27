const prisma = require("../lib/prisma");

const BUSINESS_TIME_ZONE = "Asia/Tehran";
const DAY_IN_MS = 24 * 60 * 60 * 1000;

function createError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function getDateParts(date, timeZone = BUSINESS_TIME_ZONE) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  return Object.fromEntries(
    parts
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, Number(part.value)]),
  );
}

// تاریخ تقویمی امروز در منطقه زمانی تهران، به شکل یک تاریخ UTC بدون ساعت
function getTehranCalendarDate(now = new Date()) {
  const parts = getDateParts(now);

  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
}

// اختلاف منطقه زمانی مقصد با UTC را برای یک لحظه مشخص محاسبه می‌کند.
function getTimeZoneOffset(date, timeZone = BUSINESS_TIME_ZONE) {
  const parts = getDateParts(date, timeZone);

  const zonedTimeAsUTC = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );

  return zonedTimeAsUTC - date.getTime();
}

// نیمه‌شب یک تاریخ تقویمی در تهران را به یک لحظه واقعی UTC تبدیل می‌کند.
function toTehranBoundary(calendarDate) {
  const targetUTC = Date.UTC(
    calendarDate.getUTCFullYear(),
    calendarDate.getUTCMonth(),
    calendarDate.getUTCDate(),
  );

  let timestamp = targetUTC;

  for (let i = 0; i < 3; i += 1) {
    const offset = getTimeZoneOffset(new Date(timestamp));
    const nextTimestamp = targetUTC - offset;

    if (nextTimestamp === timestamp) {
      break;
    }

    timestamp = nextTimestamp;
  }

  return new Date(timestamp);
}

function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

function parseDate(value, fieldName, fallback) {
  if (value === undefined) {
    return fallback;
  }

  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw createError(`${fieldName} معتبر نیست.`);
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  if (Number.isNaN(date.getTime()) || formatDate(date) !== value) {
    throw createError(`${fieldName} معتبر نیست.`);
  }

  return date;
}

function getPeriodKey(date, granularity) {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");

  if (granularity === "month") {
    return `${year}-${month}`;
  }

  const day = String(date.getUTCDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function buildSalesTrend(rows, from, to, granularity) {
  const salesMap = new Map(
    rows.map((row) => [
      row.period,
      {
        salesAmount: Number(row.salesAmount),
        orderCount: Number(row.orderCount),
      },
    ]),
  );

  const result = [];
  const cursor = new Date(from);

  if (granularity === "month") {
    cursor.setUTCDate(1);
  }

  const last = new Date(to);

  if (granularity === "month") {
    last.setUTCDate(1);
  }

  while (cursor <= last) {
    const period = getPeriodKey(cursor, granularity);
    const item = salesMap.get(period);

    result.push({
      period,
      salesAmount: item?.salesAmount ?? 0,
      orderCount: item?.orderCount ?? 0,
    });

    if (granularity === "month") {
      cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    } else {
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
  }

  return result;
}

async function getAnalytics(query = {}) {
  const today = getTehranCalendarDate();

  const defaultFrom = new Date(today);
  defaultFrom.setUTCDate(defaultFrom.getUTCDate() - 29);

  // این دو مقدار تاریخ تقویمی هستند، نه زمان واقعی در UTC.
  const from = parseDate(query.from, "تاریخ شروع", defaultFrom);
  const to = parseDate(query.to, "تاریخ پایان", today);

  if (from > to) {
    throw createError("تاریخ شروع نباید بعد از تاریخ پایان باشد.");
  }

  const dayDifference = Math.round((to.getTime() - from.getTime()) / DAY_IN_MS);

  if (dayDifference > 365) {
    throw createError("حداکثر بازه گزارش‌گیری یک سال است.");
  }

  // تبدیل ابتدای روزهای انتخاب‌شده به زمان واقعی بر اساس ساعت تهران
  const fromBoundary = toTehranBoundary(from);

  const endCalendarDate = new Date(to);
  endCalendarDate.setUTCDate(endCalendarDate.getUTCDate() + 1);

  // انتهای بازه انحصاری است؛ سفارش‌های تمام روز پایانی را شامل می‌شود.
  const endExclusive = toTehranBoundary(endCalendarDate);

  const createdAtFilter = {
    createdAt: {
      gte: fromBoundary,
      lt: endExclusive,
    },
  };

  const paidFilter = {
    paymentStatus: "SUCCESS",
    paidAt: {
      gte: fromBoundary,
      lt: endExclusive,
    },
  };

  let granularity;

  if (query.granularity === undefined) {
    granularity = dayDifference > 62 ? "month" : "day";
  } else if (query.granularity === "day" || query.granularity === "month") {
    granularity = query.granularity;
  } else {
    throw createError("نوع تفکیک گزارش معتبر نیست.");
  }

  let salesRows;

  if (granularity === "month") {
    salesRows = await prisma.$queryRaw`
      SELECT
        TO_CHAR(
          DATE_TRUNC('month', "paidAt" AT TIME ZONE 'Asia/Tehran'),
          'YYYY-MM'
        ) AS period,
        COALESCE(SUM("totalAmount"), 0)::bigint AS "salesAmount",
        COUNT(*)::int AS "orderCount"
      FROM "Order"
      WHERE
        "paymentStatus" = 'SUCCESS'
        AND "paidAt" >= ${fromBoundary}
        AND "paidAt" < ${endExclusive}
      GROUP BY
        DATE_TRUNC('month', "paidAt" AT TIME ZONE 'Asia/Tehran')
      ORDER BY
        DATE_TRUNC('month', "paidAt" AT TIME ZONE 'Asia/Tehran') ASC
    `;
  } else {
    salesRows = await prisma.$queryRaw`
      SELECT
        TO_CHAR(
          DATE_TRUNC('day', "paidAt" AT TIME ZONE 'Asia/Tehran'),
          'YYYY-MM-DD'
        ) AS period,
        COALESCE(SUM("totalAmount"), 0)::bigint AS "salesAmount",
        COUNT(*)::int AS "orderCount"
      FROM "Order"
      WHERE
        "paymentStatus" = 'SUCCESS'
        AND "paidAt" >= ${fromBoundary}
        AND "paidAt" < ${endExclusive}
      GROUP BY
        DATE_TRUNC('day', "paidAt" AT TIME ZONE 'Asia/Tehran')
      ORDER BY
        DATE_TRUNC('day', "paidAt" AT TIME ZONE 'Asia/Tehran') ASC
    `;
  }

  const [
    totalOrders,
    successfulCreatedOrders,
    salesAggregate,
    paidOrders,
    newCustomers,
    orderStatusRows,
    paymentStatusRows,
    topProducts,
    topCustomerRows,
  ] = await Promise.all([
    prisma.order.count({
      where: createdAtFilter,
    }),

    prisma.order.count({
      where: {
        ...createdAtFilter,
        paymentStatus: "SUCCESS",
      },
    }),

    prisma.order.aggregate({
      where: paidFilter,
      _sum: {
        totalAmount: true,
      },
    }),

    prisma.order.count({
      where: paidFilter,
    }),

    prisma.user.count({
      where: {
        role: "USER",
        ...createdAtFilter,
      },
    }),

    prisma.order.groupBy({
      by: ["status"],
      where: createdAtFilter,
      _count: {
        _all: true,
      },
    }),

    prisma.order.groupBy({
      by: ["paymentStatus"],
      where: createdAtFilter,
      _count: {
        _all: true,
      },
    }),

    prisma.orderItem.groupBy({
      by: ["productTitle"],
      where: {
        order: {
          is: paidFilter,
        },
      },
      _sum: {
        quantity: true,
        totalPrice: true,
      },
      orderBy: {
        _sum: {
          totalPrice: "desc",
        },
      },
      take: 10,
    }),

    prisma.order.groupBy({
      by: ["userId"],
      where: paidFilter,
      _sum: {
        totalAmount: true,
      },
      _count: {
        _all: true,
      },
      orderBy: {
        _sum: {
          totalAmount: "desc",
        },
      },
      take: 10,
    }),
  ]);

  const customerIds = topCustomerRows.map((item) => item.userId);

  const customers =
    customerIds.length > 0
      ? await prisma.user.findMany({
          where: {
            id: {
              in: customerIds,
            },
          },
          select: {
            id: true,
            name: true,
            email: true,
          },
        })
      : [];

  const customerMap = new Map(
    customers.map((customer) => [customer.id, customer]),
  );

  const topCustomers = topCustomerRows
    .map((item) => {
      const customer = customerMap.get(item.userId);

      if (!customer) return null;

      return {
        id: customer.id,
        name: customer.name,
        email: customer.email,
        ordersCount: item._count._all,
        salesAmount: item._sum.totalAmount ?? 0,
      };
    })
    .filter(Boolean);

  const salesAmount = salesAggregate._sum.totalAmount ?? 0;

  return {
    filters: {
      from: formatDate(from),
      to: formatDate(to),
      granularity,
    },

    summary: {
      salesAmount,
      totalOrders,
      paidOrders,
      averageOrderValue:
        paidOrders > 0 ? Math.round(salesAmount / paidOrders) : 0,
      newCustomers,
      paymentSuccessRate:
        totalOrders > 0
          ? Number(((successfulCreatedOrders / totalOrders) * 100).toFixed(1))
          : 0,
    },

    salesTrend: buildSalesTrend(salesRows, from, to, granularity),

    orderStatuses: orderStatusRows.map((item) => ({
      status: item.status,
      count: item._count._all,
    })),

    paymentStatuses: paymentStatusRows.map((item) => ({
      status: item.paymentStatus,
      count: item._count._all,
    })),

    topProducts: topProducts.map((item) => ({
      title: item.productTitle,
      quantitySold: item._sum.quantity ?? 0,
      salesAmount: item._sum.totalPrice ?? 0,
    })),

    topCustomers,
  };
}

module.exports = {
  getAnalytics,
};
