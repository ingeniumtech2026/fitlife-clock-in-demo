export const TZ = "America/Jamaica";

export function parts(date = new Date()) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    weekday: "short",
  });
  const bag = {};
  for (const part of fmt.formatToParts(date)) {
    if (part.type !== "literal") bag[part.type] = part.value;
  }
  return {
    year: Number(bag.year),
    month: Number(bag.month),
    day: Number(bag.day),
    hour: Number(bag.hour),
    minute: Number(bag.minute),
    second: Number(bag.second),
    weekday: bag.weekday,
  };
}

const WEEKDAY = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export function sameDay(a, b) {
  const pa = parts(a);
  const pb = parts(b);
  return pa.year === pb.year && pa.month === pb.month && pa.day === pb.day;
}

export function shiftYmd({ year, month, day }, delta) {
  const utc = new Date(Date.UTC(year, month - 1, day + delta));
  return {
    year: utc.getUTCFullYear(),
    month: utc.getUTCMonth() + 1,
    day: utc.getUTCDate(),
  };
}

// Jamaica is UTC−5 all year, with no daylight saving.
export function jamaicaInstant(year, month, day, hour = 0, minute = 0, second = 0) {
  return new Date(Date.UTC(year, month - 1, day, hour + 5, minute, second));
}

export function weekBounds(now = new Date()) {
  const p = parts(now);
  const sinceMonday = (WEEKDAY[p.weekday] + 6) % 7;
  const monday = shiftYmd(p, -sinceMonday);
  const start = jamaicaInstant(monday.year, monday.month, monday.day, 0, 0, 0);
  const next = shiftYmd(monday, 7);
  const end = jamaicaInstant(next.year, next.month, next.day, 0, 0, 0);
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    weekday: "short",
    day: "numeric",
    month: "short",
  });
  const label = `${fmt.format(start)} – ${fmt.format(new Date(end.getTime() - 1000))}`;
  return { start, end, label };
}

export function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function formatDistance(meters) {
  if (meters == null || !Number.isFinite(meters)) return "";
  if (meters < 1000) return `${Math.round(meters)} m`;
  const km = meters / 1000;
  return `${km.toFixed(km < 10 ? 1 : 0)} km`;
}

export function formatDuration(ms) {
  const minutes = Math.max(0, Math.round(ms / 60000));
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours <= 0) return `${mins}m`;
  return `${hours}h ${String(mins).padStart(2, "0")}m`;
}

export function formatTime(date) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function formatLongDate(date) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(date);
}

export function clockFace(date) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
  const text = fmt.format(date).replace(/[\u202f\u00a0]/g, " ");
  const match = text.match(/^(\d+):(\d+):(\d+)\s*(AM|PM)$/i);
  if (!match) return { hm: text, sec: "", ampm: "" };
  return { hm: `${match[1]}:${match[2]}`, sec: match[3], ampm: match[4].toUpperCase() };
}

export function greeting(date) {
  const hour = parts(date).hour;
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function formatWhen(iso, now = new Date()) {
  const date = new Date(iso);
  const time = formatTime(date);
  if (sameDay(date, now)) return time;
  const day = new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(date);
  return `${day} · ${time}`;
}

export function initials(name) {
  const words = String(name).trim().split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] || "") + (words[1]?.[0] || "")).toUpperCase() || "?";
}

export function cleanName(value) {
  return String(value).trim().replace(/\s+/g, " ").slice(0, 40);
}

export const LOCATION_DEFAULTS = {
  maxAccuracyM: 50,
  maxFixAgeMs: 20000,
  maxSpeedMps: 35,
  minJumpM: 500,
};

export const TIMING_DEFAULTS = {
  earlyGraceMinutes: 10,
  lateGraceMinutes: 5,
  leaveGraceMinutes: 5,
  stayGraceMinutes: 10,
};

export function ymdKey(date) {
  const p = parts(date);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

export function formatExact(date) {
  const value = new Date(date);
  const day = new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(value);
  const time = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  }).format(value).replace(/[\u202f\u00a0]/g, " ");
  return `${day}, ${time}`;
}

export function shiftInterval(shift) {
  if (!shift || !/^\d{4}-\d{2}-\d{2}$/.test(shift.date || "") || !/^\d{2}:\d{2}$/.test(shift.start || "") || !/^\d{2}:\d{2}$/.test(shift.end || "")) {
    return { start: new Date(NaN), end: new Date(NaN) };
  }
  const [year, month, day] = shift.date.split("-").map(Number);
  const [startHour, startMinute] = shift.start.split(":").map(Number);
  const [endHour, endMinute] = shift.end.split(":").map(Number);
  const start = jamaicaInstant(year, month, day, startHour, startMinute, 0);
  let end = jamaicaInstant(year, month, day, endHour, endMinute, 0);
  if (end.getTime() <= start.getTime()) {
    const next = shiftYmd({ year, month, day }, 1);
    end = jamaicaInstant(next.year, next.month, next.day, endHour, endMinute, 0);
  }
  return { start, end };
}

