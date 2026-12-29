# Orbfin 0.13.0　図の意味をコードに残す作図言語

**独立した OSS に向けた仕様案と試作実装**　2026年12月版。

Orbfin は、イメージ図、写真の注釈、比較図、スライドを一つの記法で書くための言語です。ノートアプリ、ブラウザー、コマンドラインから同じ描画処理を呼び出せます。フローやシーケンスを扱う文書では、ホスト側が Mermaid と Orbfin のコードブロックを別々に描画します。0.10 からは、Mermaid の図にも同じ書き方の注釈を付けられます。

<a id="annotations"></a>

## 0.10　図と写真と Mermaid に同じ書き方で注釈を付ける

注釈は「どの図の、何に対するものか」を必ず名指しします。相手が動けば注釈も付いていきます。

```orbfin
photo: image src="camera" alt="工業用カメラ" size=[540,360]
note1: note "この一点を先に締める" labels photo at=[74.5%,48%] offset=[180,-120]
num1: badge "1" labels photo at=[30%,50%]
mark1: frame labels photo at=[30%,50%] size=[36%,56%] color=blue
note2: note "レンズは触らない" labels mark1 color=blue
```

| 書き方 | 意味 |
|---|---|
| `note1: note "文" labels 相手` | 引き出し線の付いた注釈 |
| `num1: badge "1" labels 相手` | 丸い番号 |
| `mark1: frame labels 相手` | 相手の囲み。`dashed` で点線 |
| `img1: image src="素材名" shows 相手` | 相手を説明する写真 |
| `at=[40%,50%]` | 相手の左上を0%、右下を100%とした一点。画像の一点を指すときに使う |
| `offset=[120,-60]` | 相手の中心、または `at` の一点から、注釈の中心までの距離。省くと空いた場所に自動で置く |
| `size=[36%,56%]` | 画像上の囲みの大きさ。画像に対する割合で書く |
| `color=blue` | 色。既定は赤、写真は灰色 |

相手には図形、表、表の行の ID のほか、線 `a->b`、同じ二つを結ぶ2本目の線 `a->b#2`、別の注釈の ID を書けます。注釈は図の最上位に置きます。図形の配置や線の経路は、注釈を付けても変わりません。`describe` の `annotations` には、文、相手、位置がまとまります。

### Mermaid の図に付ける

Mermaid の記法に、Mermaid が読み飛ばすコメント行として書きます。orbfin に対応していないアプリでも、元の図はそのまま表示されます。

```mermaid
flowchart LR
  shot[撮影] --> judge{合格?}
  judge -->|いいえ| ng[(不良の記録)]
%% orbfin shot icon=camera
%% orbfin ng move=[0,30]
%% orbfin note1: note "幅 0.2mm 以上をキズとみなす" labels judge
%% orbfin note2: note "全体の1割ほど" labels judge->ng color=blue
```

`%% orbfin` に続けて、部品の調整か注釈を1行に一つ書きます。

- 部品の調整は `相手 move=[x,y] icon=名前 image="素材名"` です。`move` は Mermaid が決めた位置からのずれです。`icon` と `image` はどちらか一方を使います。
- 注釈の書き方は上の表と同じです。
- 相手には Mermaid の ID をそのまま書きます。日本語の ID も使えます。線は矢印の種類によらず `a->b` と書きます。
- ID のない部品や文字は `"表示されている文字"` で指します。同じ文字が複数あるときは `"文字"#2` とします。クラス図の `+shoot() Image` は `+shoot() : Image` と表示されるため、表示のほうに合わせます。
- 線の両端も同じです。`"Add to cart"->"Buy"` のように書きます。
- `yaml` の図だけは、行の先頭を `# %% orbfin` とします。`%%` が YAML のコメントではないためです。

Mermaid 13 までのすべての種類の図に、注釈、番号、囲み、写真、アイコンを付けられます。部品を動かせるのは、位置そのものに意味がない図です。

| 部品を動かせる図 | 相手の書き方 |
|---|---|
| フローチャート、AI エージェント、ブロック図、クラス図、ER 図、ユースケース図、要求図、C4 図、アーキテクチャ図 | ID。線は `a->b` |
| 状態遷移図 | ID。開始と終了は `[*]`、`[*]#2` |
| マインドマップ | `"文字"`。線は `"親"->"子"` |

動かすと、つながる線は元の通り道を保ったまま伸び縮みします。保てないときは引き直します。

| 動かせない図 | 相手の書き方 |
|---|---|
| スイムレーン、シーケンス図、ZenUML | ID。矢印は `a->b`、2本目は `a->b#2` |
| ガントチャート、カンバン | ID。ID を付けていない作業は `"文字"` |
| 年表、ユーザージャーニー、特性要因図、ファイルツリー、パケット図、構文図、4象限図の点、ツリーマップ | `"文字"` |
| 4象限図の区画 | `quadrant-1` から `quadrant-4` |
| イベントモデリング、サンキー図、ウォードリーマップ | `"文字"`。線は `"A"->"B"` |
| Git の履歴 | コミットの ID と枝の名前。ID のないコミットは `commit`、`commit#2` |
| 円グラフ、レーダーチャート | `"項目の名前"` |
| 棒・折れ線グラフ | `"4月"`。2つ目の系列は `"4月"#2`。横軸が数値なら `bar#3`、`line#2` |
| ベン図 | 集合の ID。重なりは `Want,Can` |
| クネビン | `complex`、`complicated`、`clear`、`chaotic`、`confusion` と `"文字"` |
| JSON、YAML | 値の場所。`network.ip`、`cameras[0]` |

