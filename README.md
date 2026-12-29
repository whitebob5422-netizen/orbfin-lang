# Orbfin

**Annotate Mermaid diagrams and screenshots. Keep it all as text.**

Point a note at any part of a diagram or a picture, with the mouse, right in your Markdown file. No account and no image editor.

[![VS Code Marketplace](https://img.shields.io/visual-studio-marketplace/v/orbfin.orbfin?label=VS%20Code)](https://marketplace.visualstudio.com/items?itemName=orbfin.orbfin) [![npm](https://img.shields.io/npm/v/orbfin)](https://www.npmjs.com/package/orbfin) [![Tests](https://github.com/whitebob5422-netizen/orbfin-lang/actions/workflows/test.yml/badge.svg)](https://github.com/whitebob5422-netizen/orbfin-lang/actions/workflows/test.yml) [![MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

[**Install for VS Code**](https://marketplace.visualstudio.com/items?itemName=orbfin.orbfin) · [Use it in your app](#use-it-in-your-app) · [日本語](README.ja.md)

![Moving a part of a flowchart, adding a note to it, then to a photograph, and the text that this leaves in the file](https://raw.githubusercontent.com/whitebob5422-netizen/orbfin-lang/main/integrations/vscode/demo/demo.gif)

## Your diagram still works everywhere

A note is a comment line inside the `mermaid` block. Viewers without Orbfin skip it and draw the diagram as before.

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

The notes themselves are visible only where Orbfin runs. GitHub shows the diagram without them. For a README or an issue, use **Save as a picture** above the figure to get an SVG or PNG with the notes in it (from version 0.14).

## Explain a screenshot

![A settings page with a red frame around the token field and two notes](https://raw.githubusercontent.com/whitebob5422-netizen/orbfin-lang/main/docs/images/screenshot.png)

The picture file stays as it is. The notes are text beside it, so a changed word is a one-line diff in Git.

````markdown
```orbfin
photo: image src="settings.png" alt="The settings page" size=[720,420]
mark1: frame labels photo at=[61%,27%] size=[70%,19%] color=red
note1: note "Copy the token first. It is shown only once." labels photo at=[92%,28%] color=red
```
````

Other viewers, GitHub included, show an `orbfin` block as text.

## Start in VS Code

1. Install [Orbfin](https://marketplace.visualstudio.com/items?itemName=orbfin.orbfin). It needs VS Code 1.121 or later on a computer.
2. Press `F1` and run **Orbfin: Open the Sample**.
3. Right-click a part to add a note. Drag it to where it reads best.

In your own notes, press **Edit with the mouse** above a `mermaid` block or **Annotate this picture** above a picture. [All features](integrations/vscode/README.md)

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

This draws every `mermaid` and `orbfin` code block inside `#note`, with its annotations. `orbfin/editor` adds editing with the mouse. The packages for drawing and for editing figures need nothing else at run time, and TypeScript types are included. [Guide for developers](docs/Embedding.en.md)

## When something else fits better

- **Free drawing on a large canvas:** [Excalidraw](https://excalidraw.com/) and [draw.io](https://www.drawio.com/).
- **Changing labels and arrows of a flowchart, without notes:** the Mermaid editing in VS Code itself may be enough. It is experimental.

## More

- [Guide for AI assistants](skills/README.md) that write your documents (Japanese)
- [Obsidian plugin](integrations/obsidian/README.md), not in the community list yet
- [PowerPoint add-in](integrations/powerpoint/README.md), experimental
- [The Orbfin language](docs/Quickstart.en.md), for figures that Mermaid cannot draw

## Contributing

Questions and problem reports are welcome in English and Japanese. See [CONTRIBUTING.md](CONTRIBUTING.md). Orbfin is written with the help of AI coding agents. Every change runs against a [list of requirements](requirements/README.md) before it is merged.

[MIT](LICENSE). Photographs from NASA in the examples follow the terms in [the list of sources](docs/Sources.ja.md).
