import { peekAddress, reverseGeocode } from "./geocode.js";
import { pinsMatch } from "./pin.js";
import { createStore } from "./store.js";
import {
  assessLocation,
  blockReasonLabel,
  buildCsv,
  cleanName,
  clockFace,
  esc,
  formatDistance,
  formatDuration,
  formatExact,
  formatLongDate,
  formatTime,
  formatShiftSpan,
  greeting,
  jamaicaInstant,
  initials,
  parts,
  planPunch,
  punchCopy,
  punchPlaceLine,
  mapsLink,
  timingLabel,
  ymdKey,
} from "./logic.js";

const cfg = window.FITLIFE_CLOCK;
if (!cfg || !cfg.gym || !Array.isArray(cfg.instructors)) {
  throw new Error("config.js did not load.");
}

const store = createStore(cfg);
const view = document.getElementById("view");
const live = document.getElementById("live");

const state = {
  screen: "pick",
  instructorId: null,
  pendingName: "",
  pin: "",
  pinMode: "enter",
  draftPin: "",
  managerPin: "",
  notice: null,
  noticeTone: "bad",
  busy: false,
  fails: 0,
  lockUntil: 0,
  managerFails: 0,
  managerLockUntil: 0,
  confirm: null,
  here: null,
  fix: null,
  locSeq: 0,
  shiftId: null,
  deleteArmed: null,
  resetArmed: false,
  shake: false,
};

const HASHES = {
  pick: "#/",
  pin: "#/pin",
  clock: "#/clock",
  confirm: "#/confirm",
  consent: "#/consent",
  me: "#/me",
  "manager-pin": "#/manager-pin",
  manager: "#/manager",
};

let depth = 0;
let epoch = 1;

function person() {
  return store.find(state.instructorId);
}

function locked(until) {
  return until && Date.now() < until;
}

function backButton(label = "Back") {
  return `<button type="button" class="text-btn back" data-action="back"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6.5L9 12l5.5 5.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>${esc(label)}</button>`;
}

function remember(mode) {
  if (mode === "push") depth += 1;
  const data = {
    app: true,
    epoch,
    depth,
    screen: state.screen,
    instructorId: state.instructorId,
    pinMode: state.pinMode,
    pendingName: state.pendingName,
    shiftId: state.shiftId,
    confirm: state.confirm,
  };
  const url = HASHES[state.screen] || "#/";
  if (mode === "push") history.pushState(data, "", url);
  else history.replaceState(data, "", url);
}

function show(screen, mode) {
  state.screen = screen;
  state.shake = false;
  if (screen === "pin" || screen === "manager-pin") {
    state.pin = "";
    state.managerPin = "";
  }
  if (screen === "clock") {
    state.pin = "";
    state.notice = null;
    state.fix = null;
    state.locSeq += 1;
    const who = person();
    if (who) state.shiftId = store.defaultShiftId(who.id, new Date());
  }
  remember(mode);
  render();
  if (screen === "clock") previewHere();
}

function applyHistory(data) {
  state.screen = data.screen || "pick";
  state.instructorId = data.instructorId || null;
  state.pinMode = data.pinMode || "enter";
  state.pendingName = data.pendingName || "";
  state.shiftId = data.shiftId || null;
  state.confirm = data.confirm || null;
  state.pin = "";
  state.managerPin = "";
  state.notice = null;
  state.busy = false;
  state.shake = false;
  state.fix = null;
  state.locSeq += 1;
  depth = data.depth || 0;
  render();
  if (state.screen === "clock") previewHere();
}

function goBack() {
  const current = history.state;
  if (current && current.app && current.epoch === epoch && current.depth > 0) {
    history.back();
    return;
  }
  state.screen = "pick";
  state.notice = null;
  depth = 0;
  remember("replace");
  render();
}

function home(signOut) {
  if (signOut) {
    store.clearSession();
    state.instructorId = null;
    state.shiftId = null;
    state.pendingName = "";
  }
  const steps = (history.state && history.state.app && history.state.depth) || 0;
  if (steps > 0) history.go(-steps);
  else {
    state.screen = "pick";
    depth = 0;
    remember("replace");
    render();
  }
}

window.addEventListener("popstate", (event) => {
  const data = event.state;
  if (!data || !data.app || data.epoch !== epoch) {
    state.screen = "pick";
    state.instructorId = null;
    state.confirm = null;
    state.pin = "";
    state.notice = null;
    depth = 0;
    remember("replace");
    render();
    return;
  }
  applyHistory(data);
  if (state.resumePunch && state.screen === "clock" && person() && store.consentCurrent(person().id)) {
    const action = state.resumePunch;
    state.resumePunch = null;
    punch(action);
  }
});

function render() {
  const titles = {
    pick: "Who's clocking in · FitLife",
    pin: "Enter PIN · FitLife",
    clock: "Clock · FitLife",
    confirm: "Confirmed · FitLife",
    consent: "Consent · FitLife",
    me: "My data · FitLife",
    "manager-pin": "Manager · FitLife",
    manager: "Who's in · FitLife",
  };
  document.title = titles[state.screen] || "FitLife clock-in";
  view.dataset.screen = state.screen;
  view.innerHTML = `<div class="screen">${screens[state.screen]()}</div>`;
  paintClock();
  if (live) live.textContent = state.notice || "";
}

const screens = {
  pick: renderPick,
  pin: renderPin,
  clock: renderClock,
  confirm: renderConfirm,
  consent: renderConsent,
  me: renderMine,
  "manager-pin": renderManagerPin,
  manager: renderManager,
};

function renderPick() {
  const people = store.instructors().map((item) => {
    const open = store.openPunch(item.id);
    const meta = open ? `On the clock since ${formatTime(new Date(open.at))}` : "Off the clock";
    return `<button type="button" class="person${open ? " on" : ""}" data-action="pick" data-id="${esc(item.id)}">
      <span class="avatar" aria-hidden="true">${esc(initials(item.name))}</span>
      <span class="person-copy">
        <span class="person-name">${esc(item.name)}</span>
        <span class="person-meta">${esc(meta)}</span>
      </span>
      <svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
    </button>`;
  }).join("");

  const pins = cfg.instructors.map((item) => `<li><span>${esc(item.name)}</span><b>${esc(item.pin)}</b></li>`).join("");
  const resetLabel = state.resetArmed ? "Tap again to reset this phone" : "Reset sample data";

  return `<p class="eyebrow">FitLife</p>
    <h1>Who's clocking in?</h1>
    <p class="lede">Pick your name, or type it. Then enter the 4-digit PIN.</p>
    ${banner()}
    <div class="stack">${people}</div>
    <form class="name-form" data-action="type-name">
      <label for="typed-name">Or type a name</label>
      <input id="typed-name" name="person" maxlength="40" autocomplete="name" autocapitalize="words" placeholder="Sample name" enterkeyhint="done">
      <button type="submit" class="btn ghost">Continue with this name</button>
    </form>
    <aside class="note">
      <p class="note-kicker">Demo info</p>
      <ul>${pins}<li><span>Manager view</span><b>${esc(cfg.managerPin)}</b></li></ul>
      <p>These names are fictional. A new name keeps the first PIN you enter, on this phone only. The studio pin is FitLife @ Princess, 18.410029, -78.267653, within 150 m. Clock-in uses that pin straight away. A manager can change it. Reset sample data puts the default pin back. Manager test override, behind the manager PIN, logs a failed studio check as Manager override.</p>
      <button type="button" class="text-btn" data-action="reset">${esc(resetLabel)}</button>
    </aside>`;
}