export function shiftsOverlap(a, b) {
  const left = shiftInterval(a);
  const right = shiftInterval(b);
  if (Number.isNaN(left.start.getTime()) || Number.isNaN(right.start.getTime())) return false;
  return left.start < right.end && right.start < left.end;
}

export function clockTime(value) {
  const match = String(value || "").match(/^(\d{2}):(\d{2})/);
  return match ? `${match[1]}:${match[2]}` : "";
}

export function validateShift({ date, start, end, role }) {
  start = clockTime(start);
  end = clockTime(end);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "")) return "Choose a date.";
  if (!start || !end) return "Choose a start and an end.";
  if (!String(role || "").trim() || String(role).trim().length < 2) return "Add the class or role.";
  const { start: from, end: to } = shiftInterval({ date, start, end });
  const hours = (to.getTime() - from.getTime()) / 3600000;
  if (!(hours > 0) || hours > 16) return "A shift has to be longer than 0 hours and at most 16.";
  return null;
}

export function shiftIsOnDay(shift, now) {
  const key = ymdKey(now);
  if (shift.date === key) return true;
  const { start, end } = shiftInterval(shift);
  if (Number.isNaN(start.getTime())) return false;
  if (ymdKey(end) === key && shift.date !== key) return true;
  return start.getTime() <= now.getTime() && end.getTime() > now.getTime();
}

export function formatShiftSpan(shift) {
  const { start, end } = shiftInterval(shift);
  if (Number.isNaN(start.getTime())) return "";
  const day = new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(start);
  const same = ymdKey(start) === ymdKey(end);
  const endLabel = same
    ? formatTime(end)
    : `${new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "numeric", month: "short" }).format(end)} ${formatTime(end)}`;
  return `${day} · ${formatTime(start)} – ${endLabel}`;
}

export function timingFor(action, at, shift, grace = TIMING_DEFAULTS) {
  const rules = { ...TIMING_DEFAULTS, ...grace };
  const { start, end } = shiftInterval(shift);
  const t = new Date(at).getTime();
  if (action === "in") {
    const minutes = Math.round((t - start.getTime()) / 60000);
    if (minutes < -rules.earlyGraceMinutes) return { timing: "early", timingMinutes: minutes };
    if (minutes > rules.lateGraceMinutes) return { timing: "late", timingMinutes: minutes };
    return { timing: "on-time", timingMinutes: minutes };
  }
  const minutes = Math.round((t - end.getTime()) / 60000);
  if (minutes < -rules.leaveGraceMinutes) return { timing: "left-early", timingMinutes: minutes };
  if (minutes > rules.stayGraceMinutes) return { timing: "stayed-late", timingMinutes: minutes };
  return { timing: "on-time", timingMinutes: minutes };
}

export function timingLabel(timing, minutes) {
  const abs = Math.abs(Number(minutes) || 0);
  if (timing === "early") return `Early by ${abs} min`;
  if (timing === "late") return `Late by ${abs} min`;
  if (timing === "left-early") return `Left ${abs} min early`;
  if (timing === "stayed-late") return `Stayed ${abs} min late`;
  if (timing === "on-time") return "On time";
  return "";
}

export function hasCompletedSession(punches, shiftId) {
  const list = punches
    .filter((punch) => punch.shiftId === shiftId && !punch.blocked)
    .slice()
    .sort((a, b) => a.at.localeCompare(b.at));
  let open = false;
  let completed = false;
  for (const punch of list) {
    if (punch.action === "in") {
      open = true;
    } else if (punch.action === "out" && open) {
      completed = true;
      open = false;
    }
  }
  return completed && !open;
}

export function gymReady(gym) {
  if (!gym || gym.latitude == null || gym.latitude === "" || gym.longitude == null || gym.longitude === "" || gym.radiusMeters == null || gym.radiusMeters === "") {
    return false;
  }
  const latitude = Number(gym.latitude);
  const longitude = Number(gym.longitude);
  const radiusMeters = Number(gym.radiusMeters);
  return Number.isFinite(latitude) && latitude >= -90 && latitude <= 90
    && Number.isFinite(longitude) && longitude >= -180 && longitude <= 180
    && Number.isFinite(radiusMeters) && radiusMeters >= 20 && radiusMeters <= 5000;
}

