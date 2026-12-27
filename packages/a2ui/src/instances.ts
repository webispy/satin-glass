/* How much one surface may draw. A message's size does not tell: a child named twice is drawn twice, with all it holds,
   so 20 Columns that each name the next one twice draw a million Texts from a few hundred values; a template draws its
   component once for each item of a list, inside another template for each item of each; and each repeat of a Text, a
   ChoicePicker or a Table draws its lines, options or cells again. A message can bring them, and so can a user's choice
   that a template reads. web_core (0.17.0) builds them all at once and has no limit, so what is drawn is added up where
   web_core builds it, in its NodeResolver: past the limit the building stops, and the session removes the surface.
   Counting a message beforehand instead would have to repeat every rule by which the resolver finds children, and
   miss what a user's edit brings. */
import { NodeResolver, type SurfaceModel } from '@a2ui/web_core';
import { MAX_ROWS } from './size';

/** the most one surface may draw where it is drawn: a component or an item of a list counts 10, a field of a record, a
    Table's cell or a character of a `text` 1 (four characters of Markdown can make an element), and ten other characters 1 (a hundred in a cell) */
export const MAX_DRAWN = 500_000;
const EACH = 10;

const nest = (v: unknown): v is object => v !== null && typeof v === 'object';
/* what a component's own properties draw. What is bound to the data model is here as its value: it is read no further
   than the limit, however large it is */
function weigh(props: Record<string, unknown>): number {
  let w = 0;
  /* what is still to be read, and the name of the property each is (or is in the list) of */
  const rest: { k: string; v: object }[] = [];
  const read = (k: string, v: unknown) => { w += 1 + (typeof v === 'string' ? (k === 'text' ? v.length : v.length / 10) : 0); if (nest(v)) rest.push({ k, v }); };
  for (const k in props) {
    /* a Table writes a cell for every column of each row it draws, a field the row leaves out too; a cell shows its
       text on one line, cut to its column */
    if (k === 'rows' && Array.isArray(props.rows) && Array.isArray(props.columns)) {
      const n = Math.min(props.rows.length, MAX_ROWS);
      w += n * props.columns.length;
      for (let i = 0; i < n && w <= MAX_DRAWN; i++) { const row = props.rows[i] as unknown; if (nest(row)) for (const f in row) { const x = (row as Record<string, unknown>)[f]; if (typeof x === 'string') w += x.length / 100; } }
    }
    else read(k, props[k]);
  }
  while (rest.length && w <= MAX_DRAWN) {
    const { k: name, v } = rest.pop()!;
    /* a list's holes draw nothing */
    if (Array.isArray(v)) v.forEach((x) => { w += EACH; if (w <= MAX_DRAWN) read(name, x); });
    else for (const k in v) { read(k, (v as Record<string, unknown>)[k]); if (w > MAX_DRAWN) break; }
  }
  return w;
}

/** what ends web_core's work when a surface passes the limit */
class Overdrawn extends Error { constructor() { super('it would draw too much'); } }

/* the surfaces of this package's sessions, each with what to do when it is past the limit, whether web_core has built any
   of it, and whether it is past the limit. Another surface (an app's own processor, or another renderer on the page)
   is built as web_core builds it */
const limited = new WeakMap<object, { over: () => void; built: boolean; past: boolean }>();
/* web_core's own parts, which may go in another version: the package pins web_core's minor, and untrusted.test.tsx fails
   if the limit no longer holds */
type Node = { disposed: boolean };
type Rec = { node: Node; lastBinderProps?: Record<string, unknown>; binder?: { snapshot?: Record<string, unknown> } };
type Internals = { surface: object; registerNode(...args: unknown[]): Rec; materialize(record: Rec): void; disposeNode(node: Node): void };
let fitted = false;
function fit() {
  if (fitted) return;
  fitted = true;
  const proto = NodeResolver.prototype as unknown as Internals;
  const { registerNode, materialize, disposeNode } = proto;
  if (![registerNode, materialize, disposeNode].every((f) => typeof f === 'function')) return;
  const totals = new WeakMap<object, number>(), weights = new WeakMap<Node, number>();
  const add = (r: Internals, by: number) => {
    const s = limited.get(r.surface);
    if (!s) return;
    s.built = true;
    const total = (totals.get(r) ?? 0) + by;
    if (total > MAX_DRAWN) { s.past = true; s.over(); throw new Overdrawn(); }
    totals.set(r, total);
  };
  /* every component is added here, a placeholder for one not sent yet too */
  proto.registerNode = function (...args) {
    add(this, EACH);
    const record = registerNode.apply(this, args);
    if (limited.has(this.surface)) weights.set(record.node, EACH);
    return record;
  };
  /* and given its properties here, at first and at every change, before its children are made */
  proto.materialize = function (record) {
    const was = weights.get(record.node);
    if (was !== undefined && !record.node.disposed) {
      /* one change can reach many components: once past the limit, the rest are not weighed */
      if (limited.get(this.surface)?.past) throw new Overdrawn();
      const now = EACH + weigh(record.lastBinderProps ?? record.binder?.snapshot ?? {});
      add(this, now - was);
      weights.set(record.node, now);
    }
    return materialize.call(this, record);
  };
  proto.disposeNode = function (node) {
    const was = node.disposed ? undefined : weights.get(node);
    if (was !== undefined) { weights.delete(node); totals.set(this, (totals.get(this) ?? 0) - was); }
    return disposeNode.call(this, node);
  };
}

/** Holds a surface to MAX_DRAWN: `over` is called when it would pass it, while web_core is building it, whose work then
    ends with an error. Call it before the surface is drawn. */
export function limitDrawn(surface: SurfaceModel, over: () => void) {
  fit();
  limited.set(surface, { over, built: false, past: false });
  /* the data may be changed by a user's edit too, in an event handler: there is nobody there to catch the error */
  const model = surface.dataModel, set = model.set.bind(model);
  model.set = (...args) => { try { return set(...args); } catch (e) { if (e instanceof Overdrawn) return model; throw e; } };
}
/** whether a surface that has been drawn was built past the limit's sight: @a2ui/react has a web_core of its own */
export const unlimited = (surface: SurfaceModel) => limited.get(surface)?.built === false && !!surface.componentsModel.get(surface.rootId ?? 'root');