function renderPin() {
  const creating = state.pinMode !== "enter";
  const who = state.pinMode === "enter" ? person() : null;
  const title = who ? who.name : state.pendingName;
  const lede = state.pinMode === "confirm-new"
    ? "Enter the same PIN again."
    : state.pinMode === "create"
      ? "Choose a 4-digit PIN. It stays on this phone for the demo."
      : "Enter the 4-digit PIN from the demo note.";
  return `${backButton("Back")}
    <h1>${esc(title)}</h1>
    <p class="lede">${lede}</p>
    ${banner()}
    ${pinDots(state.pin)}
    ${keypad("digit")}
    <p class="fine center">PINs in this demo are samples, shown on the sign-in screen.</p>`;
}

function renderManagerPin() {
  return `${backButton("Back")}
    <p class="eyebrow">Office</p>
    <h1>Manager view</h1>
    <p class="lede">Enter the manager PIN to see who's in and this week's hours.</p>
    ${banner()}
    ${pinDots(state.managerPin)}
    ${keypad("manager-digit")}
    <aside class="note slim"><p class="note-kicker">Demo info</p><p>Manager PIN <b>${esc(cfg.managerPin)}</b></p></aside>`;
}

function pinDots(value) {
  const dots = [0, 1, 2, 3].map((i) => `<span class="${i < value.length ? "on" : ""}"></span>`).join("");
  return `<div class="dots${state.shake ? " shake" : ""}" aria-hidden="true">${dots}</div>
    <p class="sr" aria-live="polite">${value.length} of 4 digits</p>`;
}

function keypad(action) {
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "back", "0", "ok"];
  return `<div class="pad">${keys.map((key) => {
    if (key === "back") {
      return `<button type="button" class="key ghost" data-action="${action}-back" aria-label="Delete digit"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H8l-5-6 5-6z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M11 10l4 4M15 10l-4 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>`;
    }
    if (key === "ok") {
      return `<button type="button" class="key go" data-action="${action}-ok">OK</button>`;
    }
    return `<button type="button" class="key" data-action="${action}" data-key="${key}">${key}</button>`;
  }).join("")}</div>`;
}

function renderClock() {
  const who = person();
  if (!who) return "";
  const now = new Date();
  const open = store.openPunch(who.id);
  const face = clockFace(now);
  const shifts = store.shiftsFor(who.id, now);
  const selectedId = open?.shiftId || state.shiftId;
  const selected = shifts.find((shift) => shift.id === selectedId) || store.shiftById(selectedId);
  const completed = selected ? store.shiftCompleted(selected.id) : false;
  const action = open ? "out" : "in";
  const blockedChoice = !open && (!selected || completed);
  const label = open ? "Clock out" : "Clock in";
  let since = `<p class="status-line muted-line">Off the clock</p>`;
  if (open) {
    since = `<p class="status-line"><span class="pulse" aria-hidden="true"></span> On the clock since ${esc(formatExact(open.at))} · <span data-elapsed-from="${esc(open.at)}">${esc(formatDuration(Date.now() - new Date(open.at).getTime()))}</span></p>`;
  }
  const help = !store.getGym()
    ? "The studio pin is not set, so clock-in is blocked. A manager saves the coordinates, or turns on the test override."
    : open
      ? "Clock out is checked against the studio pin too."
      : !selected
        ? "No shift is on your schedule for today. A manager adds one."
        : completed
          ? "That shift already has a clock-in and a clock-out."
          : "Clock-in is saved against the shift you select, and only from inside the studio pin.";
  const overrideNote = store.getManagerOverride()
    ? `<p class="banner bad" role="status">Manager test override is on. A punch that fails the studio check is saved as Manager override, not as time at the gym.</p>`
    : "";
  return `<div class="row-between">
      ${backButton("Back")}
      <button type="button" class="text-btn" data-action="switch">Switch name</button>
    </div>
    <p class="eyebrow">${esc(greeting(now))}</p>
    <h1>${esc(who.name)}</h1>
    ${banner()}
    ${overrideNote}
    <section class="clock-card">
      <p class="clock-date">${esc(formatLongDate(now))}</p>
      <p class="face" aria-hidden="true"><span class="hm">${esc(face.hm)}</span><span class="sec">${esc(face.sec)}</span><span class="ampm">${esc(face.ampm)}</span></p>
      <p class="face-caption">Jamaica time</p>
      ${since}
    </section>
    ${shiftList(shifts, selectedId, Boolean(open))}
    ${locationCard()}
    <button type="button" class="go ${action}${state.busy ? " busy" : ""}" data-action="punch" data-punch="${action}" ${state.busy || blockedChoice ? "disabled" : ""} aria-busy="${state.busy ? "true" : "false"}">
      ${state.busy ? `<span class="spinner" aria-hidden="true"></span>` : ""}
      <span class="go-kicker">${state.busy ? "Please wait" : open ? "End the shift" : "Start the shift"}</span>
      <span class="go-label">${state.busy ? "Checking location…" : label}</span>
    </button>
    <p class="fine center">${esc(help)}</p>
    <p class="fine center"><button type="button" class="text-btn" data-action="mine">My data</button></p>
    ${shiftHistory("Today", shifts, now)}
    ${shiftHistory("Recent", store.recentShifts(who.id, now), now)}
    ${blockedList(store.blockedFor(who.id, now))}`;
}

