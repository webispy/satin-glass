/* STUDY (#382), not for the tree: the pressed look of a plain or neutral Button with aria-pressed, 2 × 2.
   Text of a pressed plain accent button: label | accent-on-soft. Cue: fill only | fill + 1 px inset stroke. */
import { useState } from 'react';
import { Button, IconButton, Message, Stack, Text } from '@satin-glass/react';
import { Bookmark, ThumbsUp, ThumbsDown, WrapText } from 'lucide-react';
import { Demo, Page, Section } from '../shared';
import { useT } from '../i18n';

const CSS = `.s382 .s382-grid { display: grid; grid-template-columns: auto auto auto; gap: 8px 16px; align-items: center; } .s382 .s382-on { background: var(--sg-bg-grouped); padding: 12px; border-radius: 12px; }`;

function Row({ label, children }: { label: string; children: (on: boolean) => React.ReactNode }) {
  return (<>
    <Text variant="footnote" tone="secondary">{label}</Text>
    <div>{children(false)}</div>
    <div>{children(true)}</div>
  </>);
}

function Cell({ ink, cue, title }: { ink: 'label' | 'soft'; cue: 'fill' | 'stroke'; title: string }) {
  const t = useT();
  const [wrap, setWrap] = useState(true);
  return (
    <Demo col caption={title}>
      <div className="s382" data-ink={ink} data-cue={cue}>
        <div className="s382-grid">
          <span />
          <Text variant="footnote" tone="secondary">{t({ en: 'off', ko: '꺼짐' })}</Text>
          <Text variant="footnote" tone="secondary">{t({ en: 'on (aria-pressed)', ko: '켜짐 (aria-pressed)' })}</Text>
          <Row label={t({ en: 'plain, text', ko: '플레인, 글자' })}>{(on) => <Button size="sm" variant="plain" startIcon={<WrapText />} aria-pressed={on}>{t({ en: 'Wrap lines', ko: '줄바꿈' })}</Button>}</Row>
          <Row label={t({ en: 'plain, icon', ko: '플레인, 아이콘' })}>{(on) => <IconButton size="sm" label={t({ en: 'Bookmark', ko: '북마크' })} icon={<Bookmark />} aria-pressed={on} />}</Row>
          <Row label="neutral">{(on) => <Button size="sm" variant="neutral" aria-pressed={on}>{t({ en: 'Follow', ko: '따라가기' })}</Button>}</Row>
        </div>
        <div className="s382-on" style={{ marginTop: 12 }}>
          <Stack direction="row" gap={2} wrap>
            <Button size="sm" variant="plain" startIcon={<WrapText />} aria-pressed={wrap} onClick={() => setWrap(!wrap)}>{t({ en: 'Wrap lines', ko: '줄바꿈' })}</Button>
            <IconButton size="sm" label={t({ en: 'Bookmark', ko: '북마크' })} icon={<Bookmark />} aria-pressed />
            <Button size="sm" variant="neutral" aria-pressed>{t({ en: 'Follow', ko: '따라가기' })}</Button>
            <Button size="sm" variant="neutral">{t({ en: 'Clear', ko: '비우기' })}</Button>
          </Stack>
        </div>
        <Message speaker="assistant" style={{ marginTop: 12 }} actions={<>
          <IconButton size="sm" label={t({ en: 'Good answer', ko: '좋은 답변' })} icon={<ThumbsUp />} aria-pressed />
          <IconButton size="sm" label={t({ en: 'Bad answer', ko: '아쉬운 답변' })} icon={<ThumbsDown />} />
          <Button size="sm" variant="plain" aria-pressed>{t({ en: 'Show calls', ko: '호출 보기' })}</Button>
        </>}>{t({ en: 'An answer, with its actions under it.', ko: '답변과 그 아래의 동작 버튼.' })}</Message>
      </div>
    </Demo>
  );
}

export function Study382() {
  const t = useT();
  return (
    <Page title="Study #382">
      <style>{CSS}</style>
      <Section title={t({ en: 'Pressed look: text colour × cue', ko: '눌린 모양: 글자색 × 표시' })}>
        <Cell ink="label" cue="stroke" title="B1 (controls.css)" />
      </Section>
    </Page>
  );
}