export function parseGym(fields) {
  const name = String((fields && fields.name) || "").trim().slice(0, 80) || "FitLife Studio";
  const area = String((fields && fields.area) || "").trim().slice(0, 80);
  const gym = {
    name,
    area,
    latitude: Number(fields && fields.latitude),
    longitude: Number(fields && fields.longitude),
    radiusMeters: Number(fields && fields.radiusMeters),
  };
  if (!gymReady(gym)) return { ok: false, error: "Enter a latitude, a longitude, and a radius from 20 to 5000 metres." };
  return { ok: true, gym };
}

export function assessLocation({ fix, gym, anchor, now, rules }) {
  const policy = { ...LOCATION_DEFAULTS, ...rules };
  const empty = {
    allow: false,
    onSite: false,
    distanceM: null,
    accuracyM: null,
    latitude: null,
    longitude: null,
    fixAgeMs: null,
    speedMps: null,
    reason: "unavailable",
  };
  if (!gymReady(gym)) return { ...empty, reason: "unset" };
  if (!fix || !fix.ok) return { ...empty, reason: (fix && fix.reason) || "unavailable" };
  if (!Number.isFinite(fix.latitude) || !Number.isFinite(fix.longitude)) return empty;
  const distanceM = haversineMeters(fix.latitude, fix.longitude, gym.latitude, gym.longitude);
  const accuracyM = Number.isFinite(fix.accuracy) ? fix.accuracy : null;
  const fixAgeMs = Number.isFinite(fix.timestamp) ? now.getTime() - fix.timestamp : null;
  const base = {
    ...empty,
    distanceM,
    accuracyM,
    latitude: fix.latitude,
    longitude: fix.longitude,
    fixAgeMs,
  };
  if (accuracyM == null || accuracyM <= 0 || accuracyM > policy.maxAccuracyM) {
    return { ...base, reason: "low-accuracy" };
  }
  if (fixAgeMs == null || fixAgeMs > policy.maxFixAgeMs || fixAgeMs < -5000) {
    return { ...base, reason: "stale" };
  }
  if (anchor && Number.isFinite(anchor.latitude) && Number.isFinite(anchor.longitude) && anchor.at) {
    const moved = haversineMeters(anchor.latitude, anchor.longitude, fix.latitude, fix.longitude);
    const dt = (now.getTime() - new Date(anchor.at).getTime()) / 1000;
    if (dt > 0 && dt < 6 * 3600 && moved >= policy.minJumpM) {
      const speedMps = moved / dt;
      if (speedMps > policy.maxSpeedMps) return { ...base, reason: "jump", speedMps };
    }
  }
  if (distanceM > gym.radiusMeters) return { ...base, reason: "off-site" };
  return { ...base, allow: true, onSite: true, reason: "on-site" };
}

export function planPunch({
  action,
  now,
  openPunch,
  shift,
  shiftPunches,
  assessment,
  managerOverrideOn,
  grace,
}) {
  const reading = assessment || {
    allow: false,
    onSite: false,
    reason: "unavailable",
    distanceM: null,
    accuracyM: null,
    latitude: null,
    longitude: null,
    fixAgeMs: null,
    speedMps: null,
  };
  const linked = action === "out"
    ? shift
    : shift;
  const pack = (fields) => ({
    allow: false,
    reason: "unavailable",
    managerOverride: false,
    onSite: false,
    timing: null,
    timingMinutes: null,
    shift: linked || null,
    assessment: reading,
    action,
    ...fields,
  });

  if (action !== "in" && action !== "out") return pack({ reason: "bad-action" });
  if (action === "out" && !openPunch) return pack({ reason: "not-in" });
  if (action === "in" && openPunch) return pack({ reason: "already-in" });
  if (!linked) return pack({ reason: "no-shift" });
  if (action === "in" && hasCompletedSession(shiftPunches || [], linked.id)) return pack({ reason: "shift-done" });

  const trusted = reading.allow && reading.onSite;
  if (!trusted && !managerOverrideOn) return pack({ reason: reading.reason || "unavailable" });
  const timing = timingFor(action, now, linked, grace);
  return pack({
    allow: true,
    reason: trusted ? "on-site" : "manager-override",
    managerOverride: !trusted,
    onSite: trusted,
    timing: timing.timing,
    timingMinutes: timing.timingMinutes,
  });
}

