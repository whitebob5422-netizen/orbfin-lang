# Orbfin

**A Markdown editor where you build Mermaid diagrams with the mouse.**

Type Markdown, and headings, lists and tables take their finished form on the spot. You write and read in one view, without a separate preview. Live Preview in Obsidian is one example of this way of writing. Build diagrams by text or by hand, then add shapes, pictures and annotations that say what they mean. Everything is saved as text in the same file, so it stays searchable and easy to review in Git. No account needed. [Try it in the browser](https://whitebob5422-netizen.github.io/orbfin-lang/).

![Writing a Markdown note, building a flowchart in it with the mouse, adding a note to the flowchart and to a photograph, and the text that this leaves in the file](https://raw.githubusercontent.com/whitebob5422-netizen/orbfin-lang/main/integrations/vscode/demo/demo.gif)

[日本語の説明](https://github.com/whitebob5422-netizen/orbfin-lang/blob/main/integrations/vscode/README.ja.md)

## Try it in a minute

1. Install the extension.
2. Press `F1` and run **Orbfin: New Note**, or right-click a folder in the Explorer.
3. Write. Right-click or type `/` to insert a figure or a table.

Open a Markdown file you already have with the book button at the top right, or with `Ctrl+Alt+O` (`Cmd+Alt+O` on a Mac). **Orbfin: Open the Sample** shows a finished example.

## What you can do

**Write whole notes.** The Orbfin editor shows text, tables and figures with their finished look while you write. Move the parts of a figure right there. Type into the cells of a table, and right-click for more rows and columns. A button at the top right goes back to the text. Run **Orbfin: Always Open Markdown Files in the Orbfin Editor** to start there every time.

![Text, a table and a flowchart written in one editor](https://raw.githubusercontent.com/whitebob5422-netizen/orbfin-lang/main/integrations/vscode/media/note.jpg)

**Edit Mermaid diagrams.** In the text, press **Edit with the mouse** above a `mermaid` block. Press + to add a connected part, pull it to another part to connect them, double-click to change words. Parts can be moved in 11 kinds of diagram, including flowcharts, class, state, ER, C4 and architecture diagrams. In the others, such as Gantt charts, position carries meaning, so annotations and pictures move instead.

![A Markdown note on the left and its flowchart in the editor on the right](https://raw.githubusercontent.com/whitebob5422-netizen/orbfin-lang/main/integrations/vscode/media/edit.jpg)

**Add pictures.** Copy a picture and press Ctrl+V in the Orbfin editor, or right-click and choose **Paste**. In the Markdown preview, right-click and choose **Paste a Picture into the Note** or **Insert a Picture…**.

**Show videos.** Paste a YouTube link on an empty line of the Orbfin editor to get its thumbnail, which opens the video. **Change look** on the thumbnail, or **Look of the video** in the right-click menu of a link, switches between link and thumbnail, thumbnail only and link only. Pull a corner to change the size. It is plain Markdown, so the preview and GitHub show the thumbnail too.

**Annotate pictures.** Press **Annotate this picture** above a picture in your note. Right-click the picture to add notes with leaders, numbers, frames and enlarged details. The picture file itself is never changed.

![A photograph with notes that point at two of its details](https://raw.githubusercontent.com/whitebob5422-netizen/orbfin-lang/main/integrations/vscode/media/picture.jpg)

**Insert figures.** Right-click in a Markdown file and choose a kind under **Figures (Orbfin)**. There are more than 30, from sequence diagrams to floor plans and sketches of machines. Or press **Edit with the mouse** above an empty `mermaid` block: the panel offers every kind, and the one you choose is ready to edit.

![An empty block and the kinds of figures to choose from](https://raw.githubusercontent.com/whitebob5422-netizen/orbfin-lang/main/integrations/vscode/media/insert.jpg)

**Code blocks.** The preview and the Orbfin editor show the name of the language and a **Copy** button that takes the code alone.

**Preview.** The built-in Markdown preview shows the figures and annotations. They stay when another Mermaid extension is installed. Right-click a figure there to edit it.

**VS Code's own Markdown Editor (experimental).** Checked with VS Code 1.151. Right-click a file, choose **Open With...** and **Markdown Editor**, then switch to editing with the pencil.

- Figures, annotated pictures and sketches in `orbfin` blocks can be edited in place. Insert them with **+** on an empty line (`Alt+Insert`), under **Blocks**.
- VS Code draws the `mermaid` blocks there, without annotations and moved parts. The pencil button at the top right, **Edit Figure with the Mouse**, opens a diagram beside the note.
- To edit Mermaid diagrams in place too, search for `@builtin mermaid` in the Extensions view, disable **Mermaid Markdown Features** and restart. Orbfin then draws Mermaid in the Markdown preview. Diagrams in other places, such as chat, are no longer drawn.

## How it is stored

Annotations on a Mermaid diagram are comment lines. Viewers without Orbfin, such as GitHub, skip them and still draw the diagram. **Save as a picture** above the figure gives an SVG or PNG with the annotations in it, for places like these.

````markdown
```mermaid
flowchart LR
  shot[Take a photo] --> judge{Pass?}
%% orbfin note1: note "0.2 mm or wider is a scratch" labels judge
```
````

Annotated pictures and sketches use an `orbfin` block. Viewers without Orbfin show it as text, so on GitHub, use **Save as a picture** and link to the file.

````markdown
```orbfin
photo: image src="images/camera.jpg" alt="Industrial camera" size=[540,360]
note1: note "Tighten this first" labels photo at=[74.5%,48%]
```
````

## Good to know

- Needs VS Code 1.121 or later on a computer. It does not run in the browser version, vscode.dev.
- Pictures can be PNG, JPEG or WebP. Pictures from outside the workspace are copied to an `images` folder beside the note.
- The extension itself uses no network. Pictures with an `https://` address in a note are loaded from there. Thumbnails of videos come from YouTube (`i.ytimg.com`).
- The Orbfin editor shows HTML and formulas as text.
- Choose the language of Orbfin, 日本語 or English, with the setting `orbfin.language`. At first it is the language of VS Code. The menus and command names of VS Code itself always follow VS Code.
- Turn off the links above figures with the setting `orbfin.codeLens`.

Orbfin is open source under the MIT license. The same editor is available for other applications as the npm package [orbfin](https://www.npmjs.com/package/orbfin). Report problems on [GitHub](https://github.com/whitebob5422-netizen/orbfin-lang/issues).
