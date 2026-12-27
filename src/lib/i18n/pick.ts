import "server-only";
import type { Messages } from "./index";
import { clientMessageKeys } from "./generated/client-message-keys";

/**
 * Select the translations needed by a client component and its dependencies.
 * The key lists are generated from the source before development and builds.
 */
export function pickMessages(messages: Messages, component: string): Messages {
  const keys = Object.prototype.hasOwnProperty.call(clientMessageKeys, component)
    ? clientMessageKeys[component]
    : undefined;
  if (!keys) return messages;

  const selected: Partial<Record<keyof Messages, string>> = {};
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(messages, key)) {
      selected[key] = messages[key];
    }
  }
  return selected as Messages;
}
