// The page tests/rsc/browser.mjs opens with its client scripts held back: what a reader types and sees before React
// takes the page over
import { Form } from './form';

export default function Page() {
  return <main><Form /></main>;
}
