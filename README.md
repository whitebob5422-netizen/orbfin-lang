# Orbfin

**A Markdown editor where you build Mermaid diagrams with the mouse.**

Type Markdown, and headings, lists and tables take their finished form on the spot. You write and read in one view, without a separate preview. Live Preview in Obsidian is one example of this way of writing. Build diagrams by text or by hand, then add shapes, pictures and annotations that say what they mean. Everything stays text in your Markdown file.

[![VS Code Marketplace](https://img.shields.io/visual-studio-marketplace/v/orbfin.orbfin?label=VS%20Code)](https://marketplace.visualstudio.com/items?itemName=orbfin.orbfin) [![npm](https://img.shields.io/npm/v/orbfin)](https://www.npmjs.com/package/orbfin) [![Tests](https://github.com/whitebob5422-netizen/orbfin-lang/actions/workflows/test.yml/badge.svg)](https://github.com/whitebob5422-netizen/orbfin-lang/actions/workflows/test.yml) [![MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

[**Install for VS Code**](https://marketplace.visualstudio.com/items?itemName=orbfin.orbfin) · [**Try it in the browser**](https://whitebob5422-netizen.github.io/orbfin-lang/) · [Use it in your app](#use-it-in-your-app) · [日本語](README.ja.md)

![Writing a Markdown note, building a flowchart in it with the mouse, adding a note to the flowchart and to a photograph, and the text that this leaves in the file](https://raw.githubusercontent.com/whitebob5422-netizen/orbfin-lang/main/integrations/vscode/demo/demo.gif)

## Write notes in their finished look

The marks of Markdown, such as `#` and `**`, step back once you leave them, and figures are drawn right in the text. Type into the cells of a table. Right-click or type `/` to insert a figure or a table. The file stays an ordinary `.md` file, and one button shows it as plain text.

![Text, a table and a flowchart written in one editor](https://raw.githubusercontent.com/whitebob5422-netizen/orbfin-lang/main/integrations/vscode/media/note.jpg)

## Build Mermaid diagrams, by text or by mouse

Start from one of more than 30 kinds, or from Mermaid you already have.

- **Build:** press + to add a connected part, pull it to another part to connect them, double-click to change words.
- **Customize:** move parts, change shapes and lines, and add colors and icons.
- **Type:** the Mermaid text follows every action, and the figure follows the text.

![A Markdown note on the left and its flowchart in the editor on the right](https://raw.githubusercontent.com/whitebob5422-netizen/orbfin-lang/main/integrations/vscode/media/edit.jpg)

Parts can be moved in 11 kinds, such as flowcharts, class, state and ER diagrams. In the others, such as Gantt charts, position carries meaning, so only annotations and pictures move.

## Add meaning: annotations, pictures and drawings

- **Annotate** any part of a diagram, or any point in a picture, with notes, numbers, frames and enlarged details.
- **Insert pictures** with Ctrl+V, beside a part or on their own. The picture file never changes.
- **Draw** what Mermaid cannot: shapes, arrows, floor plans and sketches of machines.

![A settings page with a red frame around the token field and two notes](https://raw.githubusercontent.com/whitebob5422-netizen/orbfin-lang/main/docs/images/screenshot.png)

Each of these is text too, so a changed word is a one-line diff in Git.

````markdown
```orbfin
photo: image src="settings.png" alt="The settings page" size=[720,420]
mark1: frame labels photo at=[61%,27%] size=[70%,19%] color=red
note1: note "Copy the token first. It is shown only once." labels photo at=[92%,28%] color=red
```
````

## Your diagrams still work everywhere

An annotation on a Mermaid diagram is a comment line. Viewers without Orbfin skip it and draw the diagram as before.

````markdown
```mermaid
flowchart LR
  app[Web app] --> api[Orders API]
  api --> queue[[Job queue]]
  queue --> worker[Worker]
%% orbfin note1: note "Answers in 200 ms, before the work is done" labels api color=blue
%% orbfin note2: note "3 tries, then an alert" labels worker color=red
```
````

![The same diagram twice. Without Orbfin it has no notes. With Orbfin two notes point at its parts.](https://raw.githubusercontent.com/whitebob5422-netizen/orbfin-lang/main/docs/images/compare.png)

The annotations themselves are visible only where Orbfin runs, and other viewers show an `orbfin` block as text. For GitHub, use **Save as a picture** above the figure to get an SVG or PNG with everything in it (from version 0.14).

## Start in VS Code

1. Install [Orbfin](https://marketplace.visualstudio.com/items?itemName=orbfin.orbfin). It needs VS Code 1.121 or later on a computer.
2. Press `F1` and run **Orbfin: Open the Sample**.
3. Drag a part, press + beside it, or right-click it to add an annotation.

To write a note of your own, run **Orbfin: New Note**. Files you already have open with the book button at the top right, or with `Ctrl+Alt+O` (`Cmd+Alt+O` on a Mac). [All features](integrations/vscode/README.md)

## Use it in your app

```sh
npm install orbfin mermaid
```

```js
import mermaid from 'mermaid'
import { embed } from 'orbfin/embed'
import 'orbfin/embed.css'

mermaid.initialize({ startOnLoad: false })
await embed(document.querySelector('#note'), { mermaid })
```

This draws every `mermaid` and `orbfin` code block inside `#note`, with its annotations. `orbfin/editor` adds editing figures with the mouse, and `orbfin/note` is the whole Markdown editor. TypeScript types are included. [Guide for developers](docs/Embedding.en.md)

## When something else fits better

- **Free drawing on a large canvas:** [Excalidraw](https://excalidraw.com/) and [draw.io](https://www.drawio.com/).
- **Only changing labels and arrows of a flowchart:** the Mermaid editing in VS Code itself may be enough. It is experimental.

## More

- [Guide for AI assistants](skills/README.md) that write your documents (Japanese)
- [Obsidian plugin](integrations/obsidian/README.md), not in the community list yet
- [PowerPoint add-in](integrations/powerpoint/README.md), experimental
- [The Orbfin language](docs/Quickstart.en.md), for figures that Mermaid cannot draw

## Contributing

Questions and problem reports are welcome in English and Japanese. See [CONTRIBUTING.md](CONTRIBUTING.md). Every change runs against a [list of requirements](requirements/README.md) before it is merged.

[MIT](LICENSE). Photographs from NASA in the examples follow the terms in [the list of sources](docs/Sources.ja.md).
