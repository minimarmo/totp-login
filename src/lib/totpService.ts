// ฟังก์ชัน TOTP/MFA (รองรับชื่อเมธอดหลายเวอร์ชันของ Appwrite SDK + bind this ให้ชัวร์)

import { account } from "@/services/appwriteClient";
import type { Models } from "appwrite";
import { AuthenticationFactor, AuthenticatorType } from "appwrite";

export type TotpSetup = { secret: string; uri: string };

function assert6Digits(otp: string) {
  if (!/^\d{6}$/.test(otp)) throw new Error("OTP must be 6 digits");
}

/** ---------- bind this / compat ---------- */
const acc = account as unknown as Record<string, unknown>;
const hasFn = (name: string) => typeof acc[name] === "function";

function createMfa(params: { type: AuthenticatorType }) {
  // 1.19+ เปลี่ยนชื่อเป็น createMFAAuthenticator
  if (hasFn("createMFAAuthenticator")) {
    const fn = acc["createMFAAuthenticator"] as (
      this: typeof account,
      p: { type: AuthenticatorType }
    ) => Promise<unknown>;
    return fn.call(account, params);
  }
  // เดิม
  const fn = acc["createMfaAuthenticator"] as (
    this: typeof account,
    p: { type: AuthenticatorType }
  ) => Promise<unknown>;
  return fn.call(account, params);
}

export function updateMfa(params: { type: AuthenticatorType; otp: string }) {
  if (hasFn("updateMFAAuthenticator")) {
    const fn = acc["updateMFAAuthenticator"] as (
      this: typeof account,
      p: { type: AuthenticatorType; otp: string }
    ) => Promise<Models.User<Models.Preferences>>;
    return fn.call(account, params);
  }
  const fn = acc["updateMfaAuthenticator"] as (
    this: typeof account,
    p: { type: AuthenticatorType; otp: string }
  ) => Promise<Models.User<Models.Preferences>>;
  return fn.call(account, params);
}

function listFactorsCompat(): Promise<{
  totp?: boolean;
  email?: boolean;
  phone?: boolean;
  recoveryCode?: boolean;
}> {
  // 1.19+ listMFAFactors
  if (hasFn("listMFAFactors")) {
    const fn = acc["listMFAFactors"] as (this: typeof account) => Promise<any>;
    return fn.call(account);
  }
  // เดิม listMfaFactors
  if (hasFn("listMfaFactors")) {
    const fn = acc["listMfaFactors"] as (this: typeof account) => Promise<any>;
    return fn.call(account);
  }
  // ถ้าไม่มี ให้ถือว่าไม่รู้ (false)
  return Promise.resolve({
    totp: false,
    email: false,
    phone: false,
    recoveryCode: false,
  });
}

/** ---------- Public APIs ---------- */

// เริ่มสร้าง TOTP → ได้ secret + otpauth://URI (ต้องล็อกอินแล้ว)
export async function startTotpSetup(): Promise<TotpSetup> {
  const res = (await createMfa({ type: AuthenticatorType.Totp })) as any;
  if (!res || typeof res.secret !== "string" || typeof res.uri !== "string") {
    throw new Error("Unexpected response when starting TOTP");
  }
  return { secret: res.secret, uri: res.uri };
}

// ยืนยันเปิดใช้ TOTP ด้วย OTP 6 หลัก
export function confirmTotpSetup(otp: string) {
  assert6Digits(otp);
  return updateMfa({ type: AuthenticatorType.Totp, otp });
}

// ขอ challenge เพื่อตรวจ OTP ตอนล็อกอิน
export async function startTotpChallenge(): Promise<{ $id: string }> {
  const ch = (await (account as any).createMfaChallenge({
    factor: AuthenticationFactor.Totp,
  })) as any;
  return { $id: ch.$id as string };
}

// ตอบ challenge ด้วย OTP
export function finishTotpChallenge(params: {
  challengeId: string;
  otp: string;
}) {
  assert6Digits(params.otp);
  return (account as any).updateMfaChallenge(params);
}

// สรุป MFA สำหรับ user ปัจจุบัน (ไม่เดา ไม่ยิง challenge)
export type MfaSummary = {
  mfaEnabled: boolean;
  factors: {
    totp: boolean;
    email: boolean;
    phone: boolean;
    recoveryCode: boolean;
  };
  verifications: {
    emailVerified: boolean;
    phoneVerified: boolean;
  };
};

export async function getMyMfaSummary(): Promise<MfaSummary> {
  const [me, factors] = await Promise.all([account.get(), listFactorsCompat()]);
  const f = (factors ?? {}) as Record<string, unknown>;
  return {
    mfaEnabled: (me as any).mfa === true,
    factors: {
      totp: !!f.totp,
      email: !!f.email,
      phone: !!f.phone,
      recoveryCode: !!f.recoveryCode,
    },
    verifications: {
      emailVerified: !!(me as any).emailVerification,
      phoneVerified: !!(me as any).phoneVerification,
    },
  };
}
