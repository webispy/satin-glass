/* Where the Composer meets its suggestions (#23): a separate export, so that an app without them does not carry the
   list. The Composer gives the field and its draft; the suggestions answer its keys and hold the tokens. */
import type { AriaAttributes, KeyboardEvent, RefObject } from 'react';
import { createContext } from './context';
import type { ComposerToken } from './composer-tokens';

export type ComposerPlug = {
  /** a key the field got (no IME composing): true when it was the suggestions' */
  keyDown(e: KeyboardEvent<HTMLTextAreaElement>): boolean;
  /** the field changed and the app has been told */
  changed(): void;
  /** the tokens in the field's text, for a send */
  tokens(): ComposerToken[];
  /** a form reset put the starting draft back. `edited`: it has been edited since, so its tokens are not known */
  reset(edited?: boolean): void;
};
export type ComposerSlotValue = {
  area: RefObject<HTMLTextAreaElement | null>;
  plug: RefObject<ComposerPlug | null>;
  /** the draft as last rendered: the suggestions render again with it */
  text: string;
  /** applies a form reset that is still waiting to be followed, before an edit or a key acts on the text it put back. `edited`:
      the field already has the edit's text */
  catchUp(edited?: boolean): void;
  /** whether the person can edit the field */
  editable: boolean;
  /** attributes for the field while the list is open, over the app's own */
  setAria(a: AriaAttributes | null): void;
  /** the id the field's description looks for */
  hintId: string;
  locale: string;
};
export const ComposerSlot = /* @__PURE__ */ createContext<ComposerSlotValue | null>(null);
