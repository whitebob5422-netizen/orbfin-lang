# Changelog

## 0.16.0

- Orbfin has a new icon: a ring whose end opens into a tail fin. / アイコンを新しくしました。輪の端が尾びれに開いた形です。

## 0.15.0

- Paste a YouTube link on an empty line of the Orbfin editor to get its thumbnail. **Change look** on the thumbnail, or **Look of the video** in the right-click menu, switches between link and thumbnail, thumbnail only and link only. Pull a corner of the thumbnail to change its size. It is written as plain Markdown, so the preview and GitHub show it too. / Orbfin のエディタの空の行に YouTube のリンクを貼ると、サムネイルが出ます。「表示を変える」か右クリックの「動画の表示」で、リンクとサムネイル、サムネイルだけ、リンクだけを切り替えられます。サムネイルの角を引くと、大きさが変わります。

## 0.14.0

- **Save as a picture** above a figure writes it to an SVG or PNG file, with its annotations and pictures inside. The file also looks right on GitHub, in a mail or in a slide. **Copy Markdown** then gives the link to it. / 図の上の「画像として保存」で、注釈と画像の入った SVG か PNG を作れます。GitHub やメール、スライドでも同じ見た目です。保存の後の「Markdown をコピー」で、ノートに貼るリンクが取れます。

## 0.13.0

- **Align** puts a figure at the left, center or right of the text, also in the preview. Without a choice it stays at the left. / 「揃え」で、図を本文の左、中央、右に置けます。プレビューでも同じ位置です。選ばなければ左に置きます。
- A dragged shape, picture, note or number stays where the button is released, also outside the page. / 図形、画像、説明、番号を紙の外まで引いても、マウスを離した所に置かれるようにしました。

## 0.12.1

- **Paste** in the right-click menu of the Orbfin editor now takes pictures and copied picture files, not only text. / Orbfin のエディタの右クリックの「貼り付け」で、コピーした画像と画像ファイルも入るようにしました。
- Ctrl+V puts a picture into the selected figure, also in the panel beside the text. On a Mermaid diagram it goes beside the selected part. / 図を選んで Ctrl+V を押すと、その図の中に画像が入ります(横に出る編集画面も)。Mermaid では、選んだ部品に添えます。
- The Markdown preview takes pictures: right-click for **Paste a Picture into the Note** or **Insert a Picture…**, or press Ctrl+V. / Markdown プレビューの右クリックと Ctrl+V から、ノートに画像を入れられます。
- GIF, BMP and SVG pictures are converted, and pictures over 13 MB are made smaller. When a picture cannot be read or saved, a notification says why. / GIF、BMP、SVG は変換し、13 MB を超える画像は小さくして入れます。読めない、または保存できないときは、理由を通知します。

## 0.12.0

- Code blocks show the name of their language and a **Copy** button, in the preview and in the Orbfin editor. / コードブロックに、言語名と、コードだけをコピーするボタンを付けました(プレビューと Orbfin のエディタ)。
- Selected text in a code block looks selected in the Orbfin editor. / Orbfin のエディタで、コードブロックの中の選んだ範囲が見えなかった不具合を直しました。
- The page stays in place when a picture near the end of a note is annotated. / ノートの終わり近くの画像に注釈を付けると、画面がずれる不具合を直しました。
- Draw straight lines and polygons. Pull either end of a line, and choose the number of corners of a polygon. / 図形に「直線」と「多角形」を追加。直線は端を引いて長さと向きを、多角形は角の数を変えられます。
- **Fit to content** no longer cuts off borders, turned shapes, words or connectors, and trims the left and the top too. The page grows when a shape leaves it, and the new **Margin** button works without a picture. / 「中身に合わせる」で端が切れないようにし、左と上の余白もそろえます。図形が紙からはみ出すと紙が広がります。「余白」は画像のない図でも使えます。

## 0.11.1

- The setting `orbfin.language` shows Orbfin in Japanese or English whatever the language of VS Code is. Open editors change at once. / 設定 `orbfin.language` で、VS Code が英語表示のままでも Orbfin を日本語にできます。
- Experimental: figures, annotated pictures and sketches can be edited inside VS Code's own Markdown Editor, and inserted from its **+** menu. / 試験的: VS Code 標準の Markdown Editor の中で、図と画像の注釈を編集し、「+」のメニューから挿入できます。
- A note that was just added stays under the pointer while it is dragged. / 付けたばかりの注釈をマウスで引くと、遠くへ飛んでいた不具合を直しました。

## 0.11.0

- The Orbfin editor: write text, tables and figures in one place, with their finished look. Open it with the button at the top right of any Markdown file, from the Explorer, or with Ctrl+Alt+O.
- Start from nothing: **New Note** creates a file and opens it, ready to write or to insert a figure.
- The Markdown preview shows annotations and moved parts also when another Mermaid extension is installed.

## 0.10.1

- An empty `mermaid` or `orbfin` block no longer ends in an error. The panel offers every kind of figure, by button or right-click, and the chosen one is ready to edit.
- Right-click the text to choose a figure directly from a tree of kinds.
- Right-click beside a figure in the panel to insert another one below it.
- Colors for `%% orbfin` lines in Mermaid blocks, and for values such as `color=red`.

## 0.10.0

First public version.

- Edit Mermaid diagrams and Orbfin figures with the mouse, beside the text.
- Annotate pictures: notes, numbers, frames and enlarged details.
- Insert more than 30 kinds of figures.
- Show Orbfin figures and annotations in the Markdown preview.
