// Checks commit messages against CONTRIBUTING.md, so a missing sign-off or a malformed trailer is caught when the
// commit is made (the commit-msg hook) or at the latest when it is pushed (CI), not noticed weeks later.
//   node scripts/check-commits.mjs --msg <file>     one message being committed (.githooks/commit-msg)
//   node scripts/check-commits.mjs <from>..<to>     every commit in a range (CI); also refuses wip/fixup! subjects
// Checks: the subject is `<area>: <summary>` (lower case after the colon, no full stop, at most 72 characters); one
// blank line before the body; body lines wrap at 72 (indented lines, URLs and trailers excepted); a Signed-off-by
// from the author; every Reviewed-by / Co-Authored-By names someone with an address in angle brackets.
// The hook reads the message file as git will keep it, and the author as the commit will have it (--author,
// GIT_AUTHOR_NAME and GIT_AUTHOR_EMAIL, or the author of the commit being amended), which is what CI then reads back
// from the commit. "As git will keep it" is git's default for a message written in the editor: nothing from the
// scissors line that `git commit -v` puts above the diff, no comment lines, no spaces at the ends of lines, no blank
// lines at the ends. The hook is given the file and nothing else, so it cannot tell a commit made with
// `--cleanup=verbatim` or `--cleanup=whitespace`, or with `-m`/`-F` and no editor (where git keeps comment lines, and
// a scissors line unless -v is set): those are read as the default too, and CI's check of the range, which reads the
// stored message whole, is what holds them.
// The comment prefix is git's: the later of core.commentChar and core.commentString, as they are one setting under
// two names (a git before 2.45 does not know the second). With `auto` git picks a character no line of the message
// starts with; the hook takes it from the scissors line when there is one, and reads `#` otherwise (git's first
// choice, so wrong only for a message with a line that starts with `#` and no -v).
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();
const PERSON = /^.+ <[^<>\s@]+@[^<>\s]+>$/;
/* what git writes above the diff with `git commit -v` or commit.verbose, after its comment prefix */
const SCISSORS = ' ------------------------ >8 ------------------------';
/* the characters git chooses from under core.commentChar=auto, in its order */
const AUTO = '#;@!$%^&|:';

/* the lines of a message file as git keeps them by default (see the top): cut at the scissors line, comment lines
   dropped, the ends of lines trimmed, runs of blank lines made one and those at either end removed */
function kept(msg, comment) {
  let lines = msg.replace(/\r/g, '').split('\n');
  const marked = comment === 'auto' ? lines.find((l) => l.slice(1) === SCISSORS && AUTO.includes(l[0])) : undefined;
  const c = comment === 'auto' ? marked?.[0] ?? '#' : comment;
  const cut = lines.indexOf(`${c}${SCISSORS}`);
  lines = (cut < 0 ? lines : lines.slice(0, cut)).filter((l) => !l.startsWith(c)).map((l) => l.trimEnd());
  lines = lines.filter((l, i) => l || lines[i - 1]);
  while (lines.length && !lines.at(-1)) lines.pop();
  return lines;
}

/* `comment`: git's comment prefix, for the hook's message file; a stored message (a range) is read whole, as a line
   that looks like a comment or a scissors line there is part of the commit */