function shiftList(shifts, selectedId, locked) {
  if (!shifts.length) {
    return `<section class="shift-block"><h2>Today's shift</h2><p class="empty">Nothing is scheduled for today.</p></section>`;
  }
  const items = shifts.map((shift) => {
    const done = store.shiftCompleted(shift.id);
    const selected = shift.id === selectedId;
    const body = `<span class="person-copy">
        <span class="person-name">${esc(shift.role)}</span>
        <span class="person-meta">${esc(formatShiftSpan(shift))}</span>
      </span>
      ${done ? `<span class="pill">Completed</span>` : selected ? `<span class="pill on">Selected</span>` : ""}`;
    if (done || locked) {
      return `<div class="shift-card${selected ? " selected" : ""}">${body}</div>`;
    }
    return `<button type="button" class="shift-card${selected ? " selected" : ""}" data-action="select-shift" data-id="${esc(shift.id)}" aria-pressed="${selected ? "true" : "false"}">${body}</button>`;
  }).join("");
  return `<section class="shift-block"><h2>Today's shift</h2><div class="stack">${items}</div></section>`;
}

function shiftHistory(title, shifts, now) {
  const cards = shifts.map((shift) => shiftCard(shift, now)).filter(Boolean);
  if (!cards.length) {
    if (title !== "Today") return "";
    return `<section class="log-block"><h2>${esc(title)}</h2><p class="empty">No clock-ins yet today.</p></section>`;
  }
  return `<section class="log-block"><h2>${esc(title)}</h2><div class="stack">${cards.join("")}</div></section>`;
}

function shiftCard(shift, now) {
  const session = store.sessionFor(shift.id, now);
  if (!session.inn && !session.out) return "";
  const hours = session.visitMs == null
    ? ""
    : `<p class="hours">Hours this shift · ${session.open ? `<span data-elapsed-from="${esc(session.inn.at)}">${esc(formatDuration(session.visitMs))}</span>` : esc(formatDuration(session.visitMs))}</p>`;
  return `<article class="shift-card static">
    <p class="person-name">${esc(shift.role)}</p>
    <p class="person-meta">${esc(formatShiftSpan(shift))}</p>
    <p class="exact-line"><span>In</span> ${esc(formatExact(session.inn.at))}</p>
    <p class="exact-line"><span>Out</span> ${session.out ? esc(formatExact(session.out.at)) : "Still in"}</p>
    ${whereDetail(session.inn)}
    ${session.out ? whereDetail(session.out) : ""}
    ${hours}
  </article>`;
}

function whereDetail(punch) {
  if (!punch) return "";
  const extra = [];
  if (punch.sample) extra.push("Sample");
  if (punch.managerOverride) extra.push("Manager override");
  if (punch.timing) extra.push(timingLabel(punch.timing, punch.timingMinutes));
  const map = mapsLink(punch.latitude, punch.longitude);
  return `<p class="meta-line">${esc(punchPlaceLine(punch))}${extra.length ? ` · ${esc(extra.join(" · "))}` : ""}</p>${map ? `<a class="map" href="${esc(map)}" target="_blank" rel="noopener noreferrer">Map of this fix</a>` : ""}`;
}

function blockedList(rows) {
  if (!rows.length) return "";
  const items = rows.map((punch) => `<li class="blocked">
      <span class="when">${esc(formatExact(punch.at))}</span>
      <span class="what">${punch.action === "in" ? "Clock-in blocked" : "Clock-out blocked"}</span>
      <span class="meta">${esc(punchPlaceLine(punch))}</span>
    </li>`).join("");
  return `<section class="log-block"><h2>Blocked attempts</h2><ol class="log">${items}</ol></section>`;
}

function herePlaceName(here, gym) {
  if (!here || here.checking || !gym) return "";
  const inside = here.onSite || (here.distanceM != null && here.distanceM <= gym.radiusMeters && here.reason !== "low-accuracy" && here.reason !== "stale" && here.reason !== "jump");
  if (here.latitude == null) return "";
  return inside ? gym.name : "Outside studio";
}

function locationCard() {
  const gym = store.getGym();
  const here = state.here;
  const checking = Boolean(here && here.checking);
  const placeName = herePlaceName(here, gym);
  const address = here && here.address
    ? here.address
    : here && here.latitude != null
      ? `${Number(here.latitude).toFixed(5)}, ${Number(here.longitude).toFixed(5)}`
      : "";
  let line = "Checking where this phone is…";
  if (!gym) line = "Studio pin is not set. A manager saves the coordinates, or turns on the test override.";
  else if (!checking && placeName) {
    line = `You are at ${placeName}${address ? `, ${address}` : ""}${here.distanceM != null ? `, ${formatDistance(here.distanceM)} from pin` : ""}${here.accuracyM != null ? `, accuracy ${Math.round(here.accuracyM)} m` : ""}.`;
  } else if (!checking) line = "This phone has not shared a location yet.";
  const href = here && here.latitude != null ? mapsLink(here.latitude, here.longitude) : "";
  const map = href
    ? `<a class="map" href="${esc(href)}" target="_blank" rel="noopener noreferrer">Map of this fix</a>`
    : gym
      ? `<a class="map" href="https://www.google.com/maps?q=${gym.latitude},${gym.longitude}" target="_blank" rel="noopener noreferrer">Studio pin</a>`
      : "";
  const tone = placeName && gym && placeName === gym.name ? "over" : "strict";
  const kicker = gym ? `${gym.name} · ${gym.radiusMeters} m` : "Studio pin not set";
  return `<section class="loc ${tone}${checking ? " checking" : ""}">
    <div class="loc-top">
      <p class="loc-kicker">${esc(kicker)}</p>
      ${gym ? `<button type="button" class="text-btn" data-action="locate">Refresh</button>` : ""}
    </div>
    <p class="loc-line">${checking ? `<span class="spinner sm" aria-hidden="true"></span>` : ""}${esc(line)}</p>
    ${map}
  </section>`;
}

function renderConfirm() {
  const card = state.confirm;
  if (!card) return "";
  const face = clockFace(new Date(card.at));
  const mark = card.ok
    ? `<div class="mark ok" aria-hidden="true"><svg viewBox="0 0 24 24"><path class="draw" d="M5 12.5l4.2 4.2L19 7.5" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></div>`
    : `<div class="mark bad" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg></div>`;
  const visit = card.visit ? `<p class="visit">Hours this shift · ${esc(card.visit)}</p>` : "";
  const shiftLine = card.shiftLine ? `<p class="person-meta">${esc(card.shiftLine)}</p>` : "";
  return `<div class="confirm">
      ${backButton("Back")}
      ${mark}
      <p class="eyebrow">${esc(card.who)}</p>
      <h1>${esc(card.title)}</h1>
      <p class="exact">${esc(formatExact(card.at))}</p>
      ${shiftLine}
      <p class="face confirm-face" aria-hidden="true"><span class="hm">${esc(face.hm)}</span><span class="ampm">${esc(face.ampm)}</span></p>
      <p class="lede">${esc(card.placeLine || card.detail)}</p>
      ${card.placeLine ? `<p class="fine">${esc(card.detail)}</p>` : ""}
      ${visit}
      <button type="button" class="btn primary" data-action="back">Back to the clock</button>
    </div>`;
}

