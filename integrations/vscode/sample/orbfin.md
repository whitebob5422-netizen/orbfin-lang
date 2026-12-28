# Orbfin sample

Drag a part on the right. This text follows, and your edits here show up there.

```mermaid
flowchart LR
  shot[Take a photo] --> judge{Pass?}
  judge -->|Yes| ok([Ship])
  judge -->|No| ng[(Defect log)]
%% orbfin note1: note "0.2 mm or wider is a scratch" labels judge offset=[0,110]
%% orbfin ng icon=database
```

Lines that start with `%% orbfin` hold the annotations. Other Mermaid viewers skip them and still show the diagram.

## A photograph with notes

Put the cursor in the block below to edit it. Right-click the photograph to add a note, a number, a frame or an enlarged detail.

```orbfin
figure annotation "Mounting the camera"
slide size=[900,600]
photo: image src="camera.jpg" at=[450,300] size=[900,600] alt="An industrial camera on a rail"
note1: note "Tighten both screws evenly" labels photo at=[74.4%,48%] offset=[60,152] color=red
note2: note "Do not touch the lens" labels photo at=[29%,49%] offset=[-100,-190] color=blue
```

## Try your own

Any picture works. Choose **Annotate this picture** above the next line.

![An industrial camera on a rail](camera.jpg)

To add another figure, right-click here and choose **Figures (Orbfin)**.
