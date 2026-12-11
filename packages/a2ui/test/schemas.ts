/* web_core's v1.0 JSON Schemas, as it ships them (its exports do not name them, so they are imported by path), and an
   Ajv 2020-12 validator with the common types registered. The common types name the catalog in use as `catalog.json`
   beside them (its anyComponent and anyFunction): `current` is registered at that URI. */
import Ajv2020 from 'ajv/dist/2020';
import commonTypes from '../node_modules/@a2ui/web_core/src/v1_0/schemas/common_types.json';
import catalogDefinition from '../node_modules/@a2ui/web_core/src/v1_0/schemas/catalog_definition.json';
import basicCatalog from '../node_modules/@a2ui/web_core/src/v1_0/schemas/catalogs/basic/catalog.json';

export const COMMON = 'https://a2ui.org/specification/v1_0/common_types.json';
export const CURRENT = 'https://a2ui.org/specification/v1_0/catalog.json';
const FILES: Record<string, unknown> = { 'common_types.json': commonTypes, 'catalog_definition.json': catalogDefinition, 'catalogs/basic/catalog.json': basicCatalog };
export const schemaFile = (name: string) => structuredClone(FILES[name]) as Record<string, unknown>;

export function validator(current?: Record<string, unknown>) {
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  ajv.addSchema(schemaFile('common_types.json'));
  if (current) ajv.addSchema({ ...structuredClone(current), $id: CURRENT });
  return ajv;
}
