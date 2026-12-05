const adminDashboardService = require("../services/admin-dashboard.service");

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

module.exports = {
  getDashboard,
};