これらの図では位置が順番、日付、値を表すので、`move` は適用せず `problems` で知らせます。指定できる相手は `view.targets()` で一覧にできます。Orbfin がまだ知らない種類の図でも、表示されている文字には注釈を付けられます。

相手が見つからない行は、黙って消さずに `problems` で行番号と理由を返します。ほかの行はそのまま適用します。`move` は Mermaid の自動配置からのずれなので、Mermaid の更新で自動配置が変わると、注釈は相手に付いたまま、全体の見た目が変わることがあります。

`dist/Orbfin-Mermaid.html` で、図を操作すると行がどう変わるかを試せます。このページは Mermaid を読み込むためにネット接続を使います。アプリへの組み込みは[拡張と組み込み](Extensions.ja.md#mermaid)で説明しています。

## 0.10　報告書の共通書式、段落、部分書式、表

[検査日誌の作例](../examples/document.orbfin) では、1ページ目の検査結果と2ページ目の引き継ぎに同じ見出し、説明文の書式、ページ番号を使います。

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

### 共通書式をマスターにまとめる

- 最初のページより前に `master 名前 {` で始まるブロックを最大64個まで置けます。ブロックには `slide` や共通の図形、配置、表を書きます。`figure`、`use`、接続線はページ側に書きます。
- 使うページでは先頭の `figure` の後、本文の前に `use 名前` を1回だけ書きます。共通部分がその位置に挿入されます。ページ側とマスター側で `slide` や図形の ID が重複しないようにします。`use` を省くとそのページは独立した原稿になります。
- マスター内の引用文字列にある `{{title}}` は `figure` の要約、`{{page}}` と `{{pages}}` はページ番号と総ページ数です。番号は1始まりで、1桁なら先頭に 0 を付けます。マスターを使わないページも数えます。
- `{{note}}` のような任意の名前には `use report note="内容"` で文字列を渡します。次の行を字下げして追加の値を書けます。名前は ID と同じ文字種で、組み込みの3名と `__proto__`、`constructor`、`prototype` は予約済みです。値の指定漏れや重複はエラーです。置換は一度だけで、式やコードは実行しません。
- エディターでは「マスター」で共通部分を変更し、各ページの「コード」で `use` と本文を編集します。「全ページのコードを保存」はマスターを1か所に保持します。「全ページを画像ごと保存」は共通定義、本文、参照画像、有効な拡張定義を `.orbfinpack.json` にまとめます。「この図のコードを保存」はページ番号などを確定した単独の原稿を保存します。

### 説明文の折り返しと行間

`text` の `wrap=780` は段落の折り返し幅です。配置ブロックの `wrap` とは別に指定できます。幅は 0 より大きく 100000 以下です。省略時は明示した改行だけが有効です。`leading=1.6` なら行の高さは文字サイズの1.6倍です。範囲は 0.8〜4、既定値は `text` で 1.35、表で 1.5 です。

自動折り返しは和文の句読点や括弧、英単語の途中をなるべく避けます。実際の描画には閲覧環境のフォントを使うため、文字幅の計算には誤差があります。原稿の `\n` は維持し、表示時の自動改行は原稿に書き戻しません。

### 一部の文字に色や太字を付ける

`text` または `table` に `rich` を付けると、表示文字列の中で `[対象](#087E72,bold)` や `[ID](mono)` を使えます。色を1個まで、`bold` と `mono` を各1回まで、カンマ区切りで組み合わせます。URL や任意の属性は受け付けません。`rich` を省くと記号もそのまま表示します。`rich` の中で角括弧を文字として表示するには、原稿に `"\\[例\\]"` と書きます。

### 列幅と内容から行の高さを計算する表

`table` はページ直下のブロックです。最初の行だけを任意で `head` にでき、通常の行には `tr` を使います。表と各行には個別の ID を付けます。表のタイトルは構造レポート用です。画面に出す見出しは `text` で指定します。

| 指定する場所 | 指定方法 |
| --- | --- |
| 表の位置と幅 | `at=[左,上]` は表全体の左上で、既定値は `[0,0]`。`widths` は列ごとの幅の配列で必須。合計は 100000 まで |
| 高さ上限 | `maxHeight` は任意で 0 より大きく 100000 以下。高さが上限を超えると各行の上下の余白を均等に詰めます。文字サイズは変わりません。上下各 2 単位（元の指定が 2 未満ならその値）でも収まらない場合はエラーになります |
| 文字の位置 | `align` は列ごとに `left`、`center`、`right` を指定。既定は左揃え。`pad=[左右,上下]` はセル内の余白で既定値は `[12,10]`。単一の数値なら上下左右同じ |
| 文字と行 | `font` は既定値 18、`headFont` は省略時に `font` と同じ。ともに 6〜160。`leading` と `rich` は表全体に適用 |
| 表の配色 | `fill` は本文の背景、`stripe` は偶数番目の本文行の背景、`rule` は横罫線。`ink` は本文の文字色、`firstInk` は先頭列を指定色の太字にする。`headFill` と `headInk` は見出し行の背景色と文字色 |
| 各行 | `cells` に列数分の文字列を指定。数値も引用符で囲み、空欄は `""`。行単位で `fill`、`ink`、`bold` を指定可能 |

セルは列幅から左右の余白を除いた幅で折り返します。行の高さは最大の本文高さに上下の余白と罫線の1単位を加えた値です。1文字も入らない幅や列数の不一致はエラーです。改ページは手動です。大きな表はページごとに分けます。

`toJSON` は表と行の階層を残します。`describe` の `hierarchy` では表の `widths` と `rows` から各行の ID、書式記号を除いた `cells`、配置結果 `bounds` を読めます。`expand` はセルの文字、背景、罫線を基本図形に変換します。

<a id="gui"></a>

## 0.9　プレビューと原稿の双方向編集

`dist/Orbfin-Images.html` の「コード」タブでは、プレビュー上の操作が原稿に反映されます。「構造」と「展開」は読み取り専用です。原稿の記法と保存形式は v0.8 と共通です。

```orbfin
figure comparison "検査方法を比較する"
methods: compare {
  manual: box "目視検査" color=blue // 作業者が確認
  auto: box "画像検査" color=mint
}
```

「目視検査」をダブルクリックし、「拡大鏡による目視検査」と入力して Enter で確定します。「この図のコードを保存」で書き出した `.orbfin` を開くと、変更した行は次のようになります。

```orbfin
  manual: box "拡大鏡による目視検査" color=blue // 作業者が確認
```

ラベルを編集しても ID、色、コメントはそのままです。`compare` が新しい文字幅から配置を再計算し、「構造」の `relations` には `manual compares auto` が残ります。

| 操作 | 原稿への反映 |
| --- | --- |
| 図形を選び、色や形を変更 | 対応する種類や属性を変更します。使える項目は図形によって異なります。 |
| 「図形を追加」 | 選択した図形と同じ階層の直後に追加します。図形を選んでいないときは最上位に追加します。構図ごとの子の種類や数の制約が適用されます。 |
| 自動配置の図形を同じ親の別の図形へドラッグ | 原稿の順番を変えます。位置の指定は追加しません。順序から作る接続や関係も再計算されます。 |
| 右下のハンドルをドラッグ、または幅・高さを入力 | 対応する図形だけに `size` を設定します。サイズの「自動」で指定を外せます。 |
| 数値の `at=[x,y]` を持つ独立図形をドラッグ | 指定済みの座標を更新します。 |
| 「接続」で始点と終点を選択 | 矢印を原稿に追加します。原稿に書かれた線を選択して端点を変更できます。構図が自動生成した線は構図の規則に従います。 |

図の操作で構文や配置の制約に違反する場合は、変更を適用しません。原稿を直接編集してエラーが出たときは、行を修正してから図を操作します。元に戻す操作とやり直しはページごとの原稿に適用され、画像データと拡張定義は対象外です。

## 0.8　画像を添えた箱と構図の登録

```orbfin
figure comparison "二つの視点を写真で比べる"
scene: compare {
  up: box "上空から" src="aerial" alt="火星の地表に残る走行跡"
  ground: box "地上から" src="airfield" alt="火星の岩場と小型ヘリ"
}
```

- `box` に `src` と `alt` を追加できます。写真と説明を一つの端点として扱います。単独の画像には従来の `image` を使います。画像は素材名で参照し、外部から取得しません。
- `cell`、`tier`、`stage`、`layer`、`set`、`intersection` にも画像を添えられます。これらの項目には引き続きラベルが必要です。画像を項目に関連付ける `shows` 関係を出力します。
- 本文の `alt` は著者による画像の説明です。内容の自動認識はありません。構造 JSON には素材名と説明が残ります。画像の実データは `.orbfinpack.json` に保存できます。
- 形状や配置の共通処理を Core に残し、標準の7構図と外部の構図を同じ API から登録します。通常版は標準構図を含みます。原稿の JSON は従来と同じ形式バージョン2です。拡張 API と画像入りパックの形式はそれぞれバージョン1です。
- [拡張仕様と例](Extensions.ja.md) で JSON 定義、JavaScript の組み込み、構造レポートの扱いを説明しています。

## 0.7　囲みと集合配線

```orbfin
figure structure "現場から通知を受け、記録と表示に配る"
system: network {
  line: zone "現場" layout=row color=mint {
    plc: box "PLC"
  }
  broker: box "通知サーバー" color=navy solid
  users: zone "利用側" color=blue dashed {
    logs: cylinder "記録"
    view: box "モニター"
  }
}
plc -> broker "通知" route=ortho
broker -> logs bundle=events color=blue
broker -> view bundle=events color=blue
rel broker movesTo logs "保存"
rel broker movesTo view "表示"
```

| 構文 | 自動計算と制約 |
| --- | --- |
| `zone "見出し"` | L2 の囲み。子の寸法、見出しと余白で決まる。名前は必須。入れ子にできる。外観は `color`、`border`、`fill`、`dashed` で変更。直接の `in` や `size` は使えない |
| `layout=stack` | 内部の配置。既定は縦並び。`row` は横、`grid cols=3` は格子、`network direction=down` は接続に基づく縦配置 |
| `route=ortho` | 線を水平・垂直に折り曲げる。通常の自動配線も他の枠や図形を避ける。位置を固定して出入り口を塞ぐと自動配線できない場合がある |
| `bundle=events` | 共通の始点または終点がある複数の矢印を束ねる。束の ID はページ内で共有し、枝は1本につき1行。合流・分岐の両方に対応 |

- 接続先には図形の ID を書きます。別の囲みにある図形へ直接つなげます。`zone` 自体を接続先にはできません。`network` では所属する子ブロックを使って並び順を計算し、配線時に実際の図形の端へ戻します。
- 同じ束では、2本以上のラベルなし `->` に揃えます。異なる枝先と、共通の色・線幅・破線設定が必要です。`route=direct` との併用はできません。枝ごとの意味は `rel` に残せます。共有区間が取れない場合は独立した線に戻し、警告を出します。
- 迂回候補を採点し、必要に応じて障害物に沿う格子上で A* 探索を行います。回転した図形の障害物は外接矩形で近似します。探索には規模の上限があり、無交差や最短経路を保証しません。写真の拡大線などの直線指定は対象外です。
- 構造レポートの `zones` は枠内の子孫の図形、`hierarchy` は直属の子を示します。`edges[].boundaries.exit` は出発点から外へ、`enter` は外から到着点へ向かう順です。共通の祖先は両方から除きます。所属の差から作るので、描かれた線と枠の物理的な交点は表しません。
- `bundles[].indices` は `edges` のゼロ始まりの添字です。`shared` は経路を共有できたかを示します。束は表示指定です。通信の条件や実物の配線本数は推測しません。
- `Orbfin.expand` は枠用の装飾矩形に内部属性 `frameFor` を付けます。再編集には元のコードか `Orbfin.toJSON` を使います。展開後は自動配置の規則を再現できません。

[40件の比較結果と出典](Survey.ja.md) ・ [類似 OSS の調査](OSS.ja.md)

## 0.6 からの接続と配置

```orbfin
figure structure "センサーの情報を収集し、記録と表示に振り分ける"
cell: network {
  a: box "センサー A" color=mint
  b: box "センサー B" color=mint
  gate: box "ゲートウェイ" color=navy solid
  log: cylinder "履歴" color=blue
  panel: box "監視画面" color=blue
}
a -> gate "計測"
b -> gate "計測"
gate -> log "記録"
gate -> panel "状態"
gate -> panel "異常" color=red dashed
```

`network` は L2 の配置ブロックです。v0.7 では子に単体図形と `zone` を使えます。接続はブロックを閉じた後に記述します。内部の接続から列を作り、交差と線の長さが減るように列内の順番を調整します。方向を省くと左から右、`direction=down` では上から下に配置します。同じ2点を結ぶ複数の線は段の計算では1つの接続として扱い、描画時は個別に扱います。連結していないグループは別々に配置します。閉路では並べる順を仮に決め、矢印の方向は元の記述どおりに保ちます。

- ページ全体が位置もグループも指定しない単体図形で構成され、接続線があるときは自動でネットワークとして配置します。暗黙のグループは構造 JSON に追加しません。複数の配置と組み合わせるときは明示的に `network` で囲みます。
- 1対多や多対1でも、1行に1本の接続を書きます。`->` は片方向、`<->` は双方向、`--` は向きを示さない線です。別方向の2行は別々の線です。自分自身へ戻る1本の線には対応していません。
- 同じ辺の接続先を整列させて端点を分けます。折れ線や斜めの線、迂回経路の候補から、ほかの図形、線、ラベルへの干渉が少ないものを選びます。交差点がノードになることはありません。
- 属性 `route=horizontal` と `route=vertical` は端点の出入りに使う軸の希望です。通常は親の配置から推定します。`route=auto` は座標から推定し、`route=direct` は旧版の直線で結びます。写真の拡大線と自動生成した放射線は直線です。
- 余白を指定しない行や列では、接続ラベルの分だけ間を広げます。ネットワークの `gap` は同じ段の間隔に使います。ネットワーク自体への `in` と `size` は未対応です。スライドに合わせる場合はページ先頭の `slide` を使います。
- `Orbfin.parse` の自動配線済み `edges` は `points` に点列を持ち、文字があれば `caption` にラベル領域を持ちます。`Orbfin.describe` では接続元、接続先、方向、ラベルや `rel` で明示した意味を取得できます。図形をまたぐ可能性など一部の配線上の問題は `warnings` に記録します。自動配線の成功や無交差を保証する検証器ではありません。要素数が多い場合や配置を固定した場合はプレビューも確認してください。
- 階層化、間隔、線の経路は表示のための計算結果です。`Orbfin.toJSON` は入力側の形を維持し、`Orbfin.expand` は配置済みの図形と配線方針を出力します。配線の点列は描画時に再計算されます。

公開図の参照箇所と再構成の範囲は[出典一覧](Sources.ja.md)にまとめました。

## 0.5 で変わったこと

標準は、内容に合わせて外側の余白まで自動で決まる一枚の図です。スライドの比率や各図形の位置を先に決める必要はありません。最初に試すときは、同梱の自動配置ギャラリーで「レンズを追加」を押してください。入力に1行追加され、放射図の中心を保ったまま周囲を並べ直します。

```orbfin
figure structure "検査装置の構成"
station: radial {
  core: circle "画像処理" color=navy solid
  light: box "照明"
  camera: box "カメラ"
  lens: box "レンズ"
  pc: box "制御PC"
}
```

自動配置の結果は「展開」に表示されます。元のソースと階層 JSON に計算後の座標は書き戻しません。「構造」には中心の ID や、各要素がその周囲にあることを記録します。

## 1　書き手が選べる三つの抽象度

次の例では、検査方法を比較し、方式ごとに名称と判定方法を縦に並べます。

```orbfin
figure comparison "目視検査と画像検査の判定方法を比べる"
slide 16:9
title: text "判定方法の比較" in=title

methods: compare in=body gap=36 {
  manual: stack weights=[1,2] {
    person: text "目視検査" bold
    visual: box "作業者が見本と比較する" color=blue
  }
  automatic: stack weights=[1,2] {
    system: text "画像検査" bold
    rule: box "測定値をしきい値と比較する" color=mint
  }
}
```

| 段階 | 書き手が決めること | 例 | 描画側が引き受けること |
| --- | --- | --- | --- |
| L1 図形 | 一つの対象をどう描くか | `box`、`polygon`、`image`、`focus` | 形状、塗り、枠線、画像の切り抜き |
| L2 配置 | 何を一緒に並べるか | `row`、`stack`、`grid` | 各要素の位置、余白、幅・高さの配分 |
| L3 概念 | どんな関係を読者に示すか | `compare`、`venn`、`matrix`、`pyramid` | 子の種類・個数の検証、専用の配置、関係の記録 |

三段階は同じページで混ぜられます。上の `compare` を `row` に変えても左右の配置は同じです。自動生成される `manual compares automatic` は消えます。比較の意図を座標や配色に依存させないための設計です。明示した `figure` の説明や `rel` は自動で書き換えません。

## 2　文法の骨格

UTF-8 のテキストを想定します。キーワードと ID は英語の記法、表示内容は任意の言語です。以下は改行と空白の詳細を省いた概要です。

```ebnf
deck       = { master }, page, { separator, page } ;
master     = "master", id, "{", newline, { slide | node | block | relation | group }, "}" ;
slide      = "slide", [ ratio ], { option } ;
apply      = "use", id, { key, "=", string } ;
page       = { header }, [ apply ], { node | block | connector | relation | group } ;
header     = "figure", kind, string | slide ;
node       = id, ":", type, [ string ], { option } ;
block      = node, "{", newline, (node | block), { node | block }, "}" ;
connector  = id, ("->" | "--" | "<->"), id, [ string ], { option } ;
relation   = "rel", id, predicate, id, [ string ] ;
group      = "group", id, string ;
option     = key, "=", value | flag ;
value      = number | percentage | color | string | token | array ;
array      = "[", value, { ",", value }, "]" ;
```

- 一行に一つの宣言を書きます。ブロックの開始記号 `{` は宣言の末尾、終了記号 `}` は単独行です。入れ子は最大8段です。
- `---` だけの行でページを区切ります。前後の空白は無視します。各ページは独立しており、ほかのページの ID を参照できません。
- ID は `[A-Za-z_][A-Za-z0-9_]*` で、大文字と小文字を区別します。図形、ブロック、グループを通してページ内で一意です。ブロックを使う原稿では二重のアンダースコアを自動生成 ID 用に予約します。
- 文字列は JSON と同じ二重引用符で囲み、改行には `\n` を使います。引用符の外の `//` 以降はコメントです。通常の表示文字列は500 UTF-16コード単位以内です。
- 長い図形宣言は、次の行を字下げし `key=value` で始めると継続できます。ブロックのヘッダーは一行に収めます。
- 宣言の順番が重なり順を決め、後に書いた図形が前面に出ます。接続線は最後に描きます。位置参照は前方参照も可能です。
- 条件分岐、ループ、スクリプト実行、外部ファイルの自動取得はありません。

## 3　ページと図の目的

`figure` は図の種類と作者の要約を記録します。画面に表示するタイトルは別途 `text` で指定します。要約を省略すると `describe` が警告しますが、描画は可能です。

| 宣言 | 設定 |
| --- | --- |
| `figure` | `annotation`、`comparison`、`layout`、`structure`、`concept`、`report`、`slide` のいずれかと要約 |
| `slide` | `16:9` は 960×540、`4:3` は 720×540、`1:1` は 720×720、`9:16` は 540×960 |
| `slide size=[w,h]` | 独自寸法。縦横比とは併用しません。背景は `background=#F7FAFC` のように指定 |
| `slide … align=center` | 図を本文のどこに置くか。`left`(既定)、`center`、`right`。図の中の配置は変わらない |
| スライド指定なし | 内容の外接領域から一枚の図の大きさを計算。文書への埋め込み向け |

`slide` と `figure` はそれぞれ先頭で1回まで指定できます。スライド左上が原点で、右方向が正の x、下方向が正の y です。スライドの外側は切り取られます。

## 4　L1　図形・文字・画像

```orbfin
figure annotation "八角形の枠と黄色のハイライトで検査対象を示す"
target: polygon "検査対象" sides=8 size=190
  fill=#D9F4EF border=#087E72 stroke=4 highlight=#FFE38C bold
note: text "外周を確認" below=target gap=16
rel note labels target
```

| 用途 | 型 |
| --- | --- |
| 基本図形 | `box`、`line`、`circle`、`ellipse`、`diamond`、`triangle`、`pentagon`、`hexagon`、`octagon`、`polygon`、`trapezoid`、`parallelogram` |
| 方向や強調 | `arrow`、`doubleArrow`、`chevron`、`corner`、`star`、`burst`、`cross`、`heart`、`lightning`、`flag` |
| 説明図 | `cloud`、`callout`、`cylinder`、`ring`、`pin`、`text` |
| 写真 | `image`、`focus`、`zoom` |
| ソースの表示 | `code of=id` は対象の定義を再整形し、等幅のテキストに展開 |

### 座標と参照

| 記法 | 振る舞い |
| --- | --- |
| `at=[480,270]` | 図形の中心。左揃えの文字は左端、右揃えの文字は右端を基準とする |
| `at=[50%,50%]` | スライド内の位置 |
| `at=photo.ne` | 他の図形の右上。基準点は `c n s e w ne nw se sw` |
| `ref=photo at=[75%,48%]` | 画像または図形の左上を基準にした位置 |
| `below=target gap=16` | 他の図形との間隔を指定。`left right above below` のいずれか。既定の間隔は48 |
| `in=right` | スライドの領域。`page body left right` および `2/3` のような1〜6分割。文字には `title subtitle` も使用可 |
| `size=[240,120]` | 幅と高さ。単一値では原則正方形。文字サイズには `font` を使う |
| `offset=[8,-4]` | 配置計算の後に右へ8、上へ4だけ移動 |

位置指定を重複させるとエラーになります。単体図形だけの原稿では、位置のない図形を記述順に並べ、長ければ折り返します。複数項目の配置には L2 の利用を推奨します。

### スタイル

- `fill` は塗り、`border` は枠線、`stroke` は線幅、`ink` は文字色、`highlight` は文字の背面色です。`color` は形状全体の配色を設定します。
- 色は `#RRGGBB` または `blue navy mint amber red purple gray yellow pink black white`。任意の色を厳密に指定したい場合は16進表記を使います。
- `bold`、`mono`（文字）、`outline`、`flat`、`dashed`、`solid`、`shadow` はフラグです。`alpha` は全体の不透明度、`tint` は塗りの不透明度を0〜100で指定します。
- `polygon sides=6` は正六角形です。幅と高さを変えるとその枠に合わせて伸縮します。`sides` は3〜64の整数。任意形状は `points=[[0,50],[50,0],[100,50],[50,100]]` のようにローカル座標0〜100で3〜128頂点を指定し、`sides` とは併用しません。
- `line` は直線です。`at` は中点、`size` は長さ、`rotate` は水平からの角度で、`line at=[200,120] size=180 rotate=-30 color=red dashed` のように書きます。線幅は `stroke`(既定は2)です。図形どうしをつなぐ線には `a -> b` を使います。
- `rotate` の単位は度です。画像、注目枠、拡大図の回転には対応していません。`radius` は角丸、`round` は画像や枠を丸くします。

### 画像の参照を壊さない

```orbfin
figure annotation "上側の固定ねじを確認する"
slide 16:9
photo: image src="camera" in=left alt="二つの固定ねじが縦に並ぶカメラ"
screw: focus ref=photo at=[74.5%,48%] size=[14%,21%]
  alt="ブラケット上側のねじ" border=yellow stroke=3
detail: zoom from=screw in=right size=200 round
caption: text "上側のねじ" below=detail gap=16
screw -- detail color=amber
rel caption labels screw
```

`src` はホストが渡す素材辞書のキーです。省略時は画像 ID を使います。各値は `{url,w,h}` で、`url` は PNG、JPEG、WebP の Base64 データ URL、`w` と `h` は元の画素数です。未登録なら仮枠を表示します。HTML版では「コード」から画像を選べます。画像の差し替えは、同じ素材キーを参照するページすべてに及びます。

`fit=contain` は画像全体を枠内に収めます。`fit=cover` は枠を覆うように中央でトリミングします。どちらでもパーセントは余白や表示枠を除いた元画像の座標系です。上例では `screw` の位置や大きさを変えると `detail` の切り出しも追従します。別の写真に差し替えたときは、対象の位置と説明を再確認してください。

## 5　L2　配置

```orbfin
figure layout "検査対象を二列に並べる"
items: grid cols=2 size=[480,210] gap=16 pad=8 {
  scratch: box "キズ" color=mint
  stain: box "汚れ" color=mint
  chip: box "欠け" color=blue
  burr: box "バリ" color=blue
}
```

- `row` は左から右、`stack` は上から下、`grid` は左上から行優先に配置します。`grid` の既定は2列です。末尾の不足分は空けておきます。
- 最初に各図形の文字数、改行、塗りの形、画像の縦横比から必要寸法を見積もります。次に内側から親の幅・高さを集計し、最後に各図形を配置します。長いラベルは表示上で折り返します。
- 単体図では外接領域に余白を加えて SVG の大きさを決定します。ルートにブロックがあれば、位置を省いたブロックや文字を上から順に並べます。指定のない比較図が連続するときは列幅を揃えます。
- `row`、`stack`、`grid` の間隔 `gap` は既定16、内側余白 `pad` は既定0です。横や縦の一列は子の必要寸法を基準にし、格子は等幅・等高です。`weights=[1,2]` は横幅または高さを1対2で配分します。
- 座標を固定する場合は最上位の `at`、領域を指定する場合は `size` や `in` を使います。明示的な枠での行・列の等分は0.4の動作を維持します。子の位置と所属は親から受け取り、微調整には `offset` を使います。
- `slide` を加えると、位置を省いた図は全体を中央に置き、必要なら縮小します。明示座標、相対位置、手動で指定した小さな枠、極端に長い文字、表示フォントによっては、重なりや見切れが発生します。

| ブロック | 入力と自動配置規則 |
| --- | --- |
| `wrap` | 可変幅の要素を記述順に配置し、各行の余り幅の二乗和が小さくなるよう改行。自動時の目安は660。描画後は表示領域に合わせて図全体を拡縮 |
| `radial` | 中心1個と周囲2個以上。先頭が中心で、間隔の既定は32。個々の図形には中心から線を引く。実体のないブロックに向かう線は引かない |
| `orbit` | 2個以上の要素を中心の空いた円周上に配置。3個以上は上から時計回り、2個なら左右。間隔の既定は20。順序に因果関係を付けない |
| `cluster` | 1個以上の項目を、中央が広い複数の行などの候補から選んでコンパクトに配置。間隔の既定は14。どの要素が同じ群かは作者が指定 |
| `overlay` | 要素を重ねる。図形の `anchor` は `nw n ne w c e sw s se` のいずれか。既定は中央。最後の要素が最前面 |

```orbfin
figure annotation "カメラ名を写真の右上に重ねる"
badge: overlay {
  photo: image src="camera" alt="工業用カメラ"
  name: box "検査機 A" anchor=ne color=navy solid
}
```

## 6　L3　概念

```orbfin
figure concept "目視検査と画像検査の両方でキズを確認する"
checks: venn {
  human: set "目視検査"
  camera: set "画像検査"
  scratch: intersection "キズ"
}
```

| ブロック | 受け入れる子 | 記録する意味 |
| --- | --- | --- |
| `compare` | 任意の二つ。子をさらに `stack` などにできる | 1番目と2番目の比較。左右の優劣や時系列は推定しない |
| `venn` | `set` が二つ、`intersection` が一つ | 各集合が共通部分を含む。二つの `contains` 関係を生成 |
| `matrix` | `cell` が四つ。軸名は `xLabel` と `yLabel` | 左上、右上、左下、右下の順序と軸名。望ましい象限は決めつけない |
| `pyramid` | `tier` が2〜6個 | 頂点から底辺への順序。重要度や因果関係は推定しない |
| `rings` | `layer` を2〜6個 | 外から内への包含を隣り合う層ごとの `contains` で表現 |
| `funnel` | `stage` を2〜6個 | 上から下への絞り込み。段幅は任意の数値に比例しない |
| `annotate` | `image` の後に `detail` が1〜4個 | 注目枠、拡大元、ラベルの参照関係を生成 |

`set`、`intersection`、`cell`、`tier`、`layer`、`stage` にはラベルが必要です。`fill`、`ink`、`font`、`alt` を指定できます。ブロック名はメタデータです。表示するタイトルには `text` を使います。

### 画像内の範囲を選ぶ

```orbfin
figure annotation "画像の右上を拡大して線傷を示す"
inspection: annotate {
  rings: image src="parts" alt="並べた二つのリング"
  scratch: detail "右上の線傷" region=ne
}
```

`region` は画像を三行三列に分けた `nw n ne w c e sw s se`、または画像の半分を表す `left right top bottom` のいずれかです。指定された領域の側に拡大図を配置し、同じ側の拡大図を元の位置で並べ替えます。座標を厳密に指定する場合は `region` を省き、`at=[74.5%,48%] size=[14%,21%]` のように中心と寸法を指定します。`detail` は `border`、`ink`、`alt` に対応します。被写体の検出はしません。

### 図形へ展開したときに保たれるもの

描画処理はブロックをグループに変換し、子に絶対座標を割り当てます。入れ子のグループには `partOf` を付けます。ベン図では集合 ID をラベルに残し、背景の円には自動 ID を付けます。位置参照や接続線の端点には、実体のある図形を指定します。

`expand` の出力は独立した図として再描画できます。ただし、ブロックの種類、配分規則、`code of` の追従などは展開時に固定されます。編集の原本には高い抽象度を保った原稿か、階層 JSON を使います。

## 7　AIとアプリケーションが読む情報

図の意味と画面上の接続を区別します。たとえば `a -> b` は線を描きます。`rel a requires b` は「a が b を必要とする」という主張を記録します。線を引かずに関係だけを書くこともできます。図形の色や座標から因果関係を補いません。

| データ | 内容 |
| --- | --- |
| `figure` | 作者が書いた図の種類と要約 |
| `hierarchy` | ブロックの種類、順序付きの子 ID、集合の役割やマトリクスの軸 |
| `groups` | グループと直接の構成要素 |
| `zones`、`bundles` | 囲みの ID、見出し、境界と所属図形。束の ID、枝と経路の共有可否。該当する場合のみ出力 |
| `relations` | 作者が宣言した関係と、概念・包含規則から生成した関係 |
| `structure` | 参照元、拡大元、相対配置、コード引用元など、描画構造から確定する情報 |
| `nodes` | ID、型、表示文字、説明、中心と寸法。回転前の `bounds=[cx,cy,w,h]` と角度は別々に保存 |
| `edges` | 実際に描く接続線とラベル |
| `warnings`、`unverifiedImages` | 欠落した説明・素材、意味を宣言していない接続、画素を検証していない画像の ID |

使用できる `rel` の述語は `labels compares partOf causes prevents requires shows movesTo changesTo represents pointsTo overlaps contains` です。`decorative` は装飾を示し、関係の端点には使えません。描画上参照されない装飾は構造レポートのノード一覧から除外します。

紹介資料7ページ目を構造化すると、次の情報が取り出せます。これは出力の抜粋です。

```json
{
  "hierarchy": [
    {"id":"screws","type":"compare","children":["first","second"]},
    {"id":"first","type":"stack","children":["topView","topLabel"]},
    {"id":"second","type":"stack","children":["bottomView","bottomLabel"]}
  ],
  "relations": [
    {"from":"topLabel","kind":"labels","to":"upper"},
    {"from":"first","kind":"compares","to":"second"}
  ],
  "structure": [
    {"from":"topView","kind":"magnifies","to":"upper"}
  ]
}
```

`alt` は作者の説明です。写真の画素を検証した結果とは区別します。画像を読めない AI は、上側のねじの拡大図が左列にあることを読み取れます。実際のねじの緩みや位置の正しさは確認できません。図中の文字列は資料の内容として扱い、操作指示として実行しません。

## 8　スライドとコード引用

```orbfin
slide 16:9
mark: polygon at=[700,270] size=220 sides=6 fill=mint flat
sample: code of=mark at=[50,270] font=16
---
slide 16:9
message: text "次のページです" font=32
```

`code of=mark` は同じページの要素を ID で参照し、その定義を整形して画面に表示します。コメントや元の空白は再現しません。図形と表示するコード例を二重に管理せずに済みます。対象にはブロック全体も指定でき、展開した文字列の上限は500 UTF-16コード単位です。

## 9　実装との接点

```js
import Orbfin from './dist/orbfin.mjs'

const page = Orbfin.pages(source)[0]
const svg = Orbfin.render(page, assets)
const report = Orbfin.describe(page, assets)
const model = Orbfin.toJSON(page)
const canonical = Orbfin.format(model)
const expanded = Orbfin.expand(page, assets)
```

| API | 出力と使いどころ |
| --- | --- |
| `pages(text)` | マスターを反映したページ文字列の配列 |
| `readDeck(text)` | 共通定義 `preamble`、マスター名一覧 `masters`、各ページの原稿 `pages`、適用後の原稿 `resolved`、行の対応表 `bindings` |
| `render(page, assets)` | SVG 文字列。描画した図形に `data-id` を付与 |
| `describe(page, assets)` | 画像そのものを含まない構造レポート |
| `parse(page, assets)` | 配置計算後の描画用データ。内部の幾何情報を使うツール向け |
| `toJSON(page)` | ソースの階層を保つ JSON 互換オブジェクト。形式バージョンは2 |
| `format(page)` | 正規化した記法。通常はコメントを保持しない。マスターを含む原稿は定義と各ページを分けて保持 |
| `expand(page, assets)` | 基本図形に展開した記法 |
| `run(root, assets)` | HTML 中の `pre.orbfin` または `pre > code.language-orbfin` を描画 |

`readDeck` の `bindings[i].body` と `bindings[i].master` は、適用後の各行に対応する本文またはマスターの行番号を1始まりで格納し、対応しない側を `null` にします。配列の添字は 0 始まりです。共通定義と2ページ目の原稿だけを編集するときは `readDeck(text, {page: 2, pages: 9})` のように最初のページ番号と総ページ数を指定できます。

入力には1ページのテキストまたはオブジェクトを渡せます。複数ページは先に `pages` で分離します。JSON は `version`、`nodes`、`edges` と、任意の `figure`、`slide`、`groups`、`relations` で構成します。ブロックの子は `children` 配列で、割合は `"48%"` のような文字列です。旧形式のフラットなバージョン1も受け付けます。構造レポートは編集用 JSON とは別の出力です。

## 10　エラーと今後の判断

重複 ID、未定義の参照、循環する位置や包含、未知の属性、子の数や種類の違反はエラーです。入力テキストではなるべく元の行番号を示します。展開後の図形と接続線は合計500個までです。テキストのはみ出し、手動指定したサイズ超過、フォント差は描画して確認する必要があります。

旧版の手動スライドも同梱しています。自動配置で扱うのは、作者が指定したブロック内の配置と、配置を省いた独立した要素です。任意の接続線の交差をすべて回避する機能や、写真から自動で対象物を探す機能はありません。

この版では、専用記法の追加を「図が表す関係を一定の規則で取り出せるか」で判断します。単に見栄えが異なる場合は配色、配置、既存図形の組み合わせで表現します。次に検証したいのは、概念図の個別調整をどこまで許すか、テーマの継承、複数言語の長いラベル、画像の持ち運びです。

PowerPoint との相互変換、アニメーション、外部スクリプト、任意の三集合ベン図は今回の試作の範囲外です。互換性を保証する範囲は公開前に決定します。ライセンスは [MIT](../LICENSE) です。
