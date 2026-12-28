# Orbfin 0.10.0 quickstart

Orbfin turns text into a diagram and a structured description of that diagram. You can start with a group of shapes and let Orbfin calculate their sizes and positions. Install it with `npm install orbfin`. The license is [MIT](../LICENSE).

The bundled HTML examples in `dist/` work offline in a browser. After editing the source, run `node build.cjs` in the project root with Node.js 18 or later to rebuild the library and examples.

## Create a two-page report

Open [the inspection log](../examples/document.orbfin) in `dist/Orbfin-Images.html` with **開く** (Open). You can also launch the same example from [page 19 of the guide](Orbfin-Manual.html#p19). Save your current work before opening a new document. For an English version, save the following as a UTF-8 `.orbfin` file.

```orbfin
master report {
  slide 16:9
  title: text "{{title}}" at=[60,72] align=left font=36 bold
  number: text "{{page}} / {{pages}}" at=[900,490] align=right
  summary: text "{{note}}" at=[60,172] align=left font=24 wrap=780 leading=1.6 rich
}
figure report "Inspection results"
use report note="We inspected 100 units. [Two units](#B34926,bold) need another photograph before shipment."
results: table at=[60,250] widths=[180,140,520] align=[left,right,left] font=22 {
  labels: head cells=["Status","Count","Action"]
  pass: tr cells=["Pass","98","Ship"]
  hold: tr cells=["Hold","2","Take new photographs"]
}
---
figure report "Shift handover"
use report note="Clean the camera lens, then photograph both units again under the same conditions."
next: text "If the lines persist, send the images to [Quality](#087E72,bold)."
  at=[60,320] align=left font=26 wrap=840 leading=1.6 rich
```

To reserve space below a table, set `maxHeight=200` on its opening line. Vertical padding shrinks as rows grow. If the text still cannot fit, Orbfin asks you to increase the limit or split the table.

1. Choose **マスター** (Master). Change the font size of `title` to update both pages. Each `use report` fills in the figure title, page numbers and the page's own `note`. Placeholders work inside quoted strings.
2. Change `wrap` to narrow the paragraph. The line height is the font size times `leading`. The source retains the original text as it wraps.
3. Enable `rich` on a text element or table to style a phrase with a color, `bold`, `mono`, or a combination. Without this flag, bracketed text appears literally.
4. Edit a cell on page one. The table starts at its top-left corner. Give each row one string per column, including numbers. Column widths stay fixed and rows grow to fit the text.

Use **保存 → 全ページのコードを保存** to keep the master and both pages together. Choose **全ページを画像ごと保存** for a single `.orbfinpack.json` file with the master, pages, referenced images and enabled extension. **この図のコードを保存** saves the current page with the master applied. In JavaScript, `Orbfin.readDeck(source)` returns the definitions in `preamble`, the original page bodies in `pages` and standalone pages in `resolved`. Use `Orbfin.pages(source)` to get just the standalone pages.

## Edit the drawing and its source

Open `dist/Orbfin-Images.html` or choose **エディター** in the offline guide. Stay on the **コード** (Code) tab.

1. Click the middle box in example 01 to highlight its source line. Double-click the box, change the label and press Enter. Edit the quoted text in the code to see the change in the preview.
2. With a shape selected, choose **図形を追加** (Add shape) to insert a sibling after it. Drag the new shape onto another sibling to reorder the steps. The automatic arrows follow the new order. Use the properties panel to change color or shape where supported.
3. Choose **保存** (Save), then **この図を画像ごと保存** to keep your images with the source. Use **開く** (Open) to reload it. The editor can also open legacy `.draw` and `.drawpack.json` files.

Use **新規** (New) to start a drawing. Choose **接続** (Connect) and pick the source and target. You can select a connector you added to change its endpoints. Layout-generated connectors follow the layout rules.

Dragging an automatically placed shape changes the source order without adding coordinates. Dragging an independent shape with a numeric `at=[x,y]` changes its coordinates. Drag empty space to pan, scroll to zoom and double-click empty space to fit. Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z undo and redo edits to the current page’s source. Images and extension definitions have separate controls.

## Photos and pluggable concepts

Open `dist/Orbfin-Images.html`. The gallery includes 12 working examples. Select a thumbnail to replace an image. To keep the current page, referenced images and optional JSON recipe together, save a `.orbfinpack.json` file. A plain `.orbfin` file stores text only.

```orbfin
figure structure "Send frames to the inspection PC"
cam: box "Camera" src="camera" alt="Machine vision camera"
pc: box "Inspection PC"
cam -> pc "frames"
```

The shape ID is `cam`. The asset key is `camera`. Pass a map of asset keys to objects with `url` (PNG, JPEG or WebP data URL), `w` and `h`. Use `fit=contain` for the entire image or `fit=cover` to crop. Use `image` for a separate picture, or attach `src` and `alt` to a box, cell, tier, stage, layer, set or intersection. Use a standalone image for focus and zoom. The author supplies the description.

The default Orbfin library includes seven standard concepts. You can also start with the core library and register the standard concepts and your own extensions separately.

```js
import Core from './dist/orbfin-core.mjs'
import Standard from './dist/orbfin-standard.mjs'
const Orbfin = Core.use(Standard)
const Custom = Orbfin.use({
  api: 1, name: 'factory', version: '1.0.0',
  concepts: { inspectionLine: {layout:'row', min:2, max:8, connect:'->', relation:'movesTo'} }
})
```

Each call returns an independent instance. JSON recipes specify child counts, the underlying layout, connections and semantic relations between consecutive children. Host developers can supply their own measurement and composition functions. See [a working custom layout](../extensions/staircase.cjs) and [the registration guide in Japanese](Extensions.ja.md). The editor accepts only declarative JSON and never evaluates code from a drawing.

```sh
node cli.cjs examples/images.orbfin photo-output --extension extensions/factory.json
node cli.cjs examples/inspection.orbfinpack.json pack-output
```

## Try the diagram atlas

Open `dist/Orbfin-Atlas.html` locally. The file embeds two independent renderers and 40 examples. Select a diagram under **構図一覧** and switch between v0.6 and v0.7. **コード** edits the original, **構造** shows the machine-readable description and **展開** shows positioned primitives. Grades refer to the initial examples. Save edits before leaving the page.

```orbfin
figure structure "Two feeds share the same receiver"
cell: network {
  sensors: zone "Sensors" color=mint {
    a: box "Camera A"
    b: box "Camera B"
  }
  host: zone "Inspection" color=blue dashed {
    pc: box "Receiver"
    disk: cylinder "Archive"
  }
}
a -> pc bundle=frames
b -> pc bundle=frames
pc -> disk "Store" route=ortho
rel a movesTo pc "Frames"
rel b movesTo pc "Frames"
```

`zone` wraps children in a named frame. Set `layout` to `stack` (default), `row`, `grid` or `network`. Connect leaf IDs. A zone itself cannot be a wire endpoint. Use `route=ortho` for right angles. A bundle joins two or more unlabelled one-way arrows of matching style with one shared endpoint and distinct branches. If no clear common channel is found, the arrows remain separate.

`Orbfin.describe` records visible zones, bundle membership and each edge’s logical boundary transitions. `exit` lists inner to outer zones, `enter` lists outer to inner zones. Shared ancestors are omitted. Check `bundles[].shared` and `warnings` before relying on the result. The layout engine cannot guarantee crossing-free drawings.

## Trace connections

Open `dist/Orbfin-Reference-Lab.html`. Choose a node to see all its connections, then select an edge and its line-number button to jump to the source. The 24 reconstructions include links to the original references and Japanese notes on which details were changed. Only the links require a network connection.

```orbfin
figure structure "Two senders share a broker. Errors also go to storage."
messaging: network {
  phone: box "Phone"
  browser: box "Browser"
  broker: box "Broker" color=navy solid
  console: box "Console"
  store: cylinder "Archive"
}
phone -> broker "events"
browser -> broker "events"
broker -> console "normal" color=mint
broker -> console "error" color=red
broker -> store "error" color=red
```

Use one line per connection. Multiple links between the same two shapes keep their labels and have separate attachment points. For vertical flow, use `network direction=down`. A standalone page of connected, unpositioned primitives uses network layout implicitly. Network blocks accept individual shapes and zones. Use a parent layout to combine several networks. Routing is heuristic. Review crossings and long labels at the intended output scale.

## Try a diagram

Open `dist/Orbfin-AutoLayout.html` in a browser. The file includes 24 examples, an editor, the renderer and the images. Select an example in **作例一覧**. Use its example action to switch between the original and a variation, or edit the **コード** tab yourself.

```orbfin
figure structure "The inspection station connects to three devices."
station: radial {
  hub: circle "Station" color=navy solid
  camera: box "Camera" color=mint
  light: box "Lighting" color=mint
  motor: box "Motor" color=amber
}
```

The first child is the hub. Add `sensor: box "Sensor"` before the closing brace and update the summary to say “four devices”. The other devices move to make room. **展開** shows the calculated positions. **構造** shows the hub ID and the `spokeOf` references. Keep the original source for future edits.

## Mix layouts with meaning

```orbfin
figure comparison "Compare two ways to capture a part image."
methods: compare {
  bench: stack {
    benchName: text "Test bench" bold
    button: box "Manual trigger" color=blue
  }
  line: stack {
    lineName: text "Production line" bold
    trigger: box "Sensor trigger" color=mint
  }
}
```

Each `stack` places its children vertically. The `compare` block puts the stacks side by side and records a `bench compares line` relation. Change it to `row` to remove the generated comparison relation. The summary stays as written.

Use `wrap` to break a list across rows, `orbit` for an open center and `cluster` to pack items together. For nested sets, `rings` takes two to six `layer` children from outside in. For a narrowing sequence, `funnel` takes two to six `stage` children from top to bottom.

## Annotate an image

```orbfin
figure annotation "Inspect the connector and the bracket."
assembly: annotate {
  body: image src="camera" alt="A camera on a bracket"
  cable: detail "Cable connector" region=ne
  hardware: detail "Mounting screws" region=e
}
```

Orbfin selects the upper-right and middle-right cells of a 3×3 grid on the source image. It positions the insets, captions and leader lines. The labels are author claims. Check the crops if the image changes.

In the AutoLayout demo, **保存** saves the source of all pages. **SVG 書き出し** saves the current view as a diagram with embedded images. Replacing an image affects the open session. A `.orbfin` file stores asset names, so keep your assets alongside it.

## Annotate Mermaid diagrams

Add lines that Mermaid skips as comments. Every diagram type of Mermaid is supported. Name a part by its id, or by its text in quotes when the source gives it no id, as in `labels "Design"`. In a `yaml` diagram, start the lines with `# %% orbfin`.

```mermaid
flowchart LR
  shot[Capture] --> judge{Pass?}
%% orbfin shot icon=camera move=[0,20]
%% orbfin note1: note "0.2 mm or wider is a scratch" labels judge
%% orbfin note2: note "30 a minute" labels shot->judge color=blue
```

Apply them with the host's own Mermaid through `dist/orbfin-mermaid.mjs`. `OrbfinMermaid.render(mermaid, container, source, options)` returns a view whose `problems` lists every line that could not be applied. Parts can be moved where a position has no meaning of its own, such as in flowcharts and mind maps. In charts, timelines and sequence diagrams, `move` is reported and ignored. `dist/Orbfin-Mermaid.html` is a page to try it. It loads Mermaid from a CDN.

## Run locally

Run these commands from the project root with Node.js 18 or later. No package installation is needed.

```sh
node build.cjs
npm test
node cli.cjs examples/atlas.orbfin rendered
```

Choose a new destination each time. For plain `.orbfin` files, the CLI looks for `assets.json` in the same directory as the input. It writes an SVG, a structure report and expanded Orbfin code for each page.

For an ES module integration, save this as `demo.mjs` in the project root and run `node demo.mjs`.

```js
import { readFileSync } from 'node:fs'
import Orbfin from './dist/orbfin.mjs'

const source = readFileSync('examples/atlas.orbfin', 'utf8')
const assets = JSON.parse(readFileSync('examples/assets.json', 'utf8'))
const [page] = Orbfin.pages(source)
const svg = Orbfin.render(page, assets)
const report = Orbfin.describe(page, assets)
const expanded = Orbfin.expand(page, assets)
console.log(report.hierarchy, svg.length, expanded.length)
```

Use `Orbfin.toJSON(page)` for the authored hierarchy. Pass assets to all three layout calls so image proportions match. Separate pages with `---` on its own line. IDs are case-sensitive ASCII names, unique within a page. Labels can use any language inside double quotes.

CommonJS users can call `require('./dist/orbfin.cjs')`. In a browser, load `dist/orbfin.js` as a classic script and use `globalThis.Orbfin`. The earlier slide demos remain in `dist/Orbfin-Introduction.html` and `dist/Orbfin-Gallery.html`.
