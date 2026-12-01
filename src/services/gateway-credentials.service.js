const crypto = require("crypto");

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const KEY_LENGTH = 32;
const FORMAT_VERSION = "v1";

function getEncryptionKey() {
  const encodedKey = process.env.PAYMENT_CREDENTIALS_KEY;

  if (!encodedKey) {
    throw new Error("PAYMENT_CREDENTIALS_KEY is not configured.");
  }

  const key = Buffer.from(encodedKey, "base64");

  if (key.length !== KEY_LENGTH || key.toString("base64") !== encodedKey) {
    throw new Error(
      "PAYMENT_CREDENTIALS_KEY must be a valid Base64-encoded 32-byte key.",
    );
  }

  return key;
}

function validateCredentials(credentials) {
  if (
    !credentials ||
    typeof credentials !== "object" ||
    Array.isArray(credentials)
  ) {
    throw new Error("Gateway credentials must be a valid object.");
  }
}

function encryptCredentials(credentials) {
  validateCredentials(credentials);

  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);

  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  const plainText = JSON.stringify(credentials);

  const encrypted = Buffer.concat([
    cipher.update(plainText, "utf8"),
    cipher.final(),
  ]);

  const authTag = cipher.getAuthTag();

  return [
    FORMAT_VERSION,
    iv.toString("base64"),
    authTag.toString("base64"),
    encrypted.toString("base64"),
  ].join(":");
}

function decryptCredentials(encryptedValue) {
  if (!encryptedValue) {
    return {};
  }

  if (typeof encryptedValue !== "string") {
    throw new Error("Encrypted gateway credentials must be a string.");
  }

  const parts = encryptedValue.split(":");

  if (parts.length !== 4 || parts[0] !== FORMAT_VERSION) {
    throw new Error("Invalid or unsupported encrypted credentials format.");
  }

  const [, encodedIv, encodedAuthTag, encodedData] = parts;

  const iv = Buffer.from(encodedIv, "base64");
  const authTag = Buffer.from(encodedAuthTag, "base64");
  const encrypted = Buffer.from(encodedData, "base64");

  if (
    iv.length !== IV_LENGTH ||
    authTag.length !== AUTH_TAG_LENGTH ||
    encrypted.length === 0
  ) {
    throw new Error("Invalid encrypted gateway credentials.");
  }

  const key = getEncryptionKey();

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);

  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([
    decipher.update(encrypted),
    decipher.final(),
  ]);

  const credentials = JSON.parse(decrypted.toString("utf8"));

  validateCredentials(credentials);

  return credentials;
}

module.exports = {
  encryptCredentials,
  decryptCredentials,
};
