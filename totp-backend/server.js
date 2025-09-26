import cookieParser from "cookie-parser";
import cors from "cors";
import "dotenv/config";
import express from "express";
import totpRoutes from "./routes/totp.js";

const PORT = process.env.PORT || 4000;
const ALLOWED_ORIGINS = (process.env.WEB_ORIGIN || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const corsOptions = {
  origin(origin, callback) {
    // อนุญาตเครื่องมืออย่าง Postman/มือถือ (ไม่มี Origin header)
    if (!origin) return callback(null, true);
    if (ALLOWED_ORIGINS.includes(origin)) return callback(null, true);
    const err = new Error("Not allowed by CORS");
    err.status = 403;
    return callback(err);
  },
  credentials: true,
  methods: ["GET", "POST", "OPTIONS"],
  allowedHeaders: ["Content-Type", "X-User-Email"],
};

const app = express();
app.use(cors(corsOptions));

app.use(express.json());
app.use(cookieParser());

app.get("/health", (_req, res) => res.json({ ok: true }));
app.use("/totp", totpRoutes);

// error handler
app.use((err, req, res, next) => {
  console.error("[ERR]", err);
  const status = err?.status || 500;
  res.status(status).json({ message: err?.message || "Internal Server Error" });
});

app.listen(PORT, () => {
  console.log(`TOTP backend running on http://localhost:${PORT}`);
  console.log("Allowed origins:", ALLOWED_ORIGINS.join(", ") || "(none)");
});
