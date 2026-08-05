const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

const DEFAULT_RULES = {
  timeZoneOffsetMinutes: 0,
  workdayStart: "10:00",
  workdayEnd: "17:00",
  lunchStart: "12:00",
  lunchDurationMinutes: 60,
  bufferBeforeEventsMinutes: 0,
  bufferAfterEventsMinutes: 0,
  meetingPrepMinutes: 0,
  travelBufferMinutes: 0,
  horizonDays: 7,
  slotsToReturn: 5,
  stallDays: 2,
  allowedWeekdays: [1, 2, 3, 4, 5],
  meetingTypePrepMinutes: {
    interview: 30,
    recruiter_screen: 15,
    intro_call: 10,
    general: 0
  }
};

function parseClock(value) {
  const [hoursText, minutesText = "0"] = String(value).split(":");
  const hours = Number(hoursText);
  const minutes = Number(minutesText);

  if (
    Number.isNaN(hours) ||
    Number.isNaN(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    throw new Error(`Invalid clock value: ${value}`);
  }

  return (hours * 60) + minutes;
}

function clampPositive(value) {
  return Math.max(0, Number(value) || 0);
}

function toZonedDateParts(timestampMs, offsetMinutes) {
  const shifted = new Date(timestampMs + (offsetMinutes * MINUTE_MS));
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
    weekday: shifted.getUTCDay()
  };
}

function zonedMidnightMs(timestampMs, offsetMinutes) {
  const { year, month, day } = toZonedDateParts(timestampMs, offsetMinutes);
  return Date.UTC(year, month, day) - (offsetMinutes * MINUTE_MS);
}

function minutesIntoLocalDay(timestampMs, offsetMinutes) {
  return Math.floor((timestampMs - zonedMidnightMs(timestampMs, offsetMinutes)) / MINUTE_MS);
}

function mergeIntervals(intervals) {
  const sorted = [...intervals]
    .filter((interval) => interval.end > interval.start)
    .sort((left, right) => left.start - right.start);

  if (sorted.length === 0) {
    return [];
  }

  const merged = [sorted[0]];

  for (let index = 1; index < sorted.length; index += 1) {
    const current = sorted[index];
    const last = merged[merged.length - 1];

    if (current.start <= last.end) {
      last.end = Math.max(last.end, current.end);
      continue;
    }

    merged.push({ ...current });
  }

  return merged;
}

function subtractIntervals(window, blockedIntervals) {
  const free = [];
  let cursor = window.start;

  for (const blocked of blockedIntervals) {
    if (blocked.end <= cursor) {
      continue;
    }

    if (blocked.start >= window.end) {
      break;
    }

    if (blocked.start > cursor) {
      free.push({
        start: cursor,
        end: Math.min(blocked.start, window.end)
      });
    }

    cursor = Math.max(cursor, blocked.end);

    if (cursor >= window.end) {
      break;
    }
  }

  if (cursor < window.end) {
    free.push({ start: cursor, end: window.end });
  }

  return free;
}

