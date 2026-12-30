// What stands before the name of a check that depends on timing (`check(…, { timing: true })` in fixtures.mjs), in the
// suites' output and in the logs webkit-report.mjs reads. Apart, so that the report loads no browser library.
export const TIMING = '[timing] ';
