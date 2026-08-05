# MarkTree (2026-08-05 + GPT-5.4)

MarkTree is the first working slice of an AI-assisted scheduling product:

- a deterministic scheduling engine
- a minimal backend API for generating suggestions
- a Chrome extension shell that can surface suggestions inside Gmail

## Current scope

Implemented:

- working-hours, lunch, prep, and travel-aware availability generation
- simple email parsing heuristics for duration and urgency
- polished availability reply generation
- Chrome extension shell for Gmail pages

Not implemented yet:

- Google OAuth
- Google Calendar sync
- Gmail API integration
- Apple Calendar support
- LLM-powered email understanding

## Run locally

Start the API:

```bash
npm run dev:api
```

Run tests:

```bash
npm test
```

Load the unpacked Chrome extension from:

`apps/extension`

Use Chrome's "Load unpacked" flow.

## AI attribution

The initial implementation was written with OpenAI Codex using a GPT-5-family model. The development environment did not expose a verifiable minor version such as GPT-5.4.

## API

`POST /api/suggestions`

Example body:

```json
{
  "emailText": "Can we do a 45 minute interview as soon as possible next week?",
  "calendarEvents": [
    {
      "title": "Recruiter screen",
      "start": "2026-03-09T15:00:00.000Z",
      "end": "2026-03-09T15:30:00.000Z"
    }
  ],
  "rules": {
    "timeZoneOffsetMinutes": -480,
    "workdayStart": "10:00",
    "workdayEnd": "17:00",
    "lunchStart": "12:00",
    "lunchDurationMinutes": 60,
    "bufferBeforeEventsMinutes": 15,
    "bufferAfterEventsMinutes": 15,
    "meetingPrepMinutes": 30,
    "travelBufferMinutes": 15
  }
}
```
