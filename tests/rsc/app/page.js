// A server component calling every plain function, from the root entry and from a category entry, next to components
import {
  Button, describeWeekdays, meterTone, niceTicks, pageWindow, summarizeToolCallStatuses, tableToCSV, toISODate, toTimeString,
} from '@satin-glass/react';
import { DataTable, Meter, tableToCSV as fromData } from '@satin-glass/react/data';
import { Paged } from './paged';

export default function Page() {
  const out = {
    niceTicks: niceTicks(0, 100, 5),
    tableToCSV: tableToCSV([{ a: 1 }], [{ key: 'a', header: 'A' }]),
    sameFunction: fromData === tableToCSV,
    pageWindow: pageWindow(5, 20),
    toISODate: toISODate(new Date(2026, 0, 2)),
    toTimeString: toTimeString(7, 5),
    describeWeekdays: describeWeekdays([1, 2, 3, 4, 5], { locale: 'ko-KR' }),
    summarizeToolCallStatuses: summarizeToolCallStatuses(['done', 'failed']),
    meterTone: meterTone(90, 0, 100, 30, 70, 10),
  };
  return <main><pre id="out">{JSON.stringify(out)}</pre><Button>OK</Button><Meter value={40} label="Usage" /><Meter value={Number.NaN} label="Down" /><Paged />
    <DataTable aria-label="Orders" rows={[{ id: 21, name: 'Chair' }]} columns={[{ key: 'name', header: 'Name' }]} rowKey="id" rowCount={40} rowOffset={20} /></main>;
}
