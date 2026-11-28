export interface DemoAttempt {
  id: string;
  taskId: string;
  taskNumber: number;
  topic: string | null;
  userAnswer: string;
  correct: boolean;
  createdAt: string;
}

declare global {
  // Retained across Next.js dev hot reloads; process-local demo storage only.
  var __egeDemoAttemptsByUser: Map<string, DemoAttempt[]> | undefined;
}

const attemptsByUser = globalThis.__egeDemoAttemptsByUser ?? (globalThis.__egeDemoAttemptsByUser = new Map());

export function recordDemoAttempt(userId: string, attempt: DemoAttempt): void {
  if (!attemptsByUser.has(userId) && attemptsByUser.size >= 1_000) {
    const oldestUserId = attemptsByUser.keys().next().value;
    if (oldestUserId) attemptsByUser.delete(oldestUserId);
  }
  const attempts = attemptsByUser.get(userId) ?? [];
  attempts.unshift(attempt);
  if (attempts.length > 200) attempts.length = 200;
  attemptsByUser.set(userId, attempts);
}

export function getDemoAttempts(userId: string): DemoAttempt[] {
  return [...(attemptsByUser.get(userId) ?? [])];
}