function renderConsent() {
  const gym = store.getGym();
  const place = gym ? `${gym.name}, within ${gym.radiusMeters} m` : "the studio";
  return `${backButton("Not now")}
    <p class="eyebrow">Before you clock in</p>
    <h1>Location and your records</h1>
    <p class="lede">Policy ${esc(cfg.policy.version)}, effective ${esc(cfg.policy.effective)}. This is a template for a lawyer to review before real use.</p>
    <ul class="plain">
      <li>Your phone will ask for location after you accept. That reading happens only when you tap Clock in or Clock out.</li>
      <li>It is used to see if you are at ${esc(place)}. The app does not follow you during the day.</li>
      <li>We keep your name, a hashed PIN, punch times, and that location result for attendance and payroll. Managers can see them.</li>
      <li>You can export your records and ask for a correction under My data.</li>
    </ul>
    <p class="fine"><a href="privacy/">Privacy notice</a> · <a href="terms/">Terms of use</a></p>
    <label class="check">
      <input type="checkbox" id="agree">
      <span>I agree to the privacy notice and the terms, and to a location check only when I clock in or out.</span>
    </label>
    <button type="button" class="btn primary" data-action="accept" disabled>Accept and continue</button>`;
}

function renderMine() {
  const who = person();
  if (!who) {
    return `${backButton("Back")}<h1>My data</h1><p class="empty">Sign in with your PIN to see your records.</p>`;
  }
  const rows = store.myPunches(who.id);
  const consent = store.consentFor(who.id);
  const list = rows.length
    ? rows.map((punch) => `<article class="shift-card static">
        <p class="exact-line"><span>${punch.action === "in" ? "In" : "Out"}</span> ${esc(formatExact(punch.at))}</p>
        <p class="meta-line">${esc(punchPlaceLine(punch))}</p>
        ${punch.original ? `<p class="fine">Original time kept: ${esc(formatExact(punch.original.at))}</p>` : ""}
        <form class="shift-form" data-action="correct" data-punch="${esc(punch.id)}">
          <label for="fix-${esc(punch.id)}">Ask for a correction</label>
          <input id="fix-${esc(punch.id)}" name="message" maxlength="500" placeholder="What is wrong, and what it should say" required>
          <button type="submit" class="btn ghost">Send to a manager</button>
        </form>
      </article>`).join("")
    : `<p class="empty">No records yet. After you clock in, they show up here.</p>`;
  return `${backButton("Back")}
    <p class="eyebrow">${esc(who.name)}</p>
    <h1>My data</h1>
    <p class="lede">These are the attendance records stored on this phone. Policy ${esc(cfg.policy.version)}${consent ? `, accepted ${esc(formatExact(consent.at))}` : ""}.</p>
    <button type="button" class="btn ghost" data-action="export-mine">Export my records</button>
    <div class="stack">${list}</div>`;
}

function gymForm() {
  const gym = store.getGym();
  return `<section class="override-panel">
      <p class="note-kicker">Studio pin</p>
      <p class="fine">Clock-in uses FitLife @ Princess (18.410029, -78.267653) within 150 m, with no extra setup. Change the pin here if you need to. Reset sample data on the sign-in screen restores that default.</p>
      <form class="shift-form" data-action="save-gym">
        <label for="gym-name">Name</label>
        <input id="gym-name" name="name" maxlength="80" value="${esc(gym ? gym.name : "FitLife Studio")}">
        <label for="gym-lat">Latitude</label>
        <input id="gym-lat" name="latitude" inputmode="decimal" value="${gym ? esc(gym.latitude) : ""}" required>
        <label for="gym-lng">Longitude</label>
        <input id="gym-lng" name="longitude" inputmode="decimal" value="${gym ? esc(gym.longitude) : ""}" required>
        <label for="gym-radius">Radius in metres</label>
        <input id="gym-radius" name="radiusMeters" type="number" min="20" max="5000" step="1" value="${gym ? esc(gym.radiusMeters) : ""}" required>
        <button type="submit" class="btn primary">Save studio pin</button>
      </form>
    </section>`;
}

