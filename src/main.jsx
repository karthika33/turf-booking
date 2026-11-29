import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

const demoTurfs = [
  { id: 1, name: "The Boundary Club", city: "Bengaluru", area: "Koramangala", address: "80 Feet Road, Koramangala", description: "Book a well-equipped cricket ground for your team. Choose a date, reserve the hours you need, and pay at the venue.", price_per_hour: 1800, rating: 4.9, review_count: 128, image_url: "https://images.unsplash.com/photo-1531415074968-036ba1b575da?auto=format&fit=crop&w=1400&q=85", amenities: ["Floodlights", "Pro nets", "Changing room", "Parking"], surface: "Premium natural grass", capacity: 16 },
];

const request = async (path, options = {}) => {
  const response = await fetch(path, {
    ...options,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...options.headers },
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const message = body?.error?.message || (response.status >= 500
      ? "The service is temporarily unavailable. Check that the API server and database are running, then try again."
      : "Something went wrong. Please try again.");
    const error = new Error(message);
    error.code = body?.error?.code;
    error.status = response.status;
    throw error;
  }
  return body.data;
};
const money = (amount) => new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", maximumFractionDigits: 0,
}).format(Number(amount) || 0);
const turfDescription = (turf) => `Book ${turf.name} in ${turf.area}, ${turf.city} for your next cricket match. Choose available hours and pay at the venue.`;

const todayISO = () => {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
};

