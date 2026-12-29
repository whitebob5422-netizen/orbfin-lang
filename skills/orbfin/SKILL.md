---
name: orbfin
description: Draws diagrams, annotated photographs and simple illustrations in Markdown documents and in chat replies with Mermaid and Orbfin. Use it whenever a Markdown document (.md) such as a report, design, plan, procedure or notes, or an answer in the chat, has a figure or would be clearer with one, or when asked for orbfin, 図, 注釈 or ポンチ絵.
---

# Figures with Orbfin

Orbfin adds notes to Mermaid diagrams and photographs, and draws figures that Mermaid cannot. People open your document in an Orbfin editor and move things with the mouse. Get the content right and leave the placement to them.

## Choose the form

| Content | Write |
|---|---|
| Flow, sequence, states, classes, data, schedule, architecture | a `mermaid` block |
| One fact about one part of that diagram | a `%% orbfin` line at the end of the same block |
| Points on a photograph or screenshot | an `orbfin` block with `image` |
| Two options side by side, one thing and its surroundings, a simple sketch | an `orbfin` block with a layout |
| Rows of values | a Markdown table, not a figure |

Prefer Mermaid. Viewers without Orbfin skip `%%` lines and still draw the diagram, but show an `orbfin` block as code. Write labels and notes in the language of the document.

## Notes on a Mermaid diagram

```mermaid
flowchart LR
  shot[Capture] --> judge{Pass?}
  judge -->|Yes| ship([Ship])
  judge -->|No| log[(Defect log)]
%% orbfin shot icon=camera
%% orbfin note1: note "0.2 mm or wider is a scratch" labels judge color=red
%% orbfin note2: note "About 3% of parts" labels judge->log color=blue
```

- `ID: note "text" labels TARGET` adds a note with a leader line. `num1: badge "1" labels TARGET` adds a number. `mark1: frame labels TARGET` draws a frame around it.
- `TARGET icon=NAME` puts an icon on a part. This line has no ID and takes no color.
- `TARGET` is the ID in the Mermaid source, not the label: `judge`, not `Pass?`. An arrow is `judge->log` whatever its style. The second arrow between the same two parts is `a->b#2`.
- Where the source gives a part no ID, as in mind maps, pie charts and timelines, use its displayed text in quotes: `labels "Design"`. In a Gantt chart, give the task an ID and use that.
- Every note needs its own ID, such as `note1`, `note2`. It must differ from the IDs in the diagram.
- In a diagram written in YAML, start these lines with `# %% orbfin`.

Add a note only for what the diagram cannot say: a threshold, a reason, a warning, an exception. Use at most three per diagram, each under about 20 words or 30 Japanese characters. Do not repeat the text around the figure. Many diagrams need none.

## Notes on a photograph

```orbfin
figure annotation "Mounting the camera"
photo: image src="camera.jpg" alt="An industrial camera on a rail" size=[900,600]
note1: note "Tighten both screws evenly" labels photo at=[74%,48%] color=red
note2: note "Do not touch the lens" labels photo at=[29%,49%] color=blue
```

- `src` is a PNG, JPEG or WebP file that exists, as a path relative to the document. Web addresses do not work.
- `size` is the width and height in the proportions of the file, about 900 wide.
- `at=[x%,y%]` is a point on the picture. `[0%,0%]` is the top left, `[100%,100%]` the bottom right. Only write it after looking at the picture. If you cannot see the picture, use a plain Markdown image and tell the user.
- `mark1: frame labels photo at=[30%,50%] size=[20%,15%]` frames an area. `at` is its center.
- Do not add a `slide` line here. It fixes the size of the page, and notes can end up outside it.

## Sketches

Two options:

```orbfin
figure comparison "Two ways to light the part"
methods: compare {
  old: stack {
    oldName: text "Now" bold
    oldLight: box "Light from above" color=amber
    oldResult: box "Glare hides the scratch" color=red
  }
  new: stack {
    newName: text "Proposed" bold
    newLight: box "Light from the side" color=mint
    newResult: box "The scratch casts a shadow" color=blue
  }
}
note1: note "15 degrees or less" labels newLight color=red
```

One thing and its surroundings. The first child is the center:

```orbfin
figure structure "Parts of the inspection station"
station: radial {
  hub: circle "Image processing" color=navy solid
  light: box "Lighting"
  camera: box "Camera"
  pc: box "Control PC"
}
```

- The first line is `figure KIND "summary"`. `KIND` is one of `annotation`, `comparison`, `layout`, `structure`, `concept`, `report`, `slide`.
- Shapes are `ID: TYPE "label"`. Types include `box`, `circle`, `ellipse`, `diamond`, `cylinder`, `cloud`, `text`, `image`.
- Layouts are `row`, `stack`, `grid cols=2`, `compare` with exactly two children, and `radial`. A layout opens with `{` at the end of its line and closes with `}` alone on a line.
- Connect shapes with `a -> b "label"` on its own line, after the layouts are closed. Notes also go there.
- IDs are ASCII letters, digits and `_`, and start with a letter. Other languages go inside `"..."`.

## Rules for every figure

- Leave out `offset`, `move` and other coordinates. Parts and notes are placed automatically. In an existing figure, keep the ones that are there: a person set them by hand.
- Colors: `blue navy mint amber red purple gray yellow pink black white`, or `#RRGGBB`. Use red for a warning and blue for information. Keep to these two in notes.
- Icons: `camera database user server computer phone cloud file mail lock clock search check alert star factory`. There are no others.
- One statement per line. Text is in straight double quotes, with `\n` for a line break.
- Do not invent syntax. If something is not described here, use plain Mermaid or a table.

## In a chat reply

If you have the tool `show_figure`, call it instead of writing the figure as a code block. Pass the figure without its fence, and for a picture the folder it is in. The chat is narrow, so keep a figure small: `flowchart TD`, short labels, at most 8 parts. If the tool returns a link, give the link to the user. Without the tool, write a plain `mermaid` block and say in the text what the notes would say. Do not create a file just to answer a question.

## Before you finish

Read each figure once more and check:

1. Every `labels` target and every arrow in it appears in the same block, spelled the same way.
2. No ID is used twice in a block.
3. Every picture file exists at that path.
4. No figure repeats what the text or a table already says.

If you cannot write files, give the whole document in one Markdown code block fenced with four backticks, so that the figures inside survive copying. Tell the user which facts and picture positions you were unsure of.
