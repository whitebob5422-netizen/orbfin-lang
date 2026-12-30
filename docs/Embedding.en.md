# Use Orbfin in your application

Orbfin draws the code blocks of a Markdown note and lets people edit them. It works beside Mermaid and does not contain it: pass in the version your application already uses.

| Where | What to use |
|---|---|
| A web page or the window of an Electron app | `embed` from `orbfin/embed` |
| markdown-it, or HTML made on a server | `markdownIt` from `orbfin/embed` |
| Pictures in Node.js or the main process of Electron | `loadAssets` from `orbfin/node` |
| Editing figures in place | `orbfin/editor` |
| Writing whole notes with text, tables and figures | `orbfin/note` |

```sh
npm install orbfin
```

TypeScript types are included. `orbfin/embed` is about 100 KB compressed and `orbfin/editor` about 175 KB, without Mermaid. Both need no other package at run time. `orbfin/note` uses CodeMirror 6.

## Draw a note

```js
import mermaid from 'mermaid'
import { embed } from 'orbfin/embed'
import 'orbfin/embed.css'

mermaid.initialize({ startOnLoad: false })
const figures = await embed(document.querySelector('#note'), { mermaid })
```

Every `mermaid` and `orbfin` code block inside `#note` becomes a figure. A mistake in one figure does not stop the others: look at `problems` and `error` of each entry in `figures`.

| Option | Meaning |
|---|---|
| `mermaid` | Your Mermaid. Without it, only `orbfin` blocks are drawn |
| `assets` | Pictures by name: `{ name: { url, w, h } }` |
| `resolve(name)` | Called for a picture that `assets` does not hold. May be asynchronous |
| `icons` | More icons |
| `showProblems` | `false` hides the lines that could not be applied |

## Supply pictures

`src="images/camera.jpg"` is only a name. Orbfin never reads a file or an address by itself. In Node.js:

```js
import { loadAssets } from 'orbfin/node'

const { assets, problems } = loadAssets(source, { dir: folderOfTheNote, root: folderOfAllNotes })
```

Files outside `root` are not read. PNG, JPEG and WebP are supported.

## Edit one figure

```js
import mermaid from 'mermaid'
import { createEditor } from 'orbfin/editor'
import 'orbfin/editor.css'

mermaid.initialize({ startOnLoad: false })
const editor = createEditor(element, {
  language: 'mermaid',
  source,
  mermaid,
  onChange: source => save(source)
})
```

`onChange` receives the complete source after each finished edit. Call `editor.setSource(text)` when the text changes elsewhere, and `editor.destroy()` when you remove the element. Editing is made for a mouse and a keyboard.

## Edit figures inside CodeMirror 6

```js
import * as state from '@codemirror/state'
import * as view from '@codemirror/view'
import * as commands from '@codemirror/commands'
import mermaid from 'mermaid'
import { codeMirror } from 'orbfin/editor'
import 'orbfin/editor.css'

const figures = codeMirror({ state, view, commands }, { mermaid })
new view.EditorView({ parent, doc, extensions: [commands.history(), figures] })
```

Pass your own CodeMirror modules, because a second copy on the page does not work.

## React

There is no separate React package. This component is a starting point. It has not been tested as part of Orbfin.

```jsx
function Figure({ source, onChange }) {
  const host = useRef(null), editor = useRef(null), changed = useRef(onChange)
  changed.current = onChange
  useEffect(() => {
    editor.current = createEditor(host.current, { language: 'mermaid', source, mermaid, onChange: s => changed.current(s) })
    return () => editor.current.destroy()
  }, [])
  useEffect(() => {
    if (editor.current.source !== source) editor.current.setSource(source)
  }, [source])
  return <div ref={host} />
}
```

## Electron

[integrations/electron](../integrations/electron) is a small application that runs. The main process reads and writes the note and its pictures. The window draws and edits.

The [Japanese guide](Embedding.ja.md) covers every option. The types in [`types/`](../types) list them in English.
