import { useState } from 'react';
import { TreeView, type TreeItem } from '@satin-glass/react';

/* every child given: nothing to load */
const files: TreeItem[] = [
  { id: 'src', label: 'src', children: [
    { id: 'src/app', label: 'app.tsx' },
    { id: 'src/main', label: 'main.tsx' },
  ] },
  { id: 'readme', label: 'README.md' },
];

/* "lib" has children still to load */
const workspace: TreeItem[] = [
  { id: 'src', label: 'src', children: [
    { id: 'src/app', label: 'app.tsx' },
    { id: 'src/lib', label: 'lib', hasChildren: true },
  ] },
  { id: 'readme', label: 'README.md' },
];

export default function Example() {
  const [tree, setTree] = useState(workspace);
  return (
    <>
      {/* nothing set: a tree to open and close; Enter or a press on a row calls onItemActivate */}
      <TreeView label="Files" items={files} onItemActivate={(it) => console.log(it.id)} />
      {/* one selected item; a branch with hasChildren loads its children when it first opens, and the app puts them
          into items (a new array: items is immutable) */}
      <TreeView label="Workspace" items={tree} selectable="single" defaultSelected={['src/app']} indentGuides="connectors"
        onLoadChildren={async (it) => {
          const children: TreeItem[] = [{ id: `${it.id}/util`, label: 'util.ts' }];
          setTree((t) => t.map((x) => (x.id === 'src' ? { ...x, children: x.children!.map((c) => (c.id === it.id ? { ...c, children } : c)) } : x)));
        }} />
    </>
  );
}
