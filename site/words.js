'use strict';
// The Japanese words of the page. build.cjs also writes them into ja/index.html,
// so that people and search engines can read that page without a script.
var JAPANESE={
  documentTitle:'Orbfin: Mermaid の図をマウスで編集できる Markdown エディタ',
  description:'Markdown を仕上がりの見た目のまま書き、Mermaid の図をマウスで組み立て、図形、画像、注釈を加えられる無料のエディタです。ブラウザーで、アカウントなしで試せます。',
  title:'Markdown を書きながら、図をマウスで組み立てる。',
  lead:'Markdown の記号を打つと、見出しや箇条書き、表が、その場で仕上がった形に変わります。編集とプレビューの画面を行き来せずに、1つの画面で書いて読めます(例えば、Obsidian のライブプレビューのような書き方です)。Mermaid の図はテキストでもマウスでも作れ、図形、画像、注釈を加えられます。結果はすべて文字で残ります。',
  install:'VS Code に入れる',free:'無料、オープンソース、アカウント不要',
  hint:'部品を引くと動き、「+」でつながる部品を足せます。ダブルクリックで文字を直し、右クリックで注釈と画像を付けられます。',
  noteHint:'右側にそのまま書けます。空の行で「/」を打つか右クリックすると、図と表が入ります。図の部品は、その場で動かせます。',
  text:'Markdown ファイルの中のテキスト',copy:'コピー',figure:'できあがりの見た目',picture:'自分の画像を使う',
  title2:'Orbfin でできること',
  write:'書く',writeText:'見出し、箇条書き、表、チェックリスト、コードを、仕上がった見た目のまま書けます。ファイルは普通の Markdown なので、ほかのアプリでもそのまま開けます。',
  build:'図を組み立てる',buildText:'フローチャート、シーケンス図、クラス図、状態遷移図、ER 図、ガントチャートなど、30種類を超える Mermaid の図に対応します。部品を足し、線でつなぎ、位置、形、色を変えると、Mermaid の記法も一緒に書き換わります。',
  mean:'意味を加える',meanText:'図の部品や、スクリーンショットと写真の一点に、引き出し線の説明、番号、囲み枠、拡大図を付けられます。間取り図や機械のポンチ絵のように、Mermaid にない図は図形で描けます。',
  where:'使える場所',whereText:'VS Code の拡張機能として、入れてすぐ使えます。開発者は npm のパッケージで、Electron や Web のアプリに組み込めます。図は SVG と PNG で保存でき、GitHub やメール、スライドにも貼れます。',
  privacy:'図と画像はこのブラウザーの中だけで扱います。どこにも送らず、ページを閉じると消えます。編集にはマウスが必要です。スマートフォンでは表示を確かめられます。',
  copied:'コピーしました。Markdown に貼り付けられます。',failed:'コピーできませんでした。テキストを選んでコピーしてください。',unread:'この画像は読み込めませんでした。'
};
