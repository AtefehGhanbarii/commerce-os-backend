const authService = require("../services/auth.service");

const {
  AUTH_COOKIE_NAME,
  getAuthCookieOptions,
  getClearAuthCookieOptions,
} = require("../config/auth-cookie");

function setAuthCookie(res, result) {
  res.cookie(AUTH_COOKIE_NAME, result.token, getAuthCookieOptions());
}

// POST /api/auth/register (legacy email/password registration)
async function register(req, res, next) {
  try {
    const { name, email, password } = req.body;
    if (typeof name !== "string" || typeof email !== "string" || typeof password !== "string" ||
        !name.trim() || !email.trim() || !password) {
      return res.status(400).json({ message: "اطلاعات ثبت‌نام معتبر نیست." });
    }
    if (password.length < 8) return res.status(400).json({ message: "رمز عبور باید حداقل ۸ کاراکتر باشد." });
    const user = await authService.registerUser({ name, email, password });
    return res.status(201).json({ message: "ثبت‌نام با موفقیت انجام شد.", data: user });
  } catch (error) {
    next(error);
  }
}

// POST /api/auth/login (legacy email or phone/password)
async function login(req, res, next) {
  try {
    const { email, phone, password } = req.body;
    const hasPhone = typeof phone === "string" && phone.trim().length > 0;
    const hasEmail = typeof email === "string" && email.trim().length > 0;
    if (typeof password !== "string" || !password || (!hasPhone && !hasEmail)) {
      return res.status(400).json({ message: "شماره موبایل یا ایمیل و رمز عبور الزامی است." });
    }
    const result = hasPhone
      ? await authService.loginWithPhonePassword(phone, password)
      : await authService.loginUser({ email, password });
    setAuthCookie(res, result);
    return res.status(200).json({ message: "ورود با موفقیت انجام شد.", data: { user: result.user } });
  } catch (error) {
    next(error);
  }
}

// POST /api/auth/otp/request
async function requestOtp(req, res, next) {
  try {
    const { phone } = req.body;
    if (typeof phone !== "string") return res.status(400).json({ message: "شماره موبایل الزامی است." });
    const result = await authService.requestPhoneOtp(phone, "LOGIN");
    return res.status(200).json({
      message: "در صورت معتبر بودن شماره، کد تأیید ارسال می‌شود.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

// POST /api/auth/otp/verify
async function verifyOtp(req, res, next) {
  try {
    const { phone, code, name } = req.body;
    if (typeof phone !== "string" || typeof code !== "string") {
      return res.status(400).json({ message: "شماره موبایل و کد تأیید الزامی هستند." });
    }
    const result = await authService.verifyPhoneOtp(phone, code, name);
    setAuthCookie(res, result);
    return res.status(200).json({ message: "ورود با موفقیت انجام شد.", data: { user: result.user } });
  } catch (error) {
    next(error);
  }
}

// POST /api/auth/password/forgot
async function requestPasswordReset(req, res, next) {
  try {
    const { phone } = req.body;
    if (typeof phone !== "string") return res.status(400).json({ message: "شماره موبایل الزامی است." });
    const result = await authService.requestPhoneOtp(phone, "PASSWORD_RESET");
    return res.status(200).json({
      message: "در صورت وجود حساب تأییدشده، کد بازیابی ارسال می‌شود.",
      data: {
        phone: result.phone,
        expiresIn: result.expiresIn,
        ...(result.developmentCode ? { developmentCode: result.developmentCode } : {}),
      },
    });
  } catch (error) {
    next(error);
  }
}

// POST /api/auth/password/reset
async function resetPassword(req, res, next) {
  try {
    const { phone, code, newPassword } = req.body;
    if (typeof phone !== "string" || typeof code !== "string" ||
        typeof newPassword !== "string" || newPassword.length < 8) {
      return res.status(400).json({ message: "شماره، کد تأیید و رمز جدید حداقل ۸ کاراکتری الزامی هستند." });
    }
    const result = await authService.resetPasswordWithOtp(phone, code, newPassword);
    return res.status(200).json({ message: result.message });
  } catch (error) {
    next(error);
  }
}

// GET /api/auth/me
async function getMe(req, res, next) {
  try {
    const user = await authService.getUserById(req.user.id);
    if (!user) return res.status(404).json({ message: "کاربر پیدا نشد." });
    return res.status(200).json({ data: user });
  } catch (error) {
    next(error);
  }
}

async function logout(req, res, next) {
  try {
    await authService.revokeUserSessions(req.user.id);
    res.clearCookie(AUTH_COOKIE_NAME, getClearAuthCookieOptions());
    return res.status(200).json({ message: "با موفقیت از حساب کاربری خارج شدید." });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  register,
  login,
  requestOtp,
  verifyOtp,
  requestPasswordReset,
  resetPassword,
  getMe,
  logout,
};
