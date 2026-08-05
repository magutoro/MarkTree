import http from "node:http";

import {
  DEFAULT_RULES,
  composeAvailabilityReply,
  suggestAvailability
} from "../../../packages/scheduler/src/index.js";
import { parseSchedulingEmail } from "./emailParser.js";

const PORT = Number(process.env.PORT) || 8787;

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Content-Type": "application/json"
  });
  response.end(JSON.stringify(payload, null, 2));
}

function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";

    request.on("data", (chunk) => {
      body += chunk;
    });

    request.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (error) {
        reject(error);
      }
    });

    request.on("error", reject);
  });
}

function buildRequestPayload(body) {
  const emailRequest = parseSchedulingEmail(body.emailText || "");
  const request = {
    ...emailRequest,
    ...(body.request || {}),
    ...(body.overrides || {})
  };

  const rules = {
    ...DEFAULT_RULES,
    ...(body.rules || {})
  };

  return {
    rules,
    request,
    calendarEvents: body.calendarEvents || []
  };
}

const server = http.createServer(async (request, response) => {
  if (request.method === "OPTIONS") {
    sendJson(response, 204, {});
    return;
  }

  if (request.method === "GET" && request.url === "/health") {
    sendJson(response, 200, { ok: true });
    return;
  }

  if (request.method === "POST" && request.url === "/api/suggestions") {
    try {
      const body = await readJsonBody(request);
      const payload = buildRequestPayload(body);
      const suggestions = suggestAvailability(payload);

      sendJson(response, 200, {
        parsedRequest: payload.request,
        rules: payload.rules,
        suggestions,
        replyText: composeAvailabilityReply(
          suggestions,
          payload.rules.timeZoneOffsetMinutes
        )
      });
      return;
    } catch (error) {
      sendJson(response, 400, {
        error: error.message || "Invalid request"
      });
      return;
    }
  }

  sendJson(response, 404, {
    error: "Not found"
  });
});

server.listen(PORT, () => {
  console.log(`MarkTree API listening on http://localhost:${PORT}`);
});
