# Orbfin 0.14.0

**Markdown を書きながら、Mermaid の図をマウスで組み立てるエディタです。**

Markdown の記号を打つと、見出しや箇条書き、表が、その場で仕上がった形に変わります。編集とプレビューの画面を行き来せずに、1つの画面で書いて読めます(例えば、Obsidian のライブプレビューのような書き方です)。図はテキストでもマウスでも作れ、図形、画像、注釈を加えて意味を書き込めます。結果はすべて、Markdown のファイルに文字で残ります。

[**ブラウザーで試す**](https://whitebob5422-netizen.github.io/orbfin-lang/ja/) ・ [VS Code の拡張機能](https://marketplace.visualstudio.com/items?itemName=orbfin.orbfin) ・ [npm](https://www.npmjs.com/package/orbfin) ・ [English](README.md)

![Markdown の文章を書き、フローチャートをマウスで組み立て、図と写真に注釈を付け、その結果が文字で残る様子](integrations/vscode/demo/demo.ja.gif)

## できること

### 仕上がりの見た目のまま、Markdown を書く

`#` や `**` などの記号は、カーソルが離れると隠れ、図は文章の中にそのまま描かれます。表のセルは直接書き換えられます。右クリックか `/` で、図と表を挿入できます。ファイルはふつうの `.md` のままで、ボタン1つでテキストの画面に戻れます。

![文章、表、図を同じ画面で書いているエディタ](integrations/vscode/media/note.ja.jpg)

### Mermaid の図を、テキストでもマウスでも組み立てる

30種類以上の図から選ぶか、今ある Mermaid から始めます。

- **組み立てる**　「+」で部品をつなげて追加し、別の部品まで引くと接続できます。ダブルクリックで文字を直せます。
- **自分用に整える**　部品を動かし、形と線を変え、色とアイコンを付けられます。
- **テキストで書く**　マウスで変えると Mermaid の記法に、記法を直すと図に、すぐ反映されます。

![左に Markdown のノート、右にその中のフローチャートの編集画面](integrations/vscode/media/edit.ja.jpg)

部品を動かせるのは、フローチャート、クラス図、状態遷移図、ER図など11種類です。ガントチャートのように位置に意味がある図では、注釈と画像だけが動きます。

### 注釈、画像、作図で意味を加える

- **注釈**　図の部品や画像の一点に、説明、番号、囲み枠、拡大図を付けられます。
- **画像**　`Ctrl+V` で、部品の横にも、単独でも入ります。画像のファイルは変わりません。
- **作図**　図形と矢印で、配置図やポンチ絵など、Mermaid では描けない図も描けます。

![写真の2か所を指す説明](integrations/vscode/media/picture.ja.jpg)

### ほかのアプリでも、元の図はそのまま

Mermaid の図への注釈は、`%% orbfin` で始まるコメント行です。Orbfin のない場所では飛ばされ、元の図がそのまま描かれます。

```mermaid
flowchart LR
  shot[Capture] --> judge{Pass?}
%% orbfin note1: note "0.2 mm or wider is a scratch" labels judge
```

注釈が見えるのは、Orbfin のある場所だけです。GitHub などに載せるときは、図の上の「画像として保存」で、注釈の入った SVG か PNG を作れます(0.14 から)。

## 作図言語としての Orbfin

Orbfin（オーブフィン）は、図形とその関係をテキストで記述する作図言語です。座標やサイズを省くと、文字の長さ、画像の縦横比、子要素の数に合わせて自動で配置します。同じ原稿から、表示用の SVG と、階層や関係を記録した構造 JSON を生成できます。

[操作ガイド](docs/Orbfin-Manual.html) · [日本語の仕様案](docs/Specification.ja.md) · [English quickstart](docs/Quickstart.en.md)

まずはダウンロードしたフォルダーの `docs/Orbfin-Manual.html` をブラウザーで開いてください。ガイドにエディターが入っているので、作例をその場で編集できます。

同梱の HTML はブラウザーだけで開けます。ソースを変更したら、Node.js 18 以上の環境でプロジェクト直下から `node build.cjs` を実行すると、`dist/` にライブラリと作例の HTML が再生成されます。

## アプリに組み込む

Mermaid と同じように、Markdown を表示するアプリへ短いコードで組み込めます。

```sh
npm install orbfin
```

```js
import mermaid from 'mermaid'
import { embed } from 'orbfin/embed'

mermaid.initialize({ startOnLoad: false })
await embed(document.querySelector('#note'), { mermaid })
```

ノートの上で図を挿入、編集する画面も `orbfin/editor` として入っています。文章と表も含めてノート全体を書くエディタは `orbfin/note` です。表示だけの `orbfin/embed` とは別の部品なので、必要な方だけを組み込めます。

AI に文書を書かせるときは、[AI に渡す手引き](skills/README.md)を入れると、図や注釈に orbfin を使うようになります。

[組み込みの手順](docs/Embedding.ja.md) ・ [Electron の例](integrations/electron) ・ [VS Code 拡張機能](integrations/vscode) ・ [PowerPoint アドイン](integrations/powerpoint)

## v0.10　図と写真と Mermaid に注釈を付ける

`dist/Orbfin-Mermaid.html` を開くと、Mermaid で描けるすべての種類の図と写真に、注釈を付けて試せます。Mermaid を読み込むため、このページはネット接続を使います。

1. 部品や線をクリックし、注釈の文を入れて「注釈を付ける」を押します。記法の末尾に `%% orbfin note3: note "…" labels judge` のような行が加わります。
2. 注釈や部品をドラッグすると、その行の `offset` や `move` が変わります。
3. 右上で Mermaid の版を切り替え、注釈が相手に付いたままであることを確認します。

`%% orbfin` の行は Mermaid ではコメントなので、対応していないアプリでも元の図は表示されます。[書き方](docs/Specification.ja.md#annotations) ・ [アプリへの組み込み](docs/Extensions.ja.md#mermaid)

Mermaid の更新で注釈が外れないかは `npm run test:mermaid` で確認します。Playwright、Chromium、npm への接続が必要です。

### 表のある報告書を作る

[検査日誌の原稿](examples/document.orbfin) をエディターの「開く」で読み込むか、操作ガイドの [19 ページ](docs/Orbfin-Manual.html#p19) で「この例を開く」を押します。検査結果と引き継ぎの2ページが開きます。

```orbfin
master report {
  slide 16:9
  title: text "{{title}}" at=[60,72] align=left font=36 bold
  number: text "検査日誌　{{page}} / {{pages}}" at=[900,490] align=right
  summary: text "{{note}}" at=[60,172] align=left font=24 wrap=780 leading=1.6 rich
}
figure report "出荷前の検査結果"
use report note="本日検査した100台のうち、[2台](#B34926,bold)の画像に傷のような線が写りました。再撮影が終わるまで、この2台の出荷を保留します。"
results: table at=[60,250] widths=[180,140,520] align=[left,right,left] font=22 {
  labels: head cells=["判定","台数","対応"]
  pass: tr cells=["合格","98","出荷する"]
  hold: tr cells=["保留","2","再撮影する"]
}
---
figure report "次の担当者への引き継ぎ"
use report note="カメラのレンズを清掃し、保留した2台をもう一度撮影してください。元の画像と見比べて、同じ位置に線が写るか確認します。"
next: text "線が残る場合は、[品質担当者](#087E72,bold)に画像を送ります。"
  at=[60,320] align=left font=26 wrap=840 leading=1.6 rich
```

- **共通の書式**　「マスター」で `title` の `font` を変えると、両ページの見出しが変わります。各ページの見出しは `figure`、説明文は `use` の `note` で指定します。
- **段落**　`wrap` は折り返す幅、`leading` は文字サイズに対する行の高さです。説明文を長くすると自動で折り返します。
- **部分書式**　`rich` を付けると `[2台](#B34926,bold)` のように一部の文字だけを強調できます。
- **表**　1ページ目の「再撮影する」を選び、対応内容を書き換えます。`widths` で列幅を決めると、行の高さは各セルの内容に合わせて変わります。

「保存」→「全ページのコードを保存」でマスターと本文をまとめて残せます。参照画像や有効な拡張定義も残す場合は「全ページを画像ごと保存」を選びます。「この図のコードを保存」は現在のページに共通の書式を反映し、単独で開ける原稿にします。

## v0.9　図を操作してコードを編集する

`dist/Orbfin-Images.html` または操作ガイドの「エディター」を開き、「コード」タブで試します。

1. 作例01の中央の箱をクリックすると、対応する `pc` の行が強調されます。箱をダブルクリックし、ラベルを「線傷を検出する」に変えて Enter を押します。原稿と図の両方が更新されます。
2. その箱を選んだまま「図形を追加」で形を選びます。新しい図形は同じ階層の次の位置に入り、`inspectionLine` が矢印を引き直します。新しい図形を同じ工程内の別の箱までドラッグして、原稿の順番が変わることを確認します。
3. プロパティで色や形を変えます。変更できる項目は図形の種類によって異なります。コードのラベルを書き換えても図に反映されます。
4. 「保存」から「この図を画像ごと保存」を選びます。保存したファイルは「開く」で再編集できます。

「新規」で別の図を始められます。「接続」で始点と終点を選ぶと、原稿に矢印が加わります。自分で追加した線は選択して接続先を変更できます。作例01のような自動生成の矢印は、工程の順番に従います。

自動配置でのドラッグは並べ替えです。座標は追加しません。`at=[300,150]` のように数値で位置を指定した独立図形は、ドラッグすると座標が変わります。余白のドラッグで表示範囲を動かせます。

図形の選択枠の右下にハンドルが出たら、ドラッグでサイズを変更できます。幅と高さの数値入力にも対応しています。サイズ欄の「自動」を押すと原稿から `size` 指定が消え、文字や配置に合わせた大きさに戻ります。

Ctrl / ⌘ + Z で現在のページの原稿を元に戻し、Ctrl / ⌘ + Shift + Z でやり直せます。画像データや拡張定義は履歴に含みません。[比較関係とコメントを残してラベルを変更する例](docs/Specification.ja.md#gui) も参照してください。

回帰テストは `npm test` で実行できます。Playwright と Chromium を用意した開発環境では、ビルド後に `npm run test:browser` を実行するとオフライン版の画面操作もテストできます。既存の Chromium を使う場合は `CHROMIUM_PATH` に実行ファイルを指定します。

## v0.8　画像付きの構図を作る

`dist/Orbfin-Images.html` をブラウザーで開きます。ネット接続は不要です。「作例一覧」で12の構図を選択できます。

1. 作例01のプレビュー下でカメラの写真を選び、PNG・JPEG・WebP のいずれかに差し替えます。対応する `alt` も更新してください。
2. 「構図の定義」で `inspectionLine` の `layout` を `row` から `stack` に変更して適用します。原稿を保ったまま縦配置になります。拡張をオフにすると工場向けの作例01と04は未登録になり、標準構図は引き続き使えます。
3. 「保存」から「この図を画像ごと保存」を選びます。現在の1ページの原稿、参照画像、有効な拡張定義が `.orbfinpack.json` にまとまります。再編集するときは「開く」でこのファイルを選びます。

`.orbfin` には複数ページの原稿を保存できます。画像データは含まれません。画像付きエディターと CLI は旧形式の `.draw` と `.drawpack.json` も読み込めます。

旧版を組み込んだアプリでは、ライブラリの参照を `dist/orbfin.mjs` または `dist/orbfin.js` に、ブラウザーのグローバル名を `Orbfin` に更新してください。Markdown のコードブロックには `orbfin` を指定します。

[拡張の作り方と組み込み](docs/Extensions.ja.md) ・ [写真付き原稿](examples/images.orbfin) ・ [拡張の定義](extensions/factory.json) ・ [分割構成の図](examples/architecture.orbfin)

通常版の Orbfin には標準の7構図が登録されています。Core に標準構図や独自の構図を個別に追加する場合は、どちらも `use()` で登録できます。

```sh
node build.cjs
npm test
node cli.cjs examples/architecture.orbfin core-output --core
node cli.cjs examples/images.orbfin photo-output --extension extensions/factory.json
node cli.cjs examples/inspection.orbfinpack.json pack-output
```

素材 camera と parts は説明用の生成画像です。aerial と airfield は [NASA の写真とクレジット](docs/Sources.ja.md) の作例23・24に基づきます。構図の外周に名前付き端子を置く機能、列またぎ、線上分岐はこの版に含まれません。

## v0.7 を試す

`dist/Orbfin-Atlas.html` をブラウザーで開きます。インストール不要です。初期作例と画像、v0.6.0、v0.7.0 の両方のエンジンを内蔵しています。出典を開くときだけネット接続を使います。

1. 「構図一覧」で、5分野40例から選びます。「判定が向上」で旧版との違いが出た12例を確認できます。
2. 作例02で v0.6 と v0.7 を切り替えます。v0.7 の `bundle=publish` で、ブローカーからの3本が途中まで1本になります。「構造」では3本の接続が別々に残ります。
3. 作例08では紫の迂回線、18では発送から受取に戻る矢印を確認できます。作例07は枠自体に接続できない例、39は量に比例した帯が描けない例です。
4. 左の原稿を編集します。両版の原稿を別々に保持します。判定は初期原稿に対して付けてあり、編集後に再採点しません。変更を残すには閉じる前に各版で保存します。画像を別の環境に持ち出すときは素材も保管します。

[40例の検証基準と出典](docs/Survey.ja.md) ・ [類似する9件の OSS](docs/OSS.ja.md) ・ [新版の原稿](examples/atlas.orbfin) ・ [旧版の原稿](examples/atlas-v06.orbfin)

追加例の [検査カード](examples/inspection.orbfin) は「開く」から読み込めます。写真の拡大箇所と、比較を示す関係を確認できます。写真は既存の説明用生成画像です。

## v0.6 の公開図をもとにした24作例

`dist/Orbfin-Reference-Lab.html` をブラウザーで開きます。システム構成9例と、比較・集合・配置・写真注釈15例です。出典への移動を除き、ネット接続なしで利用できます。

- 最初の作例で「キュー Q2」を押すと、入力3本と出力1本を確認できます。「接続」の一覧で線を選び、行番号のボタンで該当するコードに移動できます。
- 02 では工場のデータの合流と分岐、03 ではゾーン間の負荷分散、04 と 05 では戻りの矢印、09 では同じ接続を保った縦配置を試せます。
- 「出典を開く」で原図の掲載ページに移動します。「原図との違い」で、参照した箇所、集約した要素、独自に加えた条件を確認できます。「変更例」は操作を試すための案です。出典が変更案を推奨しているとは限りません。
- 画面の強調は閲覧用で、SVG の保存時には全接続を含めます。写真だけを置き換えた場合、出典情報は元の作例についての説明として読んでください。

[原図の出典と変更内容](docs/Sources.ja.md) ・ [24例の入力ファイル](examples/references.orbfin)

```orbfin
figure structure "二台のカメラを検査 PC に接続"
networkA: network {
  a: box "カメラ A"
  b: box "カメラ B"
  pc: box "検査 PC" color=navy solid
  plc: box "PLC" color=mint
}
a -> pc "画像"
b -> pc "画像"
pc -> plc "判定"
plc -> pc "撮影指令" dashed
```

接続を決めると `network` が段や列を自動で作ります。箱と線だけのページでは `network` と外側のかっこも省略できます。1行が1本の線です。位置をもっと限定したい場合は、作例02のように `row` と `stack` で列を指定できます。線の交差が気になるときは接続一覧で確認してください。

## v0.5 からの作例

`dist/Orbfin-AutoLayout.html` を開いてください。コード、画像、描画エンジンを含む単独の HTML なので、オフラインで動きます。「作例一覧」から24例を切り替えられます。

1. 最初の放射図で「レンズを追加」を試すか、閉じかっこの前に `lens: box "レンズ"` を1行加えます。中心の周りに並ぶ機器が6個から7個になり、間隔と接続線が変わります。
2. 「展開」で、描画時に計算した座標と寸法を確認します。「コード」に戻ると、原稿は短いままです。
3. 「構造」で、中心の ID と周囲の要素の関係を確認します。比較図では `compare` を `row` に変えると、左右の配置を維持したまま、自動で記録されていた比較関係が消えます。

「保存」は全ページのコードを `.orbfin` 形式で書き出します。「SVG 書き出し」は現在の図を画像込みで保存します。写真の差し替えは開いている画面でのみ有効です。素材を変えたら、説明と注目箇所も確認してください。

## 配置を選ぶ

| 描きたいもの | 記法と配置規則 |
| --- | --- |
| 所属と配線 | `zone` は名前付きの囲み、`network` は接続順の配置。囲みの内外は図形の ID で接続 |
| 一列、複数行 | `row` は横、`stack` は縦、`grid` は格子状。幅が違う要素は `wrap` で折り返せます |
| 中心と周辺、集合 | `radial` は先頭が中心、`orbit` は中心を空けた円周、`cluster` は近くにまとめて配置 |
| 画像上の表示と拡大 | `overlay` で重ねるか、`annotate` の `detail` に `region=ne` などを指定して右上を拡大 |
| 比較や分類 | `compare` は二つの対象、`venn` は二つの集合と共通部分、`matrix` は四つの象限 |
| 包含と段階 | `rings` は外から内へ2〜6個の `layer`、`funnel` は上から下へ細くなる2〜6段の `stage`。上が細い図には `pyramid` |

配置はソースから再計算されます。図形の重なりを意図した `overlay` や手動指定では、長い文字列やラベル同士の干渉をプレビューで確認してください。写真の領域は画像内の位置で選択します。被写体の自動認識は行いません。

## ソースとビルド

`examples/auto.orbfin` が24例の原稿です。画像は `examples/assets.json` に分けてあります。前版の紹介資料10ページは `dist/Orbfin-Introduction.html`、外観検査の試験計画5ページは `dist/Orbfin-Gallery.html` で確認できます。これら旧作例の工業用カメラと金属リングは説明用の生成画像です。新作例23と24は NASA が公開した火星の写真を使用します。原写真のクレジットと変更点は出典一覧に記載しています。

Node.js 18 以上を想定しています。外部パッケージのインストールは不要です。プロジェクト直下で実行します。

```sh
node build.cjs
npm test
node cli.cjs examples/atlas.orbfin rendered
```

最後のコマンドは、各ページの SVG、構造 JSON、展開済みのコードを新しいフォルダに書き出します。`rendered` が既にある場合は別の出力名を指定してください。素材は入力ファイルと同じフォルダの `assets.json` から読み込みます。別の素材ファイルは第3引数で指定できます。

v0.7 の作例は `examples/survey/*.json`、OSS の比較は `docs/oss.json` から再生成します。比較用の旧エンジンは `baseline/orbfin-0.6.0.js` です。v0.6 の公開図の作例は `examples/*-web.json` を編集します。ビルドすると `examples/references.orbfin`、`docs/Sources.ja.md`、HTML、ライブラリを再生成します。Node.js のテストは同梱の模擬 DOM と SVG 検査を使います。

npm のパッケージ名は [`orbfin`](https://www.npmjs.com/package/orbfin) です。ライセンスは [MIT](LICENSE) です。作例に使った NASA の写真は、[出典](docs/Sources.ja.md)の利用条件に従います。
