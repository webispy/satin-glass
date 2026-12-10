/* A form example (#395): a made-up workshop sign-up, put together only from the library's fields inside a plain
   <form>. It shows what a form gets from them with no state of the app's own: required fields that stop the submit and
   say why, a reset that puts every field back to its default, and what the browser would send, listed by name after a
   submit (nothing is sent). Every name and date is made up. */
import { useState, type FormEvent } from 'react';
import {
  Banner, Button, Card, CardBody, CardHeader, Checkbox, ChipGroup, Code, Combobox, DatePicker, KeyValueList, NumberField, Select, Switch, Text, TextField, TimePicker,
} from '@satin-glass/react';
import { Page, Section } from '../shared';
import { L, useLocale, useT } from '../i18n';
import { useSite } from '../frame';

export function FormExample() {
  const t = useT(), locale = useLocale(), site = useSite();
  /* what the last submit would have sent, in order, as the browser builds it; null before one, or after a reset */
  const [sent, setSent] = useState<[string, string][] | null>(null);
  /* a Switch is a button, not a form control: the app puts what it means in a field of its own */
  const [updates, setUpdates] = useState(false);
  /* a Checkbox keeps its state through a form's reset, so the app holds it and clears it on reset */
  const [terms, setTerms] = useState(false);
  const today = new Date();
  /* three months on, kept in its month: 31 January gives 30 April, not 1 May */
  const lastDay = new Date(today.getFullYear(), today.getMonth() + 3, Math.min(today.getDate(), new Date(today.getFullYear(), today.getMonth() + 4, 0).getDate()));

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSent([...new FormData(e.currentTarget)].map(([k, v]) => [k, String(v)]));
  };

  return (
    <Page title={t({ en: 'Form', ko: '폼' })}
      intro={<L en="A made-up workshop sign-up, built from the library's fields in a plain form element. The fields take part in the form as native ones do: required ones stop submission, Reset puts them back, and the form data holds each one's value under its name."
        ko="라이브러리의 필드를 일반 form 요소에 넣어 만든 가상의 워크숍 신청서입니다. 필드는 네이티브 필드처럼 폼에서 동작합니다. 비어 있는 필수 필드는 제출을 막고, 초기화하면 기본값으로 돌아가며, 폼 데이터에는 각 필드의 값이 해당 name으로 들어갑니다." />}
      >
      <Section id="sign-up" refs={['TextField', 'NumberField', 'Select', 'Combobox', 'DatePicker', 'TimePicker', 'ChipGroup', 'Switch', 'Checkbox']} title={t({ en: 'Workshop sign-up', ko: '워크숍 신청' })} intro={<L
        en="Submit it empty to see the required fields say what they need. Nothing is sent: the form data is listed below instead."
        ko="비운 채로 제출하면 필수 필드가 필요한 입력을 안내합니다. 실제로 보내지는 않고, 대신 폼 데이터를 아래에 보여 줍니다." />}>
        <form className="form-example" onSubmit={submit} onReset={() => { setSent(null); setUpdates(false); setTerms(false); }}>
          <Card>
            <CardHeader title={t({ en: 'You', ko: '신청자' })} />
            <CardBody className="form-example__fields">
              <TextField label={t({ en: 'Name', ko: '이름' })} name="name" required autoComplete="name" />
              <TextField label={t({ en: 'Email', ko: '이메일' })} name="email" type="email" required autoComplete="email" />
              <NumberField label={t({ en: 'People', ko: '인원' })} name="people" defaultValue={1} min={1} max={6} locale={locale}
                helperText={t({ en: 'Up to 6', ko: '최대 6명' })} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title={t({ en: 'When', ko: '일정' })} />
            <CardBody className="form-example__fields">
              <Select label={t({ en: 'Session', ko: '세션' })} name="session" required placeholder={t({ en: 'Choose a session', ko: '세션 선택' })} options={[
                { value: 'basics', label: t({ en: 'Glass basics', ko: '유리 기초' }) },
                { value: 'motion', label: t({ en: 'Motion and springs', ko: '모션과 스프링' }) },
                { value: 'a11y', label: t({ en: 'Accessible forms', ko: '접근성을 갖춘 폼' }) },
              ]} />
              <DatePicker label={t({ en: 'Day', ko: '날짜' })} name="day" required locale={locale} min={today} max={lastDay}
                helperText={t({ en: 'Within 3 months', ko: '3개월 이내' })} />
              <TimePicker label={t({ en: 'Arrival', ko: '도착 시간' })} name="arrival" defaultValue="09:30" locale={locale} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title={t({ en: 'Choices', ko: '선택 사항' })} />
            <CardBody className="form-example__fields">
              <Combobox multiple label={t({ en: 'Topics', ko: '관심 주제' })} name="topics" placeholder={t({ en: 'Search topics', ko: '주제 검색' })} options={[
                { value: 'tokens', label: t({ en: 'Design tokens', ko: '디자인 토큰' }) },
                { value: 'overlays', label: t({ en: 'Overlays', ko: '오버레이' }) },
                { value: 'tables', label: t({ en: 'Tables', ko: '표' }) },
                { value: 'charts', label: t({ en: 'Charts', ko: '차트' }) },
              ]} />
              <ChipGroup label={t({ en: 'Lunch', ko: '점심' })} name="lunch" required options={[
                { value: 'regular', label: t({ en: 'Regular', ko: '일반' }) },
                { value: 'vegetarian', label: t({ en: 'Vegetarian', ko: '채식' }) },
                { value: 'none', label: t({ en: 'No lunch', ko: '먹지 않음' }) },
              ]} />
              <div className="form-example__checks">
                <label className="form-example__switch"><Switch checked={updates} onChange={setUpdates} /><Text as="span">{t({ en: 'Email me about upcoming workshops', ko: '다음 워크숍 소식을 이메일로 받기' })}</Text></label>
                <input type="hidden" name="updates" value={updates ? 'yes' : 'no'} />
                <Checkbox name="terms" required checked={terms} onChange={setTerms} label={t({ en: 'I agree to the workshop rules', ko: '워크숍 규칙에 동의합니다' })} />
              </div>
            </CardBody>
          </Card>
          <div className="form-example__actions">
            <Button type="submit" variant="filled">{t({ en: 'Sign up', ko: '신청' })}</Button>
            <Button type="reset" variant="plain">{t({ en: 'Reset', ko: '초기화' })}</Button>
          </div>
        </form>
        {sent && (
          <div className="form-example__sent">
            <Banner tone="success" title={t({ en: 'The form would send this', ko: '폼이 보낼 내용' })} />
            <KeyValueList mono aria-label={t({ en: 'Form data', ko: '폼 데이터' })} items={sent.map(([k, v], i) => ({ id: `${k}-${i}`, label: k, value: v }))} />
          </div>
        )}
      </Section>

      <Section id="values" title={t({ en: 'What each field sends', ko: '필드마다 보내는 값' })} intro={<L
        en={<>The types each field takes and gives, and the text it adds to the form data, are listed in <a href={site('reference', '#/guide/forms')}>the Forms guide</a>.</>}
        ko={<>필드마다 받는 값과 돌려주는 값의 타입, 그리고 폼 데이터에 넣는 텍스트는 <a href={site('reference', '#/guide/forms')}>폼 가이드</a>에 정리되어 있습니다.</>} />}>
        <div className="guide">
          <p><L en={<>A date goes into the form data as <Code>2026-12-10</Code>, a range as <Code>2026-12-10/2026-12-12</Code>, a time as <Code>09:30</Code>, and each value of a multiple Combobox under the same name.</>}
            ko={<>날짜는 <Code>2026-12-10</Code>, 기간은 <Code>2026-12-10/2026-12-12</Code>, 시간은 <Code>09:30</Code> 형식으로 들어가고, 여러 개를 고르는 콤보박스에서는 값마다 같은 name으로 하나씩 들어갑니다.</>} /></p>
        </div>
      </Section>
    </Page>
  );
}
