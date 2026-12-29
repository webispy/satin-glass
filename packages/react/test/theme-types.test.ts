/* An app may compile with exactOptionalPropertyTypes, where an option takes an explicit `undefined` only if its type
   says so; the library's own typecheck does not, so the fixture is checked here once more with it (#807). */
import { expect, it } from 'vitest';
import { join } from 'node:path';
import ts from 'typescript';

it('a theme\'s settings take an explicit undefined under exactOptionalPropertyTypes, and createTheme infers the same', () => {
  const file = join(import.meta.dirname, 'theme.types.tsx');
  const { config } = ts.readConfigFile(join(import.meta.dirname, '../../../tsconfig.base.json'), ts.sys.readFile);
  const { options } = ts.convertCompilerOptionsFromJson({ ...config.compilerOptions, exactOptionalPropertyTypes: true, noEmit: true, types: [] }, import.meta.dirname);
  const program = ts.createProgram([file], options);
  expect(program.getSemanticDiagnostics(program.getSourceFile(file)).map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'))).toEqual([]);
}, 60000);
