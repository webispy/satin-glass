// The reference's inventory, from the types: every public export of the React package, by category entry, and where
// the reference documents it. A component and a props-like object type get an option table: each option's type,
// whether it is required, its default and its description (the JSDoc on the prop). Options the component takes from
// React's DOM attribute interfaces are not listed one by one: the table names the interfaces they come from. Props
// that are a union (one shape per `variant`, say) list every member's options; an option only some members have says
// which. Descriptions start with a capital and end with a full stop, however the JSDoc was written.
//
// Each export is one of these kinds:
//   component  a capitalised callable taking one props object (or nothing) that returns JSX (or a portal); its
//              options. A declarative child (Tab, read by TabBar, renders nothing) is one too, named in DECLARATIVE
//              with the component that reads it
//   type       an object type whose fields are declared (fields, each with its own JSDoc: the shared descriptions
//              below are for components' options only, so a data type's `value` is not called "controlled")
//   alias      any other type (a union, a literal, a tuple, a record or other mapped type, a callable interface):
//              its definition, printed from the source with the package's unexported helper types written out
//   hook       a callable named use…; function, any other callable that is not a component. Each signature
//              (overloads each on their own; generics, optional and rest parameters and defaults kept) with a row
//              per parameter (a destructured one as `options`, with a row per field) and what it returns, from that
//              signature's @param and @returns
//   props      a component's own XxxProps: documented on the component's entry (`of`)
// Writes apps/docs/src/generated/props.json; `--check` fails when that file is stale, when an export has no place in
// the reference, when a file in src/entries is not in CATS, when a printed type still names an unexported type (a
// recursive helper, which cannot be written out), or when something documented has no description: an option or a
// field (write JSDoc on it), a type, an alias, a hook or a function (JSDoc on it), a parameter (@param) or a return
// value (@returns, unless it returns nothing).
//   node scripts/docs-props.mjs [--check] [--missing]
import ts from 'typescript';
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const SRC = `${ROOT}packages/react/src/`;
const OUT = `${ROOT}apps/docs/src/generated/props.json`;
/* the category entries in the order the docs show them; every file in src/entries is read, and one not named here
   fails --check */
const CATS = ['foundation', 'controls', 'layout', 'navigation', 'selection', 'overlays', 'feedback', 'data'];
const FILES = new Map(readdirSync(`${SRC}entries`).filter((f) => /\.tsx?$/.test(f) && !/\.d\.ts$/.test(f)).map((f) => [f.replace(/\.tsx?$/, ''), f]));
const unlisted = [...FILES.keys()].filter((f) => !CATS.includes(f)).sort();
const ENTRIES = [...CATS.filter((c) => FILES.has(c)), ...unlisted];
const fileOf = (c) => `${SRC}entries/${FILES.get(c)}`;

const base = ts.parseJsonConfigFileContent(JSON.parse(readFileSync(`${ROOT}tsconfig.base.json`, 'utf8')), ts.sys, ROOT).options;
const program = ts.createProgram(ENTRIES.map(fileOf), { ...base, noEmit: true, types: [] });
const checker = program.getTypeChecker();
const FLAGS = ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.UseAliasDefinedOutsideCurrentScope | ts.TypeFormatFlags.WriteArrowStyleSignature;

/* options that mean the same on every component: their description when the prop has none of its own */
const COMMON = {
  className: 'Class names added to the root element.',
  style: 'Inline styles for the root element.',
  children: 'The content.',
  'aria-label': 'The accessible name, when no visible label names it.',
  'aria-labelledby': 'The IDs of the elements that name it, separated by spaces.',
  id: 'The id of the root element (or of the form control, on fields).',
  value: 'The current value (controlled). Use with `onChange`.',
  defaultValue: 'The starting value when uncontrolled.',
  onChange: 'Called with the new value when the user changes it.',
  checked: 'Whether it is checked or on (controlled). Use with `onChange`.',
  defaultChecked: 'Whether it starts checked or on when uncontrolled.',
  disabled: 'Cannot be used, and says so to assistive technology.',
  open: 'Whether it is open (controlled). Use with `onClose`.',
  onClose: 'Called when the user asks to close it (Escape, a tap outside or a close button, depending on the component); set `open` to false to close it.',
  locale: 'The locale for dates, numbers, names and the words it writes (a BCP 47 tag, e.g. "ko-KR"; default: the ThemeProvider\'s `locale`, else "en-US").',
  labels: 'Text the component writes itself (names for assistive technology, button text…), for translation; by default in English, or Korean under a Korean locale.',
  placeholder: 'Shown while empty.',
  helperText: 'A hint under the field, read with it as its description; an `error` message takes its place.',
  error: 'Marks the field invalid (aria-invalid); a message (anything but `true`) is shown under the field in place of `helperText`.',
  placement: 'Where the panel opens against its anchor: a side, optionally with an alignment (e.g. "bottom-start"); it flips to the other side when there is no room.',
};

const jsdocOf = (d) => { const j = ts.getJSDocCommentsAndTags(d).filter(ts.isJSDoc).at(-1); return (j?.comment && ts.getTextOfJSDocComment(j.comment) || '').replace(/\s+/g, ' ').trim(); };
/* an attribute the library declares over React's (a chart's required aria-label) has the library's text, or none here:
   React's own is about the DOM */
