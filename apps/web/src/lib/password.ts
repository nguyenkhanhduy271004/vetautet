import type { MessageKey } from "@/i18n/translate";

const MIN_LENGTH = 8;

/** What is wrong with a new password, or null. The server checks the length again. */
export function passwordProblem(password: string, repeated: string): MessageKey | null {
  if (password.length < MIN_LENGTH) return "auth.passwordShort";
  return password === repeated ? null : "auth.passwordMismatch";
}