export function blockReasonLabel(reason) {
  return {
    "off-site": "Outside the studio pin",
    denied: "Location off",
    timeout: "No fresh GPS fix",
    unavailable: "Location unavailable",
    unsupported: "Location not supported",
    "low-accuracy": "GPS not accurate enough",
    stale: "Stale or cached GPS fix",
    jump: "Impossible location jump",
    "no-shift": "No shift selected",
    "already-in": "Already clocked in",
    "not-in": "Not clocked in",
    "shift-done": "Shift already completed",
    "manager-override": "Manager override",
    unset: "Studio pin not set",
  }[reason] || "Blocked";
}

export function punchCopy(plan, gym) {
  const verb = plan.action === "in" ? "Clocked in" : "Clocked out";
  const refused = plan.action === "in" ? "Not clocked in" : "Not clocked out";
  if (!plan.allow) {
    const distance = formatDistance(plan.assessment && plan.assessment.distanceM);
    const accuracy = plan.assessment && plan.assessment.accuracyM != null
      ? ` (${Math.round(plan.assessment.accuracyM)} m)`
      : "";
    const detail = {
      "off-site": `${distance} from ${gym.name}. Clock-in is only allowed within ${gym.radiusMeters} m of the studio.`,
      denied: "Location is turned off for this site. Allow it in the phone's settings, then try again. Clock-in can't be saved without a studio check.",
      timeout: "The phone didn't return a fresh GPS fix in time. Wait a moment and try again.",
      unavailable: "This phone couldn't share a location. Turn location on and try again.",
      unsupported: "This phone can't share its location, so it can't clock in.",
      "low-accuracy": `The GPS fix isn't precise enough${accuracy}. Clock-in needs accuracy of ${gym.maxAccuracyM || LOCATION_DEFAULTS.maxAccuracyM} m or better.`,
      stale: "That location reading is stale or cached. Only a fresh GPS fix can clock you in.",
      jump: "This location jumped too far, too fast, from the last accepted fix. The punch was blocked.",
      "no-shift": "Every clock-in has to be for a shift on the schedule. Ask a manager to add one.",
      "already-in": "You're already clocked in. Clock out before starting another shift.",
      "not-in": "You're not clocked in, so there is nothing to clock out of.",
      "shift-done": "This shift already has a clock-in and a clock-out.",
      unset: "The studio pin is not set. A manager needs to save the latitude, longitude, and radius before anyone can clock in.",
    }[plan.reason] || "This punch was blocked.";
    return { title: refused, detail };
  }
  const flag = plan.timing && plan.timing !== "on-time" ? ` ${timingLabel(plan.timing, plan.timingMinutes)}.` : "";
  if (plan.managerOverride) {
    return {
      title: verb,
      detail: `Manager override. This punch was not verified at the studio.${flag}`,
    };
  }
  const accuracy = plan.assessment && plan.assessment.accuracyM != null
    ? `, accuracy ${Math.round(plan.assessment.accuracyM)} m`
    : "";
  return {
    title: verb,
    detail: `At ${gym.name}. ${formatDistance(plan.assessment && plan.assessment.distanceM)} from the pin${accuracy}.${flag}`,
  };
}

export function visitMs(punch, punches, now) {
  if (!punch || punch.blocked) return null;
  const sameShift = punches.filter((item) => !item.blocked && item.shiftId === punch.shiftId && item.instructorId === punch.instructorId);
  if (punch.action === "out") {
    const inn = sameShift.filter((item) => item.action === "in" && item.at <= punch.at).sort((a, b) => a.at.localeCompare(b.at)).pop();
    if (!inn) return null;
    return new Date(punch.at).getTime() - new Date(inn.at).getTime();
  }
  const closed = sameShift.some((item) => item.action === "out" && item.at > punch.at);
  if (closed) return null;
  return Math.max(0, now.getTime() - new Date(punch.at).getTime());
}

export function clipSession(startIso, endIso, weekStart, weekEnd, now) {
  const start = new Date(startIso).getTime();
  const end = Math.min(new Date(endIso).getTime(), now.getTime(), weekEnd.getTime());
  const from = Math.max(start, weekStart.getTime());
  if (end <= from) return 0;
  return end - from;
}

export function sessionsFor(punches, instructorId) {
  const list = punches
    .filter((punch) => punch.instructorId === instructorId && !punch.blocked)
    .slice()
    .sort((a, b) => a.at.localeCompare(b.at));
  const sessions = [];
  let pending = null;
  for (const punch of list) {
    if (punch.action === "in") {
      if (pending) sessions.push({ start: pending, end: punch.at, open: false });
      pending = punch.at;
    } else if (punch.action === "out" && pending) {
      sessions.push({ start: pending, end: punch.at, open: false });
      pending = null;
    }
  }
  return { sessions, openStart: pending };
}

