export const TEST_ACCOUNTS = {
  admin: {
    email: "admin@ibf.in",
    password: "Admin@1234",
    role: "ADMIN",
  },
  b2c: {
    email: "maya.b2c@ibf.in",
    password: "Buyer@1234",
    role: "CUSTOMER_B2C",
  },
  b2bApproved: {
    email: "procurement@sapphirehospitality.in",
    password: "Business@1234",
    role: "BUSINESS_B2B",
  },
} as const;

export const STOREFRONT_ROUTES = [
  "/",
  "/products",
  "/b2b",
  "/login",
  "/cart",
  "/policies/terms",
  "/policies/privacy",
  "/policies/shipping",
  "/policies/returns",
] as const;

export const NEGATIVE_INPUTS = {
  invalidNames: ["1", "12345", "A", "99Buyer"],
  invalidEmails: ["not-an-email", "missing@domain", "user@@ibf.in", ""],
  invalidPhones: ["12345", "5123456789", "abcdefghij", "987654321012"],
  invalidPins: ["12345", "012345", "41100A", "1234567"],
  invalidCities: ["Pune123", "123", "A"],
  invalidGstins: [
    "INVALIDGST",
    "27AABCI1234F1Z", // 14 chars
    "27123451234F1Z5", // digits in PAN position
    "99AABCI1234F1Z5", // bad format check
  ],
  weakPasswords: [
    "short",
    "alllowercase1",
    "ALLUPPERCASE1",
    "NoNumbersHere",
    "Has Space12A",
  ],
} as const;

export const TINY_PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

export function uniqueSuffix(prefix = "pw"): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
}

export function uniqueGstin(stateCode = "24"): string {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const randChar = () => letters[Math.floor(Math.random() * letters.length)]!;
  const panLetters = `${randChar()}${randChar()}${randChar()}${randChar()}${randChar()}`;
  const digits = String(Math.floor(1000 + Math.random() * 9000));
  const checkChar = String.fromCharCode(65 + Math.floor(Math.random() * 26));
  const lastChar = String(Math.floor(Math.random() * 10));
  return `${stateCode}${panLetters}${digits}${checkChar}1Z${lastChar}`;
}
