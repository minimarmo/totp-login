// src/services/authService.ts
import type { Models } from "appwrite";
import { ID } from "appwrite";
import { account } from "./appwriteClient";

/** สมัครสมาชิกด้วยอีเมล/พาสเวิร์ด (ใช้ object arguments ตาม v20) */
export async function signUp(params: {
  email: string;
  password: string;
  name?: string;
}) {
  const { email, password, name } = params;
  return account.create(ID.unique(), email, password, name);
}

/** ล็อกอินด้วยอีเมล/พาสเวิร์ด (ก็เปลี่ยนเป็น object เช่นกัน) */
export async function loginWithEmailPassword(params: {
  email: string;
  password: string;
}) {
  const { email, password } = params;
  return account.createEmailPasswordSession(email, password);
}

/** ออกจากระบบเฉพาะ session ปัจจุบัน */
export async function logoutCurrent() {
  await account.deleteSession("current");
}

/** ดึง user ปัจจุบัน (ถ้าไม่มี session จะคืนค่า null) */
export async function getMe(): Promise<Models.User<Models.Preferences> | null> {
  try {
    return await account.get();
  } catch {
    return null;
  }
}

/** ตรวจสอบว่า login อยู่หรือไม่ */
export async function isLoggedIn(): Promise<boolean> {
  try {
    await account.get();
    return true;
  } catch {
    return false;
  }
}
