import { hashPin, pinSalt } from "./pin.js";
import {
  gymReady,
  haversineMeters,
  redactPunch,
  hasCompletedSession,
  jamaicaInstant,
  parseGym,
  parts,
  sameDay,
  shiftInterval,
  shiftIsOnDay,
  shiftsOverlap,
  shiftYmd,
  timingFor,
  validateShift,
  weekBounds,
} from "./logic.js";

const KEY = "fitlife-clock-demo-v6";
const LOCK_FAILS = 5;
const LOCK_MS = 60 * 1000;
const MANAGER_MS = 12 * 60 * 60 * 1000;

function emptyState() {
  return {
    version: 6,
    managerOverride: false,
    gym: null,
    customs: [],
    lockouts: {},
    consents: {},
    corrections: [],
    audits: [],
    sessionId: null,
    managerUntil: null,
    shifts: [],
    punches: [],
  };
}

function ymdOf(now, daysAgo) {
  const day = shiftYmd(parts(now), -daysAgo);
  return `${day.year}-${String(day.month).padStart(2, "0")}-${String(day.day).padStart(2, "0")}`;
}

function hhmm(hour, minute) {
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function seedAddress(gym, located) {
  if (!located) return "";
  const princess = Math.abs(Number(gym.latitude) - 18.410029) < 0.0002
    && Math.abs(Number(gym.longitude) - -78.267653) < 0.0002;
  if (princess) return "Princess Road, Harding Hall, Hanover, Jamaica";
  return `near ${gym.name || "the studio"}`;
}

function atLocal(now, daysAgo, hour, minute) {
  const today = parts(now);
  const day = shiftYmd(today, -daysAgo);
  return jamaicaInstant(day.year, day.month, day.day, hour, minute, 0);
}

export function buildSeed(cfg, now, idFactory) {
  const gym = cfg.gym;
  const located = gymReady(gym);
  const byId = Object.fromEntries(cfg.instructors.map((person) => [person.id, person]));
  const shifts = [];
  const punches = [];
  const nearLat = located ? gym.latitude + 0.00008 : null;
  const nearLng = located ? gym.longitude : null;
  const distanceM = located ? Math.round(haversineMeters(nearLat, nearLng, gym.latitude, gym.longitude)) : null;

  function addShift(instructorId, daysAgo, start, end, role) {
    const person = byId[instructorId];
    if (!person) return null;
    const shift = {
      id: `seed-${instructorId}-${ymdOf(now, daysAgo)}-${hhmm(start[0], start[1])}`,
      instructorId,
      date: ymdOf(now, daysAgo),
      start: hhmm(start[0], start[1]),
      end: hhmm(end[0], end[1]),
      role,
      sample: true,
    };
    shifts.push(shift);
    return shift;
  }

  function addPunch(person, shift, action, when) {
    if (!person || !shift || when.getTime() > now.getTime()) return;
    const timing = timingFor(action, when, shift, cfg.timing);
    punches.push({
      id: idFactory(),
      instructorId: person.id,
      instructorName: person.name,
      action,
      at: when.toISOString(),
      blocked: false,
      blockReason: "",
      onSite: located,
      managerOverride: false,
      distanceM,
      accuracyM: located ? 12 : null,
      latitude: nearLat,
      longitude: nearLng,
      placeName: located ? (gym.name || "Studio") : "Outside studio",
      address: seedAddress(gym, located),
      fixAgeMs: 1200,
      speedMps: null,
      shiftId: shift.id,
      shiftDate: shift.date,
      shiftStart: shift.start,
      shiftEnd: shift.end,
      shiftRole: shift.role,
      timing: timing.timing,
      timingMinutes: timing.timingMinutes,
      sample: true,
      note: located ? "Sample record" : "Sample record. No studio pin was saved with this punch.",
    });
  }

  const today = parts(now);
  const sinceMonday = ({ Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[today.weekday] + 6) % 7;
  const pastDays = Math.max(sinceMonday, 3);
  const past = [
    ["alex", [9, 0], [16, 0], "Personal training"],
    ["blair", [9, 0], [13, 0], "Yoga"],
    ["casey", [10, 0], [15, 30], "Pilates"],
    ["drew", [7, 0], [12, 30], "Morning floor"],
  ];
  for (let ago = 1; ago <= pastDays; ago += 1) {
    for (const [id, start, end, role] of past) {
      const shift = addShift(id, ago, start, end, role);
      addPunch(byId[id], shift, "in", atLocal(now, ago, start[0], start[1]));
      addPunch(byId[id], shift, "out", atLocal(now, ago, end[0], end[1]));
    }
  }

  // Overnight sample: yesterday 22:00 through 02:00 today. Hours cross midnight.
  const evening = addShift("casey", 1, [22, 0], [2, 0], "Evening stretch");
  addPunch(byId.casey, evening, "in", atLocal(now, 1, 22, 0));
  addPunch(byId.casey, evening, "out", atLocal(now, 0, 2, 0));

  const morning = addShift("drew", 0, [7, 0], [12, 30], "Morning floor");
  addPunch(byId.drew, morning, "in", atLocal(now, 0, 7, 0));
  addPunch(byId.drew, morning, "out", atLocal(now, 0, 11, 45));
  addShift("drew", 0, [16, 0], [18, 0], "Afternoon stretch");

  const alex = addShift("alex", 0, [9, 0], [16, 0], "Personal training");
  addPunch(byId.alex, alex, "in", atLocal(now, 0, 8, 40));

  const yoga = addShift("blair", 0, [9, 0], [13, 0], "Yoga");
  addPunch(byId.blair, yoga, "in", atLocal(now, 0, 9, 22));
  addPunch(byId.blair, yoga, "out", atLocal(now, 0, 13, 10));

  const pilates = addShift("casey", 0, [10, 0], [15, 30], "Pilates");
  addPunch(byId.casey, pilates, "in", atLocal(now, 0, 10, 0));

  punches.sort((a, b) => a.at.localeCompare(b.at));
  return { shifts, punches };
}

export function createStore(cfg, storage = globalThis.localStorage, nowFn = () => new Date(), idFactory = () => crypto.randomUUID()) {
  function load() {
    try {
      const raw = storage.getItem(KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || data.version !== 6 || !Array.isArray(data.punches) || !Array.isArray(data.shifts)) return null;
      return data;
    } catch {
      return null;
    }
  }

  function save(data) {
    storage.setItem(KEY, JSON.stringify(data));
  }

  function configGym() {
    if (!gymReady(cfg.gym)) return null;
    return {
      name: cfg.gym.name || "FitLife Studio",
      area: cfg.gym.area || "",
      latitude: Number(cfg.gym.latitude),
      longitude: Number(cfg.gym.longitude),
      radiusMeters: Number(cfg.gym.radiusMeters),
    };
  }

  function fresh() {
    const data = emptyState();
    const seed = buildSeed(cfg, nowFn(), idFactory);
    data.shifts = seed.shifts;
    data.punches = seed.punches;
    data.gym = configGym();
    save(data);
    return data;
  }

  let data = load() || fresh();

  function policyVersion() {
    return (cfg.policy && cfg.policy.version) || "2026-12-14.1";
  }

  function rawDays() {
    return (cfg.policy && cfg.policy.gpsRawDays) || 90;
  }

  function applyRetention(now = nowFn()) {
    let changed = false;
    data.punches = data.punches.map((punch) => {
      const next = redactPunch(punch, now, rawDays());
      if (next !== punch) changed = true;
      return next;
    });
    if (changed) commit();
  }

  function audit(action, detail, actor = "manager") {
    data.audits = data.audits || [];
    data.audits.push({
      id: idFactory(),
      at: nowFn().toISOString(),
      actor,
      action,
      detail: detail || "",
    });
  }

  function commit() {
    save(data);
  }

  function instructors() {
    return [...cfg.instructors, ...data.customs];
  }

  function find(id) {
    return instructors().find((person) => person.id === id) || null;
  }

  function findByName(name) {
    const key = name.trim().toLowerCase();
    return instructors().find((person) => person.name.toLowerCase() === key) || null;
  }

  function openPunch(id) {
    const list = data.punches.filter((punch) => punch.instructorId === id && !punch.blocked);
    const last = list[list.length - 1];
    return last && last.action === "in" ? last : null;
  }

  function shiftById(id) {
    return data.shifts.find((shift) => shift.id === id) || null;
  }

  function shiftCompleted(shiftId) {
    return hasCompletedSession(data.punches, shiftId);
  }

  function shiftsFor(instructorId, now) {
    return data.shifts
      .filter((shift) => shift.instructorId === instructorId && shiftIsOnDay(shift, now))
      .slice()
      .sort((a, b) => shiftInterval(a).start - shiftInterval(b).start);
  }

  function sessionFor(shiftId, now) {
    const list = data.punches
      .filter((punch) => punch.shiftId === shiftId && !punch.blocked)
      .slice()
      .sort((a, b) => a.at.localeCompare(b.at));
    let inn = null;
    let out = null;
    for (const punch of list) {
      if (punch.action === "in") {
        inn = punch;
        out = null;
      } else if (punch.action === "out" && inn) {
        out = punch;
      }
    }
    let visit = null;
    if (inn && out) visit = new Date(out.at).getTime() - new Date(inn.at).getTime();
    else if (inn) visit = Math.max(0, now.getTime() - new Date(inn.at).getTime());
    return { inn, out, visitMs: visit, open: Boolean(inn && !out) };
  }

  function defaultShiftId(instructorId, now) {
    const open = openPunch(instructorId);
    if (open?.shiftId) return open.shiftId;
    const shifts = shiftsFor(instructorId, now);
    const next = shifts.find((shift) => !shiftCompleted(shift.id));
    return (next || shifts[0] || {}).id || null;
  }

  applyRetention();

  return {
    reset() {
      data = fresh();
      return data;
    },
    instructors,
    find,
    findByName,
    addCustom(name, pin) {
      const id = `c_${idFactory().slice(0, 8)}`;
      const salt = pinSalt(id);
      const person = { id, name, pinSalt: salt, pinHash: hashPin(pin, salt), custom: true };
      data.customs.push(person);
      commit();
      return person;
    },
    registerFail(id, now = nowFn()) {
      data.lockouts = data.lockouts || {};
      const row = data.lockouts[id] || { fails: 0, until: 0 };
      if (row.until && row.until > now.getTime()) {
        data.lockouts[id] = row;
        return row;
      }
      row.fails += 1;
      if (row.fails >= LOCK_FAILS) {
        row.fails = 0;
        row.until = now.getTime() + LOCK_MS;
      }
      data.lockouts[id] = row;
      commit();
      return row;
    },
    clearLock(id) {
      if (data.lockouts) delete data.lockouts[id];
      commit();
    },
    lockRemaining(id, now = nowFn()) {
      const row = (data.lockouts || {})[id];
      if (!row || !row.until || row.until <= now.getTime()) return 0;
      return row.until - now.getTime();
    },
    consentCurrent(id) {
      const row = (data.consents || {})[id];
      return Boolean(row && row.version === policyVersion());
    },
    acceptConsent(id, now = nowFn()) {
      data.consents = data.consents || {};
      data.consents[id] = { version: policyVersion(), at: now.toISOString() };
      commit();
      return data.consents[id];
    },
    consentFor(id) {
      return (data.consents || {})[id] || null;
    },
    myPunches(id, now = nowFn()) {
      applyRetention(now);
      return data.punches.filter((punch) => punch.instructorId === id).slice().reverse();
    },
    requestCorrection(instructorId, punchId, message, now = nowFn()) {
      const text = String(message || "").trim();
      if (text.length < 4) return { ok: false, error: "Say what should be corrected." };
      const punch = data.punches.find((item) => item.id === punchId && item.instructorId === instructorId);
      if (!punch) return { ok: false, error: "That record was not found." };
      data.corrections = data.corrections || [];
      const request = {
        id: idFactory(),
        instructorId,
        punchId,
        message: text.slice(0, 500),
        at: now.toISOString(),
        status: "open",
      };
      data.corrections.push(request);
      commit();
      return { ok: true, request };
    },
    openCorrections() {
      return (data.corrections || []).filter((item) => item.status === "open").slice().reverse();
    },
    amendPunch(punchId, fields, reason, now = nowFn()) {
      const why = String(reason || "").trim();
      if (why.length < 4) return { ok: false, error: "A reason is required before a record can be changed." };
      const punch = data.punches.find((item) => item.id === punchId);
      if (!punch) return { ok: false, error: "That record was not found." };
      const previous = {
        at: punch.at,
        note: punch.note || "",
        onSite: punch.onSite,
        managerOverride: punch.managerOverride,
      };
      if (!punch.original) punch.original = { ...previous };
      punch.amendments = punch.amendments || [];
      punch.amendments.push({ at: now.toISOString(), reason: why.slice(0, 500), previous });
      if (fields.at) punch.at = fields.at;
      if (fields.note != null) punch.note = fields.note;
      audit("amend-punch", `${punch.instructorName}: ${why}`);
      const related = (data.corrections || []).filter((item) => item.punchId === punchId && item.status === "open");
      for (const item of related) {
        item.status = "done";
        item.resolvedAt = now.toISOString();
        item.resolution = why.slice(0, 500);
      }
      commit();
      return { ok: true, punch };
    },
    audits() {
      return (data.audits || []).slice().reverse();
    },
    logManager(action, detail, actor = "manager") {
      audit(action, detail, actor);
      commit();
    },
    getManagerOverride() {
      return data.managerOverride === true;
    },
    setManagerOverride(on) {
      data.managerOverride = Boolean(on);
      commit();
    },
    getGym() {
      const saved = data.gym && gymReady(data.gym) ? data.gym : null;
      if (saved) return saved;
      return gymReady(cfg.gym) ? {
        name: cfg.gym.name || "FitLife Studio",
        area: cfg.gym.area || "",
        latitude: Number(cfg.gym.latitude),
        longitude: Number(cfg.gym.longitude),
        radiusMeters: Number(cfg.gym.radiusMeters),
      } : null;
    },
    setGym(fields) {
      const parsed = parseGym(fields);
      if (!parsed.ok) return parsed;
      data.gym = parsed.gym;
      commit();
      return parsed;
    },
    session() {
      return find(data.sessionId);
    },
    setSession(id) {
      data.sessionId = id;
      commit();
    },
    clearSession() {
      data.sessionId = null;
      commit();
    },
    managerOpen(now = nowFn()) {
      return Boolean(data.managerUntil && data.managerUntil > now.getTime());
    },
    setManager(now = nowFn()) {
      data.managerUntil = now.getTime() + MANAGER_MS;
      commit();
    },
    clearManager() {
      data.managerUntil = null;
      commit();
    },
    punches() {
      return data.punches.slice();
    },
    shifts() {
      return data.shifts.slice();
    },
    shiftById,
    shiftCompleted,
    shiftsFor,
    defaultShiftId,
    sessionFor,
    punchesFor(shiftId) {
      return data.punches.filter((punch) => punch.shiftId === shiftId);
    },
    recentShifts(instructorId, now) {
      const today = new Set(shiftsFor(instructorId, now).map((shift) => shift.id));
      return data.shifts
        .filter((shift) => shift.instructorId === instructorId && !today.has(shift.id) && data.punches.some((punch) => punch.shiftId === shift.id && !punch.blocked))
        .slice()
        .sort((a, b) => shiftInterval(b).start - shiftInterval(a).start)
        .slice(0, 4);
    },
    addShift({ instructorId, date, start, end, role }) {
      const error = validateShift({ date, start, end, role });
      if (error) return { ok: false, error };
      if (!find(instructorId)) return { ok: false, error: "Choose an instructor." };
      const shift = {
        id: `s_${String(idFactory()).slice(0, 8)}`,
        instructorId,
        date,
        start: start.slice(0, 5),
        end: end.slice(0, 5),
        role: String(role).trim().slice(0, 40),
        sample: false,
      };
      const clash = data.shifts.find((existing) => existing.instructorId === instructorId && shiftsOverlap(existing, shift));
      if (clash) return { ok: false, error: `That overlaps ${clash.role} on ${clash.date}.` };
      data.shifts.push(shift);
      commit();
      return { ok: true, shift };
    },
    deleteShift(id) {
      const before = data.shifts.length;
      data.shifts = data.shifts.filter((shift) => shift.id !== id);
      if (data.shifts.length === before) return false;
      commit();
      return true;
    },
    openPunch,
    lastAnchor(instructorId) {
      const list = data.punches.filter((punch) => punch.instructorId === instructorId && !punch.blocked && punch.onSite && !punch.managerOverride && punch.latitude != null && punch.longitude != null);
      const last = list[list.length - 1];
      if (!last) return null;
      return { latitude: last.latitude, longitude: last.longitude, at: last.at };
    },
    addPunch(fields) {
      const record = {
        id: idFactory(),
        sample: false,
        note: "",
        blocked: false,
        blockReason: "",
        onSite: false,
        managerOverride: false,
        distanceM: null,
        accuracyM: null,
        latitude: null,
        longitude: null,
        fixAgeMs: null,
        speedMps: null,
        shiftId: "",
        shiftDate: "",
        shiftStart: "",
        shiftEnd: "",
        shiftRole: "",
        timing: "",
        timingMinutes: null,
        placeName: "",
        address: "",
        ...fields,
      };
      data.punches.push(record);
      commit();
      return record;
    },
    setPunchAddress(id, address) {
      const punch = data.punches.find((item) => item.id === id);
      if (!punch || !address || punch.address) return null;
      punch.address = address;
      commit();
      return punch;
    },
    blockedFor(instructorId, now = nowFn()) {
      return data.punches
        .filter((punch) => punch.instructorId === instructorId && punch.blocked && sameDay(new Date(punch.at), now))
        .slice()
        .reverse();
    },
    whosIn(now = nowFn()) {
      return instructors().map((person) => {
        const punch = openPunch(person.id);
        if (!punch) return null;
        return {
          person,
          punch,
          shift: shiftById(punch.shiftId),
          elapsedMs: now.getTime() - new Date(punch.at).getTime(),
        };
      }).filter(Boolean);
    },
    weekReport(now = nowFn()) {
      const bounds = weekBounds(now);
      const rows = data.shifts.map((shift) => {
        const interval = shiftInterval(shift);
        if (!(interval.end > bounds.start && interval.start < bounds.end)) return null;
        return {
          shift,
          person: find(shift.instructorId),
          ...sessionFor(shift.id, now),
        };
      }).filter(Boolean).sort((a, b) => shiftInterval(a.shift).start - shiftInterval(b.shift).start);
      return { ...bounds, rows };
    },
    weekPunches(now = nowFn()) {
      const bounds = weekBounds(now);
      const ids = new Set(data.shifts.filter((shift) => {
        const interval = shiftInterval(shift);
        return interval.end > bounds.start && interval.start < bounds.end;
      }).map((shift) => shift.id));
      return data.punches.filter((punch) => ids.has(punch.shiftId) && new Date(punch.at).getTime() <= now.getTime());
    },
  };
}
