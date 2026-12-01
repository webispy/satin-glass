/* `inert` as React writes it: React 19 knows the attribute and takes a boolean; React 18 (a supported peer) does not,
   drops a boolean and writes a string as it is given, so an empty string is the attribute present, on the server and
   in the browser. Internal: not exported from the package. */
import { version } from 'react';

export const inertValue = (reactVersion: string): true | '' => (Number(reactVersion.split('.')[0]) >= 19 ? true : '');

/** the value to pass as `inert` for "inert", in the React this runs with */
export const INERT = /* @__PURE__ */ inertValue(version) as unknown as boolean;