export function weekRow(punches, instructor, bounds, now) {
  const { sessions, openStart } = sessionsFor(punches, instructor.id);
  let ms = 0;
  let shifts = 0;
  for (const session of sessions) {
    const slice = clipSession(session.start, session.end, bounds.start, bounds.end, now);
    if (slice > 0) {
      ms += slice;
      shifts += 1;
    }
  }
  let stillIn = false;
  if (openStart) {
    const slice = clipSession(openStart, now.toISOString(), bounds.start, bounds.end, now);
    if (slice > 0) {
      ms += slice;
      shifts += 1;
      stillIn = true;
    } else if (new Date(openStart).getTime() <= now.getTime()) {
      stillIn = true;
    }
  }
  return { instructor, ms, shifts, stillIn, openStart: stillIn ? openStart : null };
}

function csvCell(value) {
  const text = value == null ? "" : String(value);
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function buildCsv(punches, allPunches = punches, now = new Date()) {
  const header = [
    "Instructor",
    "Action",
    "Status",
    "Shift date",
    "Shift start",
    "Shift end",
    "Role",
    "Clock time (Jamaica)",
    "ISO time",
    "Timing",
    "Minutes vs shift",
    "Visit hours",
    "On site",
    "Manager override",
    "Block reason",
    "Distance m",
    "Accuracy m",
    "Fix age s",
    "Latitude",
    "Longitude",
    "Place name",
    "Address",
    "Sample",
    "Note",
  ];
  const lines = [header.join(",")];
  const sorted = punches.slice().sort((a, b) => a.at.localeCompare(b.at));
  for (const punch of sorted) {
    const hours = visitMs(punch, allPunches, now);
    const status = punch.blocked ? "Blocked" : punch.managerOverride ? "Manager override" : "Recorded";
    lines.push([
      punch.instructorName,
      punch.action === "in" ? "Clock in" : "Clock out",
      status,
      punch.shiftDate || "",
      punch.shiftStart || "",
      punch.shiftEnd || "",
      punch.shiftRole || "",
      formatExact(punch.at),
      punch.at,
      punch.timing ? timingLabel(punch.timing, punch.timingMinutes) : "",
      punch.timingMinutes == null ? "" : punch.timingMinutes,
      hours == null ? "" : formatDuration(hours),
      punch.onSite ? "yes" : "no",
      punch.managerOverride ? "yes" : "no",
      punch.blocked ? (punch.blockReason || "") : "",
      punch.distanceM == null ? "" : Math.round(punch.distanceM),
      punch.accuracyM == null ? "" : Math.round(punch.accuracyM),
      punch.fixAgeMs == null ? "" : Math.round(punch.fixAgeMs / 1000),
      punch.latitude ?? "",
      punch.longitude ?? "",
      punch.placeName || "",
      punch.address || "",
      punch.sample ? "yes" : "no",
      punch.note || "",
    ].map(csvCell).join(","));
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export const GPS_RAW_DAYS = 90;

export function redactPunch(punch, now, rawDays = GPS_RAW_DAYS) {
  if (!punch || (punch.latitude == null && punch.longitude == null)) return punch;
  const age = now.getTime() - new Date(punch.at).getTime();
  if (!(age >= rawDays * 86400000)) return punch;
  return {
    ...punch,
    latitude: null,
    longitude: null,
    accuracyM: null,
    distanceM: null,
    gpsReduced: true,
  };
}

export function punchPlaceLine(punch) {
  if (!punch) return "";
  const when = formatTime(new Date(punch.at));
  const verb = punch.blocked
    ? (punch.action === "in" ? "Clock-in blocked" : "Clock-out blocked")
    : (punch.action === "in" ? "Clocked in" : "Clocked out");
  const place = punch.placeName || (punch.onSite ? "Studio" : "Outside studio");
  const address = punch.address
    || (punch.latitude != null && punch.longitude != null
      ? `${Number(punch.latitude).toFixed(5)}, ${Number(punch.longitude).toFixed(5)}`
      : "");
  const bits = [`${verb} ${when} at ${place}`];
  if (address) bits.push(address);
  if (punch.distanceM != null && !punch.gpsReduced) bits.push(`${formatDistance(punch.distanceM)} from pin`);
  if (punch.accuracyM != null && !punch.gpsReduced) bits.push(`accuracy ${Math.round(punch.accuracyM)} m`);
  return bits.join(", ");
}

export function mapsLink(lat, lon) {
  if (lat == null || lon == null || Number.isNaN(Number(lat)) || Number.isNaN(Number(lon))) return "";
  return `https://www.google.com/maps?q=${Number(lat)},${Number(lon)}`;
}

export function esc(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[ch]));
}
