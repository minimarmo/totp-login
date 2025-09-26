# TOTP Backend – API Spec

แบ็กเอนด์สำหรับจัดการ TOTP (Time-based One-Time Password) โดยใช้ [`otpauth`](https://www.npmjs.com/package/otpauth) และเก็บสถานะ/กุญแจใน **Appwrite Database**

> ค่า `ISSUER` ถูกตั้งในโค้ดเป็น `THLS` (แก้ได้ที่ `routes/totp.js`)

---

## Quickstart

```bash
# 1) ติดตั้ง dependencies
npm install

# 2) สร้างไฟล์ .env (ดูตัวอย่างด้านล่าง)
# 3) รันเซิร์ฟเวอร์
npm start
# → TOTP backend running on http://localhost:4000
```

---

## Environment Variables

สร้างไฟล์ `.env` (ตัวอย่าง):

```env
# ===== Server =====
PORT=4000
# ระบุหลายโดเมนได้ คั่นด้วย comma (exact match: scheme + domain + port)
WEB_ORIGIN=http://localhost:5173,https://thai-hino.powermap.live,https://thls.hino-thay.co.th

# ===== Appwrite (Server SDK) =====
APPWRITE_ENDPOINT=https://cloud.appwrite.io/v1
APPWRITE_PROJECT=project_id
APPWRITE_API_KEY=appwrite_server_api_key
APPWRITE_DATABASE_ID=database_id
APPWRITE_COLLECTION_ID=user_collection_id
```

**หมายเหตุ CORS**

- ระบบจะ whitelist ตามค่าที่กำหนดใน `WEB_ORIGIN` แบบ **exact match**
- คำขอที่ **ไม่มี** `Origin` header (เช่น Postman/cURL) จะถูกอนุญาตตามโค้ดปัจจุบัน
- หากขึ้น production ให้ใส่เฉพาะโดเมนจริงของเว็บฟรอนต์เอนด์ (เป็น `https://...`)

---

## Data Model (Appwrite)

**Collection**: (เช่น `users`) — ฟิลด์ที่จำเป็น

- `email` _(string, unique)_ — อีเมลผู้ใช้
- `totpEnabled` _(boolean)_ — เปิด TOTP แล้วหรือยัง
- `totpSecretEnc` _(string, optional)_ — กุญแจ TOTP (แนะนำให้ **เข้ารหัส/ห่อ** ก่อนเก็บ)
- `totpTempSecretEnc` _(string, optional)_ — กุญแจชั่วคราวระหว่างขั้นตอน setup

> ใน dev จะเก็บ Base32 ตรงๆ ได้ แต่ **โปรดักชันควรเข้ารหัสก่อนเก็บ**  
> ชื่อฟิลด์ที่ลงท้าย `Enc` สื่อว่าเป็นค่าที่ถูก “เข้าห่อ/เข้ารหัส” แล้ว

---

## Authentication Model

แบ็กเอนด์นี้ใช้ header:

```
X-User-Email: user@example.com
```

เพื่อบอกว่า request นั้นอ้างถึงผู้ใช้คนใด (มี `middleware/requireUser.js` ตรวจและตั้ง `req.userEmail`)

> การยืนยันตัวตนพื้นฐาน (อีเมล/รหัสผ่าน, session) ให้ทำในระบบของคุณเองฝั่ง FE/BE  
> ส่วนนี้โฟกัสเฉพาะ **MFA (TOTP)** เท่านั้น

---

## API

### `GET /health`

เช็คสถานะเซิร์ฟเวอร์

**Response 200**

```json
{ "ok": true }
```

---

### `POST /totp/setup`

เริ่มตั้งค่า TOTP: สร้าง **secret ชั่วคราว** และคืน `otpauth://` URI (นำไปแสดงเป็น QR)

**Headers**

```
X-User-Email: user@example.com
```

**Request Body**

```
(ว่าง)
```

**Response 200**

```json
{
  "uri": "otpauth://totp/THLS:user%40example.com?issuer=THLS&secret=XXXX...",
  "secret": "BASE32SECRET..."
}
```

**Errors**

- `404` User not found
- `500` Internal Server Error

**cURL**

```bash
curl -X POST http://localhost:4000/totp/setup   -H "X-User-Email: user@example.com"
```

---

### `POST /totp/verify-setup`

ยืนยันการตั้งค่า: รับโค้ด 6 หลักจากแอป Authenticator  
หากถูกต้องจะ **promote** secret ชั่วคราว → ตัวจริง และตั้ง `totpEnabled=true`

**Headers**

```
X-User-Email: user@example.com
Content-Type: application/json
```

**Request Body**

```json
{ "code": "123456" }
```

**Response 200**

```json
{ "ok": true }
```

**Errors**

- `400` Invalid code
- `400` No setup in progress
- `401` Invalid code
- `404` User not found
- `500` Internal Server Error

**cURL**

```bash
curl -X POST http://localhost:4000/totp/verify-setup   -H "X-User-Email: user@example.com"   -H "Content-Type: application/json"   -d '{"code":"123456"}'
```

---

### `POST /totp/verify-login`

ขั้นตอน MFA ตอนล็อกอิน: ตรวจโค้ด 6 หลัก (ต้องเปิด TOTP แล้ว)

**Headers**

```
X-User-Email: user@example.com
Content-Type: application/json
```

**Request Body**

```json
{ "code": "123456" }
```

**Response 200**

```json
{ "ok": true }
```

**Errors**

- `400` Invalid code
- `400` TOTP not enabled
- `401` Invalid code
- `404` User not found
- `500` Internal Server Error

**cURL**

```bash
curl -X POST http://localhost:4000/totp/verify-login   -H "X-User-Email: user@example.com"   -H "Content-Type: application/json"   -d '{"code":"123456"}'
```

---

## Flows

### Setup TOTP (ครั้งแรก)

1. FE (ผู้ใช้ล็อกอินในระบบคุณแล้ว) → `POST /totp/setup`
2. สร้าง QR จาก `uri` → ให้ผู้ใช้สแกนในแอป Authenticator
3. ผู้ใช้กรอกโค้ด 6 หลัก → FE เรียก `POST /totp/verify-setup`
4. เมื่อสำเร็จ:
   - `totpTempSecretEnc` → **promote** เป็น `totpSecretEnc`
   - ตั้ง `totpEnabled = true`

### Login with TOTP

1. ผู้ใช้ล็อกอินด้วยอีเมล/รหัสผ่านในระบบของคุณ → ถ้า user นั้น `totpEnabled = true`
2. เปิด Modal ให้กรอกโค้ด 6 หลัก
3. FE ส่ง `POST /totp/verify-login` พร้อม `X-User-Email` + `{ code }`
4. ถ้าสำเร็จ → มาร์คฝั่ง FE เช่น `sessionStorage.setItem("mfaOK", "1")` เพื่อกันรีเฟรชแล้วข้าม MFA ในเซสชันเดียวกัน
5. ถ้ายกเลิก → เคลียร์เซสชัน/ลบ `mfaOK` และพากลับหน้า login

---

## ตัวอย่างโค้ดฝั่ง Frontend (ย่อ)

**เริ่ม setup + แสดง QR**

```ts
const r1 = await fetch(`${API_BASE}/totp/setup`, {
  method: "POST",
  headers: { "X-User-Email": user.email },
});
const { uri, secret } = await r1.json(); // ใช้ qrcode สร้าง QR จาก uri
```

**ยืนยัน setup**

```ts
await fetch(`${API_BASE}/totp/verify-setup`, {
  method: "POST",
  headers: {
    "X-User-Email": user.email,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ code: otp6 }),
});
// (แนะนำ) เตะ session หรือรีเฟรชฟลว์ login
```

**ยืนยัน MFA ตอนล็อกอิน**

```ts
const res = await fetch(`${API_BASE}/totp/verify-login`, {
  method: "POST",
  headers: {
    "X-User-Email": user.email,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ code: otp6 }),
});
if (res.ok) sessionStorage.setItem("mfaOK", "1");
```

---

## Error Shape

ทุก endpoint ตอบเป็น JSON:

```json
{ "message": "..." }
```

พร้อม HTTP status code ที่เหมาะสม
