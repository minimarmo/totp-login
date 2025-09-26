export default function requireUser(req, res, next) {
  const email =
    req.header("X-User-Email") || req.query.email || req.cookies?.sessionUser;
  if (!email) return res.status(401).json({ message: "No user context" });
  req.userEmail = String(email).toLowerCase();
  next();
}
