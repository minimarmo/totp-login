// src/components/SetupTOTPButton.tsx
import { account } from "@/services/appwriteClient";
import { Button, Form, Input, Modal, Space, Typography, message } from "antd";
import { AuthenticatorType } from "appwrite";
import * as OTPAuth from "otpauth";
import QRCode from "qrcode";
import React, { useState } from "react";

const { Text } = Typography;

const SetupTOTPButton: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [uri, setUri] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const startSetup = async () => {
    if (open) {
      console.log("[TOTP] setup already open; skip");
      return;
    }
    try {
      console.log("[TOTP] startSetup()");
      // 1) ขอสร้าง TOTP authenticator -> ได้ { secret, uri }
      const res = await account.createMfaAuthenticator(AuthenticatorType.Totp);
      console.log("[TOTP] createMFAAuthenticator response:", res);

      const nextUri = (res as any).uri as string | undefined; // ตามเอกสารจะให้ uri
      const nextSecret = (res as any).secret as string | undefined;

      const secretPreview = nextSecret
        ? `${nextSecret.slice(0, 4)}…${nextSecret.slice(-4)}`
        : null;
      console.log("[TOTP] received", { hasUri: !!nextUri, secretPreview });

      if (!nextUri && !nextSecret) {
        throw new Error("No TOTP details returned");
      }

      setUri(nextUri ?? null);
      setSecret(nextSecret ?? null);

      // 2) สร้าง QR จาก otpauth URI (ถ้ามี) / ถ้าไม่มี URI จะแสดง secret แทน
      if (nextUri) {
        const dataUrl = await QRCode.toDataURL(nextUri);
        setQrDataUrl(dataUrl);
        console.log("[TOTP] QR generated, dataUrl length:", dataUrl.length);
      } else {
        setQrDataUrl(null);
        console.log("[TOTP] No URI provided; show raw secret instead");
      }

      setOpen(true);
      console.log("[TOTP] Modal opened");
    } catch (err: any) {
      console.error("[TOTP] startSetup error:", err);
      message.error(err?.message || "Failed to start TOTP setup");
    }
  };

  const onVerify = async (values: { otp: string }) => {
    try {
      setVerifying(true);
      console.log("[TOTP] onVerify()");

      if (secret) {
        // ใช้ otpauth สร้าง OTP จาก secret (browser-safe)
        const totp = new OTPAuth.TOTP({
          secret: OTPAuth.Secret.fromBase32(secret),
          algorithm: "SHA1",
          digits: 6,
          period: 30,
        });
        const expected = totp.generate();
        console.log(
          "[TOTP] expected OTP from secret:",
          expected,
          "typed:",
          values.otp.trim()
        );
      } else {
        console.log("[TOTP] no secret in state!");
      }

      const me = await account.get();
      console.log("[TOTP] verifying for user:", me.$id, me.email);
      console.log("[TOTP] client time:", new Date().toISOString());

      try {
        const res = await fetch(
          `${import.meta.env.VITE_APPWRITE_ENDPOINT}/v1/health/time`,
          {
            headers: {
              "X-Appwrite-Project": import.meta.env.VITE_APPWRITE_PROJECT,
            },
          }
        );
        const t = await res.json(); // { time: <unix seconds> }
        const serverISO = new Date(t.time * 1000).toISOString();
        const skewSec = Math.round(Date.now() / 1000 - t.time);
        console.log("[TOTP] server time:", serverISO, "skew(s):", skewSec);
      } catch (e) {
        console.warn("[TOTP] cannot fetch server time", e);
      }

      // 3) ยืนยัน TOTP ด้วยรหัส 6 หลักจากแอป Authenticator
      const verifyRes = await account.updateMfaAuthenticator(
        AuthenticatorType.Totp,
        values.otp.trim()
      );
      console.log("[TOTP] updateMFAAuthenticator response:", verifyRes);

      // 4) เปิดใช้ MFA ที่บัญชี
      const enableRes = await account.updateMFA(true);
      console.log("[TOTP] updateMFA({ mfa: true }) response:", enableRes);

      message.success("TOTP enabled!");
      setOpen(false);
      console.log("[TOTP] Modal closed");
    } catch (err: any) {
      console.error("[TOTP] verify error detail:", {
        type: err?.type,
        code: err?.code,
        message: err?.message,
        response: err?.response,
      });
      message.error(err?.message || "Invalid OTP, please try again");
    } finally {
      setVerifying(false);
      console.log("[TOTP] verifying=false");
    }
  };

  return (
    <>
      <Button onClick={startSetup}>Setup TOTP</Button>

      <Modal
        title="Set up TOTP"
        open={open}
        onCancel={() => {
          setOpen(false);
          console.log("[TOTP] Modal cancelled");
        }}
        footer={null}
        destroyOnHidden
      >
        <Space direction="vertical" style={{ width: "100%" }} size="large">
          {qrDataUrl ? (
            <>
              <img
                src={qrDataUrl}
                alt="TOTP QR"
                style={{ width: 200, height: 200 }}
              />
              <Text type="secondary">
                Scan this QR code in Google Authenticator, 1Password, etc.
              </Text>
            </>
          ) : (
            <>
              <Text>Use this secret in your authenticator app:</Text>
              <code style={{ fontSize: 16 }}>{secret}</code>
            </>
          )}

          <Form layout="vertical" onFinish={onVerify}>
            <Form.Item
              label="6-digit code"
              name="otp"
              rules={[
                { required: true, message: "Please enter the code" },
                { pattern: /^\d{6}$/, message: "Must be 6 digits" },
              ]}
            >
              <Input inputMode="numeric" placeholder="123456" maxLength={6} />
            </Form.Item>
            <Button type="primary" htmlType="submit" loading={verifying} block>
              Verify & Enable
            </Button>
          </Form>

          <Text type="secondary">
            Keep your recovery codes safe (optional: generate via
            account.createMFARecoveryCodes()).
          </Text>
        </Space>
      </Modal>
    </>
  );
};

export default SetupTOTPButton;
