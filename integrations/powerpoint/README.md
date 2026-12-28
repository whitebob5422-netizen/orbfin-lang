# PowerPoint アドイン

Mermaid と orbfin の図を、PowerPoint の図形としてスライドに入れるアドインです。入れた図は、選ぶとまた編集できます。

> 実物の PowerPoint での確認はこれからです。いまのテストは、PowerPoint の代わりをする模擬環境と LibreOffice で行っています。

## できること

- 図の種類を選ぶか、Mermaid の記法を貼り付けて始める。編集は `orbfin/editor` と同じで、部品の追加、接続、移動、色、注釈をマウスで行う
- **図形として入れる**: 四角、文字、線がそれぞれ PowerPoint の図形になる。部品をつなぐ線はコネクタなので、部品を動かすと付いてくる。文字の書体はプレゼンテーションのものになる
- **画像として入れる**: 見た目を変えたくないときに使う
- スライドの図を選ぶと画面に開き、「スライドの図を更新」で同じ位置と大きさのまま入れ替わる。PowerPoint 側で手直しした図は、上書きの前に確認する
- スライドの写真や図形を選んで、注釈を付ける
- 「スライドの配色に合わせる」と、Mermaid の図がテーマの色になる。後でテーマを変えると、図の色も変わる
- 「大きく編集」で広い画面を開く

図の原稿は図形の中に保存するので、ファイルを渡した相手も、アドインがあれば続きを編集できます。アドインがない人にも、ふつうの図形や画像として見えます。図の内容を外部に送ることはありません。

## 使える PowerPoint

| | 図形として入れる | 選んで再編集 | スライドの写真に注釈 |
|---|---|---|---|
| Microsoft 365(Windows) | 2504 以降 | 2410 以降 | 2601 以降 |
| Microsoft 365(Mac) | 16.96 以降 | 16.90 以降 | 16.105 以降 |
| Web 版 | できる | できる | できる |
| Office LTSC 2024 | 新しいスライドに入る | 画像としてだけ更新できる | できない |
| Office LTSC 2021 | 新しいスライドに入る | できない | できない |

iPad では使えません。

## 入れる

[manifest.xml](https://whitebob5422-netizen.github.io/orbfin-lang/powerpoint/manifest.xml) を保存して、次のように読み込みます。GitHub Pages での公開後に使えます。

- **Web 版**: 「ホーム」→「アドイン」→「詳細設定」→「個人用アドインのアップロード」で manifest.xml を選ぶ
- **Mac**: `~/Library/Containers/com.microsoft.Powerpoint/Data/Documents/wef` に manifest.xml を置き、PowerPoint を開き直して「ホーム」→「アドイン」から選ぶ(`wef` がなければ作る)
- **Windows**: manifest.xml を入れたフォルダーを共有し、「ファイル」→「オプション」→「トラスト センター」→「信頼できるアドイン カタログ」に共有のパスを追加する。開き直して「ホーム」→「アドイン」→「詳細設定」→「共有フォルダー」から選ぶ。[Microsoft の手順](https://learn.microsoft.com/office/dev/add-ins/testing/create-a-network-shared-folder-catalog-for-task-pane-and-content-add-ins)

入れた後は「挿入」タブの「orbfin の図」から開きます。

## 知っておくこと

- PowerPoint には、アドインから自由な図形を直接足す方法がありません。そのため「図形として入れる」では、いまのスライドを写して図を描き足し、すべて写ったことを確かめてから元のスライドと入れ替えます。元に戻す操作が2回以上必要になることがあります。スライドに付いたコメントが残るかは、まだ確かめていません。心配なときは「新しいスライドに入れる」を選びます
- スライドの上の右クリックには項目を足せません。右クリックでの挿入は、アドインの画面の中で使えます
- 部品の間を通る複雑な曲線は、コネクタではなくふつうの線になります

## 開発

```sh
node build.cjs                 # プロジェクト直下で
cd integrations/powerpoint
npm install
npm start                      # https://localhost:3000 で動かす
```

最初の起動で、この PC だけで使う証明書の登録を求められます。`site/manifest.xml` を上の手順で読み込みます。ブラウザーで `https://localhost:3000` を開くと、PowerPoint がなくても図を作り、.pptx として保存できます。

| ファイル | 役目 |
|---|---|
| `src/scene.js` | 描かれた SVG を、図形、線、文字、画像の一覧に読む |
| `src/shapes.js` | 一覧を PowerPoint の図形(DrawingML)か、単純な SVG にする |
| `src/deck.js`、`src/zip.js` | スライドのファイルに図を入れる、探す |
| `src/host.js` | PowerPoint とのやり取り |
| `src/app.js` | 画面 |

テストはプロジェクト直下の `node tests/powerpoint.cjs` です。Mermaid は 13.0.0 を同梱します。版を上げるときは、このテストが通ることを確かめます。
