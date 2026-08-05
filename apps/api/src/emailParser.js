const DURATION_PATTERNS = [
  /(\d+)\s*[- ]?\s*(minute|min|minutes)\b/i,
  /(\d+)\s*[- ]?\s*(hour|hr|hours)\b/i
];

function parseDurationMinutes(emailText) {
  for (const pattern of DURATION_PATTERNS) {
    const match = emailText.match(pattern);

    if (!match) {
      continue;
    }

    const amount = Number(match[1]);
    const unit = match[2].toLowerCase();
    return unit.startsWith("h") ? amount * 60 : amount;
  }

  return 30;
}

function parseMeetingType(emailText) {
  const text = emailText.toLowerCase();

  if (text.includes("interview")) {
    return "interview";
  }

  if (text.includes("recruiter")) {
    return "recruiter_screen";
  }

  if (text.includes("intro")) {
    return "intro_call";
  }

  return "general";
}

function parsePriority(emailText) {
  const text = emailText.toLowerCase();

  if (
    text.includes("asap") ||
    text.includes("soonest") ||
    text.includes("urgent") ||
    text.includes("today") ||
    text.includes("tomorrow")
  ) {
    return "urgent";
  }

  return "normal";
}

export function parseSchedulingEmail(emailText = "") {
  return {
    durationMinutes: parseDurationMinutes(emailText),
    meetingType: parseMeetingType(emailText),
    priority: parsePriority(emailText)
  };
}
