import http from "node:http";
import { createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import mysql from "mysql2/promise";

const scrypt = promisify(scryptCallback);
const PORT = Number(process.env.API_PORT || 4000);
const WEB_ORIGIN = process.env.WEB_ORIGIN || "http://localhost:5173";
const SESSION_SECRET = process.env.SESSION_SECRET;
const COOKIE_NAME = "boundary_session";
const pool = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "cricket_turf",
  waitForConnections: true,
  connectionLimit: 10,
  decimalNumbers: true,
  dateStrings: true,
});

if (!SESSION_SECRET || SESSION_SECRET.length < 32 || SESSION_SECRET.startsWith("replace-")) {
  console.error("SESSION_SECRET must be set to a non-placeholder random value of at least 32 characters.");
  process.exit(1);
}

class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const respond = (res, status, payload, extraHeaders = {}) => {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    ...extraHeaders,
  });
  res.end(JSON.stringify(payload));
};

const parseBody = (req) => new Promise((resolve, reject) => {
  let raw = "";
  req.on("data", (chunk) => {
    raw += chunk;
    if (raw.length > 32_768) {
      reject(new HttpError(413, "body_too_large", "Request body is too large."));
      req.destroy();
    }
  });
  req.on("end", () => {
    if (!raw) return resolve({});
    try {
      const body = JSON.parse(raw);
      if (!body || Array.isArray(body) || typeof body !== "object") throw new Error("Expected an object");
      resolve(body);
    } catch {
      reject(new HttpError(400, "invalid_json", "Request body must be a JSON object."));
    }
  });
  req.on("error", reject);
});

const cookieValue = (req, name) => {
  const entry = (req.headers.cookie || "").split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return entry ? decodeURIComponent(entry.slice(name.length + 1)) : null;
};

const makeToken = (user) => {
  const now = Math.floor(Date.now() / 1000);
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const payload = encode({ sub: user.id, email: user.email, role: user.role, iat: now, exp: now + 60 * 60 * 24 * 7 });
  const unsigned = `${encode({ alg: "HS256", typ: "JWT" })}.${payload}`;
  const signature = createHmac("sha256", SESSION_SECRET).update(unsigned).digest("base64url");
  return `${unsigned}.${signature}`;
};

const getSession = (req) => {
  const token = cookieValue(req, COOKIE_NAME);
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const unsigned = `${parts[0]}.${parts[1]}`;
  const expected = createHmac("sha256", SESSION_SECRET).update(unsigned).digest();
  let actual;
  try {
    actual = Buffer.from(parts[2], "base64url");
  } catch {
    return null;
  }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    if (payload.exp <= Math.floor(Date.now() / 1000)) return null;
    return { id: Number(payload.sub), email: payload.email, role: payload.role };
  } catch {
    return null;
  }
};

