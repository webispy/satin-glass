import type { ToolCallStatus } from './toolcall';

/* a group's status from its calls': the first of these that any call has; a failure outranks all but a call still
   running, so no stop, skip or success hides it */
const RANK: readonly ToolCallStatus[] = ['running', 'failed', 'stopped', 'unknown', 'done', 'skipped'];

/** A group's status and failure count, worked out from the statuses of its calls, for a ToolCall with `count`: the
    first of running, failed, stopped, unknown, done and skipped that any call has (a failure outranks everything but
    a call still running), and how many failed. Nothing for no calls. The group's own `status` stays the app's to
    give: this is the rule an app may use, not one the ToolCall applies.
    @param statuses the statuses of the group's calls, in any order
    @returns the group's status and how many of its calls failed, or undefined when there are no calls */
export function summarizeToolCallStatuses(statuses: readonly ToolCallStatus[]): { status: ToolCallStatus; failedCount: number } | undefined {
  if (statuses.length === 0) return undefined;
  let best = RANK.length - 1, failedCount = 0;
  for (const st of statuses) {
    const r = RANK.indexOf(st);
    if (r >= 0 && r < best) best = r;
    if (st === 'failed') failedCount++;
  }
  return { status: RANK[best], failedCount };
}
