import { Citation, Message, Prose, SourceList, type Source } from '@satin-glass/react';

/* the app's own sources for an answer, numbered in the order the answer cites them */
const sources: Source[] = [
  { title: 'Damped harmonic oscillator', url: 'https://example.com/physics/damping', site: 'Physics notes',
    snippet: 'A spring with damping settles without bouncing when the damping ratio is one or more.' },
  { title: 'Design language, section 6', url: 'https://example.com/docs/motion' },
  { title: 'motion-study.pdf' },
];

export default function Example() {
  return (
    <Message speaker="assistant">
      <Prose>
        {/* a chip after the claim it supports; a word joiner (U+2060) keeps it on the same line as the word before, with no space */}
        <p>
          A critically damped spring settles fastest without overshoot{'\u2060'}<Citation index={1} source={sources[0]} />,
          which is why the snappy spring is tuned close to it{'\u2060'}<Citation index={2} source={sources[1]} /><Citation index={3} source={sources[2]} />.
        </p>
      </Prose>
      <SourceList sources={sources} />
    </Message>
  );
}