const sessionCookie = (token, maxAge = 60 * 60 * 24 * 7) => {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAge}${secure}`;
};

const requireAuth = (req) => {
  const user = getSession(req);
  if (!user) throw new HttpError(401, "unauthorized", "Sign in to continue.");
  return user;
};

const requireAdmin = async (req) => {
  const session = requireAuth(req);
  const user = await getUserById(session.id);
  if (!user || user.role !== "admin") throw new HttpError(403, "forbidden", "Administrator access is required.");
  return user;
};

const hashPassword = async (password, salt = randomBytes(16).toString("hex")) => {
  const key = await scrypt(password, salt, 64);
  return { salt, hash: key.toString("hex") };
};

const validEmail = (email) => typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
const validDate = (date) => {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === date;
};
const validTime = (time) => typeof time === "string" && /^(0[6-9]|1\d|2[0-2]):00$/.test(time);
const localBookingClock = () => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: process.env.APP_TIME_ZONE || "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date()).reduce((values, part) => {
    values[part.type] = part.value;
    return values;
  }, {});
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
};
const getUserById = async (id) => {
  const [rows] = await pool.execute("SELECT id, name, email, phone, role, created_at FROM users WHERE id = ?", [id]);
  return rows[0] || null;
};
const getPrimaryTurf = async (id) => {
  const [rows] = await pool.execute(
    `SELECT id, name, city, area, address, description, price_per_hour, rating, review_count,
      image_url, amenities, surface, capacity, is_active
     FROM turfs WHERE id = (SELECT MIN(id) FROM turfs) ${id === undefined ? "" : "AND id = ?"}`,
    id === undefined ? [] : [id],
  );
  return rows[0] || null;
};

const routes = async (req, res, url) => {
  const { pathname, searchParams } = url;
  if (req.method === "GET" && pathname === "/api/health") {
    await pool.query("SELECT 1");
    return respond(res, 200, { status: "ok", database: "connected" });
  }

  if (req.method === "GET" && pathname === "/api/turfs") {
    const turf = await getPrimaryTurf();
    const city = searchParams.get("city");
    const visible = turf?.is_active && (!city || city === turf.city);
    return respond(res, 200, { data: visible ? [turf] : [] });
  }

  const turfMatch = pathname.match(/^\/api\/turfs\/(\d+)$/);
  if (req.method === "GET" && turfMatch) {
    const turf = await getPrimaryTurf(Number(turfMatch[1]));
    if (!turf?.is_active) throw new HttpError(404, "turf_not_found", "This turf is no longer available.");
    return respond(res, 200, { data: turf });
  }

  if (req.method === "GET" && pathname === "/api/slots") {
    const turfId = Number(searchParams.get("turfId"));
    const date = searchParams.get("date");
    if (!Number.isInteger(turfId) || !validDate(date)) throw new HttpError(400, "invalid_slot_query", "A valid turfId and YYYY-MM-DD date are required.");
    const turf = await getPrimaryTurf(turfId);
    if (!turf?.is_active) throw new HttpError(404, "turf_not_found", "This turf is no longer available.");
    const [bookings] = await pool.execute(
      `SELECT start_time, end_time FROM bookings
       WHERE turf_id = ? AND booking_date = ? AND (
         status = 'confirmed' OR
         (status = 'pending_payment' AND expires_at > UTC_TIMESTAMP())
       )`,
      [turfId, date],
    );
    const occupied = new Set();
    for (const booking of bookings) {
      const startHour = Number(String(booking.start_time).slice(0, 2));
      const endHour = Number(String(booking.end_time).slice(0, 2));
      for (let hour = startHour; hour < endHour; hour += 1) occupied.add(`${String(hour).padStart(2, "0")}:00`);
    }
    const now = localBookingClock();
    const slots = Array.from({ length: 17 }, (_, index) => {
      const hour = index + 6;
      const start = `${String(hour).padStart(2, "0")}:00`;
      const end = `${String(hour + 1).padStart(2, "0")}:00`;
      const inPast = date < now.date || (date === now.date && start <= now.time);
      return { start, end, available: !inPast && !occupied.has(start), price: turf.price_per_hour };
    });
    return respond(res, 200, { data: slots });
  }

  if (req.method === "POST" && pathname === "/api/auth/register") {
    const body = await parseBody(req);
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";
    if (name.length < 2 || name.length > 80 || !validEmail(email) || typeof body.password !== "string" || body.password.length < 10 || body.password.length > 128) {
      throw new HttpError(400, "invalid_registration", "Enter a name, valid email, and password with at least 10 characters.");
    }
    if (phone && phone.length > 24) throw new HttpError(400, "invalid_phone", "Phone number must be 24 characters or fewer.");
    const credentials = await hashPassword(body.password);
    try {
      const [result] = await pool.execute(
        "INSERT INTO users (name, email, phone, password_hash, password_salt) VALUES (?, ?, ?, ?, ?)",
        [name, email, phone || null, credentials.hash, credentials.salt],
      );
      const user = await getUserById(result.insertId);
      return respond(res, 201, { data: user }, { "Set-Cookie": sessionCookie(makeToken(user)) });
    } catch (error) {
      if (error.code === "ER_DUP_ENTRY") throw new HttpError(409, "email_in_use", "An account with this email already exists.");
      throw error;
    }
  }

  if (req.method === "POST" && pathname === "/api/auth/login") {
    const body = await parseBody(req);
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!validEmail(email) || typeof body.password !== "string") throw new HttpError(400, "invalid_credentials", "Enter a valid email and password.");
    const [rows] = await pool.execute("SELECT id, email, role, password_hash, password_salt FROM users WHERE email = ?", [email]);
    if (!rows[0]) throw new HttpError(401, "invalid_credentials", "Email or password is incorrect.");
    const candidate = await scrypt(body.password, rows[0].password_salt, 64);
    const saved = Buffer.from(rows[0].password_hash, "hex");
    if (candidate.length !== saved.length || !timingSafeEqual(candidate, saved)) throw new HttpError(401, "invalid_credentials", "Email or password is incorrect.");
    const user = await getUserById(rows[0].id);
    return respond(res, 200, { data: user }, { "Set-Cookie": sessionCookie(makeToken(user)) });
  }

  if (req.method === "POST" && pathname === "/api/auth/logout") {
    return respond(res, 200, { data: { signedOut: true } }, { "Set-Cookie": sessionCookie("", 0) });
  }

  if (req.method === "GET" && pathname === "/api/auth/me") {
    const session = getSession(req);
    if (!session) return respond(res, 200, { data: null });
    const user = await getUserById(session.id);
    if (!user) return respond(res, 200, { data: null });
    return respond(res, 200, { data: user });
  }

  if (req.method === "POST" && pathname === "/api/bookings") {
    const user = requireAuth(req);
    const body = await parseBody(req);
    const turfId = Number(body.turfId);
    const durationHours = body.durationHours === undefined ? 1 : Number(body.durationHours);
    if (!Number.isInteger(turfId) || !validDate(body.date) || !validTime(body.startTime) || !Number.isInteger(durationHours) || durationHours < 1) {
      throw new HttpError(400, "invalid_booking", "Choose a date, an available start time, and a positive whole number of hours.");
    }
    const startHour = Number(body.startTime.slice(0, 2));
    if (startHour + durationHours > 23) throw new HttpError(400, "invalid_duration", "Bookings must end by 23:00.");
    const now = localBookingClock();
    if (body.date < now.date || (body.date === now.date && body.startTime <= now.time)) {
      throw new HttpError(400, "booking_in_past", "Choose a future time slot.");
    }
    const turf = await getPrimaryTurf(turfId);
    if (!turf?.is_active) throw new HttpError(404, "turf_not_found", "This turf is no longer available.");
    const endTime = `${String(startHour + durationHours).padStart(2, "0")}:00`;
    const lockName = `boundary-booking-${turfId}-${body.date}`;
    const connection = await pool.getConnection();
    try {
      const [lockRows] = await connection.execute("SELECT GET_LOCK(?, 5) AS acquired", [lockName]);
      if (lockRows[0].acquired !== 1) throw new HttpError(409, "booking_busy", "This slot is being booked right now. Please try again.");
      await connection.beginTransaction();
      const [conflicts] = await connection.execute(
        `SELECT id FROM bookings WHERE turf_id = ? AND booking_date = ? AND start_time < ? AND end_time > ?
         AND (status = 'confirmed' OR (status = 'pending_payment' AND expires_at > UTC_TIMESTAMP()))
         FOR UPDATE`,
        [turfId, body.date, endTime, body.startTime],
      );
      if (conflicts.length) throw new HttpError(409, "slot_unavailable", "That slot was just taken. Choose another time.");
      const [result] = await connection.execute(
        `INSERT INTO bookings (user_id, turf_id, booking_date, start_time, end_time, total_amount, status, payment_status, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, 'confirmed', 'pending', NULL)`,
        [user.id, turfId, body.date, body.startTime, endTime, turf.price_per_hour * durationHours],
      );
      await connection.commit();
      return respond(res, 201, { data: { id: result.insertId, status: "confirmed", paymentStatus: "pending", date: body.date, startTime: body.startTime, endTime, durationHours } });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      await connection.execute("SELECT RELEASE_LOCK(?)", [lockName]);
      connection.release();
    }
  }

  if (req.method === "POST" && pathname === "/api/payments/checkout") {
    requireAuth(req);
    throw new HttpError(503, "payment_provider_not_configured", "Online payments are not enabled yet. Configure a payment gateway to continue.");
  }

  if (req.method === "GET" && pathname === "/api/bookings") {
    const user = requireAuth(req);
    const [rows] = await pool.execute(
      `SELECT b.id, b.booking_date, b.start_time, b.end_time, b.total_amount,
        CASE WHEN b.status = 'pending_payment' AND b.expires_at <= UTC_TIMESTAMP() THEN 'expired' ELSE b.status END AS status,
        b.payment_status,
        t.name AS turf_name, t.area, t.city, t.image_url
       FROM bookings b JOIN turfs t ON t.id = b.turf_id WHERE b.user_id = ? ORDER BY b.booking_date DESC, b.start_time DESC`,
      [user.id],
    );
    return respond(res, 200, { data: rows });
  }

  if (pathname.startsWith("/api/admin/")) await requireAdmin(req);

  if (req.method === "GET" && pathname === "/api/admin/summary") {
    const [[counts]] = await pool.query(
      `SELECT (SELECT COUNT(*) FROM turfs WHERE id = (SELECT MIN(id) FROM turfs) AND is_active = 1) AS activeTurfs,
        (SELECT COUNT(*) FROM users WHERE role = 'user') AS users,
        (SELECT COUNT(*) FROM bookings WHERE turf_id = (SELECT MIN(id) FROM turfs) AND booking_date >= UTC_DATE() AND (
          status = 'confirmed' OR
          (status = 'pending_payment' AND expires_at > UTC_TIMESTAMP())
        )) AS upcomingBookings,
        (SELECT COALESCE(SUM(total_amount), 0) FROM bookings WHERE turf_id = (SELECT MIN(id) FROM turfs) AND status = 'confirmed') AS bookingValue`,
    );
    return respond(res, 200, { data: counts });
  }

  if (req.method === "GET" && pathname === "/api/admin/users") {
    const [rows] = await pool.execute("SELECT id, name, email, phone, role, created_at FROM users ORDER BY created_at DESC LIMIT 200");
    return respond(res, 200, { data: rows });
  }

  const userRoleMatch = pathname.match(/^\/api\/admin\/users\/(\d+)\/role$/);
  if (req.method === "PATCH" && userRoleMatch) {
    const current = getSession(req);
    const body = await parseBody(req);
    const userId = Number(userRoleMatch[1]);
    if (!["user", "admin"].includes(body.role) || userId === current.id) throw new HttpError(400, "invalid_role", "Choose a valid role. You cannot change your own role.");
    const [result] = await pool.execute("UPDATE users SET role = ? WHERE id = ?", [body.role, userId]);
    if (!result.affectedRows) throw new HttpError(404, "user_not_found", "User not found.");
    return respond(res, 200, { data: { id: userId, role: body.role } });
  }

  if (req.method === "GET" && pathname === "/api/admin/turfs") {
    const turf = await getPrimaryTurf();
    return respond(res, 200, { data: turf ? [turf] : [] });
  }

  const turfAdminMatch = pathname.match(/^\/api\/admin\/turfs\/(\d+)$/);
  if (req.method === "PATCH" && turfAdminMatch) {
    const body = await parseBody(req);
    const turf = await getPrimaryTurf(Number(turfAdminMatch[1]));
    if (!turf) throw new HttpError(404, "turf_not_found", "Turf not found.");
    const allowed = { name: "name", city: "city", area: "area", address: "address", description: "description", pricePerHour: "price_per_hour", imageUrl: "image_url", surface: "surface", capacity: "capacity", isActive: "is_active", amenities: "amenities" };
    const updates = Object.entries(body).filter(([key]) => allowed[key]);
    if (!updates.length) throw new HttpError(400, "no_changes", "Provide at least one editable turf field.");
    if (body.pricePerHour !== undefined && (!Number.isFinite(Number(body.pricePerHour)) || Number(body.pricePerHour) <= 0)) {
      throw new HttpError(400, "invalid_price", "Hourly price must be a positive number.");
    }
    if (body.isActive !== undefined && typeof body.isActive !== "boolean") {
      throw new HttpError(400, "invalid_status", "Turf active status must be true or false.");
    }
    const assignments = updates.map(([key]) => `\`${allowed[key]}\` = ?`).join(", ");
    const values = updates.map(([key, value]) => key === "amenities" ? JSON.stringify(value) : value);
    const [result] = await pool.execute(`UPDATE turfs SET ${assignments} WHERE id = ?`, [...values, Number(turfAdminMatch[1])]);
    if (!result.affectedRows) throw new HttpError(404, "turf_not_found", "Turf not found.");
    return respond(res, 200, { data: { id: Number(turfAdminMatch[1]) } });
  }

  if (req.method === "GET" && pathname === "/api/admin/bookings") {
    const [rows] = await pool.execute(
      `SELECT b.id, b.booking_date, b.start_time, b.end_time, b.total_amount,
        CASE WHEN b.status = 'pending_payment' AND b.expires_at <= UTC_TIMESTAMP() THEN 'expired' ELSE b.status END AS status,
        b.payment_status, b.expires_at,
        u.name AS customer_name, u.email AS customer_email, t.name AS turf_name
       FROM bookings b JOIN users u ON u.id = b.user_id JOIN turfs t ON t.id = b.turf_id
       WHERE b.turf_id = (SELECT MIN(id) FROM turfs)
       ORDER BY b.booking_date DESC, b.start_time DESC LIMIT 300`,
    );
    return respond(res, 200, { data: rows });
  }

  const bookingAdminMatch = pathname.match(/^\/api\/admin\/bookings\/(\d+)$/);
  if (req.method === "PATCH" && bookingAdminMatch) {
    const body = await parseBody(req);
    if (body.status !== "cancelled") throw new HttpError(400, "invalid_booking_status", "Admins can cancel bookings.");
    const [result] = await pool.execute("UPDATE bookings SET status = 'cancelled' WHERE id = ? AND status != 'cancelled'", [Number(bookingAdminMatch[1])]);
    if (!result.affectedRows) throw new HttpError(404, "booking_not_found", "Active booking not found.");
    return respond(res, 200, { data: { id: Number(bookingAdminMatch[1]), status: "cancelled" } });
  }

  throw new HttpError(404, "not_found", "The requested endpoint does not exist.");
};

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin;
  if (origin && origin !== WEB_ORIGIN) return respond(res, 403, { error: { code: "origin_not_allowed", message: "This origin is not allowed." } });
  const corsHeaders = {
    "Access-Control-Allow-Origin": WEB_ORIGIN,
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
    Vary: "Origin",
  };
  if (req.method === "OPTIONS") {
    res.writeHead(204, corsHeaders);
    return res.end();
  }
  try {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    await routes(req, { writeHead: (status, headers) => res.writeHead(status, { ...headers, ...corsHeaders }), end: (body) => res.end(body) }, url);
  } catch (error) {
    if (error instanceof HttpError) return respond(res, error.status, { error: { code: error.code, message: error.message } }, corsHeaders);
    console.error("API request failed:", error);
    const databaseError = error.code?.startsWith("ER_") || error.code === "ECONNREFUSED";
    return respond(res, databaseError ? 503 : 500, {
      error: { code: databaseError ? "database_unavailable" : "internal_error", message: databaseError ? "The MySQL database is unavailable. Check your database configuration and schema." : "An unexpected server error occurred." },
    }, corsHeaders);
  }
});

const bootstrapAdmin = async () => {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) {
    console.info("Admin bootstrap skipped: set ADMIN_EMAIL and ADMIN_PASSWORD to create the first admin account.");
    return;
  }
  if (!validEmail(email) || password.length < 12) throw new Error("ADMIN_EMAIL must be valid and ADMIN_PASSWORD must have at least 12 characters.");
  const [existing] = await pool.execute("SELECT id FROM users WHERE email = ?", [email]);
  if (existing.length) return;
  const credentials = await hashPassword(password);
  await pool.execute(
    "INSERT INTO users (name, email, password_hash, password_salt, role) VALUES ('Boundary Admin', ?, ?, ?, 'admin')",
    [email, credentials.hash, credentials.salt],
  );
  console.info(`Created initial administrator account for ${email}.`);
};

server.listen(PORT, "0.0.0.0", () => {
  console.info(`Boundary API listening on http://localhost:${PORT}`);
  bootstrapAdmin().catch((error) => console.error("Admin bootstrap failed:", error.message));
});
