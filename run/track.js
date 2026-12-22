// Turns GPS fixes into distance and pace. No page access here, so it can be tested alone.
const MILE = 1609.344;
const WEAK = 35;        // metres: ignore fixes less certain than this
const TOO_FAST = 9;     // metres a second, about a 3:00 mile: a faster jump is a GPS error
const GAP = 20000;      // ms without a fix, usually because the screen locked
const PACE_OVER = 40000; // ms of running that "current pace" looks back on

function metres(a, b) {
  const rad = Math.PI / 180, dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
}

// A track is plain data so it can be saved mid-run: { dist, gap, last, seen, marks }.
const newTrack = () => ({ dist: 0, gap: 0, last: null, seen: null, marks: [] });

// Adds a fix { lat, lon, acc, t }. Returns false if it was too poor to use.
function addFix(track, fix) {
  if (!(fix.acc <= WEAK)) return false;
  const mark = () => track.marks.push({ t: fix.t, d: track.dist });
  if (!track.last) {
    track.last = fix; track.seen = fix.t; mark();
    return true;
  }
  const moved = metres(track.last, fix);
  if (fix.t <= track.last.t || moved / ((fix.t - track.last.t) / 1000) > TOO_FAST) return false;
  if (fix.t - track.seen > GAP) { track.gap += fix.t - track.seen; track.marks = []; }
  track.seen = fix.t;
  // Wait for a real step, so GPS wobble doesn't add up while standing still.
  if (moved < Math.min(20, Math.max(8, fix.acc))) return true;
  track.dist += moved; track.last = fix; mark();
  track.marks = track.marks.filter((m) => fix.t - m.t <= PACE_OVER);
  return true;
}

// After a pause, the next fix starts fresh and the space between isn't counted.
function breakTrack(track) { track.last = null; track.seen = null; track.marks = []; }

// Seconds per mile right now, or null when standing still or not known yet.
function pace(track, now) {
  const first = track.marks[0], last = track.marks.at(-1);
  if (!first || last.t - first.t < 8000 || now - last.t > 15000) return null;
  return (last.t - first.t) / 1000 / ((last.d - first.d) / MILE);
}

const clock = (s) => {
  s = Math.max(0, Math.floor(s));
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`;
};
const paceText = (s) => (s == null || !Number.isFinite(s) || s >= 3600 ? "–:––" : clock(Math.round(s)));
const miles = (m) => (Math.floor(m / MILE * 100) / 100).toFixed(2);