function renderManager() {
  const now = new Date();
  const inside = store.whosIn(now);
  const week = store.weekReport(now);
  const overrideOn = store.getManagerOverride();
  const who = inside.length
    ? inside.map((row) => {
      const where = row.punch.managerOverride
        ? "Manager override"
        : row.punch.onSite
          ? "At the studio"
          : "Not at the studio";
      const role = row.punch.shiftRole || (row.shift && row.shift.role) || "Shift";
      const flag = row.punch.timing ? timingLabel(row.punch.timing, row.punch.timingMinutes) : "";
      return `<li>
        <span class="avatar sm" aria-hidden="true">${esc(initials(row.person.name))}</span>
        <span class="person-copy">
          <span class="person-name">${esc(row.person.name)}</span>
          <span class="person-meta">In ${esc(formatExact(row.punch.at))}</span>
          <span class="person-meta">${esc(punchPlaceLine(row.punch))}</span>
          <span class="person-meta">${esc(role)}${flag ? ` · ${esc(flag)}` : ""} · <span data-elapsed-from="${esc(row.punch.at)}">${esc(formatDuration(row.elapsedMs))}</span> · ${esc(where)}</span>
        </span>
      </li>`;
    }).join("")
    : `<li class="empty-row">Nobody is clocked in.</li>`;

  const rows = week.rows.map((row) => {
    const personName = row.person ? row.person.name : "Instructor";
    const hours = row.visitMs == null ? "No punch yet" : formatDuration(row.visitMs);
    const live = row.open && row.inn
      ? ` data-elapsed-from="${esc(row.inn.at)}"`
      : "";
    const inn = row.inn ? `In ${formatExact(row.inn.at)}` : "No clock-in";
    const out = row.out ? `Out ${formatExact(row.out.at)}` : row.open ? "Still in" : "No clock-out";
    const flag = [row.inn && row.inn.timing ? timingLabel(row.inn.timing, row.inn.timingMinutes) : "", row.out && row.out.timing ? timingLabel(row.out.timing, row.out.timingMinutes) : ""].filter((item) => item && item !== "On time").join(" · ");
    const armed = state.deleteArmed === row.shift.id;
    return `<li class="shift-row">
      <span class="person-copy">
        <span class="person-name">${esc(personName)} · ${esc(row.shift.role)}</span>
        <span class="person-meta">${esc(formatShiftSpan(row.shift))}</span>
        <span class="person-meta">${esc(inn)}</span>
        <span class="person-meta">${row.inn ? esc(punchPlaceLine(row.inn)) : ""}</span>
        <span class="person-meta">${esc(out)}${flag ? ` · ${esc(flag)}` : ""}</span>
        <span class="person-meta">${row.out ? esc(punchPlaceLine(row.out)) : ""}</span>
      </span>
      <b${live}>${esc(row.open && row.inn ? formatDuration(row.visitMs) : hours)}</b>
      <button type="button" class="text-btn danger" data-action="delete-shift" data-id="${esc(row.shift.id)}">${armed ? "Confirm delete" : "Delete"}</button>
    </li>`;
  }).join("");

  const options = store.instructors().map((person) => `<option value="${esc(person.id)}">${esc(person.name)}</option>`).join("");
  return `<div class="row-between">
      ${backButton("Back")}
      <button type="button" class="text-btn" data-action="lock-manager">Lock</button>
    </div>
    <p class="eyebrow">Manager</p>
    <h1>Who's in</h1>
    <p class="lede">Times are Jamaica time. Hours are clock-out minus clock-in for each shift.</p>
    ${banner()}
    <section class="override-panel${overrideOn ? " on" : ""}">
      <p class="note-kicker">Manager test override</p>
      <label class="switch">
        <span class="switch-ui">
          <input type="checkbox" data-action="manager-override" ${overrideOn ? "checked" : ""}>
          <span class="track" aria-hidden="true"></span>
        </span>
        <span>
          <strong>${overrideOn ? "On — not a studio check" : "Off — studio check required"}</strong>
          <small>Only for demonstrating this app away from the gym. Punches that need it are logged as Manager override and are not treated as on-site. Instructors cannot turn this on.</small>
        </span>
      </label>
    </section>
    ${gymForm()}
    <h2 class="sub">Correction requests</h2>
    ${correctionList()}
    <h2 class="sub">Manager audit log</h2>
    ${auditList()}
    <h2 class="sub">On the clock</h2>
    <ol class="roster">${who}</ol>
    <h2 class="sub">Shifts this week</h2>
    <p class="fine">${esc(week.label)} · hours worked per shift</p>
    <ol class="roster hours">${rows || `<li class="empty-row">No shifts this week.</li>`}</ol>
    <h2 class="sub">Add a shift</h2>
    <form class="shift-form" data-action="add-shift">
      <label for="shift-person">Instructor</label>
      <select id="shift-person" name="instructorId">${options}</select>
      <label for="shift-date">Date</label>
      <input id="shift-date" name="date" type="date" value="${esc(ymdKey(now))}" required>
      <div class="time-row">
        <label>Start <input name="start" type="time" value="09:00" required></label>
        <label>End <input name="end" type="time" value="13:00" required></label>
      </div>
      <label for="shift-role">Class or role</label>
      <input id="shift-role" name="role" maxlength="40" placeholder="Yoga" required>
      <button type="submit" class="btn primary">Add shift</button>
    </form>
    <button type="button" class="btn ghost" data-action="csv">Download this week's clock-ins (CSV)</button>`;
}

function banner() {
  if (!state.notice) return "";
  return `<p class="banner ${state.noticeTone === "ok" ? "ok" : "bad"}" role="alert">${esc(state.notice)}</p>`;
}

function paintClock() {
  const node = document.getElementById("live-clock");
  const face = clockFace(new Date());
  if (node) {
    node.textContent = `${face.hm} ${face.ampm}`;
    node.dateTime = new Date().toISOString();
  }
  const hm = view.querySelector(".clock-card .hm");
  const sec = view.querySelector(".clock-card .sec");
  const ampm = view.querySelector(".clock-card .ampm");
  if (hm) hm.textContent = face.hm;
  if (sec) sec.textContent = face.sec;
  if (ampm) ampm.textContent = face.ampm;
  const date = view.querySelector(".clock-date");
  if (date) date.textContent = formatLongDate(new Date());
  view.querySelectorAll("[data-elapsed-from]").forEach((el) => {
    const from = new Date(el.getAttribute("data-elapsed-from")).getTime();
    el.textContent = formatDuration(Date.now() - from);
  });
  view.querySelectorAll("[data-live-total]").forEach((el) => {
    const closed = Number(el.getAttribute("data-closed-ms")) || 0;
    const from = new Date(el.getAttribute("data-count-from")).getTime();
    el.textContent = formatDuration(closed + (Date.now() - from));
  });
}

function correctionList() {
  const items = store.openCorrections();
  if (!items.length) return `<p class="empty">No open correction requests.</p>`;
  return `<div class="stack">${items.map((item) => {
    const who = store.find(item.instructorId);
    const punch = store.punches().find((row) => row.id === item.punchId);
    return `<form class="shift-form" data-action="amend" data-punch="${esc(item.punchId)}">
      <p><strong>${esc(who ? who.name : "Instructor")}</strong></p>
      <p class="fine">${punch ? esc(punchPlaceLine(punch)) : "Record"} · ${esc(item.message)}</p>
      <label>Corrected time <input name="when" type="datetime-local" required></label>
      <label>Reason for the change <input name="reason" maxlength="500" required placeholder="Why the original was wrong"></label>
      <button type="submit" class="btn primary">Save amendment</button>
    </form>`;
  }).join("")}</div>`;
}

function auditList() {
  const rows = store.audits();
  if (!rows.length) return `<p class="empty">No manager actions yet.</p>`;
  return `<ol class="log">${rows.slice(0, 12).map((row) => `<li>
      <span class="when">${esc(formatExact(row.at))}</span>
      <span class="what">${esc(row.action)}</span>
      <span class="meta">${esc(row.detail || "")}</span>
    </li>`).join("")}</ol>`;
}

function fillAddress(id, lat, lon) {
  reverseGeocode(lat, lon).then((address) => {
    if (!address) return;
    const updated = store.setPunchAddress(id, address);
    if (!updated) return;
    if (state.confirm && state.confirm.punchId === id) state.confirm.placeLine = punchPlaceLine(updated);
    const typing = document.activeElement && document.activeElement.closest && document.activeElement.closest("input, textarea, select");
    if (!typing && ["clock", "confirm", "me", "manager"].includes(state.screen)) render();
  });
}

