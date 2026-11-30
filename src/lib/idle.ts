export const IDLE_TIMEOUT_MS = 15 * 60 * 1000;
export const ACTIVITY_PING_MS = 60 * 1000;
// Server backstop: idle limit plus one ping interval of slack so a user who is
// still active can never be cut off earlier than the client-side 15 minutes.
export const SERVER_IDLE_LIMIT_MS = IDLE_TIMEOUT_MS + ACTIVITY_PING_MS;
export const LAST_ACTIVITY_KEY = "mokuroku:last-activity";
