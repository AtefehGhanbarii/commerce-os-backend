const adminDashboardService = require("../services/admin-dashboard.service");
const customerService = require("../services/customer.service");

async function getDashboard(req, res, next) {
  try {
    const dashboard = await adminDashboardService.getDashboardSummary();

    return res.status(200).json({
      success: true,
      data: dashboard,
    });
  } catch (error) {
    next(error);
  }
}

async function getCustomers(req, res, next) {
  try {
    const result = await customerService.getCustomers(req.query);

    return res.status(200).json({
      success: true,
      data: result.customers,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getDashboard,
  getCustomers,
};