/* R-068: an error that comes back after Approve or Send is said, not only added to the buttons' description (which a
   screen reader may not read while the button keeps the focus): it goes into an alert that is there from the start */
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { ApprovalRequest, QuestionRequest } from '../src';

afterEach(cleanup);
const noop = () => {};

describe.each([
  ['ApprovalRequest', (p: { pending?: boolean; error?: string }) => <ApprovalRequest title="Push" onDecide={noop} {...p} />],
  ['QuestionRequest', (p: { pending?: boolean; error?: string }) => <QuestionRequest question="Which branch?" onRespond={noop} {...p} />],
])('%s', (_, card) => {
  it('has an empty alert before any error, and puts the error in it when one comes back', () => {
    const { rerender } = render(card({}));
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toBe('');
    rerender(card({ pending: true }));
    rerender(card({ error: 'Could not send' }));
    /* the same element, so the words are heard as new content of a live alert */
    expect(screen.getByRole('alert')).toBe(alert);
    expect(alert.textContent).toBe('Could not send');
  });
  it('empties it for a retry, so the next failure is said again', () => {
    const { rerender } = render(card({ error: 'Could not send' }));
    rerender(card({ pending: true, error: 'Could not send' }));
    expect(screen.getByRole('alert').textContent).toBe('');
    rerender(card({ error: 'Could not send' }));
    expect(screen.getByRole('alert').textContent).toBe('Could not send');
  });
  it('says it in one place: the description is the alert', () => {
    const { container } = render(card({ error: 'Could not send' }));
    expect(container.textContent!.split('Could not send')).toHaveLength(2);
    expect(container.querySelector(`[aria-describedby~="${screen.getByRole('alert').id}"]`)).not.toBeNull();
  });
  it('still shows the error under the buttons, as their description', () => {
    const { container } = render(card({ error: 'Could not send' }));
    const shown = container.querySelector('.sg-request__error')!;
    expect(shown.textContent).toBe('Could not send');
    expect(container.querySelector(`[aria-describedby~="${shown.id}"]`)).not.toBeNull();
  });
});
