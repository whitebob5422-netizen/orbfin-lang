# 自分の構図を追加する

## 作図する人

標準の構図を使うときに、定義ファイルを用意する必要はありません。例として、写真と名前を一つの箱に収め、別の機器に接続します。

```orbfin
figure structure "撮像した画像を検査 PC に送る"
cam: box "撮像カメラ" src="camera" alt="レンズの付いた工業用カメラ"
pc: box "検査 PC"
cam -> pc "画像"
```

`cam` は接続に使う図形の ID、`camera` は素材の名前です。HTML を開き、画像の管理から画像を割り当てます。`.orbfin` には原稿だけを保存します。画像も含めるときは「この図を画像ごと保存」で `.orbfinpack.json` を書き出します。

## 構図を用意する人

`dist/Orbfin-Images.html` の「構図の定義」を開き、次のオブジェクトを適用します。これは[工場向け定義](../extensions/factory.json)を一つの構図に絞った例です。この画面は拡張1パッケージを扱います。別の定義を適用すると、そのパッケージを使う全ページに影響します。

```json
{
  "api": 1,
  "name": "factory",
  "version": "1.0.0",
  "concepts": {
    "inspectionLine": {
      "layout": "row",
      "min": 2,
      "max": 8,
      "relation": "movesTo",
      "connect": "->"
    }
  }
}
```

原稿では登録した名前を使って、工程だけを書きます。

```orbfin
figure structure "検査を三つの工程に分ける"
line: inspectionLine {
  a: box "撮像" src="camera" alt="カメラの外観"
  b: box "判定"
  c: box "確認" src="parts" alt="リングの比較画像"
}
```

- `row` を `stack` に変更して適用すると、同じ内容が縦に並びます。
- `connect` は隣り合う子に矢印を付けます。原稿に同じ順序の端点を持つ線があればそちらを使います。子は直接接続できる図形に限ります。
- `relation` は隣接する子の順序で構造 JSON に関係を追加します。上の例では `a movesTo b` と `b movesTo c` です。線と意味は別々に指定できます。
- すべての拡張に API 番号、パッケージ名、版、構図名が必要です。各パッケージは1〜64の構図を持ち、登録済みの名前や予約語は上書きできません。版番号は記録用です。依存パッケージの自動取得や各版の互換判定は行いません。

| JSON の規則 | 内容 |
|---|---|
| `layout` | 必須。横 `row`、縦 `stack`、格子 `grid` |
| `min`、`max` | 子の件数。既定は1〜500。展開後の図形と線の合計も500まで |
| `cols` | 格子の列数。既定2 |
| `gap` | 要素間の余白の目安。接続に必要な場合は広がる。原稿の指定を優先 |
| `equal`、`alignRows` | 横並びの幅を均等にする、左右二つの同じ行数の stack を行ごとに揃える |
| `connect` | `->`、`<->`、`--`。省略すると線を作らない |
| `relation` | [使用できる述語](Specification.ja.md)を指定。省略すると関係を作らない |

## アプリに組み込む人

Markdown の表示に組み込むときは、[組み込みの手順](Embedding.ja.md)から始めてください。この節は、部品を分けて使う場合の説明です。

すぐに描画するときは `dist/orbfin.mjs` の通常版だけを読み込みます。必要に応じて次のように分けて使えます。

```js
import Core from './dist/orbfin-core.mjs'
import Standard from './dist/orbfin-standard.mjs'
import { readFileSync } from 'node:fs'
const json = path => JSON.parse(readFileSync(path, 'utf8'))
const Orbfin = Core.use(Standard)
const Custom = Orbfin.use(json('extensions/factory.json'))
const page = Custom.pages(readFileSync('examples/images.orbfin', 'utf8'))[0]
const assets = json('examples/assets.json')
console.log(Custom.describe(page, assets).hierarchy)
console.log(Custom.render(page, assets))
```

`use()` は元のインスタンスを変えずに、新しい構図を使えるインスタンスを返します。パッケージを複数追加できます。追加済み一覧は `packages`、型一覧は `types` です。標準の構図もこの登録経路を通ります。通常版に Standard を重ねて登録するとエラーになります。

| 配布単位 | 機能 |
|---|---|
| `orbfin-core` | 記法・図形・画像・配置・配線・拡張登録・出力 |
| `orbfin-standard` | `compare`、`venn`、`pyramid`、`matrix`、`annotate`、`rings`、`funnel` |
| `orbfin` | 上記二つを同梱した通常版 |
| `orbfin-mermaid` | Mermaid の図への注釈と位置の調整。単独で使う |
| `extensions/factory.json` | 追加例 `inspectionLine` と `beforeAfter` |

3種類のライブラリにはそれぞれ ESM（.mjs）、CommonJS（.cjs）、ブラウザー用（.js）があり、ブラウザーのグローバル名は順に `OrbfinCore`、`OrbfinStandard`、`Orbfin` です。通常版と分割版の両方を読み込む必要はありません。

### 独自の配置計算が必要な場合