const doc = (sym) => {
  const decls = sym.declarations ?? [], ours = decls.filter((d) => !fromReact(d));
  if (ours.length && ours.length < decls.length) return [...new Set(ours.map(jsdocOf).filter(Boolean))].join(' ');
  return ts.displayPartsToString(sym.getDocumentationComment(checker)).replace(/\s+/g, ' ').trim();
};
/* JSDoc is written as a lower-case phrase, COMMON as sentences: the table shows both as sentences */
const sentence = (t) => (!t ? t : (t[0].toUpperCase() + t.slice(1)).replace(/([^.!?…])$/, '$1.'));
/* a field's JSDoc. One declared on both sides of an intersection (ResolvedTheme's grooves: Theme's, then its own)
   takes the last declaration's, not the two run together as the checker gives them (a union's members, each with
   its own text for one tag, as Message's role, are still run together) */
const fieldDoc = (sym) => {
  const docs = (sym.declarations ?? []).map((d) => ts.getJSDocCommentsAndTags(d).filter(ts.isJSDoc).at(-1)).filter((j) => j?.comment);
  return docs.length < 2 ? doc(sym) : (ts.getTextOfJSDocComment(docs.at(-1).comment) ?? '').replace(/\s+/g, ' ').trim();
};
const own_ = (o, k) => Object.prototype.hasOwnProperty.call(o, k);   /* `own` is a description in optionsOf */
const fromReact = (decl) => /node_modules[\\/](@types[\\/]react|csstype)/.test(decl.getSourceFile().fileName);

/* a default as a reader can write it: a constant of the file's own (NO_KEYS) as the empty list or object it stands for */
function written(e) {
  const d = ts.isIdentifier(e) ? checker.getSymbolAtLocation(e)?.valueDeclaration : null;
  let v = d && ts.isVariableDeclaration(d) ? d.initializer : null;
  while (v && (ts.isAsExpression(v) || ts.isSatisfiesExpression(v) || ts.isParenthesizedExpression(v))) v = v.expression;
  return v && ((ts.isArrayLiteralExpression(v) && !v.elements.length) || (ts.isObjectLiteralExpression(v) && !v.properties.length)) ? v : e;
}
/* destructuring defaults in the component's own parameter: `{ size = 'md', columns: allColumns }` */
function defaultsOf(sym) {
  const out = Object.create(null);
  const decl = sym.valueDeclaration ?? sym.declarations?.[0];
  let fn = null;
  if (decl && ts.isFunctionDeclaration(decl)) fn = decl;
  else if (decl && ts.isVariableDeclaration(decl) && decl.initializer) {
    const visit = (n) => { if (fn) return; if (ts.isFunctionExpression(n) || ts.isArrowFunction(n)) { fn = n; return; } ts.forEachChild(n, visit); };
    visit(decl.initializer);
  }
  const p = fn?.parameters[0]?.name;
  if (p && ts.isObjectBindingPattern(p)) for (const el of p.elements) {
    const key = (el.propertyName ?? el.name).getText();
    if (el.initializer) out[key] = written(el.initializer).getText();
  }
  return out;
}

/* a printed type's members when it is a union at its top level (parsed, so a "|" inside a string literal, a
   function's parameters or a type argument is not a split), else the type alone */
const unionParts = (t) => {
  const sf = ts.createSourceFile('t.ts', `type T = ${t};`, ts.ScriptTarget.Latest), node = sf.statements[0]?.type;
  return node && ts.isUnionTypeNode(node) ? node.types.map((u) => u.getText(sf)) : [t];
};
/* the printed type; a union printed with the same member twice (two declarations of one function type, as in a
   props union's controlled and uncontrolled members) lists it once */
const typeOf = (p, at, optional) => {
  let parts = [...new Set(unionParts(checker.typeToString(checker.getTypeOfSymbolAtLocation(p, at), at, FLAGS)))];
  /* number literals in ascending order (1 | 2), whatever order the checker happened to create them in */
  if (parts.every((x) => /^-?\d+(\.\d+)?$/.test(x) || x === 'undefined')) parts = [...parts.filter((x) => x !== 'undefined').sort((a, b) => a - b), ...parts.filter((x) => x === 'undefined')];
  /* a row type as an app writes it: Uninferred (table.tsx) only keeps a place out of inference */
  const t = parts.join(' | ').replace(/\bUninferred<(\w+)>/g, '$1');
  return writeOut(optional ? t.replace(/ \| undefined$/, '').replace(/^undefined \| /, '') : t, p.valueDeclaration ?? p.declarations?.[0]);
};
/* the string or boolean values a property takes in one member of a union, or null when it is not such a tag */
function tagsOf(p, at) {
  const t = checker.getTypeOfSymbolAtLocation(p, at), out = [];
  for (const u of t.isUnion() ? t.types : [t]) {
    if (u.flags & ts.TypeFlags.Undefined) continue;
    if (u.isStringLiteral()) out.push(JSON.stringify(u.value));
    else if (u.flags & ts.TypeFlags.BooleanLiteral) out.push(checker.typeToString(u));
    else return null;
  }
  return out.length ? out : null;
}
/* "Only with `variant="text"` or `variant="rect"`.": the members that have an option told apart by a tag every
   member carries (the first tag whose values in those members are not taken by the others), or else by an option only
   those members take ("Only with `href`.") */