async function previewHere() {
  const seq = ++state.locSeq;
  state.here = { checking: true };
  if (state.screen === "clock") render();
  const loc = await readLocation(8000);
  if (seq !== state.locSeq || state.screen !== "clock") return;
  const gym = store.getGym();
  const who = person();
  const assessment = assessLocation({
    fix: loc,
    gym,
    anchor: who ? store.lastAnchor(who.id) : null,
    now: new Date(),
    rules: cfg.location,
  });
  const cached = assessment.latitude != null ? peekAddress(assessment.latitude, assessment.longitude) : "";
  state.here = { checking: false, ...assessment, address: cached };
  if (state.screen === "clock") render();
  if (!cached && assessment.latitude != null) {
    const address = await reverseGeocode(assessment.latitude, assessment.longitude);
    if (seq !== state.locSeq) return;
    state.here = { ...state.here, address: address || "" };
    if (state.screen === "clock") render();
  }
}

function readLocation(timeoutMs) {
  if (!("geolocation" in navigator)) {
    return Promise.resolve({ ok: false, reason: "unsupported" });
  }
  return new Promise((resolve) => {
    let done = false;
    const finish = (value) => {
      if (done) return;
      done = true;
      resolve(value);
    };
    const timer = setTimeout(() => finish({ ok: false, reason: "timeout" }), timeoutMs + 400);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        clearTimeout(timer);
        finish({
          ok: true,
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : null,
          timestamp: Number.isFinite(pos.timestamp) ? pos.timestamp : Date.now(),
        });
      },
      (err) => {
        clearTimeout(timer);
        finish({ ok: false, reason: err && err.code === 1 ? "denied" : "unavailable" });
      },
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 0 },
    );
  });
}

function pushDigit(manager, digit) {
  if (manager ? locked(state.managerLockUntil) : locked(state.lockUntil)) {
    state.notice = "Too many tries. Wait a few seconds.";
    state.noticeTone = "bad";
    state.shake = true;
    render();
    return;
  }
  if (state.busy) return;
  if (manager) {
    if (state.managerPin.length >= 4) return;
    state.managerPin += digit;
  } else {
    if (state.pin.length >= 4) return;
    state.pin += digit;
  }
  state.notice = null;
  state.shake = false;
  render();
  const value = manager ? state.managerPin : state.pin;
  if (value.length === 4) {
    window.setTimeout(() => (manager ? submitManager() : submitPin()), 160);
  }
}

function backDigit(manager) {
  if (manager) state.managerPin = state.managerPin.slice(0, -1);
  else state.pin = state.pin.slice(0, -1);
  state.notice = null;
  state.shake = false;
  render();
}

function failPin(manager) {
  const id = manager ? "manager" : (person()?.id || "pin");
  const row = store.registerFail(id);
  state.pin = "";
  state.managerPin = "";
  state.notice = row.until && row.until > Date.now()
    ? "Too many tries. Wait 60 seconds, then try again."
    : "That PIN doesn't match.";
  state.noticeTone = "bad";
  state.shake = true;
  render();
}

function lockedOut(id) {
  const left = store.lockRemaining(id);
  if (!left) return false;
  state.notice = `Too many tries. Wait ${Math.ceil(left / 1000)} seconds.`;
  state.noticeTone = "bad";
  state.shake = true;
  render();
  return true;
}

function submitPin() {
  if (state.busy || state.screen !== "pin") return;
  if (locked(state.lockUntil)) {
    state.notice = "Too many tries. Wait a few seconds.";
    state.noticeTone = "bad";
    render();
    return;
  }
  if (state.pin.length < 4) return;
  if (state.pinMode === "create") {
    state.draftPin = state.pin;
    state.pin = "";
    state.pinMode = "confirm-new";
    state.notice = null;
    render();
    return;
  }
  if (state.pinMode === "confirm-new") {
    if (state.pin !== state.draftPin) {
      state.pinMode = "create";
      state.draftPin = "";
      state.pin = "";
      state.notice = "Those PINs didn't match. Choose it again.";
      state.noticeTone = "bad";
      state.shake = true;
      render();
      return;
    }
    const created = store.addCustom(state.pendingName, state.pin);
    store.setSession(created.id);
    state.instructorId = created.id;
    state.fails = 0;
    show("clock", "push");
    return;
  }
  const who = person();
  if (!who || lockedOut(who.id)) return;
  if (!pinsMatch(state.pin, who)) {
    failPin(false);
    return;
  }
  store.clearLock(who.id);
  store.setSession(who.id);
  state.fails = 0;
  show("clock", "push");
}

function submitManager() {
  if (state.screen !== "manager-pin") return;
  if (locked(state.managerLockUntil)) return;
  if (state.managerPin.length < 4) return;
  if (lockedOut("manager")) return;
  if (!pinsMatch(state.managerPin, { id: "manager", pin: cfg.managerPin })) {
    failPin(true);
    return;
  }
  store.clearLock("manager");
  store.setManager();
  state.managerFails = 0;
  state.managerPin = "";
  state.notice = null;
  show("manager", "push");
}

function openNamed(raw) {
  const name = cleanName(raw);
  if (name.length < 2) {
    state.notice = "Type a name with at least 2 letters.";
    state.noticeTone = "bad";
    render();
    return;
  }
  const existing = store.findByName(name);
  state.notice = null;
  state.pin = "";
  state.shake = false;
  if (existing) {
    state.instructorId = existing.id;
    state.pinMode = "enter";
    state.pendingName = "";
  } else {
    state.pendingName = name;
    state.instructorId = null;
    state.pinMode = "create";
    state.draftPin = "";
  }
  show("pin", "push");
}

function snapshotShift(punch) {
  if (!punch?.shiftId || !punch.shiftDate) return null;
  return {
    id: punch.shiftId,
    instructorId: punch.instructorId,
    date: punch.shiftDate,
    start: punch.shiftStart,
    end: punch.shiftEnd,
    role: punch.shiftRole,
  };
}

function chosenShift(who, action) {
  const open = store.openPunch(who.id);
  if (action === "out") return (open && store.shiftById(open.shiftId)) || snapshotShift(open);
  return store.shiftById(state.shiftId);
}

