import { Composer, ComposerSuggestions, type ComposerTrigger } from '@satin-glass/react';

/* stands in for a request: fetch(`/people?q=${query}`, { signal }) */
async function searchPeople(query: string, signal: AbortSignal) {
  await new Promise((done) => setTimeout(done, 300));
  signal.throwIfAborted();
  return [{ id: 'dana', label: 'Dana Kim' }, { id: 'jun', label: 'Jun Park' }].filter((p) => p.label.toLowerCase().includes(query.toLowerCase()));
}

const triggers: ComposerTrigger[] = [
  { char: '/', label: 'Commands', at: 'start', items: [
    { id: 'summarise', label: 'summarise', description: 'Shorten a text' },
    { id: 'translate', label: 'translate', description: 'Put it in another language' },
  ] },
  /* a function searches elsewhere, such as on your server; pass the signal on, as it is aborted when the query changes */
  { char: '@', label: 'People', items: (query, signal) => searchPeople(query, signal) },
];

export default function Example() {
  return (
    <Composer
      /* what was picked, with its id: [{ char: '@', id: 'dana', text: '@Dana Kim', start: 4, end: 13 }] */
      onSend={(text, tokens) => console.log('send', text, tokens)}
      suggestions={<ComposerSuggestions triggers={triggers} />}
    />
  );
}
