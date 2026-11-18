
const authService = require("../services/auth.service");

const {
  AUTH_COOKIE_NAME,
  getAuthCookieOptions,
  getClearAuthCookieOptions,
} = require("../config/auth-cookie");

// POST /api/auth/register
async function register(req, res, next) {
  try {
    const { name, email, password } = req.body;

    // اعتبارسنجی اولیه اطلاعات
    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string"
    ) {
      return res.status(400).json({
        message: "اطلاعات ارسالی معتبر نیست.",
      });
    }

    if (!name.trim() || !email.trim() || !password) {
      return res.status(400).json({
        message: "تمام فیلدها الزامی هستند.",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        message: "رمز عبور باید حداقل ۸ کاراکتر باشد.",
      });
    }

    const user = await authService.registerUser({
      name,
      email,
      password,
    });

    return res.status(201).json({
      message: "ثبت‌نام با موفقیت انجام شد.",
      data: user,
    });
  } catch (error) {
    next(error);
  }
}

// POST /api/auth/login
async function login(req, res, next) {
  try {
    const { email, password } = req.body;

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        message: "ایمیل و رمز عبور الزامی هستند.",
      });
    }

    const result = await authService.loginUser({
      email,
      password,
    });

    res.cookie(
      AUTH_COOKIE_NAME,
      result.token,
      getAuthCookieOptions(),
    );

    return res.status(200).json({
      message: "ورود با موفقیت انجام شد.",
      data: {
        user: result.user,
      },
    });
  } catch (error) {
    next(error);
  }
}

// GET /api/auth/me
async function getMe(req, res, next) {
  try {
    const user = await authService.getUserById(req.user.id);

    if (!user) {
      return res.status(404).json({
        message: "کاربر پیدا نشد.",
      });
    }

    return res.status(200).json({
      data: user,
    });
  } catch (error) {
    next(error);
  }
}

async function logout(req, res, next) {
  try {
    await authService.revokeUserSessions(req.user.id);

    res.clearCookie(
      AUTH_COOKIE_NAME,
      getClearAuthCookieOptions(),
    );

    return res.status(200).json({
      message: "با موفقیت از حساب کاربری خارج شدید.",
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  register,
  login,
  getMe,
  logout,
};
