import { Button, Form, Input, Modal, Space, Typography, message } from "antd";
import QRCode from "qrcode";
import React, { useState } from "react";

const { Text } = Typography;

type SetupTOTPButtonProps = {
  email: string;
  disabled?: boolean; // มี key แล้ว → disable
};

const API_BASE =
  (import.meta.env.VITE_TOTP_API_BASE as string) || "http://localhost:4000";

const SetupTOTPButton: React.FC<SetupTOTPButtonProps> = ({
  email,
  disabled = false,
}) => {
  const [open, setOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  // เริ่ม setup: ขอ otpauth uri/secret จาก backend → แสดง QR
  const startSetup = async () => {
    if (disabled || open) return; // กันคลิกถ้ามี key แล้ว หรือ modal เปิดอยู่
    try {
      const res = await fetch(`${API_BASE}/totp/setup`, {
        method: "POST",
        headers: { "X-User-Email": email },
        credentials: "include",
      });
      if (!res.ok) throw new Error(`Setup failed (${res.status})`);
      const data = (await res.json()) as { uri: string; secret?: string };
      setSecret(data.secret ?? null);
      setQrDataUrl(await QRCode.toDataURL(data.uri));
      setOpen(true);
    } catch (e: any) {
      message.error(e?.message || "Setup failed");
    }
  };

  // ยืนยัน 6 หลัก → promote tempSecret → เปิดใช้จริง
  const onVerify = async (values: { otp: string }) => {
    try {
      setVerifying(true);
      const res = await fetch(`${API_BASE}/totp/verify-setup`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-User-Email": email,
        },
        credentials: "include",
        body: JSON.stringify({ code: String(values.otp ?? "").trim() }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.message || `Verify failed (${res.status})`);
      }
      sessionStorage.setItem("mfaOK", "1");
      message.success("TOTP enabled");
      setOpen(false);
    } catch (e: any) {
      message.error(e?.message || "Invalid code");
    } finally {
      setVerifying(false);
    }
  };

  return (
    <>
      <Button onClick={startSetup} disabled={disabled}>
        Setup TOTP
      </Button>

      <Modal
        title="Set up TOTP"
        open={open}
        onCancel={() => setOpen(false)}
        footer={null}
        destroyOnHidden
      >
        <Space direction="vertical" style={{ width: "100%" }} size="large">
          {qrDataUrl ? (
            <Space
              direction="vertical"
              align="center"
              size="small"
              style={{ width: "100%", textAlign: "center" }}
            >
              <img
                src={qrDataUrl}
                alt="TOTP QR"
                style={{ width: 200, height: 200 }}
              />
              <Text type="secondary">
                สแกน QR ด้วย Google/Microsoft Authenticator
              </Text>
            </Space>
          ) : (
            <>
              <Text>กรณีสแกนไม่ได้ ให้ใช้ secret นี้ผูกเข้ากับแอป:</Text>
              <code style={{ fontSize: 16 }}>{secret}</code>
            </>
          )}

          <Form layout="vertical" onFinish={onVerify}>
            <Form.Item
              label={<div>Enter 6-digit code</div>}
              name="otp"
              rules={[
                { required: true, message: "Please enter the code" },
                { pattern: /^\d{6}$/, message: "Must be 6 digits" },
              ]}
            >
              <Input.OTP
                length={6}
                autoFocus
                formatter={(str) => str.replace(/\D/g, "")} // ให้รับเฉพาะตัวเลข
                size="large"
              />
            </Form.Item>
            <Button type="primary" htmlType="submit" loading={verifying} block>
              Verify & Enable
            </Button>
          </Form>
        </Space>
      </Modal>
    </>
  );
};

export default SetupTOTPButton;
