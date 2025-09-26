import SetupTOTPButton from "@/components/SetupTOTPButton";
import { database } from "@/services/appwriteClient";
import {
  getMe,
  isLoggedIn,
  loginWithEmailPassword,
  logoutCurrent,
} from "@/services/authService";
import {
  Button,
  Card,
  Flex,
  Form,
  Input,
  message,
  Modal,
  Result,
  Space,
  Typography,
} from "antd";
import { Query } from "appwrite";
import React, { useEffect, useState } from "react";

const { Title, Text } = Typography;

const API_BASE =
  (import.meta.env.VITE_TOTP_API_BASE as string) || "http://localhost:4000";
const MFA_FLAG = "mfaOK"; // ให้ผ่าน success หลัง verify แล้วเท่านั้น

const LoginPage: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [loggedIn, setLoggedIn] = useState<boolean>(false);
  const [me, setMe] = useState<any | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [totpHasKey, setTotpHasKey] = useState<boolean>(false);

  // MFA modal state
  const [mfaVisible, setMfaVisible] = useState(false);
  const [verifyingOTP, setVerifyingOTP] = useState(false);
  const [form] = Form.useForm<{ otp: string }>();

  // โหลดสถานะเริ่มต้น: ถ้ามี session → เช็ค TOTP และ MFA_FLAG
  useEffect(() => {
    (async () => {
      const ok = await isLoggedIn();
      if (!ok) {
        setLoggedIn(false);
        return;
      }
      try {
        const m = await getMe();
        setMe(m);

        const status = await fetchTotpStatus(m?.email);
        setTotpHasKey(status.hasKey);

        if (status.enabled) {
          // ต้องกรอก OTP ก่อนเข้า success (ยกเว้น session นี้เคยผ่านแล้ว)
          if (sessionStorage.getItem(MFA_FLAG) === "1") {
            setLoggedIn(true);
          } else {
            setLoggedIn(false);
            form.resetFields();
            setMfaVisible(true);
          }
        } else {
          sessionStorage.removeItem(MFA_FLAG);
          setLoggedIn(true);
        }
      } catch {
        setLoggedIn(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // เช็คสถานะ TOTP จาก Appwrite (มี enable? มี key? )
  const fetchTotpStatus = async (userEmail?: string | null) => {
    try {
      if (!userEmail) return { enabled: false, hasKey: false };
      const res = await database.listDocuments(
        "66348a6aaac95430423c", // DB_ID
        "6634979f7cdafb405989", // COLLECTION_ID
        [
          Query.equal("email", [String(userEmail).toLowerCase()]),
          Query.limit(1),
        ]
      );
      const doc = res.documents[0];
      const enabled = !!doc?.totpEnabled;
      const hasKey =
        Boolean(doc?.totpSecretEnc?.length) ||
        Boolean(doc?.totpTempSecretEnc?.length);
      return { enabled, hasKey };
    } catch {
      return { enabled: false, hasKey: false };
    }
  };

  // ขั้นที่ 1: login ด้วยอีเมล/รหัสผ่าน → ถ้าเปิด TOTP ให้ขึ้น modal OTP
  const handleLogin = async () => {
    try {
      setLoading(true);
      await loginWithEmailPassword({ email, password });

      const m = await getMe();
      setMe(m);

      const status = await fetchTotpStatus(m?.email || email);
      setTotpHasKey(status.hasKey);

      if (status.enabled) {
        sessionStorage.removeItem(MFA_FLAG); // เริ่ม challenge ใหม่ทุกครั้ง
        form.resetFields();
        setMfaVisible(true);
        return; // ยังไม่เข้า success
      }

      setLoggedIn(true);
      message.success("Logged in");
    } catch (err: any) {
      message.error(err?.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  // ยืนยัน OTP กับ backend → ผ่านแล้วค่อยให้เข้า success
  const handleVerifyOTP = async (values: { otp: string }) => {
    try {
      setVerifyingOTP(true);
      const userEmail = me?.email || email;
      const res = await fetch(`${API_BASE}/totp/verify-login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-User-Email": userEmail,
        },
        credentials: "include",
        body: JSON.stringify({ code: String(values?.otp ?? "").trim() }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.message || `Verify failed (${res.status})`);
      }
      sessionStorage.setItem(MFA_FLAG, "1"); // ผ่าน MFA แล้ว
      setMfaVisible(false);
      setLoggedIn(true);
      message.success("Logged in (MFA)");
    } catch (err: any) {
      message.error(err?.message || "Invalid code");
    } finally {
      setVerifyingOTP(false);
    }
  };

  // ยกเลิกโมดัล → ออกจากระบบ
  const handleCancelMfa = async () => {
    try {
      setVerifyingOTP(false);
      setMfaVisible(false);
      sessionStorage.removeItem(MFA_FLAG);
      await logoutCurrent();
      setLoggedIn(false);
      setMe(null);
      setEmail("");
      setPassword("");
      setTotpHasKey(false);
      message.info("ยกเลิกยืนยัน MFA และออกจากระบบแล้ว");
    } catch (e: any) {
      message.error(e?.message || "Logout failed");
    }
  };

  // logout ปกติ
  const handleLogout = async () => {
    try {
      setLoading(true);
      sessionStorage.removeItem(MFA_FLAG);
      await logoutCurrent();
      setLoggedIn(false);
      setMe(null);
      setEmail("");
      setPassword("");
      setMfaVisible(false);
      setTotpHasKey(false);
      message.success("Logged out");
    } catch (err: any) {
      message.error(err?.message || "Logout failed");
    } finally {
      setLoading(false);
    }
  };

  if (loggedIn) {
    return (
      <Flex justify="center" align="center" style={{ minHeight: "100vh" }}>
        <Card style={{ width: 420 }}>
          <Result
            status="success"
            title="Successfully!"
            subTitle={<AsyncUserEmail />}
            extra={
              <Space>
                {me?.email ? (
                  <SetupTOTPButton email={me.email} disabled={totpHasKey} />
                ) : (
                  <Button disabled>Setup TOTP</Button>
                )}
                <Button
                  type="primary"
                  danger
                  loading={loading}
                  onClick={handleLogout}
                >
                  Logout
                </Button>
              </Space>
            }
          />
        </Card>
      </Flex>
    );
  }

  return (
    <>
      <Flex justify="center" align="center" style={{ minHeight: "100vh" }}>
        <Card style={{ width: 420 }}>
          <Title level={3} style={{ marginBottom: 16 }}>
            Login
          </Title>
          <Form layout="vertical" onFinish={handleLogin}>
            <Form.Item
              label="Email"
              name="email"
              rules={[{ required: true, message: "Please input your email!" }]}
            >
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
              />
            </Form.Item>
            <Form.Item
              label="Password"
              name="password"
              rules={[
                { required: true, message: "Please input your password!" },
              ]}
            >
              <Input.Password
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
              />
            </Form.Item>
            <Button
              type="primary"
              htmlType="submit"
              block
              loading={loading}
              disabled={!email || !password}
            >
              Login
            </Button>
            <Text type="secondary" style={{ display: "block", marginTop: 12 }}>
              ใช้อีเมล/รหัสผ่านที่สมัครไว้กับ Appwrite Project นี้
            </Text>
          </Form>
        </Card>
      </Flex>

      {/* MFA Modal */}
      <Modal
        title="Verify OTP"
        open={mfaVisible}
        footer={null}
        onCancel={handleCancelMfa}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" onFinish={handleVerifyOTP}>
          <Form.Item
            label={
              <div>
                <div>Enter 6-digit code</div>
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--ant-color-text-tertiary, #999)",
                  }}
                >
                  (Please check your Authenticator app)
                </div>
              </div>
            }
            name="otp"
            rules={[
              { required: true, message: "Please enter the code" },
              { pattern: /^\d{6}$/, message: "Must be 6 digits" },
            ]}
          >
            <Input.OTP
              length={6}
              autoFocus
              size="large"
              formatter={(str) => str.replace(/\D/g, "")} // ให้รับเฉพาะตัวเลข
            />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={verifyingOTP} block>
            Verify
          </Button>
        </Form>
      </Modal>
    </>
  );
};

/** แสดงอีเมลผู้ใช้หลังล็อกอิน */
const AsyncUserEmail: React.FC = () => {
  const [email, setEmail] = useState<string | null>(null);
  useEffect(() => {
    (async () => {
      const me = await getMe();
      setEmail(me?.email ?? null);
    })();
  }, []);
  return email ? (
    <Text>
      Signed in as <b>{email}</b>
    </Text>
  ) : (
    <Text>Signed in.</Text>
  );
};

export default LoginPage;
