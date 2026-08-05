const ROOT_ID = "marktree-root";
const DEFAULT_SETTINGS = {
  apiBaseUrl: "http://localhost:8787",
  timeZoneOffsetMinutes: new Date().getTimezoneOffset() * -1,
  workdayStart: "10:00",
  workdayEnd: "17:00",
  lunchStart: "12:00",
  lunchDurationMinutes: 60,
  bufferBeforeEventsMinutes: 15,
  bufferAfterEventsMinutes: 15,
  meetingPrepMinutes: 30,
  travelBufferMinutes: 15
};

function getEmailText() {
  const bodies = [...document.querySelectorAll(".a3s, .a3s.aiL")];
  return bodies
    .map((node) => node.innerText.trim())
    .filter(Boolean)
    .join("\n\n");
}

function renderSuggestions(container, payload) {
  const suggestions = payload.suggestions || [];
  const header = suggestions.length
    ? suggestions.map((slot) => `- ${slot.displayText}`).join("\n")
    : "No openings found in the current window.";

  container.textContent = `${header}\n\n${payload.replyText || ""}`;
}

async function getSettings() {
  const stored = await chrome.storage.sync.get(DEFAULT_SETTINGS);
  return { ...DEFAULT_SETTINGS, ...stored };
}

async function requestSuggestions(outputNode, buttonNode) {
  const settings = await getSettings();
  const emailText = getEmailText();

  if (!emailText) {
    outputNode.textContent = "No email body was detected in the current Gmail thread.";
    return;
  }

  buttonNode.disabled = true;
  outputNode.textContent = "Generating suggestions...";

  try {
    const response = await fetch(`${settings.apiBaseUrl}/api/suggestions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        emailText,
        calendarEvents: [],
        rules: {
          timeZoneOffsetMinutes: Number(settings.timeZoneOffsetMinutes),
          workdayStart: settings.workdayStart,
          workdayEnd: settings.workdayEnd,
          lunchStart: settings.lunchStart,
          lunchDurationMinutes: Number(settings.lunchDurationMinutes),
          bufferBeforeEventsMinutes: Number(settings.bufferBeforeEventsMinutes),
          bufferAfterEventsMinutes: Number(settings.bufferAfterEventsMinutes),
          meetingPrepMinutes: Number(settings.meetingPrepMinutes),
          travelBufferMinutes: Number(settings.travelBufferMinutes)
        }
      })
    });

    const payload = await response.json();

    if (!response.ok) {
      throw new Error(payload.error || "Request failed");
    }

    renderSuggestions(outputNode, payload);
  } catch (error) {
    outputNode.textContent = `Could not generate suggestions: ${error.message}`;
  } finally {
    buttonNode.disabled = false;
  }
}

function mountAssistant() {
  if (document.getElementById(ROOT_ID)) {
    return;
  }

  const root = document.createElement("div");
  root.id = ROOT_ID;
  root.innerHTML = `
    <div class="scheduler-card">
      <h2 class="scheduler-title">MarkTree</h2>
      <p class="scheduler-copy">Reads the visible Gmail thread and asks the local scheduling API for suggested times.</p>
      <button class="scheduler-button" type="button">Suggest Times</button>
      <div class="scheduler-output">Waiting for a Gmail thread.</div>
      <div class="scheduler-meta">Current build uses rules only. Calendar sync is the next integration.</div>
    </div>
  `;

  const button = root.querySelector(".scheduler-button");
  const output = root.querySelector(".scheduler-output");
  button.addEventListener("click", () => {
    requestSuggestions(output, button);
  });

  document.body.append(root);
}

const observer = new MutationObserver(() => {
  mountAssistant();
});

observer.observe(document.documentElement, {
  childList: true,
  subtree: true
});

mountAssistant();