function onlyWith(members, has, at, sure = false) {
  const shared = checker.getPropertiesOfType(members[0]).map((p) => p.name)
    .filter((n) => members.every((m) => m.getProperty(n) && tagsOf(m.getProperty(n), at)));
  for (const n of shared) {
    const inside = new Set(members.filter(has).flatMap((m) => tagsOf(m.getProperty(n), at)));
    const outside = members.filter((m) => !has(m)).flatMap((m) => tagsOf(m.getProperty(n), at));
    if (outside.some((v) => inside.has(v))) continue;
    /* `sure`: only a tag those members require: one that may be left out (Card's `interactive`) is not asked of the app */
    if (sure && members.filter(has).some((m) => m.getProperty(n).flags & ts.SymbolFlags.Optional)) continue;
    return `Only with ${[...inside].map((v) => `\`${n}=${v.startsWith('"') ? v : `{${v}}`}\``).join(' or ')}.`;
  }
  if (sure) return '';
  /* an option those members require and the others rule out (`href?: undefined`), whatever its value */
  const absent = (m, n) => !m.getProperty(n) || !!(checker.getTypeOfSymbolAtLocation(m.getProperty(n), at).flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Never));
  const needed = checker.getPropertiesOfType(members.find(has)).map((p) => p.name)
    .find((n) => members.every((m) => (has(m) ? !absent(m, n) && !(m.getProperty(n).flags & ts.SymbolFlags.Optional) : absent(m, n))));
  return needed ? `Only with \`${needed}\`.` : 'Only in some forms of the props.';
}

/* the options of one props type: own ones in full, React's DOM ones by the interface they come from. A union is
   listed whole: the options every member has (as TypeScript merges them), then the ones only some have, each with
   the members' types joined and the members named. `shared`: an option without JSDoc takes COMMON's description (a
   component's options; not a data type's fields, nor a declarative child's) */
function optionsOf(type, defaults, at, component = true, shared = component) {
  const props = [], inherits = new Set(), seen = new Set();
  const members = type.isUnion() ? type.types : [type];
  /* a member that rules an option out (`onRetry?: never`) does not have it */
  const hasIn = (m, n) => { const q = m.getProperty(n); return !!q && !(checker.getTypeOfSymbolAtLocation(q, at).flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Never)); };
  const merged = new Map(checker.getPropertiesOfType(type).map((p) => [p.name, p]));
  for (const p0 of members.flatMap((m) => checker.getPropertiesOfType(m))) {
    if (seen.has(p0.name)) continue;
    seen.add(p0.name);
    const p = merged.get(p0.name) ?? p0;
    /* declared here and by React both (a chart's required aria-label over the DOM's): the library's own counts, but not
       one that rules the attribute out in some form of the props (`'aria-disabled'?: undefined`) */
    const decl = p.declarations?.find((d) => !fromReact(d) && !/^(undefined|never)$/.test(d.type?.getText() ?? '')) ?? p.valueDeclaration ?? p.declarations?.[0];
    if (!decl) continue;
    if (fromReact(decl)) { const owner = decl.parent?.name?.getText?.(); if (owner) inherits.add(owner); continue; }
    if (component && (p.name === 'key' || p.name === 'ref')) continue;
    let optional = (p.flags & ts.SymbolFlags.Optional) !== 0, t, only = '';
    if (merged.has(p.name)) {
      t = typeOf(p, at, optional);
      const has = (m) => hasIn(m, p.name);
      if (members.some(has) && !members.every(has)) only = onlyWith(members, has, at, true);   /* (what else rules it out, its description says) */
    }
    else {
      const has = (m) => hasIn(m, p.name), own = members.filter(has).map((m) => m.getProperty(p.name));
      optional = true;
      /* a function type joined with others in parentheses: ((v: number) => string) | number */
      const parts = [...new Set(own.map((q) => typeOf(q, at, true)))];
      t = parts.map((x) => { const n = bare(parseType(x).node); return parts.length > 1 && n && (ts.isFunctionTypeNode(n) || ts.isConstructorTypeNode(n) || ts.isConditionalTypeNode(n)) ? `(${x})` : x; }).join(' | ');
      only = onlyWith(members, has, at);
    }
    const own = (merged.has(p.name) ? [p] : members.map((m) => m.getProperty(p.name)).filter(Boolean)).map(type.isUnion() ? doc : fieldDoc).find(Boolean) ?? '';
    /* a name that is required (a chart's) is wanted beside a visible caption too */
    const common = !own && shared && own_(COMMON, p.name) && (p.name === 'aria-label' && !optional ? 'The accessible name.' : COMMON[p.name]);
    const description = [sentence(own || common || ''), only].filter(Boolean).join(' ');
    props.push({ name: p.name, type: t, required: !optional, default: (own_(defaults, p.name) ? defaults[p.name] : null), description: own || common ? description : '', ...(common ? { common: true } : {}) });
  }
  return { props, inherits: [...inherits].sort() };
}

