const DEFAULT_SETTINGS = {
  apiBaseUrl: "http://localhost:8787",
  timeZoneOffsetMinutes: new Date().getTimezoneOffset() * -1,
  workdayStart: "10:00",
  workdayEnd: "17:00",
  lunchStart: "12:00",
  lunchDurationMinutes: 60,
  meetingPrepMinutes: 30,
  travelBufferMinutes: 15,
  bufferBeforeEventsMinutes: 15,
  bufferAfterEventsMinutes: 15
};

async function loadSettings() {
  const form = document.getElementById("settings-form");
  const stored = await chrome.storage.sync.get(DEFAULT_SETTINGS);

  for (const [key, value] of Object.entries(stored)) {
    if (form.elements[key]) {
      form.elements[key].value = value;
    }
  }
}

document.getElementById("settings-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const payload = Object.fromEntries(new FormData(form).entries());
  await chrome.storage.sync.set(payload);
  document.getElementById("status").textContent = "Settings saved.";
});

loadSettings();