function check(msg, author, { range, comment }) {
  const errs = [];
  const lines = comment ? kept(msg, comment) : msg.replace(/\r/g, '').split('\n');
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  const [subject = '', blank, ...body] = lines;
  if (range && /^(fixup!|squash!|amend!|wip\b)/i.test(subject)) errs.push('a fixup/wip commit: fold it into the commit it belongs to before pushing');
  else if (!/^(fixup!|squash!|amend!|wip\b)/i.test(subject)) {
    const m = subject.match(/^([^:]+): (.*)$/);
    if (!m) errs.push(`subject is not "<area>: <summary>": "${subject}"`);
    else {
      if (/^[A-Z]/.test(m[2]) && !/^[A-Z]{2,}|^[A-Z][a-z]+[A-Z]/.test(m[2])) errs.push('no capital after the colon (names like DataTable or README are fine)');
      if (/\.$/.test(m[2])) errs.push('no full stop at the end of the subject');
    }
    if (subject.length > 72) errs.push(`subject is ${subject.length} characters (at most 72)`);
  }
  if (blank !== undefined && blank.trim()) errs.push('one blank line between the subject and the body');
  const trailers = [], text = [];
  let inTrailers = false;
  for (let i = body.length - 1; i >= 0; i--) {   /* the trailer block is the last paragraph */
    if (!inTrailers && /^[A-Za-z-]+: /.test(body[i])) { trailers.unshift(body[i]); continue; }
    inTrailers = true; text.unshift(body[i]);
  }
  for (const l of text) if (l.length > 72 && !/^\s{2,}|https?:\/\//.test(l)) errs.push(`body line over 72 columns: "${l.slice(0, 40)}…"`);
  const signed = trailers.filter((t) => t.startsWith('Signed-off-by: ')).map((t) => t.slice(15));
  if (!signed.length) errs.push('no Signed-off-by (commit with -s)');
  else if (author && !signed.includes(author)) errs.push(`no Signed-off-by from the author (${author})`);
  for (const t of trailers) {
    const m = t.match(/^(Signed-off-by|Reviewed-by|Co-Authored-By|Co-authored-by|Acked-by|Tested-by|Reported-by): (.*)$/);
    if (m && !PERSON.test(m[2])) errs.push(`${m[1]} needs "Name <address>": "${m[2]}"`);
  }
  return errs;
}

const args = process.argv.slice(2);
let failed = 0;
if (args[0] === '--msg') {
  /* the author this commit will have, "Name <address>" (git var adds the date): git hands its hooks the author it
     settled on, so this is the name CI finds on the commit, not always the one in git's configuration. Not known,
     the sign-off cannot be checked: that is an error, not a pass */
  const cause = (e) => String(e.stderr || e.message).trim().split('\n')[0];
  let me, comment = '#';
  try { me = git('var', 'GIT_AUTHOR_IDENT').replace(/ \d+ [+-]\d{4}$/, ''); }
  catch (e) { console.error(`commit-msg: cannot tell who the commit's author is (git var GIT_AUTHOR_IDENT: ${cause(e)})`); process.exit(1); }
  /* what starts a comment line in the message file: every value of the two names in the order git reads them
     (`key\nvalue\0` each), the last one deciding; git ends with 1 when neither is set */
  try {
    const set = execFileSync('git', ['config', '-z', '--get-regexp', '^core\\.comment(char|string)$'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    comment = set.split('\0').filter(Boolean).at(-1)?.replace(/^[^\n]*\n/, '') || '#';
  } catch (e) {
    if (e.status !== 1) { console.error(`commit-msg: cannot read git's comment prefix (git config: ${cause(e)})`); process.exit(1); }
  }
  const errs = check(readFileSync(args[1], 'utf8'), me, { range: false, comment });
  for (const e of errs) console.error(`commit-msg: ${e}`);
  if (errs.length) { console.error('see CONTRIBUTING.md (Commits); the message was kept in .git/COMMIT_EDITMSG'); process.exit(1); }
} else if (args[0]) {
  const shas = git('rev-list', '--no-merges', '--reverse', args[0]).split('\n').filter(Boolean);
  for (const sha of shas) {
    const errs = check(git('log', '-1', '--format=%B', sha), git('log', '-1', '--format=%an <%ae>', sha), { range: true });
    if (errs.length) { failed++; console.log(`${sha.slice(0, 12)} ${git('log', '-1', '--format=%s', sha)}`); for (const e of errs) console.log(`  - ${e}`); }
  }
  console.log(failed ? `\n${failed} of ${shas.length} commit(s) need fixing (CONTRIBUTING.md, Commits)` : `${shas.length} commit(s) checked`);
  process.exit(failed ? 1 : 0);
} else {
  console.error('usage: check-commits.mjs --msg <file> | <from>..<to>');
  process.exit(2);
}
