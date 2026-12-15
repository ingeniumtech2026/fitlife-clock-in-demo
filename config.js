// FitLife instructor clock-in — demo settings.
// Change the studio pin, radius, names, or PINs here. Then reload the page
// and tap "Reset sample data" so this phone picks up the new seed.
window.FITLIFE_CLOCK = {
  // Default studio pin: the Princess gym. A manager can change it in the app.
  // Reset sample data restores this pin.
  gym: {
    name: "FitLife @ Princess",
    area: "",
    latitude: 18.410029,
    longitude: -78.267653,
    radiusMeters: 150,
  },
  // A fix coarser than maxAccuracyM, older than maxFixAgeMs, or implying a
  // speed above maxSpeedMps (after a move of at least minJumpM) is rejected.
  location: {
    maxAccuracyM: 50,
    maxFixAgeMs: 20000,
    maxSpeedMps: 35,
    minJumpM: 500,
  },
  // Minutes outside the shift before a punch is flagged. Clock-in still records.
  timing: {
    earlyGraceMinutes: 10,
    lateGraceMinutes: 5,
    leaveGraceMinutes: 5,
    stayGraceMinutes: 10,
  },
  managerPin: "9090",
  // Shown on the demo card so a presenter can sign in. The saved record is a hash.
  policy: {
    version: "2026-12-14.1",
    effective: "14 December 2026",
    gpsRawDays: 90,
    payrollYearsAfterEmployment: 7,
  },
  instructors: [
    { id: "alex", name: "Alex Sample", pin: "2818" },
    { id: "blair", name: "Blair Sample", pin: "2818" },
    { id: "casey", name: "Casey Sample", pin: "2818" },
    { id: "drew", name: "Drew Sample", pin: "2818" },
  ],
};