/* ---- the kinds that are not option tables ---- */
/* declarative children: elements that render nothing, read by the component named here */
const DECLARATIVE = { Tab: 'TabBar' };
const exportsOf = (cat) => checker.getExportsOfModule(checker.getSymbolAtLocation(program.getSourceFile(fileOf(cat))));
const EXPORTED = new Set(ENTRIES.flatMap((c) => exportsOf(c).map((e) => e.name)));
const printer = ts.createPrinter({ removeComments: true, newLine: ts.NewLineKind.LineFeed });
const local = (t) => t.replace(/import\((["'])[^"']*\1\)\./g, '');   /* no machine-local paths in a type the checker prints */
const parseType = (text) => { const sf = ts.createSourceFile('t.ts', `type T = ${text};`, ts.ScriptTarget.Latest, true); return { sf, node: sf.statements[0]?.type }; };
const bare = (n) => { while (n && ts.isParenthesizedTypeNode(n)) n = n.type; return n; };

/* a type node's text with the package's unexported type aliases written out (DrawerPlacement's Fixed and Length), a
   generic one with its type arguments put in, so that the printed type names only what a reader can import. `subst`:
   a generic helper's type parameters, by symbol, to their arguments' text; `seen`: the helpers being written out (a
   recursive one is left as its name). Parentheses go where the written-out type needs them in its place, judged on
   what it became (a union in an array, an intersection or a type operator; a function type in a union) */
function expand(node, subst = new Map(), seen = new Set()) {
  const sf = node.getSourceFile(), reps = [];
  const visit = (n) => {
    if (ts.isTypeReferenceNode(n)) {
      let s = checker.getSymbolAtLocation(n.typeName);
      if (s && s.flags & ts.SymbolFlags.Alias) s = checker.getAliasedSymbol(s);
      if (s && subst.has(s)) { reps.push([n.getStart(sf), n.end, place(subst.get(s), n)]); return; }
      const d = s?.declarations?.[0];
      if (d && ts.isTypeAliasDeclaration(d) && d.getSourceFile().fileName.startsWith(SRC) && !EXPORTED.has(s.name)) {
        if (!seen.has(s) && !distributive(d)) {
          const args = n.typeArguments?.map((a) => expand(a, subst, seen)) ?? [];
          const inner = new Map(subst);
          /* a default sees the parameters before it (type Box<T, U = T>) */
          (d.typeParameters ?? []).forEach((tp, i) => inner.set(checker.getSymbolAtLocation(tp.name), args[i] ?? (tp.default ? expand(tp.default, inner, seen) : 'unknown')));
          reps.push([n.getStart(sf), n.end, place(expand(d.type, inner, new Set([...seen, s])), n)]);
          return;
        }
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(node);
  let text = '', at = node.getStart(sf);
  for (const [a, b, r] of reps) { text += sf.text.slice(at, a) + r; at = b; }
  return text + sf.text.slice(at, node.end);
}
/* a helper with a conditional on one of its own type parameters (T extends string ? 1 : 2), anywhere in its body,
   distributes over a union argument, which its written-out body would not: it is left as its name, which --check then reports */
function distributive(d) {
  const names = new Set((d.typeParameters ?? []).map((tp) => tp.name.text));
  const found = (n) => (ts.isConditionalTypeNode(n) && ts.isTypeReferenceNode(n.checkType) && ts.isIdentifier(n.checkType.typeName) && names.has(n.checkType.typeName.text)) || !!ts.forEachChild(n, found);
  return names.size > 0 && found(d.type);
}
/* `text` put in the place of the type node `at`, in parentheses where that place needs them */
function place(text, at) {
  const t = bare(parseType(text).node), parent = at.parent;
  if (!t) return text;
  const loose = ts.isFunctionTypeNode(t) || ts.isConstructorTypeNode(t) || ts.isConditionalTypeNode(t);
  const tight = ts.isArrayTypeNode(parent) || ts.isTypeOperatorNode(parent) || ts.isIndexedAccessTypeNode(parent) || ts.isOptionalTypeNode(parent);
  /* the checked or the extends type of a conditional type: X extends 1 ? … with X a conditional itself */
  const tested = ts.isConditionalTypeNode(parent) && (parent.checkType === at || parent.extendsType === at);
  /* keyof X under [] is the keys of an array: (keyof X)[] */
  const prefixed = ts.isTypeOperatorNode(t) || ts.isTypeQueryNode(t) || ts.isInferTypeNode(t);
  const needs = tight ? loose || ts.isUnionTypeNode(t) || ts.isIntersectionTypeNode(t) || (prefixed && !ts.isTypeOperatorNode(parent))
    : ts.isIntersectionTypeNode(parent) ? loose || ts.isUnionTypeNode(t) : ts.isUnionTypeNode(parent) || tested ? loose : false;
  return needs ? `(${text})` : text;
}
/* the package's unexported top-level type aliases, by file: name -> symbol */
const privateAliases = new Map();
function aliasesOf(sf) {
  if (!privateAliases.has(sf)) privateAliases.set(sf, new Map(sf.statements.filter((st) => ts.isTypeAliasDeclaration(st) && !EXPORTED.has(st.name.text))
    .map((st) => [st.name.text, checker.getSymbolAtLocation(st.name)])));
  return privateAliases.get(sf);
}
/* a type the checker printed (an option's, an inferred return), with the unexported aliases of the file it was
   declared in written out as expand() writes them (Drawer's width: Length is number | string; a chart's yFormat: Fmt
   is (v: number) => string) */
function writeOut(text, scope) {
  const file = scope?.getSourceFile();
  if (!file || !file.fileName.startsWith(SRC)) return text;
  const { sf, node } = parseType(text);
  /* a type parameter of the declaration or around it (fn<Fmt>) is not the file's alias of that name */
  const bound = new Set();
  for (let x = scope; x; x = x.parent) for (const tp of x.typeParameters ?? []) bound.add(tp.name.text);
  const aliases = new Map([...aliasesOf(file)].filter(([n]) => !bound.has(n)));
  if (!node || !aliases.size) return text;
  const reps = [];
  const visit = (n) => {
    const s = ts.isTypeReferenceNode(n) && ts.isIdentifier(n.typeName) ? aliases.get(n.typeName.text) : undefined;
    if (!s || distributive(s.declarations[0])) return ts.forEachChild(n, visit);
    const d = s.declarations[0], inner = new Map(), args = n.typeArguments?.map((a) => writeOut(a.getText(sf), scope)) ?? [];
    (d.typeParameters ?? []).forEach((tp, i) => inner.set(checker.getSymbolAtLocation(tp.name), args[i] ?? (tp.default ? expand(tp.default, inner, new Set([s])) : 'unknown')));
    reps.push([n.getStart(sf), n.end, place(expand(d.type, inner, new Set([s])), n)]);
  };
  visit(node);
  let out = '', at = node.getStart(sf);
  for (const [a, b, r] of reps) { out += sf.text.slice(at, a) + r; at = b; }
  return reps.length ? printType(out + sf.text.slice(at, node.end)) : text;
}
/* the printer's text, tidied by its tokens, so that a string literal is never touched: on one line (or, multi, the
   printer's lines indented by two), no space inside [ ], and no ; before } on one line */
function tidy(text, oneLine) {
  const sc = ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.Standard, text);
  const toks = [];
  for (let k = sc.scan(); k !== ts.SyntaxKind.EndOfFileToken; k = sc.scan()) toks.push({ k, t: sc.getTokenText() });
  const trivia = (x) => x && (x.k === ts.SyntaxKind.WhitespaceTrivia || x.k === ts.SyntaxKind.NewLineTrivia);
  let out = [];
  for (let i = 0; i < toks.length; i++) {
    const x = toks[i];
    if (oneLine && trivia(x)) { if (!trivia(out.at(-1)) && out.length) out.push({ k: ts.SyntaxKind.WhitespaceTrivia, t: ' ' }); continue; }
    if (!oneLine && x.k === ts.SyntaxKind.WhitespaceTrivia && toks[i - 1]?.k === ts.SyntaxKind.NewLineTrivia) { out.push({ k: x.k, t: ' '.repeat(Math.round(x.t.length / 2)) }); continue; }
    out.push(x);
  }
  out = out.filter((x, i) => !(trivia(x) && (out[i - 1]?.k === ts.SyntaxKind.OpenBracketToken || out[i + 1]?.k === ts.SyntaxKind.CloseBracketToken)));
  if (oneLine) out = out.filter((x, i) => !(x.k === ts.SyntaxKind.SemicolonToken && (out[i + 1]?.k === ts.SyntaxKind.CloseBraceToken || (trivia(out[i + 1]) && out[i + 2]?.k === ts.SyntaxKind.CloseBraceToken))));
  return out.map((x) => x.t).join('').trim();
}
/* a type's text printed without comments: on one line, or (multi) as the printer lays it out when one line would be
   long */
function printType(text, multi = false) {
  const { sf, node } = parseType(text);
  const out = printer.printNode(ts.EmitHint.Unspecified, node, sf);
  const one = tidy(out, true);
  return multi && one.length > 80 ? tidy(out, false) : one;
}
const typeText = (node, multi) => local(printType(expand(node), multi));
const typeParamsText = (tps) => (tps?.length ? `<${tps.map((tp) => tidy(printer.printNode(ts.EmitHint.Unspecified, tp, tp.getSourceFile()), true)).join(', ')}>` : '');

/* @param and @returns of one signature's declaration (or of the const it is assigned to): name → text. A
   destructured parameter's fields are `@param options.locale …` */
function tagsOfDecl(decl) {
  const params = Object.create(null), at = [decl, decl.parent, decl.parent?.parent].filter(Boolean);
  let returns = '';
  for (const n of at) for (const tag of ts.getJSDocTags(n)) {
    const text = (ts.getTextOfJSDocComment(tag.comment) ?? '').replace(/^\s*-\s*/, '').replace(/\s+/g, ' ').trim();
    if (ts.isJSDocParameterTag(tag)) params[tag.name.getText()] ??= text;
    else if (tag.tagName.text === 'returns' || tag.tagName.text === 'return') returns ||= text;
  }
  return { params, returns };
}
/* every signature as written: name<T>(a: A, b?: B, c: C = 1, ...d: D[]): R, its parameters on lines of their own
   when it is long; each with its parameters (a destructured one as `options`, then a row per field) and what it
   returns */
function callableOf(name, sym, decl) {
  const sigs = checker.getTypeOfSymbolAtLocation(sym, decl).getCallSignatures();
  return sigs.map((sig) => {
    const d = sig.getDeclaration(), tags = tagsOfDecl(d), params = [];
    const tps = typeParamsText(d.typeParameters);
    const ps = d.parameters.map((p) => {
      const destructured = !ts.isIdentifier(p.name), pname = destructured ? 'options' : p.name.getText();
      const rest = !!p.dotDotDotToken;
      const type = p.type ? typeText(p.type) : writeOut(local(checker.typeToString(checker.getTypeAtLocation(p), d, FLAGS)), d);
      const init = p.initializer ? p.initializer.getText() : null, optional = !!p.questionToken || !!init || rest;
      params.push({ name: `${rest ? '...' : ''}${pname}`, type, required: !optional, default: init, description: sentence(tags.params[pname] ?? '') });
      if (destructured) {
        const defaults = Object.create(null);
        for (const el of p.name.elements) if (el.initializer) defaults[(el.propertyName ?? el.name).getText()] = el.initializer.getText();
        /* a field's type as the signature writes it (Pick<MessagesOverride, 'weekdays'>), not expanded by the checker */
        const declared = new Map(p.type && ts.isTypeLiteralNode(p.type) ? p.type.members.filter((m) => m.name && m.type).map((m) => [m.name.getText(), m.type]) : []);
        for (const f of checker.getPropertiesOfType(checker.getTypeAtLocation(p))) {
          const opt = (f.flags & ts.SymbolFlags.Optional) !== 0;
          params.push({ name: `${pname}.${f.name}`, type: declared.has(f.name) ? typeText(declared.get(f.name)) : typeOf(f, d, opt), required: !opt, default: own_(defaults, f.name) ? defaults[f.name] : null, description: sentence((checker.getTypeAtLocation(p).isUnion() ? doc(f) : fieldDoc(f)) || tags.params[`${pname}.${f.name}`] || '') });
        }
      }
      return `${rest ? '...' : ''}${pname}${p.questionToken ? '?' : ''}: ${type}${init ? ` = ${init}` : ''}`;
    });
    const ret = d.type ? typeText(d.type) : writeOut(local(checker.typeToString(sig.getReturnType(), d, FLAGS)), d);
    const one = `${name}${tps}(${ps.join(', ')}): ${ret}`;
    const code = one.length <= 72 || !ps.length ? one : `${name}${tps}(\n${ps.map((x) => `  ${x},`).join('\n')}\n): ${ret}`;
    return { code, params, returns: { type: ret, description: sentence(tags.returns) } };
  });
}

/* a component's own props type, when its name says whose (ButtonProps, GlassOwnProps) or the component's documented
   signature names it (TextField's TextAreaFieldProps) */
function propsOwner(name, components) {
  const base = name.replace(/(Own)?Props$/, '');
  if (components.has(base)) return base;
  for (const [c, refs] of components) if (refs.has(name)) return c;
  return null;
}
/* the type names at the top of a parameter's type (through unions, intersections and parentheses) */
function topRefs(node, into = new Set()) {
  if (!node) return into;
  if (ts.isUnionTypeNode(node) || ts.isIntersectionTypeNode(node)) node.types.forEach((t) => topRefs(t, into));
  else if (ts.isParenthesizedTypeNode(node)) topRefs(node.type, into);
  else if (ts.isTypeReferenceNode(node)) into.add(node.typeName.getText());
  return into;
}
/* a props object: an object type (or a union or intersection of them, undefined aside) that is not an array, a tuple
   or a function */
function isProps(t) {
  if (t.isUnion()) return t.types.filter((u) => !(u.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Null))).every(isProps);
  if (t.isIntersection()) return t.types.every(isProps);
  return !!(t.flags & ts.TypeFlags.Object) && !checker.isArrayType(t) && !checker.isTupleType(t) && !t.getCallSignatures().length;
}

const out = Object.create(null), missing = [], nowhere = [], undescribed = [];
const components = new Map();   /* component -> the type names its documented props parameter is written with */
const resolve = (exp) => (exp.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exp) : exp);
/* values first (components, hooks, functions), so that a props type finds its component */
for (const cat of ENTRIES) for (const exp of exportsOf(cat)) {
  const sym = resolve(exp), name = exp.name, decl = sym.valueDeclaration ?? sym.declarations?.[0];
  if (own_(out, name) || !decl || !(sym.flags & (ts.SymbolFlags.Function | ts.SymbolFlags.Variable))) continue;
  const sigs = checker.getTypeOfSymbolAtLocation(sym, decl).getCallSignatures();
  if (!sigs.length) continue;   /* a value that is not callable: none yet, and --check says so */
  /* a component: a capitalised callable taking one props object (or nothing) that returns JSX or a portal. With
     several signatures the documented one is written last, by convention (Link: a router's, then the native one,
     which createElement and ComponentProps also read) */
  const sig = sigs.at(-1), param = sig.getParameters()[0];
  /* returns JSX: every part of its return type (null aside) one of React's (JSX.Element, ReactElement, ReactNode,
     ReactPortal), known by where it is declared, not by its printed name (a DOM Element is not one) */
  const rt = sig.getReturnType();
  /* every declaration React's: @types/react also declares an empty global Element, which merges with the DOM's */
  const fromReactTypes = (u) => [u.aliasSymbol, u.getSymbol()].some((x) => /^(Element|ReactElement|ReactNode|ReactPortal)$/.test(x?.name ?? '')
    && x.declarations?.length && x.declarations.every((dd) => fromReact(dd)));
  const jsx = (rt.isUnion() ? rt.types : [rt]).every((u) => u.flags & (ts.TypeFlags.Null | ts.TypeFlags.Undefined) || fromReactTypes(u))
    || fromReactTypes(rt);
  const ptype = param && checker.getTypeOfSymbolAtLocation(param, decl);
  const declarative = own_(DECLARATIVE, name) ? DECLARATIVE[name] : undefined;
  /* a second parameter only if optional (a ref or a legacy context), so that no argument a caller needs goes unlisted */
  const second = sig.getParameters()[1]?.valueDeclaration;
  const oneArg = sig.getParameters().length <= 1 || (sig.getParameters().length === 2 && second && ts.isParameter(second) && (!!second.questionToken || !!second.initializer));
  if (/^[A-Z]/.test(name) && oneArg && (!ptype || isProps(ptype)) && (jsx || declarative)) {
    const { props, inherits } = ptype ? optionsOf(ptype, defaultsOf(sym), decl, true, !declarative) : { props: [], inherits: [] };
    out[name] = { kind: 'component', category: cat, description: sentence(doc(sym)), props, inherits, ...(declarative ? { childOf: declarative } : {}) };
    /* the type names its props are written with: its parameter's, or forwardRef<…, Props>'s */
    const refs = topRefs(sig.getDeclaration()?.parameters[0]?.type);
    const visit = (n) => { if (ts.isCallExpression(n) && n.typeArguments) n.typeArguments.forEach((t) => topRefs(t, refs)); ts.forEachChild(n, visit); };
    if (ts.isVariableDeclaration(decl) && decl.initializer) visit(decl.initializer);
    components.set(name, refs);
    continue;
  }
  out[name] = { kind: /^use[A-Z]/.test(name) ? 'hook' : 'function', category: cat, description: sentence(doc(sym)), signatures: callableOf(name, sym, decl) };
}
for (const cat of ENTRIES) for (const exp of exportsOf(cat)) {
  const sym = resolve(exp), name = exp.name, decl = sym.declarations?.[0];
  if (own_(out, name) || !decl || !(sym.flags & (ts.SymbolFlags.TypeAlias | ts.SymbolFlags.Interface))) continue;
  const owner = /Props$/.test(name) && propsOwner(name, components);
  if (owner) { out[name] = { kind: 'props', category: cat, of: owner }; continue; }
  const type = checker.getDeclaredTypeOfSymbol(sym);
  const tps = typeParamsText(decl.typeParameters);
  /* an object type whose fields are declared (or an intersection of them) has a field table; a union, a tuple, a
     record or other mapped type, a callable interface, a literal… has its definition */
  const fields = checker.getPropertiesOfType(type);
  const object = !type.isUnion() && (type.flags & ts.TypeFlags.Object || type.isIntersection()) && !checker.isTupleType(type) && !checker.isArrayType(type)
    && !type.getCallSignatures().length && !type.getConstructSignatures().length && fields.length > 0 && fields.every((f) => f.declarations?.length);
  if (object) {
    const { props, inherits } = optionsOf(type, {}, decl, false);
    out[name] = { kind: 'type', category: cat, description: sentence(doc(sym)), ...(tps ? { generics: tps } : {}), props, inherits };
    continue;
  }
  let definition;
  if (ts.isTypeAliasDeclaration(decl)) definition = `type ${name}${tps} = ${typeText(decl.type, true)}`;
  else {
    /* an interface: its body as written (its heritage clause and members), comments out */
    const body = `{\n${decl.members.map((m) => expand(m).replace(/[;,]\s*$/, '')).join(';\n')}\n}`;
    const heritage = decl.heritageClauses?.map((h) => h.getText()).join(' ');
    definition = `interface ${name}${tps}${heritage ? ` ${heritage}` : ''} ${local(printType(body, true))}`;
  }
  out[name] = { kind: 'alias', category: cat, description: sentence(doc(sym)), definition };
}
for (const cat of ENTRIES) for (const exp of exportsOf(cat)) if (!own_(out, exp.name)) nowhere.push(`${exp.name} (${cat})`);

for (const [n, e] of Object.entries(out)) {
  for (const p of e.props ?? []) if (!p.description) missing.push(`${n}.${p.name}`);
  if (e.kind === 'props' || e.kind === 'component') continue;
  if (!e.description) undescribed.push(`${n}: no description (JSDoc on the ${e.kind})`);
  (e.signatures ?? []).forEach((s, i) => {
    const which = e.signatures.length > 1 ? ` (signature ${i + 1})` : '';
    for (const p of s.params) if (!p.description) undescribed.push(`${n}: no description of the parameter ${p.name}${which} (@param)`);
    if (!s.returns.description && !/^(void|undefined|Promise<void>)$/.test(s.returns.type)) undescribed.push(`${n}: no description of what it returns${which} (@returns)`);
  });
}
for (const [n, e] of Object.entries(out)) if (own_(DECLARATIVE, n) && !e.description) undescribed.push(`${n}: no description`);
/* every printed type, scanned for a name of the package's that a reader cannot import (an unexported alias or
   interface: a recursive helper, one in a constraint or a heritage clause, one the checker printed) */
const PRIVATE = new Set(program.getSourceFiles().filter((f) => f.fileName.startsWith(SRC) && !f.isDeclarationFile)
  .flatMap((f) => f.statements.filter((st) => (ts.isTypeAliasDeclaration(st) || ts.isInterfaceDeclaration(st)) && !EXPORTED.has(st.name.text)).map((st) => st.name.text)));
const leftPrivate = new Map();   /* entry -> names */
/* returns the type parameters the text declares, for the texts read with it (a signature's parameter types) */
function scan(entry, source, outer = new Set()) {
  const sf = ts.createSourceFile('s.ts', source, ts.ScriptTarget.Latest, true), params = new Set(outer);
  const collect = (n) => { if (ts.isTypeParameterDeclaration(n)) params.add(n.name.text); ts.forEachChild(n, collect); };
  collect(sf);
  const visit = (n) => {
    const id = ts.isTypeReferenceNode(n) ? n.typeName : ts.isExpressionWithTypeArguments(n) ? n.expression : null;
    const first = id && ts.isIdentifier(id) ? id : null;   /* Intl.NumberFormatOptions is not ours */
    if (first && PRIVATE.has(first.text) && !params.has(first.text)) (leftPrivate.get(entry) ?? leftPrivate.set(entry, new Set()).get(entry)).add(first.text);
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return params;
}
for (const [n, e] of Object.entries(out)) {
  const generics = e.generics ? scan(n, `type T${e.generics} = 0;`) : new Set();
  for (const p of e.props ?? []) scan(n, `type T = ${p.type};`, generics);
  if (e.definition) scan(n, e.definition);
  for (const s of e.signatures ?? []) { const tps = scan(n, `declare function ${s.code};`); for (const p of s.params) scan(n, `type T = ${p.type};`, tps); }
}
const privateNames = [...leftPrivate].map(([n, names]) => `${n}: ${[...names].join(', ')}`);

const json = JSON.stringify(out, null, 1) + '\n';
if (process.argv.includes('--check')) {
  let old = '';
  try { old = readFileSync(OUT, 'utf8'); } catch { /* none yet */ }
  if (unlisted.length) { console.error(`entry files not in CATS (scripts/docs-props.mjs), so not in the docs' order: ${unlisted.join(', ')}`); process.exit(1); }
  if (privateNames.length) { console.error(`printed types that name an unexported type a reader cannot import (a recursive or unreadable helper):\n  ${privateNames.join('\n  ')}`); process.exit(1); }
  if (nowhere.length) { console.error(`exports with no place in the reference (a component, a type, a hook or a function the generator does not recognise):\n  ${nowhere.join('\n  ')}`); process.exit(1); }
  if (missing.length) { console.error(`options and fields without a description (write JSDoc on the prop or field):\n  ${missing.join('\n  ')}`); process.exit(1); }
  if (undescribed.length) { console.error(`entries without a description:\n  ${undescribed.join('\n  ')}`); process.exit(1); }
  if (old !== json) { console.error('apps/docs/src/generated/props.json is stale: run node scripts/docs-props.mjs'); process.exit(1); }
  console.log(`props.json up to date (${Object.keys(out).length} exports)`);
} else {
  mkdirSync(new URL('./', `file://${OUT}`), { recursive: true });
  writeFileSync(OUT, json);
  const count = (k) => Object.values(out).filter((e) => e.kind === k).length;
  console.log(`wrote ${Object.keys(out).length} exports: ${['component', 'type', 'alias', 'hook', 'function', 'props'].map((k) => `${count(k)} ${k}`).join(', ')}; without a place: ${nowhere.length}; entry files not in CATS: ${unlisted.length}; unexported names printed: ${privateNames.length}; options and fields without a description: ${missing.length}; entries short of one: ${undescribed.length}`);
}
if (process.argv.includes('--missing')) console.log([...unlisted.map((f) => `entry file not in CATS: ${f}`), ...privateNames, ...nowhere, ...missing, ...undescribed].join('\n'));