function finishPunch(who, action, plan, at, open) {
  const shift = plan.shift;
  const reading = plan.assessment || {};
  const gym = store.getGym();
  const placeName = plan.onSite ? ((gym && gym.name) || "Studio") : "Outside studio";
  const saved = store.addPunch({
    instructorId: who.id,
    instructorName: who.name,
    action,
    at: at.toISOString(),
    blocked: !plan.allow,
    blockReason: plan.allow ? "" : plan.reason,
    onSite: Boolean(plan.onSite),
    managerOverride: Boolean(plan.managerOverride),
    placeName,
    address: reading.latitude != null ? peekAddress(reading.latitude, reading.longitude) : "",
    distanceM: reading.distanceM ?? null,
    accuracyM: reading.accuracyM ?? null,
    latitude: reading.latitude ?? null,
    longitude: reading.longitude ?? null,
    fixAgeMs: reading.fixAgeMs ?? null,
    speedMps: reading.speedMps ?? null,
    shiftId: shift?.id || "",
    shiftDate: shift?.date || "",
    shiftStart: shift?.start || "",
    shiftEnd: shift?.end || "",
    shiftRole: shift?.role || "",
    timing: plan.timing || "",
    timingMinutes: plan.timingMinutes,
    sample: false,
    note: plan.managerOverride ? "Manager override" : "",
  });
  if (!saved.address && saved.latitude != null) fillAddress(saved.id, saved.latitude, saved.longitude);
  const gymForCopy = gym || { name: "FitLife Studio", radiusMeters: null, maxAccuracyM: cfg.location && cfg.location.maxAccuracyM };
  const copy = punchCopy(plan, { ...gymForCopy, maxAccuracyM: cfg.location && cfg.location.maxAccuracyM });
  let visit = "";
  if (plan.allow && action === "out" && open) visit = formatDuration(at.getTime() - new Date(open.at).getTime());
  if (plan.allow && action === "in") visit = "0m";
  state.busy = false;
  state.confirm = {
    ok: plan.allow,
    title: copy.title,
    detail: copy.detail,
    who: who.name,
    at: at.toISOString(),
    visit: plan.allow && action === "out" ? visit : "",
    shiftLine: shift ? `${shift.role} · ${formatShiftSpan(shift)}` : "",
    placeLine: punchPlaceLine(saved),
    punchId: saved.id,
  };
  state.locSeq += 1;
  show("confirm", "push");
}

async function punch(action) {
  if (state.busy || (state.screen !== "clock" && state.screen !== "consent")) return;
  const who = person();
  if (!who) return;
  if (!store.consentCurrent(who.id)) {
    state.pendingPunch = action;
    if (state.screen !== "consent") show("consent", "push");
    return;
  }
  const open = store.openPunch(who.id);
  const shift = chosenShift(who, action);
  const base = {
    action,
    now: new Date(),
    openPunch: open,
    shift,
    shiftPunches: shift ? store.punchesFor(shift.id) : [],
    assessment: null,
    managerOverrideOn: false,
    grace: cfg.timing,
  };
  const structural = planPunch(base);
  if (!structural.allow && ["already-in", "not-in", "no-shift", "shift-done", "bad-action"].includes(structural.reason)) {
    finishPunch(who, action, structural, new Date(), open);
    return;
  }
  const gymNow = store.getGym();
  if (!gymNow && !store.getManagerOverride()) {
    const at = new Date();
    const assessment = assessLocation({ fix: { ok: false, reason: "unset" }, gym: null, now: at, rules: cfg.location });
    const plan = planPunch({ ...base, now: at, assessment, managerOverrideOn: false });
    finishPunch(who, action, plan, at, open);
    return;
  }
  state.busy = true;
  state.notice = null;
  render();
  const loc = await readLocation(gymNow ? 12000 : 4000);
  if (state.screen !== "clock") {
    state.busy = false;
    return;
  }
  const at = new Date();
  const assessment = assessLocation({
    fix: loc,
    gym: store.getGym(),
    anchor: store.lastAnchor(who.id),
    now: at,
    rules: cfg.location,
  });
  const plan = planPunch({
    ...base,
    now: at,
    assessment,
    managerOverrideOn: store.getManagerOverride(),
  });
  finishPunch(who, action, plan, at, open);
}

function wallToIso(value) {
  const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!match) return null;
  return jamaicaInstant(Number(match[1]), Number(match[2]), Number(match[3]), Number(match[4]), Number(match[5]), 0).toISOString();
}

