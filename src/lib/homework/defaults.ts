export const DEFAULT_HOMEWORK_DEADLINE_DAYS = 7;
const millisecondsPerDay = 24 * 60 * 60 * 1_000;

/** Return the default deadline exactly one week after creation/request time. */
export function defaultHomeworkDeadline(from = new Date()): Date {
  return new Date(from.getTime() + DEFAULT_HOMEWORK_DEADLINE_DAYS * millisecondsPerDay);
}