function Icon({ name, size = 18, className = "" }) {
  const paths = {
    pin: <><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
    arrow: <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>,
    star: <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9L12 3Z" />,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    ball: <><circle cx="12" cy="12" r="9" /><path d="M8 4.5c2.8 2.8 5.2 12.2 8 15M4.5 8c2.8 2.8 12.2 5.2 15 8" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    close: <><path d="m18 6-12 12M6 6l12 12" /></>,
    menu: <><path d="M4 7h16M4 12h16M4 17h16" /></>,
    shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m9 12 2 2 4-4" /></>,
    sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" /></>,
    trophy: <><path d="M8 21h8m-4-4v4M7 4h10v5a5 5 0 0 1-10 0V4ZM7 7H4v2a4 4 0 0 0 4 4m9-6h3v2a4 4 0 0 1-4 4" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
    user: <><circle cx="12" cy="8" r="4" /><path d="M5 21a7 7 0 0 1 14 0" /></>,
    chevron: <path d="m6 9 6 6 6-6" />,
  };
  return <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

function Brand({ compact = false }) {
  return <a className={`brand ${compact ? "brand-compact" : ""}`} href="/" aria-label="Boundary home"><span className="brand-mark"><Icon name="ball" size={20} /></span><span>boundary<span className="brand-period">.</span></span></a>;
}

function Header({ user, onLogin, onBookings, onLogout }) {
  const [menuOpen, setMenuOpen] = useState(false);
  return <header className="site-header">
    <div className="nav-shell">
      <Brand />
      <nav className={`nav-links ${menuOpen ? "nav-links-open" : ""}`} aria-label="Main navigation">
        <a href="#grounds" onClick={() => setMenuOpen(false)}>Explore grounds</a>
        <a href="#how-it-works" onClick={() => setMenuOpen(false)}>How it works</a>
        <a href="#about" onClick={() => setMenuOpen(false)}>About Boundary</a>
        {user?.role === "admin" && <a className="mobile-admin-link" href="/admin" onClick={() => setMenuOpen(false)}>Admin dashboard</a>}
      </nav>
      <div className="nav-actions">
        {user ? <>
          {user.role === "admin" && <a className="admin-link" href="/admin">Admin</a>}
          <button className="nav-bookings" onClick={onBookings}>My bookings</button>
          <button className="avatar-button" onClick={onLogout} title={`Sign out ${user.name}`} aria-label="Sign out"><span>{user.name?.slice(0, 1).toUpperCase()}</span></button>
        </> : <button className="button button-outline nav-login" onClick={onLogin}>Sign in <Icon name="arrow" size={15} /></button>}
        <button className="mobile-menu" onClick={() => setMenuOpen(!menuOpen)} aria-label={menuOpen ? "Close menu" : "Open menu"}><Icon name={menuOpen ? "close" : "menu"} /></button>
      </div>
    </div>
  </header>;
}

function GroundCard({ turf, index, onBook }) {
  const amenities = Array.isArray(turf.amenities) ? turf.amenities : [];
  return <article className={`ground-card scroll-reveal reveal-delay-${index % 3}`}>
    <button className="ground-image" style={{ backgroundImage: `url("${turf.image_url}")` }} onClick={() => onBook(turf)} aria-label={`View ${turf.name} details`}>
      <span className="ground-tag"><span className="live-dot" /> KORAMANGALA CRICKET TURF</span>
      <span className="ground-image-arrow"><Icon name="arrow" size={18} /></span>
    </button>
    <div className="ground-content">
      <div className="ground-heading">
        <div><h3>{turf.name}</h3><span className="ground-location"><Icon name="pin" size={14} /> {turf.area}, {turf.city}</span></div>
        <div className="ground-rating"><Icon name="star" size={14} /> <b>{Number(turf.rating).toFixed(1)}</b><span>({turf.review_count})</span></div>
      </div>
      <p className="ground-description">{turfDescription(turf)}</p>
      <div className="amenity-row">{amenities.slice(0, 3).map((amenity) => <span key={amenity}>{amenity}</span>)}</div>
      <div className="ground-bottom">
        <div className="ground-price"><strong>{money(turf.price_per_hour)}</strong><span> / hour</span></div>
        <button className="button button-book" onClick={() => onBook(turf)}>Book ground <Icon name="arrow" size={15} /></button>
      </div>
    </div>
  </article>;
}

function BookingModal({ turf, user, onClose, onNeedLogin, notify }) {
  const [date, setDate] = useState(todayISO());
  const [slots, setSlots] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loadingSlots, setLoadingSlots] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [demoMode, setDemoMode] = useState(false);
  const [durationHours, setDurationHours] = useState(1);

  useEffect(() => {
    let active = true;
    setLoadingSlots(true);
    setError("");
    request(`/api/slots?turfId=${turf.id}&date=${date}`)
      .then((data) => { if (active) { setSlots(data); setDemoMode(false); } })
      .catch(() => {
        if (active) {
          setDemoMode(true);
          setSlots(Array.from({ length: 17 }, (_, index) => {
            const hour = index + 6;
            return { start: `${String(hour).padStart(2, "0")}:00`, end: `${String(hour + 1).padStart(2, "0")}:00`, available: ![9, 13, 18].includes(index), price: turf.price_per_hour };
          }));
        }
      })
      .finally(() => { if (active) setLoadingSlots(false); });
    return () => { active = false; };
  }, [date, turf.id, turf.price_per_hour]);

  const durationOptions = useMemo(() => {
    if (!selected) return [];
    const startIndex = slots.findIndex((slot) => slot.start === selected.start);
    const options = [];
    for (let index = startIndex; index >= 0 && index < slots.length && slots[index].available; index += 1) {
      options.push(index - startIndex + 1);
    }
    return options;
  }, [selected, slots]);

  const reserve = async () => {
    if (!user) { onNeedLogin(); return; }
    if (!selected) return;
    setSubmitting(true);
    setError("");
    try {
      const booking = await request("/api/bookings", { method: "POST", body: JSON.stringify({ turfId: turf.id, date, startTime: selected.start, durationHours }) });
      notify(`Booking #${booking.id} confirmed for ${durationHours} ${durationHours === 1 ? "hour" : "hours"}. Pay ${money(turf.price_per_hour * durationHours)} at the venue.`);
      onClose();
    } catch (bookingError) {
      setError(bookingError.message);
    } finally {
      setSubmitting(false);
    }
  };

  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="booking-modal modal-panel" role="dialog" aria-modal="true" aria-labelledby="booking-title">
      <button className="modal-close" onClick={onClose} aria-label="Close dialog"><Icon name="close" /></button>
      <div className="booking-photo" style={{ backgroundImage: `url("${turf.image_url}")` }}><span className="eyebrow"><Icon name="pin" size={13} /> {turf.area}, {turf.city}</span></div>
      <div className="booking-body">
        <div className="booking-title-row"><div><span className="eyebrow green">CRICKET TURF BOOKING</span><h2 id="booking-title">{turf.name}</h2></div><div className="booking-price">{money(turf.price_per_hour * durationHours)}<span>total</span></div></div>
        <p className="booking-description">{turfDescription(turf)} {turf.surface && <span>{turf.surface} · {turf.capacity} players</span>}</p>
        <label className="date-label" htmlFor="booking-date">Choose your match date</label>
        <div className="date-control"><Icon name="calendar" size={17} /><input id="booking-date" type="date" min={todayISO()} value={date} onChange={(event) => { setDate(event.target.value); setSelected(null); setDurationHours(1); }} /></div>
        <div className="slot-heading"><span>Select a start time</span><span><Icon name="clock" size={14} /> 1-hour slots</span></div>
        {demoMode && <div className="preview-notice">Sample schedule shown. Connect the booking service to check live availability.</div>}
        {loadingSlots ? <div className="slot-loading">Checking available times...</div> : <div className="slot-grid">{slots.map((slot) => <button key={slot.start} disabled={!slot.available || demoMode} className={`slot-chip ${selected?.start === slot.start ? "slot-selected" : ""}`} onClick={() => { setSelected(slot); setDurationHours(1); }}>{slot.start}</button>)}</div>}
        {selected && <><label className="date-label duration-label" htmlFor="booking-duration">Choose consecutive hours</label><div className="date-control"><Icon name="clock" size={17} /><select id="booking-duration" value={durationHours} onChange={(event) => setDurationHours(Number(event.target.value))}>{durationOptions.map((hours) => <option key={hours} value={hours}>{hours} {hours === 1 ? "hour" : "hours"}</option>)}</select></div></>}
        {error && <div className="form-message form-error" role="alert">{error}</div>}
        {demoMode && <p className="booking-hint">Sign-in and booking are available when the booking service is connected.</p>}
        <button className="button button-primary booking-submit" disabled={!selected || submitting || demoMode} onClick={reserve}>
          {submitting ? "Confirming your reservation..." : user ? "Confirm and book" : "Sign in to book"} <Icon name="arrow" size={16} />
        </button>
        <div className="secure-note"><Icon name="shield" size={14} /> Instant confirmation · Pay at the venue</div>
      </div>
    </section>
  </div>;
}

