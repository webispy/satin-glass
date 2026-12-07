import { useState } from 'react';
import { ApprovalRequest, CodeBlock, QuestionRequest, type ApprovalDecision, type QuestionResponse } from '@satin-glass/react';

/* stands for the app's call to its agent */
const sendToAgent = (answer: unknown) => new Promise<void>((resolve) => setTimeout(resolve, 600, answer));

export default function Example() {
  /* when the agent asked, in Unix epoch ms (from the server, with clockOffset if this device's clock may be off) */
  const [askedAt] = useState(() => Date.now() - 12_000);
  /* the decision and the response are the app's: kept with the conversation, so a reload shows the record */
  const [decision, setDecision] = useState<ApprovalDecision>();
  const [response, setResponse] = useState<QuestionResponse>();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <ApprovalRequest title="Push to main" description="The agent wants to run this command." askedAt={askedAt}
        alwaysScope="git push in this repository" decision={decision} pending={sending} error={error}
        onDecide={async (d) => {
          setSending(true); setError(undefined);
          try { await sendToAgent(d); setDecision(d); } catch { setError('Could not reach the agent. Try again.'); } finally { setSending(false); }
        }}>
        <CodeBlock code="git push origin main" />
      </ApprovalRequest>
      <QuestionRequest question="Which branch should I push to?" suggestions={['main', 'release/1.2']} askedAt={askedAt}
        response={response} onRespond={setResponse} />
      {/* answered: a one-line record, as loaded from history */}
      <QuestionRequest question="Run the tests first?" response={{ kind: 'answer', text: 'Yes' }} />
    </div>
  );
}
