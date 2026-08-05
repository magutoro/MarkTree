import test from "node:test";
import assert from "node:assert/strict";

import { composeAvailabilityReply, suggestAvailability } from "../src/index.js";

test("suggestAvailability respects workday, lunch, and existing events", () => {
  const suggestions = suggestAvailability({
    calendarEvents: [
      {
        title: "Existing interview",
        start: "2026-03-09T18:00:00.000Z",
        end: "2026-03-09T19:00:00.000Z"
      }
    ],
    rules: {
      timeZoneOffsetMinutes: -480,
      workdayStart: "10:00",
      workdayEnd: "17:00",
      lunchStart: "12:00",
      lunchDurationMinutes: 60,
      bufferBeforeEventsMinutes: 15,
      bufferAfterEventsMinutes: 15,
      meetingTypePrepMinutes: {
        interview: 30
      },
      horizonDays: 3,
      slotsToReturn: 3
    },
    request: {
      now: "2026-03-09T16:00:00.000Z",
      durationMinutes: 60,
      meetingType: "interview",
      priority: "urgent"
    }
  });

  assert.equal(suggestions.length, 3);
  assert.equal(suggestions[0].meetingStart, Date.parse("2026-03-09T21:30:00.000Z"));
  assert.equal(suggestions[0].meetingEnd, Date.parse("2026-03-09T22:30:00.000Z"));
  assert.ok(suggestions.every((slot) => {
    const startHourUtc = new Date(slot.meetingStart).getUTCHours();
    return startHourUtc !== 20;
  }));
});

test("stall priority pushes options later when earliestStart is not provided", () => {
  const suggestions = suggestAvailability({
    rules: {
      timeZoneOffsetMinutes: 0,
      workdayStart: "09:00",
      workdayEnd: "17:00",
      horizonDays: 5,
      slotsToReturn: 2,
      stallDays: 2
    },
    request: {
      now: "2026-03-09T09:00:00.000Z",
      durationMinutes: 30,
      priority: "stall"
    }
  });

  assert.equal(
    new Date(suggestions[0].meetingStart).toISOString().slice(0, 10),
    "2026-03-13"
  );
});

test("composeAvailabilityReply creates a clean shareable response", () => {
  const text = composeAvailabilityReply([
    {
      meetingStart: Date.parse("2026-03-10T18:00:00.000Z"),
      meetingEnd: Date.parse("2026-03-10T18:30:00.000Z")
    }
  ], 0);

  assert.match(text, /Here are a few times that work for me:/);
  assert.match(text, /2026-03-10 6:00 PM - 6:30 PM/);
});
