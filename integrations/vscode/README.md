# Orbfin Markdown Preview

VS Code の Markdown プレビューに、Orbfin の図と写真の注釈を表示します。VS Code が標準で描く Mermaid の図には、`%% orbfin` の行の注釈を重ねます。VS Code 1.121 以降で動きます。

Shows Orbfin figures in the Markdown preview and applies `%% orbfin` lines to the Mermaid diagrams that VS Code draws.

````markdown
```orbfin
photo: image src="images/camera.jpg" alt="工業用カメラ" size=[540,360]
note1: note "この一点を先に締める" labels photo at=[74.5%,48%]
```

```mermaid
flowchart LR
  shot[撮影] --> judge{合格?}
%% orbfin shot icon=camera
%% orbfin note1: note "幅 0.2mm 以上をキズとみなす" labels judge
```
````

- `src` には、ノートの場所から見た画像ファイルのパスを書きます。PNG、JPEG、WebP を読めます。開いているフォルダーの外にある画像は読みません。
- `icon` には camera、database、user、server、computer、phone、cloud、file、mail、lock、clock、search、check、alert、star、factory を使えます。
- 適用できなかった行は、図の下に行番号と理由を表示します。
