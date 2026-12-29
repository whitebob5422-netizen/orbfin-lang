# Orbfin

Edit Mermaid diagrams with the mouse, annotate screenshots and draw sketches inside your Markdown files. Everything you do is saved as text in the same file, so it stays searchable and easy to review in Git.

![A Markdown note on the left and its flowchart in the editor on the right](https://raw.githubusercontent.com/whitebob5422-netizen/orbfin-lang/main/integrations/vscode/media/edit.jpg)

[日本語の説明](https://github.com/whitebob5422-netizen/orbfin-lang/blob/main/integrations/vscode/README.ja.md)

## Try it in a minute

1. Install the extension.
2. Press `F1` and run **Orbfin: Open the Sample**.
3. Drag a part of the diagram on the right. The text on the left follows.

## What you can do

**Edit Mermaid diagrams.** Press **Edit with the mouse** above a `mermaid` block. Press + to add a connected part, pull it to another part to connect them, double-click to change words. Parts can be moved in 11 kinds of diagram, including flowcharts, class, state, ER, C4 and architecture diagrams. In the others, such as Gantt charts, position carries meaning, so annotations and pictures move instead.

**Annotate pictures.** Press **Annotate this picture** above a picture in your note. Right-click the picture to add notes with leaders, numbers, frames and enlarged details. The picture file itself is never changed.

![A photograph with notes that point at two of its details](https://raw.githubusercontent.com/whitebob5422-netizen/orbfin-lang/main/integrations/vscode/media/picture.jpg)

**Insert figures.** Right-click in a Markdown file and choose a kind under **Figures (Orbfin)**. There are more than 30, from sequence diagrams to floor plans and sketches of machines. Or press **Edit with the mouse** above an empty `mermaid` block: the panel offers every kind, and the one you choose is ready to edit.

![An empty block and the kinds of figures to choose from](https://raw.githubusercontent.com/whitebob5422-netizen/orbfin-lang/main/integrations/vscode/media/insert.jpg)

**Preview.** The built-in Markdown preview shows the figures and annotations. Right-click a figure there to edit it.

## How it is stored

Annotations on a Mermaid diagram are comment lines. Viewers without Orbfin, such as GitHub, skip them and still draw the diagram.

````markdown
```mermaid
flowchart LR
  shot[Take a photo] --> judge{Pass?}
%% orbfin note1: note "0.2 mm or wider is a scratch" labels judge
```
````

Annotated pictures and sketches use an `orbfin` block. Viewers without Orbfin show it as text, so an annotated picture is not visible on GitHub.

````markdown
```orbfin
photo: image src="images/camera.jpg" alt="Industrial camera" size=[540,360]
note1: note "Tighten this first" labels photo at=[74.5%,48%]
```
````

## Good to know

- Needs VS Code 1.121 or later on a computer. It does not run in the browser version, vscode.dev.
- Pictures can be PNG, JPEG or WebP. Pictures from outside the workspace are copied to an `images` folder beside the note.
- Nothing is sent over the network.
- Turn off the links above figures with the setting `orbfin.codeLens`.

Orbfin is open source under the MIT license. The same editor is available for other applications as the npm package [orbfin](https://www.npmjs.com/package/orbfin). Report problems on [GitHub](https://github.com/whitebob5422-netizen/orbfin-lang/issues).