[階段状の配置](../extensions/staircase.cjs)は、信頼できるアプリのコードから明示的に登録する JavaScript 拡張の例です。[原稿](../examples/staircase.orbfin)と[描画結果](../examples/staircase.svg)も同梱しています。

```js
const Orbfin = require('./dist/orbfin-core.cjs').use(require('./extensions/staircase.cjs'))
const source = require('node:fs').readFileSync('examples/staircase.orbfin', 'utf8')
console.log(Orbfin.render(source))
```

- `measure(node, assets, kit)` は子の型・属性を検証し、正の `{ w, h }` を返します。必要に応じて正規化した `model` を追加できます。自然配置ではそれを描画に使います。
- `compose(node, frame, assets, kit)` は中心座標と寸法 `{ x, y, w, h }` に合わせ、`{ nodes, relations, edges }` を返します。nodes は必須で、基本図形に展開します。既存の子 ID は保持し、自動生成 ID は元の ID に二重のアンダースコアと接尾辞を続けます。
- 任意の `metadata(node)` は階層情報に追加する項目を返します。既存の id、type、children は保持します。kit は `textInfo`、`sum`、`maxOf`、`assetOK`、`isStr`、`inkOn` を備えます。
- これらの関数はホストアプリと同じ権限で動きます。信頼済みのコードに限ります。原稿、HTML の定義欄、CLI の JSON 指定から関数やスクリプトを実行する経路はありません。

<a id="mermaid"></a>

## Mermaid の図に注釈を付ける

`dist/orbfin-mermaid.mjs` は単独で動きます。Mermaid は含まず、アプリが使っている版をそのまま渡します。ブラウザーのグローバル名は `OrbfinMermaid` です。書き方は[仕様](Specification.ja.md#annotations)にあります。

```js
import mermaid from 'mermaid'
import OrbfinMermaid from './dist/orbfin-mermaid.mjs'

mermaid.initialize({ startOnLoad: false })
const options = {
  assets: { camera: { url: 'data:image/png;base64,…', w: 1080, h: 720 } },
  icons: { camera: '<path d="M3 8h4l2-3h6l2 3h4v11H3z"/>' }
}
const view = await OrbfinMermaid.render(mermaid, container, source, options)
console.log(view.problems)
```

すでに Mermaid で描いた SVG があるときは `OrbfinMermaid.apply(svg, source, options)` を使います。SVG は画面に表示されている必要があります。非表示の要素では大きさを測れません。

| API | 用途 |
|---|---|
| `render(mermaid, container, source, options)` | 描画して注釈を付け、view を返す |
| `apply(svg, source, options)` | 描画済みの SVG に付け、view を返す |
| `view.update(source)` | `%% orbfin` の行だけが変わったときに付け直す。図そのものが変わった場合はエラーになるので `render` を呼ぶ |
| `view.targetAt(x, y)` | 画面上の座標にある相手 `{ target, type }` |
| `view.percentAt(id, x, y)` | 画像の一点を `at` に書ける形で返す |
| `view.move(id, dx, dy)` | 部品や注釈を動かした後の原稿を返す。ドラッグに使う |
| `view.kind`、`view.movable` | 図の種類と、部品を動かせるかどうか |
| `view.targets()`、`view.problems` | 指定できる相手の一覧、適用できなかった行 |
| `add`、`setPart`、`setItem`、`remove`、`rename` | 原稿の行を書き換える。ほかの行とコメントは変えない |
| `describe(source)`、`strip(source)` | 注釈の一覧、`%% orbfin` の行を除いた原稿 |

`icons` には 24×24 の線画を SVG の断片で渡します。HTML として挿入するので、信頼できるアプリのコードから渡してください。原稿から任意の SVG を入れる経路はありません。注釈の下地と文字の色は CSS 変数 `--orbfin-paper` と `--orbfin-ink-red` などで、本文の背景に合わせられます。

### Mermaid の更新に備える

Mermaid が出力する SVG の構造は、版が変わると変わります。それを読む処理は `src/mermaid-scan.inc.js` と、図の種類ごとの `src/mermaid-kinds.inc.js` だけに置いています。`npm run test:mermaid` は 11.17.2、12.4.1、13.0.0 で、すべての種類の図について、部品と線を見つけられること、注釈が相手に届いていることをブラウザーで確かめます。`npm run test:mermaid -- latest` で最新版を試せます。GitHub Actions は週に一度、最新版で同じテストを実行します。

## ファイルの受け渡し

`.orbfinpack.json` は `format="orbfinpack"`、`version=1`、原稿1ページの `source`、素材辞書の `assets`、JSON 定義または null の `extension` で構成します。素材は PNG、JPEG、WebP のデータ URL とピクセル単位の `w`、`h` を持ちます。画像は元データのまま保存され、切り抜き表示で見えない部分も含まれます。HTML は画像1枚13 MB、48メガピクセル、パック全体56 MBまでを目安とします。

`Orbfin.describe` は画像データを含めず、作者の説明・所属・関係を記録します。画像を見た検査判定は行いません。素材未設定や説明のない画像は warnings で確認できます。編集には元の原稿かパックを残してください。基本図形に展開すると、追加構図の再配置規則は失われます。
