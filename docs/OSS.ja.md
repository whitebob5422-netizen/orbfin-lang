# Orbfin に近い OSS の設計比較

2026年12月20日調査。作図言語に加えて、近い目的を持つ記述フォーマットとフレームワークを含めました。記載したライセンスは参照先の本体についての表示です。個別の拡張、ホストサービス、素材の条件は別です。

自動配置と入れ子は D2、比較などの意味を入力に持つ点は AntV Infographic、スライド全体は Open Presentation Format と重なります。外観検査のような用途では、部品写真の注目範囲、比較の対象、判定に至る関係を一つの原稿に残せるかが有用な評価軸です。

公式仕様・実装の公開資料を比較しました。Orbfin と Graphviz のみ実行し、他の OSS の互換性、速度、描画品質の優劣は評価していません。

## D2　MPL-2.0

関連する作例　01・02・07

箱を入れ子にして自動配置でき、境界上の端子に名前を付けて外部と内部を接続できます。画像の挿入にも対応しています。

検査PCに「画像入力」を定義すると、内部の処理を入れ替えても外側の接続を保てます。Orbfin の zone にはまだ端子がありません。

[境界の端子](https://www.d2lang.com/tour/ports/) ・ [入れ子](https://d2lang.com/tour/containers/) ・ [自動配置](https://d2lang.com/tour/positions/) ・ [画像](https://d2lang.com/tour/icons) ・ [本体](https://github.com/d2lang/d2)

## Graphviz / DOT　EPL-2.0

関連する作例　02・07・17

dot では内部ノードへの線をグループの外周で止められます。concentrate は複数の線に経路を共有させる指定です。

矢印を枠で止める表示と、接続相手を枠そのものにする意味は区別できます。束ねる対象を著者が選ぶ Orbfin の bundle とも使い分けられます。

[枠で止める](https://www.graphviz.org/docs/attrs/lhead/) ・ [線の集約](https://graphviz.org/docs/attrs/concentrate/) ・ [ライセンス](https://graphviz.org/license/)

## LikeC4　MIT

関連する作例　03・05・08

システムのモデルを一度記述し、対象を選んで構成・振る舞い・配備などの図を作れます。直交配線も選べます。

設備全体図とセルの詳細図を同じモデルから生成できれば、機器を追加したときに複数の図を別々に修正する手間を減らせます。

[複数のビュー](https://likec4.dev/dsl/views/) ・ [配線](https://likec4.dev/dsl/views/layout/) ・ [本体](https://github.com/likec4/likec4)

## Mermaid　MIT

関連する作例　18・20〜22

フローチャートにグループや画像を置けます。グループ内の要素から外部へ線を引くと、内部の配置方向が親の指定に従う場合があります。

ER 図の多重度、ガント図の日付、メッセージの順序は専用記法に任せ、Orbfin 側では図を補足する説明や強調箇所を扱う案が有力です。

[フロー](https://mermaid.js.org/syntax/flowchart) ・ [ER 図](https://mermaid.js.org/syntax/entityRelationshipDiagram.html) ・ [時系列](https://mermaid.js.org/syntax/sequenceDiagram.html) ・ [ライセンス](https://github.com/mermaid-js/mermaid/blob/develop/LICENSE)

## AntV Infographic　MIT

関連する作例　10〜14・27

比較は compares、順序は sequences、関係は nodes と relations に記述し、テンプレートに渡して描画します。

比較と単なる横並びを区別する設計が Orbfin に近い例です。構図を変えても元の関係を保ち、表示しきれない要素を通知する仕組みが参考になります。

[データ仕様](https://github.com/antvis/infographic/blob/main/site/src/content/learn/data.en.md) ・ [作例集](https://infographic.antv.vision/gallery) ・ [本体](https://github.com/antvis/Infographic)

## Open Presentation Format　MIT

関連する作例　25〜29

JSON や YAML でスライドを記述し、内容に応じてレイアウトを決めます。対応する図を編集可能な PowerPoint 図形として書き出せます。

説明資料を丸ごと作る場合の比較対象です。Orbfin は単独で貼れる図を中心に据え、将来のスライド出力と作図機能を分ける余地があります。

[図の仕様](https://www.openpresentation.org/docs/diagrams) ・ [PPTX](https://www.openpresentation.org/docs/powerpoint) ・ [YAML](https://www.openpresentation.org/docs/yaml) ・ [本体](https://github.com/OpenPresentation/opf)

## Meltemi Diagrams　MIT

関連する作例　01・25・26

フローの自動配置と、画像・テキスト・図形を重ねる自由作図を同じ言語の別モードで扱います。コードとキャンバスを相互に編集できます。

自動配置から一部の図形だけを手で移すとき、原稿に戻す差分を小さく保つ設計が参考になります。Orbfin のエディタは現在コード編集が中心です。

[作図モード](https://meltemi.dev/diagrams/) ・ [本体](https://github.com/askenaz-dev/meltemi-diagrams)

## Penrose　MIT

関連する作例　10・11・33

分野の型と述語を Domain、個々の対象と関係を Substance、見せ方を Style に分けます。既存の定義を再利用できます。

画像を見ない読み手にも関係を残すには、比較や包含の意味を色や距離から推測させず、明示的に記録する設計が役立ちます。

[言語の構造](https://penrose.ink/docs/ref/) ・ [本体](https://github.com/penrose/penrose)

## Pikchr　0BSD

関連する作例　15・19・23

直前の図形からの向き、基準点、相対位置を使って図を組み立てます。複数の部品をまとめ、外枠や説明も付けられます。

線上の点や部品の端を基準にできれば、特性要因図の小骨やラダー図の接点に必要な絶対座標を減らせます。

[記法](https://pikchr.org/home/doc/trunk/doc/userman.md) ・ [本体](https://pikchr.org/home/doc/trunk/homepage.md)

## 作例07の再現試験

[Graphviz の入力](../examples/comparison/hub.dot) ・ [実行結果](../examples/comparison/hub.svg)

dot 2.42.4 で次を実行しました。矢印は内部ノードを端点として保持したまま、外周で止まります。不可視の辺は整列用です。

    dot -Tsvg examples/comparison/hub.dot -o hub.svg

Orbfin では、作例07の対等接続を代表ノード間の線で表します。ゾーンの境界を横切った情報と、ゾーン自体を接続先とした情報は別物です。

## 写真と概念図を組み合わせる

[検査資料の原稿](../examples/inspection.orbfin) で compare を row に変更すると、左右の配置は同じで compares 関係だけが消えます。画像内の傷は説明用の生成画像です。注目箇所は著者が指定しています。

    node cli.cjs examples/inspection.orbfin inspection-output