function AuthModal({ mode, onClose, onSuccess, onSwitch }) {
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const register = mode === "register";
  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const user = await request(`/api/auth/${register ? "register" : "login"}`, { method: "POST", body: JSON.stringify(form) });
      onSuccess(user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="auth-modal modal-panel" role="dialog" aria-modal="true" aria-labelledby="auth-title">
      <button className="modal-close" onClick={onClose} aria-label="Close dialog"><Icon name="close" /></button>
      <Brand compact />
      <span className="eyebrow green">{register ? "CREATE A PLAYER ACCOUNT" : "PLAYER & ADMIN SIGN IN"}</span>
      <h2 id="auth-title">{register ? "Get your team on the pitch." : "Welcome back."}</h2>
      <p className="auth-subtitle">{register ? "Create an account to reserve available hours at The Boundary Club." : "Sign in to manage your bookings or open the admin dashboard."}</p>
      <form className="auth-form" onSubmit={submit}>
        {register && <label>Your name<input autoComplete="name" required minLength="2" maxLength="80" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Enter your name" /></label>}
        <label>Email address<input type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" /></label>
        {register && <label>Phone <span className="optional">OPTIONAL</span><input type="tel" autoComplete="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+91 98765 43210" /></label>}
        <label>Password<input type="password" autoComplete={register ? "new-password" : "current-password"} required minLength={register ? 10 : 1} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder={register ? "At least 10 characters" : "Your password"} /></label>
        {error && <div className="form-message form-error" role="alert">{error}</div>}
        <button className="button button-primary auth-submit" disabled={loading}>{loading ? "One moment..." : register ? "Create player account" : "Sign in"} <Icon name="arrow" size={16} /></button>
      </form>
      <p className="auth-switch">{register ? "Already have an account?" : "New to Boundary?"} <button onClick={onSwitch}>{register ? "Sign in" : "Create account"}</button></p>
      <div className="secure-note"><Icon name="shield" size={14} /> Your account details are protected</div>
    </section>
  </div>;
}

function BookingsModal({ onClose }) {
  const [bookings, setBookings] = useState([]);
  const [error, setError] = useState("");
  useEffect(() => { request("/api/bookings").then(setBookings).catch((err) => setError(err.message)); }, []);
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="list-modal modal-panel" role="dialog" aria-modal="true" aria-labelledby="my-bookings-title">
      <button className="modal-close" onClick={onClose} aria-label="Close dialog"><Icon name="close" /></button>
      <span className="eyebrow green">YOUR MATCH SCHEDULE</span><h2 id="my-bookings-title">Your reservations</h2>
      {error ? <div className="form-message form-error">{error}</div> : bookings.length ? <div className="my-booking-list">{bookings.map((booking) => <article className="my-booking" key={booking.id}><div><strong>{booking.turf_name}</strong><span>{booking.area}, {booking.city}</span></div><div><strong>{new Date(`${String(booking.booking_date).slice(0, 10)}T12:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })} · {String(booking.start_time).slice(0, 5)}–{String(booking.end_time).slice(0, 5)}</strong><span>{money(booking.total_amount)} · {booking.status.replaceAll("_", " ")} · {booking.payment_status === "pending" ? "pay at venue" : booking.payment_status}</span></div></article>)}</div> : <div className="empty-state"><span className="empty-ball"><Icon name="ball" size={24} /></span><strong>No reservations yet</strong><p>Choose an open time at The Boundary Club to plan your next match.</p></div>}
    </section>
  </div>;
}

function AdminPage({ user, authLoaded, onLogout }) {
  const [tab, setTab] = useState("Overview");
  const [summary, setSummary] = useState(null);
  const [turfs, setTurfs] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [users, setUsers] = useState([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [priceDrafts, setPriceDrafts] = useState({});
  const load = useCallback(async () => {
    setError("");
    try {
      const [metrics, turfRows, bookingRows, userRows] = await Promise.all([
        request("/api/admin/summary"), request("/api/admin/turfs"), request("/api/admin/bookings"), request("/api/admin/users"),
      ]);
      setSummary(metrics); setTurfs(turfRows); setBookings(bookingRows); setUsers(userRows);
    } catch (err) { setError(err.message); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const updatePrice = async (turf) => {
    const pricePerHour = Number(priceDrafts[turf.id] ?? turf.price_per_hour);
    if (!Number.isFinite(pricePerHour) || pricePerHour <= 0) { setError("Enter a positive hourly price."); return; }
    try {
      await request(`/api/admin/turfs/${turf.id}`, { method: "PATCH", body: JSON.stringify({ pricePerHour }) });
      setNotice(`Pricing updated for ${turf.name}.`); await load();
    } catch (err) { setError(err.message); }
  };
  const restoreTurf = async (turf) => {
    try {
      await request(`/api/admin/turfs/${turf.id}`, { method: "PATCH", body: JSON.stringify({ isActive: true }) });
      setNotice(`${turf.name} is available for bookings again.`); await load();
    } catch (err) { setError(err.message); }
  };
  const cancelBooking = async (id) => {
    try { await request(`/api/admin/bookings/${id}`, { method: "PATCH", body: JSON.stringify({ status: "cancelled" }) }); setNotice(`Booking #${id} cancelled.`); await load(); }
    catch (err) { setError(err.message); }
  };
  const changeRole = async (account) => {
    try { await request(`/api/admin/users/${account.id}/role`, { method: "PATCH", body: JSON.stringify({ role: account.role === "admin" ? "user" : "admin" }) }); setNotice(`Access updated for ${account.name}.`); await load(); }
    catch (err) { setError(err.message); }
  };
  if (!authLoaded) return <main className="admin-denied"><div className="empty-ball"><Icon name="shield" /></div><h1>Verifying administrator access</h1><p>Please wait while we check your account.</p></main>;
  if (user?.role !== "admin") return <main className="admin-denied"><div className="empty-ball"><Icon name="shield" /></div><h1>Administrator sign-in required</h1><p>Return to Boundary and sign in with an administrator account to manage the turf and bookings.</p><a className="button button-primary" href="/">Return to Boundary</a></main>;
  const stats = [
    { label: "Ground status", value: summary?.activeTurfs ? "Available" : "Unavailable", icon: "ball" },
    { label: "Registered players", value: summary?.users ?? "—", icon: "user" },
    { label: "Upcoming reservations", value: summary?.upcomingBookings ?? "—", icon: "calendar" },
    { label: "Booking value", value: summary ? money(summary.bookingValue) : "—", icon: "trophy" },
  ];
  const tabLabels = { Overview: "Dashboard", Turf: "Ground", Bookings: "Reservations", Players: "Players" };
  return <div className="admin-layout">
    <aside className="admin-sidebar"><Brand /><span className="admin-sidebar-label">TURF MANAGEMENT</span>{Object.entries(tabLabels).map(([item, label]) => <button key={item} className={`admin-side-link ${tab === item ? "active" : ""}`} onClick={() => setTab(item)}><span className="side-link-dot" />{label}</button>)}<a className="admin-back-link" href="/">← Back to booking site</a><button className="admin-profile" onClick={onLogout}><span className="admin-profile-avatar">{user.name?.slice(0, 1).toUpperCase()}</span><span>{user.name}<small>Turf administrator</small></span><Icon name="chevron" size={14} /></button></aside>
    <main className="admin-main">
      <div className="admin-topline"><span>BOUNDARY / TURF ADMIN / {tabLabels[tab].toUpperCase()}</span><span className="admin-live"><i /> MANAGEMENT DASHBOARD</span></div>
      <div className="admin-page-heading"><div><span className="eyebrow green">THE BOUNDARY CLUB · KORAMANGALA</span><h1>{tab === "Overview" ? "Welcome, " + user.name.split(" ")[0] + "." : tabLabels[tab]}</h1><p>Manage your ground, review reservations, and keep match day running smoothly.</p></div></div>
      {error && <div className="form-message form-error admin-message">{error}</div>}
      {notice && <div className="form-message form-success admin-message">{notice}<button onClick={() => setNotice("")}>Dismiss</button></div>}
      {tab === "Overview" && <><div className="admin-stat-grid">{stats.map((stat) => <div className="admin-stat-card" key={stat.label}><div className="admin-stat-top"><span>{stat.label}</span><Icon name={stat.icon} /></div><strong>{stat.value}</strong><span className="admin-stat-foot"><i /> Updated just now</span></div>)}</div><AdminBookings bookings={bookings.slice(0, 6)} onCancel={cancelBooking} compact /></>}
      {tab === "Turf" && <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>GROUND</th><th>AREA</th><th>HOURLY RATE (INR)</th><th>RATING</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>{turfs.map((turf) => <tr key={turf.id}><td><strong>{turf.name}</strong><small>{turf.city}</small></td><td>{turf.area}</td><td><div className="price-editor"><input aria-label={`Hourly price for ${turf.name}`} type="number" min="1" value={priceDrafts[turf.id] ?? turf.price_per_hour} onChange={(event) => setPriceDrafts({ ...priceDrafts, [turf.id]: event.target.value })} /><button className="table-action" onClick={() => updatePrice(turf)}>Save rate</button></div></td><td>★ {Number(turf.rating).toFixed(1)}</td><td><span className={`status-pill ${turf.is_active ? "status-active" : "status-muted"}`}>{turf.is_active ? "Available" : "Unavailable"}</span></td><td>{!turf.is_active && <button className="table-action" onClick={() => restoreTurf(turf)}>Make available</button>}</td></tr>)}</tbody></table>{!turfs.length && <div className="table-empty">No ground is configured. Add the Boundary Club in the database to get started.</div>}</div>}
      {tab === "Bookings" && <AdminBookings bookings={bookings} onCancel={cancelBooking} />}
      {tab === "Players" && <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>PLAYER</th><th>EMAIL</th><th>PHONE</th><th>JOINED</th><th>ACCESS</th><th>ACTION</th></tr></thead><tbody>{users.map((account) => <tr key={account.id}><td><strong>{account.name}</strong></td><td>{account.email}</td><td>{account.phone || "—"}</td><td>{new Date(account.created_at).toLocaleDateString("en-IN")}</td><td><span className={`status-pill ${account.role === "admin" ? "status-admin" : "status-active"}`}>{account.role}</span></td><td><button className="table-action" disabled={account.id === user.id} onClick={() => changeRole(account)}>{account.role === "admin" ? "Make player" : "Make admin"}</button></td></tr>)}</tbody></table></div>}
    </main>
  </div>;
}

function AdminBookings({ bookings, onCancel, compact = false }) {
  return <section className="admin-booking-section"><div className="admin-section-heading"><div><span className="eyebrow green">PLAYER RESERVATIONS</span><h2>{compact ? "Latest reservations" : "All reservations"}</h2></div><span>{bookings.length} reservations</span></div><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>PLAYER</th><th>GROUND</th><th>DATE & TIME</th><th>AMOUNT · DUE AT VENUE</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>{bookings.map((booking) => <tr key={booking.id}><td><strong>{booking.customer_name}</strong><small>{booking.customer_email}</small></td><td>{booking.turf_name}</td><td>{new Date(`${String(booking.booking_date).slice(0, 10)}T12:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} · {String(booking.start_time).slice(0, 5)}–{String(booking.end_time).slice(0, 5)}</td><td>{money(booking.total_amount)}</td><td><span className={`status-pill ${booking.status === "confirmed" ? "status-active" : booking.status === "cancelled" ? "status-muted" : "status-pending"}`}>{booking.status.replaceAll("_", " ")}</span></td><td><button className="table-action" disabled={booking.status === "cancelled"} onClick={() => onCancel(booking.id)}>Cancel reservation</button></td></tr>)}</tbody></table>{!bookings.length && <div className="table-empty">No reservations yet. Player bookings will appear here.</div>}</div></section>;
}

function App() {
  const [turfs, setTurfs] = useState(demoTurfs);
  const [user, setUser] = useState(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [apiReady, setApiReady] = useState(false);
  const [modal, setModal] = useState(null);
  const [authMode, setAuthMode] = useState("login");
  const [selectedTurf, setSelectedTurf] = useState(null);
  const [toast, setToast] = useState("");
  const heroVideoRef = useRef(null);
  const isAdminPage = window.location.pathname === "/admin";

  useEffect(() => {
    request("/api/turfs").then((data) => { setTurfs(data.slice(0, 1)); setApiReady(true); }).catch(() => setApiReady(false));
    request("/api/auth/me").then(setUser).catch(() => {}).finally(() => setAuthLoaded(true));
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(""), 6000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const video = heroVideoRef.current;
    if (!video) return undefined;
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePlayback = () => {
      if (motionPreference.matches || document.visibilityState === "hidden") {
        video.pause();
      } else {
        video.play().catch(() => video.classList.add("hero-video-unavailable"));
      }
    };
    updatePlayback();
    motionPreference.addEventListener("change", updatePlayback);
    document.addEventListener("visibilitychange", updatePlayback);
    return () => {
      motionPreference.removeEventListener("change", updatePlayback);
      document.removeEventListener("visibilitychange", updatePlayback);
    };
  }, []);

  useEffect(() => {
    const revealElements = document.querySelectorAll(".scroll-reveal");
    if (!("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      revealElements.forEach((element) => element.classList.add("is-visible"));
      return undefined;
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -36px 0px" });
    revealElements.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [isAdminPage, turfs.length]);

  const showAuth = (mode = "login") => { setAuthMode(mode); setModal("auth"); };
  const openTurf = (turf) => setSelectedTurf(turf);
  const tiltSpotlight = (event) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width - 0.5;
    const y = (event.clientY - bounds.top) / bounds.height - 0.5;
    event.currentTarget.style.setProperty("--pointer-x", `${x * 100}%`);
    event.currentTarget.style.setProperty("--pointer-y", `${y * 100}%`);
    event.currentTarget.style.setProperty("--spotlight-tilt-x", `${x * 7}deg`);
    event.currentTarget.style.setProperty("--spotlight-tilt-y", `${y * -7}deg`);
  };
  const resetSpotlight = (event) => {
    event.currentTarget.style.setProperty("--pointer-x", "0%");
    event.currentTarget.style.setProperty("--pointer-y", "0%");
    event.currentTarget.style.setProperty("--spotlight-tilt-x", "0deg");
    event.currentTarget.style.setProperty("--spotlight-tilt-y", "0deg");
  };
  const logout = async () => {
    try { await request("/api/auth/logout", { method: "POST" }); setUser(null); setModal(null); setToast("You’ve been signed out."); }
    catch (error) { setToast(error.message); }
  };
  const authSuccess = (signedInUser) => { setUser(signedInUser); setAuthLoaded(true); setModal(null); setToast(`Welcome${signedInUser.name ? `, ${signedInUser.name.split(" ")[0]}` : ""}. You're on the team.`); };

  if (isAdminPage) return <AdminPage user={user} authLoaded={authLoaded} onLogout={logout} />;

  return <div className="app-shell">
    <Header user={user} onLogin={() => showAuth("login")} onBookings={() => setModal("bookings")} onLogout={logout} />
    <main>
      <section className="hero">
        <div className="hero-photo" aria-hidden="true" />
        <video ref={heroVideoRef} className="hero-video" loop muted playsInline preload="metadata" poster="/media/stadium-hero-poster.jpg" aria-hidden="true">
          <source src="/media/stadium-hero.mp4" type="video/mp4" />
        </video>
        <div className="hero-grain" aria-hidden="true" />
        <div className="hero-inner content-width">
          <div className="hero-copy">
            <div className="hero-kicker"><span className="live-dot" /> CRICKET PLANS, MADE SIMPLE</div>
            <h1><span className="title-line title-line-one">Your next match</span><span className="title-line title-line-two">starts <span>right here.</span></span></h1>
            <p>Choose a date and open time at The Boundary Club in Koramangala. Reserve the hours your team needs, get instant confirmation, and pay at the ground.</p>
            <a className="button button-primary hero-cta" href="#grounds">Check availability <Icon name="arrow" size={17} /></a>
            <div className="hero-trust"><div className="avatar-stack"><span>R</span><span>A</span><span>K</span><span>M</span></div><span><strong>One local ground.</strong> Your team, ready to play.</span></div>
          </div>
          <div className="hero-side-note"><span>01 — 01</span><i /><span>YOUR CRICKET TURF</span></div>
          {turfs[0] && <aside className="hero-spotlight" aria-label="Featured Boundary Club cricket turf" onPointerMove={tiltSpotlight} onPointerLeave={resetSpotlight}>
            <div className="spotlight-topline"><span><i className="live-dot" /> BOOK YOUR NEXT MATCH</span><span>01 / 01</span></div>
            <div className="spotlight-photo" style={{ backgroundImage: `url("${turfs[0].image_url}")` }}>
              <span className="spotlight-photo-label"><Icon name="star" size={13} /> {Number(turfs[0].rating).toFixed(1)} <span>PLAYER RATING</span></span>
            </div>
            <div className="spotlight-content">
              <div className="spotlight-copy"><span className="eyebrow green">PICK A TIME. GET PLAYING.</span><h2>{turfs[0].name}</h2><p><Icon name="pin" size={14} /> {turfs[0].area}, {turfs[0].city}</p></div>
              <div className="spotlight-bottom"><span><strong>{money(turfs[0].price_per_hour)}</strong><small>per hour</small></span><button className="spotlight-action" onClick={() => openTurf(turfs[0])}>View time slots <Icon name="arrow" size={15} /></button></div>
            </div>
          </aside>}
          <div className="hero-bottom-note"><span>12°58' N 77°35' E</span><span>BENGALURU, INDIA</span></div>
          <div className="hero-scroll"><span>SCROLL TO EXPLORE</span><i /></div>
        </div>
      </section>
      <div className="game-strip" aria-label="Cricket turf in Koramangala, hourly reservations, instant confirmation, payment at the venue">
        <div className="game-strip-track">
          <span>KORAMANGALA CRICKET TURF</span><i /><span>HOURLY BOOKINGS</span><i /><span>INSTANT CONFIRMATION</span><i /><span>PAY AT THE VENUE</span><i />
          <span aria-hidden="true">KORAMANGALA CRICKET TURF</span><i aria-hidden="true" /><span aria-hidden="true">HOURLY BOOKINGS</span><i aria-hidden="true" /><span aria-hidden="true">INSTANT CONFIRMATION</span><i aria-hidden="true" /><span aria-hidden="true">PAY AT THE VENUE</span><i aria-hidden="true" />
        </div>
      </div>
      <section className="match-facts" aria-label="Booking details">
        <div className="match-facts-inner content-width">
          <div className="match-facts-heading scroll-reveal">
            <span className="eyebrow green">THE QUICK DETAILS</span>
            <h2>All set for<br /><span>match day.</span></h2>
          </div>
          <div className="match-facts-grid">
            <article className="match-fact scroll-reveal reveal-delay-0"><div className="match-fact-top"><span className="match-fact-index">01 / THE GROUND</span><Icon name="pin" size={20} /></div><strong>One local turf</strong><p>The Boundary Club, Koramangala.</p><span className="match-fact-watermark" aria-hidden="true">01</span></article>
            <article className="match-fact scroll-reveal reveal-delay-1"><div className="match-fact-top"><span className="match-fact-index">02 / THE TIME</span><Icon name="sun" size={20} /></div><strong>06:00—23:00</strong><p>Choose an available start time.</p><span className="match-fact-watermark" aria-hidden="true">02</span></article>
            <article className="match-fact scroll-reveal reveal-delay-2"><div className="match-fact-top"><span className="match-fact-index">03 / YOUR BOOKING</span><Icon name="clock" size={20} /></div><strong>By the hour</strong><p>Reserve consecutive slots for your match.</p><span className="match-fact-watermark" aria-hidden="true">03</span></article>
            <article className="match-fact scroll-reveal reveal-delay-3"><div className="match-fact-top"><span className="match-fact-index">04 / CONFIRMATION</span><Icon name="check" size={20} /></div><strong>Instant</strong><p>Book now and pay at the venue.</p><span className="match-fact-watermark" aria-hidden="true">04</span></article>
          </div>
        </div>
      </section>
      <section className="grounds-section content-width" id="grounds">
        <div className="section-heading scroll-reveal">
          <div><span className="eyebrow green">THE BOUNDARY CLUB · KORAMANGALA</span><h2>Your team. Your <span>ground.</span></h2><p>Check available times at our Bengaluru cricket turf and book the hours that work for your squad.</p></div>
          <a className="text-link" href="#grounds">Explore the ground <Icon name="arrow" size={16} /></a>
        </div>
        {!apiReady && <div className="connection-note"><span className="preview-dot" /> SAMPLE GROUND <span>Sample details are shown. Connect the booking service to check live availability and reserve a time.</span></div>}
        <div className="ground-grid">{turfs.map((turf, index) => <GroundCard key={turf.id} turf={turf} index={index} onBook={openTurf} />)}</div>
        <div className="more-grounds scroll-reveal"><span>ONE BENGALURU GROUND. YOUR NEXT MATCH.</span><span className="more-line" /><a href="#grounds">SEE GROUND DETAILS <Icon name="arrow" size={14} /></a></div>
      </section>
      <section className="manifesto" id="about">
        <div className="manifesto-image scroll-reveal"><span className="image-caption">YOUR NEXT INNINGS STARTS HERE.</span></div>
        <div className="manifesto-content scroll-reveal"><span className="eyebrow green">MADE FOR MATCH DAY</span><h2>Pick a time.<br /><span>Bring your team.</span></h2><p>Find an open slot at The Boundary Club, reserve one or more consecutive hours, and get straight to the game. Your booking is confirmed instantly; pay at the ground.</p><a className="text-link" href="#how-it-works">See how booking works <Icon name="arrow" size={16} /></a><div className="manifesto-number">01<span> / YOUR MATCH PLAN</span></div></div>
      </section>
      <section className="how-section content-width" id="how-it-works">
        <div className="how-heading scroll-reveal"><div><span className="eyebrow green">BOOKING IN THREE STEPS</span><h2>From open slots<br />to <span>first ball.</span></h2></div><p>Choose a date and your match hours.<br />We’ll take care of the reservation.</p></div>
        <div className="steps-grid">
          <article className="step-card scroll-reveal reveal-delay-0"><div className="step-top"><span>01</span><Icon name="pin" size={21} /></div><h3>Choose your date.</h3><p>Pick a match day and check the available times at The Boundary Club in Koramangala.</p><span className="step-line" /></article>
          <article className="step-card scroll-reveal reveal-delay-1"><div className="step-top"><span>02</span><Icon name="calendar" size={21} /></div><h3>Select your hours.</h3><p>Choose an open start time and reserve consecutive one-hour slots for your game.</p><span className="step-line" /></article>
          <article className="step-card scroll-reveal reveal-delay-2"><div className="step-top"><span>03</span><Icon name="trophy" size={21} /></div><h3>Confirm & play.</h3><p>Your reservation is confirmed instantly. Bring your team and pay at the venue.</p><span className="step-line" /></article>
        </div>
      </section>
      <section className="closing-cta">
        <div className="closing-cta-inner content-width scroll-reveal"><div><span className="eyebrow">READY TO PLAY?</span><h2>Your ground is ready.<br /><span>Bring the whole team.</span></h2></div><a href="#grounds" className="button button-primary">Choose your match time <Icon name="arrow" size={16} /></a><div className="cta-ball"><Icon name="ball" size={98} /></div></div>
      </section>
    </main>
    <footer className="site-footer"><div className="footer-main content-width"><div className="footer-brand scroll-reveal"><Brand /><p>Your Bengaluru cricket ground.<br />Book by the hour. Play your game.</p></div><div className="footer-links"><div className="scroll-reveal reveal-delay-0"><span>PLAN YOUR MATCH</span><a href="#grounds">Choose a time</a><a href="#how-it-works">Booking steps</a><a href="#about">About the ground</a></div><div className="scroll-reveal reveal-delay-1"><span>NEED A HAND?</span><a href="#about">About Boundary</a><a href="mailto:hello@boundary.play">Contact the team</a><a href="mailto:hello@boundary.play?subject=Boundary%20Club%20booking">Ask about a reservation</a></div><div className="scroll-reveal reveal-delay-2"><span>FOLLOW THE GAME</span><a href="https://instagram.com" target="_blank" rel="noreferrer">Instagram ↗</a><a href="https://youtube.com" target="_blank" rel="noreferrer">YouTube ↗</a><a href="https://linkedin.com" target="_blank" rel="noreferrer">LinkedIn ↗</a></div></div></div><div className="footer-bottom content-width scroll-reveal"><span>© {new Date().getFullYear()} BOUNDARY. CRICKET IN KORAMANGALA, BENGALURU.</span><span>ONE GROUND. YOUR NEXT MATCH.</span></div></footer>
    {selectedTurf && <BookingModal turf={selectedTurf} user={user} onClose={() => setSelectedTurf(null)} onNeedLogin={() => showAuth("login")} notify={setToast} />}
    {modal === "auth" && <AuthModal mode={authMode} onClose={() => setModal(null)} onSuccess={authSuccess} onSwitch={() => setAuthMode(authMode === "login" ? "register" : "login")} />}
    {modal === "bookings" && <BookingsModal onClose={() => setModal(null)} />}
    {toast && <div className="toast-message" role="status"><span className="toast-check"><Icon name="check" size={15} /></span>{toast}<button onClick={() => setToast("")} aria-label="Dismiss notification"><Icon name="close" size={16} /></button></div>}
  </div>;
}

createRoot(document.getElementById("root")).render(<React.StrictMode><App /></React.StrictMode>);