function exportMine() {
  const who = person();
  if (!who) return;
  const payload = {
    instructor: who.name,
    policyVersion: cfg.policy.version,
    consent: store.consentFor(who.id),
    punches: store.myPunches(who.id),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `fitlife-my-data-${who.id}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1500);
}

function downloadCsv() {
  const now = new Date();
  store.logManager("export", "This week's clock-ins CSV");
  const csv = buildCsv(store.weekPunches(now), store.punches(), now);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const link = document.createElement("a");
  const p = parts(new Date());
  const stamp = `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
  link.href = URL.createObjectURL(blob);
  link.download = `fitlife-clock-${stamp}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1500);
}

view.addEventListener("click", (event) => {
  const btn = event.target.closest("[data-action]");
  if (!btn || !view.contains(btn)) return;
  const action = btn.dataset.action;
  if (action === "pick") {
    const who = store.find(btn.dataset.id);
    if (!who) return;
    state.instructorId = who.id;
    state.pinMode = "enter";
    state.pin = "";
    state.notice = null;
    state.shake = false;
    show("pin", "push");
    return;
  }
  if (action === "type-name") return;
  if (action === "digit") {
    pushDigit(false, btn.dataset.key);
    return;
  }
  if (action === "digit-back") {
    backDigit(false);
    return;
  }
  if (action === "digit-ok") {
    submitPin();
    return;
  }
  if (action === "manager-digit") {
    pushDigit(true, btn.dataset.key);
    return;
  }
  if (action === "manager-digit-back") {
    backDigit(true);
    return;
  }
  if (action === "manager-digit-ok") {
    submitManager();
    return;
  }
  if (action === "back") {
    goBack();
    return;
  }
  if (action === "switch") {
    home(true);
    return;
  }
  if (action === "punch") {
    punch(btn.dataset.punch);
    return;
  }
  if (action === "select-shift") {
    if (person() && store.openPunch(person().id)) return;
    state.shiftId = btn.dataset.id;
    render();
    return;
  }
  if (action === "delete-shift") {
    if (state.deleteArmed !== btn.dataset.id) {
      state.deleteArmed = btn.dataset.id;
      render();
      return;
    }
    store.deleteShift(btn.dataset.id);
    state.deleteArmed = null;
    state.notice = "Shift removed. Clock records stay.";
    state.noticeTone = "ok";
    render();
    return;
  }
  if (action === "manager-override") return;
  if (action === "locate") {
    previewHere();
    return;
  }
  if (action === "mine") {
    show("me", "push");
    return;
  }
  if (action === "accept") {
    const box = document.getElementById("agree");
    if (!box || !box.checked || !person()) return;
    store.acceptConsent(person().id);
    state.resumePunch = state.pendingPunch || "in";
    history.back();
    return;
  }
  if (action === "export-mine") {
    exportMine();
    return;
  }
  if (action === "reset") {
    if (!state.resetArmed) {
      state.resetArmed = true;
      render();
      window.setTimeout(() => {
        if (!state.resetArmed) return;
        state.resetArmed = false;
        if (state.screen === "pick") render();
      }, 4000);
      return;
    }
    state.resetArmed = false;
    store.logManager("reset", "Sample data reset", "phone");
    store.reset();
    store.clearSession();
    epoch += 1;
    state.notice = "Sample data is back to the start.";
    state.noticeTone = "ok";
    state.screen = "pick";
    state.instructorId = null;
    state.confirm = null;
    depth = 0;
    remember("replace");
    render();
    return;
  }
  if (action === "lock-manager") {
    store.clearManager();
    state.managerPin = "";
    home(false);
    return;
  }
  if (action === "csv") downloadCsv();
});

view.addEventListener("change", (event) => {
  const input = event.target;
  if (input && input.id === "agree") {
    const accept = document.getElementById("accept") || view.querySelector("[data-action='accept']");
    if (accept) accept.disabled = !input.checked;
  }
  if (input && input.dataset.action === "manager-override") {
    store.setManagerOverride(input.checked);
    store.logManager(input.checked ? "override-on" : "override-off", input.checked ? "Manager test override on" : "Manager test override off");
    state.notice = input.checked
      ? "Manager test override is on. Failed studio checks are saved as Manager override."
      : "Manager test override is off. The studio check is required.";
    state.noticeTone = input.checked ? "bad" : "ok";
    render();
  }
});

view.addEventListener("submit", (event) => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) return;
  event.preventDefault();
  const data = new FormData(form);
  if (form.dataset.action === "type-name") {
    openNamed(data.get("person") || "");
    return;
  }
  if (form.dataset.action === "save-gym") {
    const result = store.setGym({
      name: data.get("name"),
      latitude: data.get("latitude"),
      longitude: data.get("longitude"),
      radiusMeters: data.get("radiusMeters"),
    });
    if (result.ok) store.logManager("gym-pin", `${result.gym.name}: ${result.gym.latitude}, ${result.gym.longitude}, ${result.gym.radiusMeters} m`);
    state.notice = result.ok ? "Studio pin saved. Clock-in now uses that geofence." : result.error;
    state.noticeTone = result.ok ? "ok" : "bad";
    render();
    return;
  }
  if (form.dataset.action === "correct") {
    const who = person();
    const result = who
      ? store.requestCorrection(who.id, form.dataset.punch, data.get("message"))
      : { ok: false, error: "Sign in again." };
    state.notice = result.ok ? "Correction request sent. A manager can amend it, and the original is kept." : result.error;
    state.noticeTone = result.ok ? "ok" : "bad";
    render();
    return;
  }
  if (form.dataset.action === "amend") {
    const iso = wallToIso(data.get("when"));
    if (!iso) {
      state.notice = "Enter the corrected time.";
      state.noticeTone = "bad";
      render();
      return;
    }
    const result = store.amendPunch(form.dataset.punch, { at: iso }, data.get("reason"));
    state.notice = result.ok ? "Record amended. The original time is kept." : result.error;
    state.noticeTone = result.ok ? "ok" : "bad";
    render();
    return;
  }
  if (form.dataset.action === "add-shift") {
    const result = store.addShift({
      instructorId: data.get("instructorId"),
      date: data.get("date"),
      start: data.get("start"),
      end: data.get("end"),
      role: data.get("role"),
    });
    state.notice = result.ok ? `${result.shift.role} added.` : result.error;
    state.noticeTone = result.ok ? "ok" : "bad";
    render();
  }
});

document.getElementById("manager-link").addEventListener("click", () => {
  state.notice = null;
  state.shake = false;
  state.managerPin = "";
  show(store.managerOpen() ? "manager" : "manager-pin", "push");
});

view.addEventListener("pointerdown", (event) => {
  const key = event.target.closest(".key");
  if (!key || !view.contains(key)) return;
  key.classList.add("pressed");
  window.setTimeout(() => key.classList.remove("pressed"), 160);
});

document.addEventListener("keydown", (event) => {
  const typing = event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement;
  if (typing) return;
  const manager = state.screen === "manager-pin";
  const pin = state.screen === "pin";
  if (!manager && !pin) return;
  if (/^\d$/.test(event.key)) {
    event.preventDefault();
    pushDigit(manager, event.key);
  } else if (event.key === "Backspace") {
    event.preventDefault();
    backDigit(manager);
  } else if (event.key === "Enter") {
    event.preventDefault();
    if (manager) submitManager();
    else submitPin();
  }
});

setInterval(paintClock, 1000);

const splash = document.getElementById("splash");
function hideSplash() {
  if (!splash || splash.classList.contains("hide")) return;
  splash.classList.add("hide");
  window.setTimeout(() => splash.remove(), 450);
}
splash?.addEventListener("click", hideSplash);
const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
window.setTimeout(hideSplash, reduce ? 0 : 900);

boot();

function boot() {
  const existing = history.state;
  if (existing && existing.app && existing.screen && HASHES[existing.screen]) {
    epoch = existing.epoch || 1;
    applyHistory(existing);
    return;
  }
  const signedIn = store.session();
  const asked = Object.entries(HASHES).find(([, hash]) => hash === location.hash)?.[0] || "pick";
  let screen = "pick";
  if ((asked === "clock" || asked === "confirm") && signedIn) screen = "clock";
  else if (asked === "manager" && store.managerOpen()) screen = "manager";
  else if (asked === "manager-pin") screen = "manager-pin";
  else if (signedIn && (asked === "pick" || location.hash === "" || location.hash === "#" || location.hash === "#/")) screen = "clock";

  depth = 0;
  state.screen = "pick";
  state.instructorId = null;
  state.pinMode = "enter";
  state.pendingName = "";
  state.shiftId = null;
  state.confirm = null;
  remember("replace");
  if (screen === "pick") {
    render();
    return;
  }
  if (screen === "clock" && signedIn) {
    state.instructorId = signedIn.id;
    state.shiftId = store.defaultShiftId(signedIn.id, new Date());
  }
  state.screen = screen;
  remember("push");
  render();
  if (screen === "clock") previewHere();
}

function paintOffline() {
  const node = document.getElementById("offline");
  if (!node) return;
  node.hidden = navigator.onLine;
}
window.addEventListener("online", paintOffline);
window.addEventListener("offline", paintOffline);
paintOffline();

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register(new URL("../sw.js", import.meta.url)).catch(() => {});
}
