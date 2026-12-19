/* R-196: an AppBar keeps one ref for its bar across renders: a parent that renders again renders it once, with no
   second render asked for by its glass light letting the bar go and taking it again */
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { Profiler, useState } from 'react';
import { act } from 'react';
import { AppBar } from '../src';

afterEach(cleanup);

describe('an AppBar whose parent renders again', () => {
  it('renders once for it', () => {
    let commits = 0, bump = () => {};
    function Parent() {
      const [n, setN] = useState(0);
      bump = () => setN((x) => x + 1);
      return <Profiler id="bar" onRender={() => { commits++; }}><AppBar title={`Inbox ${n > 99 ? '' : ''}`} /></Profiler>;
    }
    render(<Parent />);
    commits = 0;
    act(() => bump());
    act(() => bump());
    expect(commits).toBe(2);
  });
});