function formatLocalTimestamp(timestampMs, offsetMinutes) {
  const shifted = new Date(timestampMs + (offsetMinutes * MINUTE_MS));
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day} ${formatLocalTime(timestampMs, offsetMinutes)}`;
}

function formatLocalTime(timestampMs, offsetMinutes) {
  const shifted = new Date(timestampMs + (offsetMinutes * MINUTE_MS));
  const hours = shifted.getUTCHours();
  const minutes = String(shifted.getUTCMinutes()).padStart(2, "0");
  const meridiem = hours >= 12 ? "PM" : "AM";
  const displayHour = String(((hours + 11) % 12) + 1);

  return `${displayHour}:${minutes} ${meridiem}`;
}

function rankSlot(slot, request, rules) {
  const dayOffset = Math.floor(
    (zonedMidnightMs(slot.meetingStart, rules.timeZoneOffsetMinutes) -
      zonedMidnightMs(request.earliestStartMs, rules.timeZoneOffsetMinutes)) / DAY_MS
  );
  const localMinute = minutesIntoLocalDay(slot.meetingStart, rules.timeZoneOffsetMinutes);

  if (request.priority === "urgent") {
    return (dayOffset * 10_000) + localMinute;
  }

  if (request.priority === "stall") {
    return (-dayOffset * 10_000) + Math.abs(localMinute - (14 * 60));
  }

  return (dayOffset * 10_000) + Math.abs(localMinute - (13 * 60));
}

function normalizeRules(inputRules = {}) {
  return {
    ...DEFAULT_RULES,
    ...inputRules,
    lunchDurationMinutes: clampPositive(inputRules.lunchDurationMinutes ?? DEFAULT_RULES.lunchDurationMinutes),
    bufferBeforeEventsMinutes: clampPositive(inputRules.bufferBeforeEventsMinutes ?? DEFAULT_RULES.bufferBeforeEventsMinutes),
    bufferAfterEventsMinutes: clampPositive(inputRules.bufferAfterEventsMinutes ?? DEFAULT_RULES.bufferAfterEventsMinutes),
    meetingPrepMinutes: clampPositive(inputRules.meetingPrepMinutes ?? DEFAULT_RULES.meetingPrepMinutes),
    travelBufferMinutes: clampPositive(inputRules.travelBufferMinutes ?? DEFAULT_RULES.travelBufferMinutes),
    horizonDays: Math.max(1, Number(inputRules.horizonDays) || DEFAULT_RULES.horizonDays),
    slotsToReturn: Math.max(1, Number(inputRules.slotsToReturn) || DEFAULT_RULES.slotsToReturn),
    stallDays: Math.max(0, Number(inputRules.stallDays) || DEFAULT_RULES.stallDays),
    meetingTypePrepMinutes: {
      ...DEFAULT_RULES.meetingTypePrepMinutes,
      ...(inputRules.meetingTypePrepMinutes || {})
    }
  };
}

function normalizeRequest(request = {}, rules) {
  const durationMinutes = Math.max(15, Number(request.durationMinutes) || 30);
  const priority = request.priority || "normal";
  const meetingType = request.meetingType || "general";
  const prepMinutes = clampPositive(
    request.prepMinutes ?? rules.meetingTypePrepMinutes[meetingType] ?? rules.meetingPrepMinutes
  );
  const travelBufferMinutes = clampPositive(request.travelBufferMinutes ?? rules.travelBufferMinutes);
  const nowMs = request.now ? Date.parse(request.now) : Date.now();

  let earliestStartMs = request.earliestStart ? Date.parse(request.earliestStart) : nowMs;

  if (priority === "stall" && !request.earliestStart) {
    earliestStartMs += rules.stallDays * DAY_MS;
  }

  return {
    durationMinutes,
    prepMinutes,
    travelBufferMinutes,
    priority,
    meetingType,
    earliestStartMs,
    occupiedDurationMinutes: durationMinutes + prepMinutes + travelBufferMinutes
  };
}

function buildBlockedIntervals(calendarEvents, rules, earliestStartMs) {
  const base = [];
  const horizonEndMs = earliestStartMs + (rules.horizonDays * DAY_MS);

  for (const event of calendarEvents || []) {
    const start = Date.parse(event.start);
    const end = Date.parse(event.end);

    if (!Number.isFinite(start) || !Number.isFinite(end)) {
      continue;
    }

    base.push({
      start: start - (rules.bufferBeforeEventsMinutes * MINUTE_MS),
      end: end + (rules.bufferAfterEventsMinutes * MINUTE_MS),
      title: event.title || "Busy"
    });
  }

  for (let dayIndex = 0; dayIndex < rules.horizonDays; dayIndex += 1) {
    const dayStart = zonedMidnightMs(earliestStartMs, rules.timeZoneOffsetMinutes) + (dayIndex * DAY_MS);
    const weekday = toZonedDateParts(dayStart, rules.timeZoneOffsetMinutes).weekday;

    if (!rules.allowedWeekdays.includes(weekday)) {
      base.push({ start: dayStart, end: dayStart + DAY_MS, title: "Blocked weekday" });
      continue;
    }

    if (rules.lunchStart) {
      const lunchStart = dayStart + (parseClock(rules.lunchStart) * MINUTE_MS);
      base.push({
        start: lunchStart,
        end: lunchStart + (rules.lunchDurationMinutes * MINUTE_MS),
        title: "Lunch"
      });
    }
  }

  return mergeIntervals(
    base.filter((interval) => interval.end > earliestStartMs - DAY_MS && interval.start < horizonEndMs)
  );
}

export function suggestAvailability({
  calendarEvents = [],
  rules: inputRules = {},
  request: rawRequest = {}
} = {}) {
  const rules = normalizeRules(inputRules);
  const request = normalizeRequest(rawRequest, rules);
  const blockedIntervals = buildBlockedIntervals(calendarEvents, rules, request.earliestStartMs);
  const workdayStartMinutes = parseClock(rules.workdayStart);
  const workdayEndMinutes = parseClock(rules.workdayEnd);

  if (workdayEndMinutes <= workdayStartMinutes) {
    throw new Error("workdayEnd must be after workdayStart");
  }

  const suggestions = [];
  const firstDayStart = zonedMidnightMs(request.earliestStartMs, rules.timeZoneOffsetMinutes);

  for (let dayIndex = 0; dayIndex < rules.horizonDays; dayIndex += 1) {
    const dayStart = firstDayStart + (dayIndex * DAY_MS);
    const workdayWindow = {
      start: dayStart + (workdayStartMinutes * MINUTE_MS),
      end: dayStart + (workdayEndMinutes * MINUTE_MS)
    };

    const dayFreeWindows = subtractIntervals(
      workdayWindow,
      blockedIntervals.filter((interval) => interval.end > workdayWindow.start && interval.start < workdayWindow.end)
    );

    for (const freeWindow of dayFreeWindows) {
      const occupiedStart = Math.max(freeWindow.start, request.earliestStartMs);
      const occupiedEnd = occupiedStart + (request.occupiedDurationMinutes * MINUTE_MS);

      if (occupiedEnd > freeWindow.end) {
        continue;
      }

      const meetingStart = occupiedStart + (request.prepMinutes * MINUTE_MS);
      const meetingEnd = meetingStart + (request.durationMinutes * MINUTE_MS);
      const slot = {
        occupiedStart,
        occupiedEnd,
        meetingStart,
        meetingEnd,
        meetingType: request.meetingType
      };

      suggestions.push({
        ...slot,
        score: rankSlot(slot, request, rules),
        displayText: `${formatLocalTimestamp(meetingStart, rules.timeZoneOffsetMinutes)} - ${formatLocalTime(meetingEnd, rules.timeZoneOffsetMinutes)}`
      });
    }
  }

  return suggestions
    .sort((left, right) => left.score - right.score || left.meetingStart - right.meetingStart)
    .slice(0, rules.slotsToReturn)
    .map(({ score, ...suggestion }) => suggestion);
}

export function composeAvailabilityReply(suggestions, offsetMinutes = 0) {
  if (!suggestions.length) {
    return "I do not have a clean opening in the current window. If you can share more flexibility, I can suggest additional times.";
  }

  const lines = suggestions.map((slot) => {
    const start = formatLocalTimestamp(slot.meetingStart, offsetMinutes);
    const end = formatLocalTime(slot.meetingEnd, offsetMinutes);
    return `${start} - ${end}`;
  });

  return `Here are a few times that work for me:\n- ${lines.join("\n- ")}\n\nLet me know which option you prefer.`;
}

export { DEFAULT_RULES };
