
const AUTH_COOKIE_NAME = "commerce_os_token";

const ONE_DAY = 24 * 60 * 60 * 1000;

function getAuthCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: ONE_DAY,
  };
}

function getClearAuthCookieOptions() {
  const { maxAge, ...options } = getAuthCookieOptions();

  return options;
}

module.exports = {
  AUTH_COOKIE_NAME,
  getAuthCookieOptions,
  getClearAuthCookieOptions,
};
