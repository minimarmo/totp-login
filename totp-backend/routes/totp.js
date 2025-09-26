// routes/totp.js
import { Router } from "express";
import * as OTPAuth from "otpauth";
import {
  findUserByEmail,
  promoteTotpSecret,
  setTotpTempSecret,
} from "../lib/userRepo.js";
import requireUser from "../middleware/requireUser.js";

const router = Router();
const ISSUER = "THLS"; // เปลี่ยนเป็นชื่อแอป/องค์กรของคุณ

// เริ่มตั้งค่า: สร้าง secret ชั่วคราว + ส่ง otpauth URI ไปทำ QR
router.post("/setup", requireUser, async (req, res, next) => {
  try {
    const email = req.userEmail;
    const user = await findUserByEmail(email);
    if (!user) return res.status(404).json({ message: "User not found" });

    // สุ่ม secret (20 bytes)
    const secret = new OTPAuth.Secret({ size: 20 });

    // เก็บ “ชั่วคราว” ลงฟิลด์ของคุณ
    await setTotpTempSecret(email, secret.base32);

    const totp = new OTPAuth.TOTP({
      issuer: ISSUER,
      label: email,
      algorithm: "SHA1",
      digits: 6,
      period: 30,
      secret,
    });

    const uri = totp.toString();
    res.json({ uri, secret: secret.base32 });
  } catch (e) {
    next(e);
  }
});

// ยืนยันตั้งค่า: รับ code 6 หลัก → ถ้าถูก promote เป็นตัวจริง
router.post("/verify-setup", requireUser, async (req, res, next) => {
  try {
    const email = req.userEmail;
    const code = String(req.body?.code ?? "").trim();
    if (!/^\d{6}$/.test(code))
      return res.status(400).json({ message: "Invalid code" });

    const user = await findUserByEmail(email);
    if (!user?.totpTempSecretEnc)
      return res.status(400).json({ message: "No setup in progress" });

    const totp = new OTPAuth.TOTP({
      issuer: ISSUER,
      label: email,
      algorithm: "SHA1",
      digits: 6,
      period: 30,
      secret: OTPAuth.Secret.fromBase32(user.totpTempSecretEnc),
    });

    const delta = totp.validate({ token: code, window: 1 });
    if (typeof delta !== "number")
      return res.status(401).json({ message: "Invalid code" });

    await promoteTotpSecret(email);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

// ตรวจโค้ดตอนล็อกอินขั้นที่สอง (คุณผูกกับ flow auth ของคุณเองได้)
router.post("/verify-login", requireUser, async (req, res, next) => {
  try {
    const email = req.userEmail;
    const code = String(req.body?.code ?? "").trim();
    if (!/^\d{6}$/.test(code))
      return res.status(400).json({ message: "Invalid code" });

    const user = await findUserByEmail(email);
    if (!user?.totpEnabled || !user?.totpSecretEnc)
      return res.status(400).json({ message: "TOTP not enabled" });

    const totp = new OTPAuth.TOTP({
      issuer: ISSUER,
      label: email,
      algorithm: "SHA1",
      digits: 6,
      period: 30,
      secret: OTPAuth.Secret.fromBase32(user.totpSecretEnc),
    });

    const delta = totp.validate({ token: code, window: 1 });
    if (typeof delta !== "number")
      return res.status(401).json({ message: "Invalid code" });

    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

export default router;
