import { Prose } from '@satin-glass/react';

/* the app renders the text (here as JSX; usually HTML from its Markdown renderer); Prose styles it */
export default function Example() {
  return (
    <Prose as="article" size="sm">
      <h2>Release notes</h2>
      <p>
        The <code>Composer</code> now grows with its text. See the <a href="https://github.com/webispy/satin-glass/blob/main/CHANGELOG.md">changelog</a> for details.
      </p>
      <ul>
        <li>Enter sends; Shift+Enter adds a line.</li>
        <li>The send button becomes a stop button while an answer streams.</li>
      </ul>
      {/* a wide table scrolls inside this wrapper, keeping the table a table */}
      <div className="sg-prose-table-scroll" tabIndex={0} role="group" aria-labelledby="sizes">
        <table>
          <caption id="sizes">Sizes</caption>
          <thead><tr><th>Size</th><th align="right">Text</th></tr></thead>
          <tbody><tr><td>md</td><td align="right">16/24</td></tr><tr><td>sm</td><td align="right">15/22</td></tr></tbody>
        </table>
      </div>
    </Prose>
  );
}
