# アプリに組み込む

Orbfin は、Markdown のコードブロックに図を描く部品として使えます。Mermaid と並べて使う前提で、Mermaid 本体は含みません。アプリが使っている版をそのまま渡します。

| 使う場所 | 使うもの |
|---|---|
| ブラウザー、Electron の画面 | `orbfin/embed` の `embed` |
| markdown-it を使うアプリ、サーバー側の変換 | `orbfin/embed` の `markdownIt` |
| Electron のメインプロセス、エディターの拡張 | `orbfin/node` の `loadAssets`(画像の読み込み) |
| 図をその場で編集するアプリ | `orbfin/editor`([下の説明](#図をその場で編集する)) |
| 文章、表、図をまとめて書くエディタが要るアプリ | `orbfin/note`([下の説明](#ノート全体を書くエディタ)) |
| VS Code | [拡張機能](../integrations/vscode) |
| PowerPoint | [アドイン](../integrations/powerpoint) |
| Obsidian | [プラグイン](../integrations/obsidian) |

## 入れる

```sh
npm install orbfin
```

実行時に必要な外部パッケージはありません。型定義も入っています。

## 画面に描く

```js
import mermaid from 'mermaid'
import { embed } from 'orbfin/embed'
import 'orbfin/embed.css'

mermaid.initialize({ startOnLoad: false })
const figures = await embed(document.querySelector('#note'), { mermaid })
```

`#note` の中の `orbfin` と `mermaid` のコードブロックをすべて図に置き換えます。Mermaid の図に `%% orbfin` の行があれば、注釈も付けます。すでにアプリが Mermaid を描いている場合は `mermaid` を渡さずに使い、描いた後の SVG に `OrbfinMermaid.apply(svg, source)` を呼びます。

| 指定 | 内容 |
|---|---|
| `mermaid` | アプリが使う Mermaid。省くと `orbfin` のブロックだけを描く |
| `assets` | 画像の辞書 `{ 名前: { url, w, h } }` |
| `resolve(name)` | `assets` にない画像を求められたときに呼ぶ関数。非同期でもよい |
| `icons` | 追加のアイコン。`camera` や `database` など16種類は最初から使える |
| `engine` | 構図を追加したエンジン。`Orbfin.use(拡張)` の戻り値 |
| `showProblems` | `false` で、適用できなかった行の表示を消す |

戻り値は図ごとの記録です。`problems` に適用できなかった行、`error` に描けなかった理由、`view` にドラッグなどの編集に使う[操作](Extensions.ja.md#mermaid)が入ります。1つの図に間違いがあっても、ほかの図は描きます。

script 要素で読み込む場合は `dist/orbfin-embed.js` を使います。グローバル名は `OrbfinEmbed` です。

## 画像を読む

原稿の `src="images/camera.jpg"` は名前にすぎず、Orbfin が自分で読みに行くことはありません。どのファイルを渡すかは、アプリが決めます。Node.js と Electron では次の関数を使えます。

```js
import { loadAssets } from 'orbfin/node'

const { assets, problems } = loadAssets(source, { dir: ノートのあるフォルダー, root: 保管庫のフォルダー })
```

`dir` から見たパスで PNG、JPEG、WebP を読みます。`root` の外にあるファイルは、`..` やリンクを使っても読みません。Mermaid の図の画像には `language: 'mermaid'` を付けます。ブラウザーだけのアプリでは、`imageAsset(file)` で選択されたファイルを変換できます。

## 図をその場で編集する

`orbfin/editor` は、図の上で部品を追加、接続、移動、回転できる編集画面です。編集の結果はすべて Mermaid か Orbfin の原稿に戻ります。表示用の `orbfin/embed` の機能も含むので、どちらか一方を読み込みます。PC のマウスとキーボードでの操作を前提にしています。

### CodeMirror 6 のノートに組み込む

```js
import * as state from '@codemirror/state'
import * as view from '@codemirror/view'
import * as commands from '@codemirror/commands'
import mermaid from 'mermaid'
import { codeMirror } from 'orbfin/editor'
import 'orbfin/editor.css'

mermaid.initialize({ startOnLoad: false })
const figures = codeMirror({ state, view, commands }, {
  mermaid,
  resolve: name => 画像を読む(name),
  saveImage: async (file, asset) => ({ name: await 画像を保存する(file), asset })
})
new view.EditorView({ parent, doc: ノート, extensions: [commands.history(), figures] })
```

`mermaid` と `orbfin` のコードブロックが図に変わり、本文の右クリックに「図を挿入」が出ます。画像の貼り付けとドロップも受け取ります。元に戻す操作は CodeMirror の履歴と共通です。CodeMirror はアプリが使っているものを渡します。同じページに2つ目の CodeMirror があると動かないためです。

| 指定 | 内容 |
|---|---|
| `menuItems(view)` | 右クリックのメニューに、アプリ自身の項目を足す |
| `menu: false` | 右クリックをアプリに任せる。図の一覧は `insertItems` で受け取れる |
| `pastePictures: false` | 画像の貼り付けとドロップをアプリに任せる |
| `sourceInNote: false` | 「記法」のボタンで、原稿を本文ではなく図の下に出す |
| `showSource(state)` | `true` を返す間、図にせず原稿のまま見せる |

中身が空のコードブロックは、図の種類を選ぶ画面になります。選んだ図はそのブロックに入り、すぐにマウスで編集できます。

`resolve`、`saveImage`、`saveFigure`、`pickImage`、`onAsset`、`onDraw` の最後の引数には、図のある `view` が入ります。1つの拡張を複数のノートで使うときに、どのノートの画像かを見分けられます。

`figuresIn(view)` は、ノートの中の図と編集画面の一覧を返します。`EditorState.readOnly` か `EditorView.editable` で編集を止めると、図の編集も止まります。

### ノート全体を書くエディタ

`orbfin/note` は、Markdown のノート全体を、仕上がりの見た目のまま書くエディタです。`**` や `#` などの記号は、カーソルのある所だけに出ます。表はセルを直接書き換えられます。表示だけのときは `orbfin/embed` を使います。2つは別の部品なので、片方だけでも、並べても使えます。

CodeMirror 6 のパッケージを部品として使います。アプリに次を入れ、esbuild や Vite などでまとめてください。

```sh
npm install @codemirror/{autocomplete,commands,lang-javascript,lang-json,lang-markdown,lang-python,lang-yaml,language,legacy-modes,search,state,view} @lezer/{highlight,markdown}
```

```js
import { createNoteEditor } from 'orbfin/note'
import 'orbfin/editor.css'
import 'orbfin/note.css'

const note = createNoteEditor(要素, {
  markdown, mermaid,
  onChange: text => 保存する(text),
  imageURL: name => 画像のURL(name),
  resolve: name => 画像を読む(name),
  saveImage: async (file, asset) => ({ name: await 画像を保存する(file), asset }),
  onOpenLink: href => 開く(href)
})
```

| 指定、機能 | 内容 |
|---|---|
| `imageURL(name)` | `![](名前)` の画像を表示する URL を返す |
| `resolve(name)`、`saveImage(file, asset)` | 図と注釈で使う画像。`orbfin/editor` と同じ |
| `onOpenLink(href)` | リンクが押されたとき。開いてよい宛先かどうかはアプリが確かめる |
| 動画のリンク | 空の行に YouTube のリンクを貼ると、サムネイルの付いた Markdown になる。右クリックで見せ方を選べ、角を引いて大きさを変えられる(大きさは `<img width>` で書く)。画像は `i.ytimg.com` から直接読むので、CSP の `img-src` で許可する |
| `menuItems(view)`、`extensions` | 右クリックの項目と、CodeMirror の拡張を足す |
| `note.markdown`、`note.setMarkdown(text)` | 今の文章を読む、入れ替える |
| `note.openInsertMenu()` | カーソルの位置に、図の一覧を出す |
| `note.view` | CodeMirror の `EditorView` |

色と文字は、`note/note.css` の先頭にある `--note-` で始まる変数で変えます。HTML と数式は文字のまま表示します。引用と箇条書きの中の表も、記号のまま書きます。[VS Code の拡張機能](../integrations/vscode)のエディタは、この部品で作っています。

CodeMirror 6 のエディタがすでにあるアプリには、動画のサムネイルだけを足せます。`@codemirror/commands`、`language`、`state`、`view` と `@lezer/markdown` を使い、見た目は `orbfin/note.css` と `orbfin/editor.css` です。

```js
import { videoLinks } from 'orbfin/video'

extensions: [videoLinks({ locale: 'ja', onOpenLink: href => 開く(href) })]
```

右クリックのメニューには、`videoAt(view.state, 位置)` で見つけた動画を `videoItems(view, 動画)` に渡すと、見せ方の項目を足せます。

### 表示済みの HTML に組み込む

```js
import { editNote, openInsertMenu, insertChange } from 'orbfin/editor'

const note = await editNote(document.querySelector('#note'), { markdown, mermaid, onChange: 保存する })
```

HTML にしたノートのコードブロックを編集画面に置き換え、変更後の Markdown 全体を `onChange` に渡します。右クリックでの挿入は `openInsertMenu({ x, y, mermaid, onInsert })` と `insertChange(markdown, 位置, 図)` で作れます。[integrations/electron](../integrations/electron) がこの形です。

### 図を1つだけ編集する

```js
import { createEditor } from 'orbfin/editor'

const editor = createEditor(要素, { language: 'mermaid', source, mermaid, onChange: s => 保存する(s) })
```

### 共通の指定

| 指定 | 内容 |
|---|---|
| `assets`、`resolve(name)`、`icons`、`engine` | `embed` と同じ |
| `saveImage(file, asset)` | 追加された画像を保存し、原稿に書く名前を返す。`null` で取り消し。省くと縮小した画像を `onAsset(name, asset)` に渡す |
| `saveFigure({ name, type, url, w, h, alt })` | 「画像として保存」で作った SVG か PNG(`url` はデータ URL)を受け取って保存する。省くとブラウザーのダウンロードになる。`false` でボタンを出さない |
| `pickImage()` | アプリのファイル選択を使う |
| `readOnly` | 選択だけできる表示にする |
| `theme` | `'light'` か `'dark'`。省くと、図の後ろの背景の明るさに合わせる |
| `locale` | `'ja'` か `'en'`。省くとページの言語に合わせる |
| `onMessage(text)` | 短い知らせをアプリの表示で出す |

`editor.exportImage('svg')` か `editor.exportImage('png')` で、同じファイルをプログラムから作れます。白い背景の明るい配色で、画像はファイルの中に入り、文字は SVG の文字になります。

図には下地がなく、ノートの背景の上に直接描きます。暗い背景では、読めなくなる文字と線の色だけを変えます。Mermaid の配色もそろえる場合は、描く直前に設定を替えます。

```js
let was
const themed = {
  render(id, source) {
    const dark = 暗い表示か()
    if (dark !== was) mermaid.initialize({ startOnLoad: false, theme: (was = dark) ? 'dark' : 'default' })
    return mermaid.render(id, source)
  },
  detectType: source => mermaid.detectType(source)
}
```

色は `--orbfin-accent`、`--orbfin-paper`、`--orbfin-line` などの変数で変えられます。`.orbfin-ui` に指定します。

### できること

- 部品を引いて動かす。ほかの部品の中心にそろい、Alt を押すとそろえない。位置に意味がある図(ガントチャートや棒グラフなど)では、注釈と画像だけが動く
- 四方の「+」を押すと追加、別の部品まで引くと接続。線の両端も引いてつなぎ直せる
- ダブルクリックで文字を直す。Shift+Enter で改行
- 注釈(説明、番号、囲み枠)と画像を、部品、線、画像の中の一点に付ける
- 図形は角のつまみで回す。大きさは反対側の角か辺を動かさずに変わる
- 写真の一部を拡大して見せる。対象の枠、線、拡大図、説明は、色と形がそろう
- 描けない結果になる操作は、取り消して理由を知らせる
- 挿入できる図は、渡した Mermaid の版が描けるものだけが出る

script 要素で読み込む場合は `dist/orbfin-editor.js` を使います。グローバル名は `OrbfinEditor` です。

## Electron

[integrations/electron](../integrations/electron) が動く最小の例です。メインプロセスがノートと画像を読み書きし、画面が図を描いて編集します。本文を右クリックすると図を挿入できます。編集はすぐ `note.md` に保存されます。画面側からファイルを直接読む必要はありません。

```sh
npm run build
cd integrations/electron
npm install
npm start
```

Content Security Policy を設定する場合は `style-src` に `'unsafe-inline'`、`img-src` に `data:` が必要です。編集画面は `blob:` も許可すると画像の多いノートで軽くなります。なくても動きます。Mermaid も同じ `style-src` を必要とします。

## markdown-it

```js
import MarkdownIt from 'markdown-it'
import { markdownIt } from 'orbfin/embed'

const md = new MarkdownIt()
md.use(markdownIt, { assets: (source, env) => 画像の辞書 })
```

`orbfin` のブロックを SVG にします。画面がなくても動きます。Mermaid の図は表示した後でないと大きさが決まらないので、注釈は画面側の `embed` で付けます。

## 見た目

`orbfin/embed.css` は任意です。暗い画面では、`data-theme="dark"` か `dark` のクラスが付いた要素の中で Mermaid の注釈の色が変わります。Orbfin の図は濃い色の線で描くため、白い下地を敷きます。下地の色は `--orbfin-sheet`、注釈の下地は `--orbfin-paper` で変えられます。

## VS Code

[拡張機能](../integrations/vscode)を入れると、組み込みの作業をせずに使えます。Markdown の図をマウスで編集し、画像に注釈を付け、図を挿入できます。ノートのエディタは `orbfin/note`、図の編集画面は `orbfin/editor`、プレビューの表示は `orbfin/embed` です。VS Code 1.121 以降で動きます。

```sh
npm run build
cd integrations/vscode
npm install
npm run package
code --install-extension orbfin-0.16.0.vsix
```

配布サイト(Visual Studio Marketplace)に出すときは、`integrations/vscode/package.json` の `version` を本体にそろえて `CHANGELOG.md` に変更点を書き、main に入れてから GitHub Actions の `vscode` を手動で実行します。最初に一度だけ、配布サイトの発行者 `orbfin` のページにある Trusted Publishing に、このリポジトリと `vscode.yml` を登録します。

## Obsidian

Obsidian 1.15 は Mermaid を独自の描画(Pele)に替えました。その図には Mermaid の部品の名前が残らないため、注釈を重ねられません。[プラグイン](../integrations/obsidian)は Mermaid を同梱し、`mermaid` と `orbfin` のブロックを自分で描きます。CodeMirror 6 を使うほかのノートアプリに組み込むときは、`integrations/obsidian/src/main.js` を手本にできます。

```sh
npm run build
cd integrations/obsidian
npm install
npm run build
```

できた `plugin` フォルダーの3つのファイルを、保管庫の `.obsidian/plugins/orbfin/` に置きます。コミュニティプラグインの一覧にはまだ公開していません。

## 新しい版を npm に出す

1. `package.json` の `version` を上げ、`node build.cjs` を実行して main に入れます。
2. GitHub で `v0.16.0` のように版と同じ名前のリリースを作ります。`release.yml` がテストを実行し、npm の承認待ちに置きます。
3. npm のサイトで承認すると公開されます。

ライセンスは [MIT](../LICENSE) です。
