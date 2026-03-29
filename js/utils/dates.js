// ============================================================
// Date utilities — formatting, dateKey, recurring expansion
// ============================================================

/** Returns "YYYY-MM-DD" for a given Date (or today if omitted) */
export function dateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Parse a "YYYY-MM-DD" string to a local Date at midnight */
export function parseKey(key) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** Format a Date to a human-readable string like "Mon, Mar 27" */
export function formatShort(date) {
  return date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

/** Format a Date to full like "Monday, March 27, 2026" */
export function formatFull(date) {
  return date.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
}

/** Format a HH:MM string to "3:30 PM" */
export function formatTime(hhmm) {
  if (!hhmm) return "";
  const [h, m] = hhmm.split(":").map(Number);
  const ampm = h >= 12 ? "PM" : "AM";
  const hour = h % 12 || 12;
  return `${hour}:${String(m).padStart(2, "0")} ${ampm}`;
}

/** Returns true if a chore occurs on a given Date based on its schedule */
export function choreOccursOn(chore, date) {
  if (!chore.isActive) return false;

  const dueDate = chore.dueDate?.toDate ? chore.dueDate.toDate() : new Date(chore.dueDate);
  const targetKey = dateKey(date);
  const dueKey    = dateKey(dueDate);

  // Non-recurring: only on its exact due date
  if (!chore.isRecurring) {
    return targetKey === dueKey;
  }

  // Recurring: must not be before the start date
  if (targetKey < dueKey) return false;

  const sched = chore.recurringSchedule;
  if (!sched) return false;

  const dow = date.getDay(); // 0=Sun … 6=Sat
  const dom = date.getDate();

  switch (sched.type) {
    case "daily":
      return true;

    case "weekly":
      return Array.isArray(sched.daysOfWeek) && sched.daysOfWeek.includes(dow);

    case "monthly":
      return sched.dayOfMonth === dom;

    case "custom":
      return Array.isArray(sched.daysOfWeek) && sched.daysOfWeek.includes(dow);

    default:
      return false;
  }
}

/** Returns all dates in a given month as an array of Date objects */
export function daysInMonth(year, month) {
  const days = [];
  const count = new Date(year, month + 1, 0).getDate();
  for (let d = 1; d <= count; d++) days.push(new Date(year, month, d));
  return days;
}

/** Returns the day-of-week index (0=Sun) that the month starts on */
export function monthStartDow(year, month) {
  return new Date(year, month, 1).getDay();
}

/** Returns array of chores that occur on a given date */
export function choresForDate(allChores, date) {
  return allChores.filter(c => choreOccursOn(c, date));
}

/** Recurring schedule description for display */
export function describeSchedule(chore) {
  if (!chore.isRecurring) return "";
  const sched = chore.recurringSchedule;
  if (!sched) return "Recurring";
  const dayNames = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
  switch (sched.type) {
    case "daily":   return "Every day";
    case "weekly":  return `Weekly on ${(sched.daysOfWeek || []).map(d => dayNames[d]).join(", ")}`;
    case "monthly": return `Monthly on the ${sched.dayOfMonth}${ordinal(sched.dayOfMonth)}`;
    case "custom":  return `Custom: ${(sched.daysOfWeek || []).map(d => dayNames[d]).join(", ")}`;
    default:        return "Recurring";
  }
}

function ordinal(n) {
  const s = ["th","st","nd","rd"];
  const v = n % 100;
  return s[(v-20)%10] || s[v] || s[0];
}
