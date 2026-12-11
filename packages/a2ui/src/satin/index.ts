/* @satin-glass/a2ui/satin: the Satin catalog, beside A2UI's basic one, on protocol v1.0 (#407). A separate entry point,
   so an app that never imports it never loads DataTable, LogView or the formatting code:

     import { useA2ui } from '@satin-glass/a2ui';
     import { satinCatalogV1 } from '@satin-glass/a2ui/satin';
     const a2ui = useA2ui({ additionalCatalogs: [satinCatalogV1], onOutbound: send });

   The catalog document is also published without React, at `@satin-glass/a2ui/satin/v1/catalog.json`. */
import { createComponentImplementation, type ReactComponentImplementation } from '@a2ui/react';
import { Catalog } from '@a2ui/web_core';
import type { AdditionalCatalog } from '../catalogs';
import { A2uiSatinFacts, A2uiSatinStat, A2uiSatinTable } from './components';
import { A2uiSatinCitedText, A2uiSatinLog, A2uiSatinPlan, A2uiSatinSources } from './agent';
import { CitedTextApi, FactsApi, LogApi, PlanApi, SATIN_CATALOG_V1_ID, SATIN_DOCUMENT_OPTIONS, SourcesApi, StatApi, TableApi } from './schema';
import document from './v1/catalog.json';

export { SATIN_CATALOG_V1_ID };

/* component implementations are made once per page: @a2ui/react registers a custom element for each, for good */
let made: ReactComponentImplementation[] | undefined;
const components = () => (made ??= [
  createComponentImplementation(TableApi, A2uiSatinTable as never),
  createComponentImplementation(FactsApi, A2uiSatinFacts as never),
  createComponentImplementation(StatApi, A2uiSatinStat as never),
  createComponentImplementation(PlanApi, A2uiSatinPlan as never),
  createComponentImplementation(SourcesApi, A2uiSatinSources as never),
  createComponentImplementation(CitedTextApi, A2uiSatinCitedText as never),
  createComponentImplementation(LogApi, A2uiSatinLog as never),
]);

/**
 * The Satin catalog v1, for protocol v1.0 only: `Table` (DataTable), `Facts` (KeyValueList) and `Stat` (Stat); and the
 * agent's own work, `Plan` (TaskList), `Sources` (SourceList), `CitedText` (text with Citations) and `Log` (LogView). Pass
 * it in `useA2ui({ additionalCatalogs })` or `satinCatalogs({ additionalCatalogs })`; a component names it with
 * `"@catalogId"`. Its ID is `SATIN_CATALOG_V1_ID`, and `document` is its catalog document as served at that ID.
 */
export const satinCatalogV1: AdditionalCatalog = Object.freeze({
  id: SATIN_CATALOG_V1_ID,
  version: '1.0',
  document: document as Readonly<Record<string, unknown>>,
  /* made from the models, from which the document is computed (test/satin-catalog.test.ts checks they agree) */
  create: () => new Catalog(SATIN_CATALOG_V1_ID, '1.0', components(), [], SATIN_DOCUMENT_OPTIONS),
});
