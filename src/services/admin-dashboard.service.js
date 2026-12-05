const prisma = require("../lib/prisma");

function getMonthPeriod(date) {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");

  return `${year}-${month}`;
}

async function getDashboardSummary() {
  const now = new Date();
  const firstMonth = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1),
  );

  const [
    totalOrders,
    totalProducts,
    totalCustomers,
    salesAggregate,
    monthlySalesRows,
    recentOrders,
  ] = await Promise.all([
    prisma.order.count(),

    prisma.product.count(),

    prisma.user.count({
      where: {
        role: "USER",
      },
    }),

    prisma.order.aggregate({
      where: {
        paymentStatus: "SUCCESS",
      },
      _sum: {
        totalAmount: true,
      },
    }),

    prisma.$queryRaw`
      SELECT
        TO_CHAR(DATE_TRUNC('month', "paidAt"), 'YYYY-MM') AS period,
        COALESCE(SUM("totalAmount"), 0)::bigint AS "salesAmount",
        COUNT(*)::int AS "orderCount"
      FROM "Order"
      WHERE "paymentStatus" = 'SUCCESS'
        AND "paidAt" >= ${firstMonth}
      GROUP BY DATE_TRUNC('month', "paidAt")
      ORDER BY DATE_TRUNC('month', "paidAt") ASC
    `,

    prisma.order.findMany({
      take: 5,
      orderBy: {
        createdAt: "desc",
      },
      select: {
        id: true,
        orderNumber: true,
        recipientName: true,
        totalAmount: true,
        status: true,
        paymentStatus: true,
        createdAt: true,
      },
    }),
  ]);

  const salesByPeriod = new Map(
    monthlySalesRows.map((row) => [
      row.period,
      {
        salesAmount: Number(row.salesAmount),
        orderCount: row.orderCount,
      },
    ]),
  );

  const salesByMonth = Array.from({ length: 12 }, (_, index) => {
    const monthDate = new Date(
      Date.UTC(firstMonth.getUTCFullYear(), firstMonth.getUTCMonth() + index, 1),
    );
    const period = getMonthPeriod(monthDate);
    const monthSales = salesByPeriod.get(period);

    return {
      period,
      salesAmount: monthSales?.salesAmount ?? 0,
      orderCount: monthSales?.orderCount ?? 0,
    };
  });

  return {
    summary: {
      totalSales: salesAggregate._sum.totalAmount ?? 0,
      totalOrders,
      totalProducts,
      totalCustomers,
    },
    salesByMonth,
    recentOrders,
  };
}

module.exports = {
  getDashboardSummary,
};
