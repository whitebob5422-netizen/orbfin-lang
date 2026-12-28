# 公開図40例の構図検証

5分野から異なる配置規則を試すため各8例を選びました。各出典の一部を別の題材や表記に置き換えています。完全な模写や利用頻度を重み付けした統計ではありません。各例の要件と結果を照合した人手の判定です。

両版で同じ要件を使い、旧版では使えない構文をその版で可能な表現に置き換えました。同じコードで比較できる場合は共用しています。描画と再読込をテストし、判定はサンプルの初期状態に対して固定しています。

| 判定 | 条件 | v0.6 | v0.7 |
|---|---|---:|---:|
| A | 座標・寸法なしで、対象の構造を直接表せる | 6 | 18 |
| B | 自動配置で要点を示すが、重要な規則を文字・色・代表図形などで補う | 20 | 8 |
| C | 主要な形に絶対位置・寸法・比率の指定が必要 | 9 | 9 |
| D | 目的に必要な幾何・計算などが欠落し、断片のみ描ける | 5 | 5 |

26例は両版で手動の位置・寸法を省けました。そのうち12例で、枠の所属や線のまとまりを直接表せるようになりました。B の文字サイズ指定や A のスライド比率・タイトル枠は、手動の位置・寸法には含めていません。

次の検討候補は、境界上の名前付き接続点（07）、線の途中への接続（15）、行と列をまたぐ整列（13・29）です。時系列と多重度は Mermaid、数量の面積や帯幅への変換はチャート、立体形状は CAD に委ね、Orbfin で説明を加えます。これら外部ツールとの自動変換は未実装です。

## システム構成

### 01　複数カメラを1台の検査PCに接続　B → A

撮像側とPC側を枠で区別し、スイッチに入る4本とPCに向かう1本を示す。

5ポートのスイッチとPC側の1ポートを用いた例。カメラを4台とし、画像取得の箱を追加しました。旧版にもグループ名は残りますが、囲み枠が描画されません。

矢印は画像の向きです。ポート番号、通信帯域や同時撮像時の負荷はモデル化していません。

[Basler · Network Configuration (GigE Cameras)](https://docs.baslerweb.com/network-configuration-%28gige-cameras%29)　Connecting via Network Switches の図

### 02　設備の通知をまとめて配信　B → A

発行元からの合流と購読先への分岐を、共通線で束ねながら別々の接続として残す。

ブローカーを介する交換の仕組みを、製造現場の発行元2つと購読先3つに置き換えました。束ねる前後で接続は5本のままです。

共通線は同じ方向に流れる論理的なまとまりです。実際の配線やトピックごとの配送条件を表すものではありません。

[OPC Foundation · OPC UA Part 14 · Broker-based model](https://reference.opcfoundation.org/specs/OPC-10000-14/5.4.6.3.2)　Figure 17 · Broker overview

### 03　2ゾーンのサブネット構成　B → A

VPC、ゾーン、公開・非公開サブネットを三重の枠で示し、各サーバーへの経路を分ける。

2つのゾーンを上下に並べ、説明用に各1台のサーバーを配置。公開側からの受信と NAT 経由の送信を抜き出しました。

負荷分散の全経路、S3 エンドポイント、インターネット側を省略しました。図にない経路を禁止する意味はありません。

[AWS · VPC with servers in private subnets and NAT](https://docs.aws.amazon.com/vpc/latest/userguide/vpc-example-private-subnets-nat.html)　Overview の VPC 構成図

### 04　3サービスの応答を集約　A → A

ゲートウェイと各サービスの間の要求と応答を、方向と色の異なる6本の線で区別する。

要求を青、応答を橙にして計8本の矢印を保持しました。同じ箱同士の往復は両版で記述できます。

番号付きの実行順は省略しました。並行処理の完了タイミングを表すには時系列の表現が必要です。

[Microsoft · Gateway Aggregation pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/gateway-aggregation#solution)　Solution 節の集約後の構成図

### 05　制御プレーンとワーカーノード　B → A

制御機能と各ワーカーの所属を囲み枠で区別し、API サーバーとの接続先を残す。

制御プレーンと2台のワーカーに絞りました。ネットワーク機能やクラウド固有のコンポーネントは省略。制御側だけ接続から列を決めます。

ワーカーが増えた場合は同じ構成を別 ID で書きます。部品の繰り返し宣言には未対応です。

[Kubernetes · Kubernetes Components](https://kubernetes.io/docs/concepts/overview/components/)　The components of a Kubernetes cluster

### 06　テレメトリーの分岐と合流　A → A

同じ受信元と送信先を共有する2本の処理経路を区別する。

受信側を共有する構成例の設定を参照して各処理と出力を明示。同じ受信データを2経路で処理する形は旧版でも記述できます。

キューの容量、処理時間、データの欠落など実行時の情報は含めていません。

[OpenTelemetry · Collector Architecture](https://opentelemetry.io/docs/collector/architecture/#receivers)　Receivers の traces と traces/2 の構成例

### 07　ハブと複数の仮想ネットワーク　B → B

各ネットワークを枠で区別し、枠全体を接続先に指定してピアリングを表す。

本番と非本番を1つずつに集約。接続先として各仮想ネットワークを代表する箱を枠内に置きました。

zone 自体へ線を引けません。代表する箱の ID を経由しているので、境界そのものが接続点という意味は残りません。

[Microsoft · Hub-spoke network topology in Azure](https://learn.microsoft.com/en-us/azure/architecture/networking/architecture/hub-spoke)　Architecture 節のネットワーク図

### 08　計測・通知・可視化を分ける　B → A

計測経路と通知・可視化を区画に分け、別の区画を経由しない経路を枠の外に迂回させる。

矢印はデータが渡る方向です。紫の破線は元の構成にない検証用の追加で、中央の区画を通らずに左から右へ配線できるか試しました。

他の枠を避ける経路は探索しますが、手動で置いた障害物に囲まれた場合や密集した構図では、すべての干渉を解消できません。

[Prometheus · Overview](https://prometheus.io/docs/introduction/overview/#architecture)　Architecture の全体図

## 戦略・業務

### 09　工程別のカンバン　B → A

カードを3つの状態別に囲み、どの列に属するかを見出しと枠で示す。

原図の3つの状態に検査設備の仕事を当てはめました。v0.6では見出しと色で列を区別し、v0.7ではカードの所属を枠でも示せます。

カードの移動はコードで行います。仕掛かり件数に上限を設ける機能はありません。

[Atlassian · What is a kanban board?](https://www.atlassian.com/agile/kanban/boards)　物理的なカンバンの写真と、Optimizely が最初に設けた3列の説明

### 10　検査内製化の SWOT 分析　A → A

内部と外部、有利と不利という2軸で四つの要因を区別する。

原図の四分類を matrix の4セルに割り当て、検査設備の内製化を題材にした仮の例を入れました。

各要因をどの象限に入れるかは書き手が決めます。

[OpenStax · Principles of Marketing, 2.2 The Role of Marketing in the Strategic Planning Process](https://openstax.org/books/principles-marketing/pages/2-2-the-role-of-marketing-in-the-strategic-planning-process)　Figure 2.8「Common SWOT Analysis Template」

### 11　業界を取り巻く5つの力　A → A

既存企業間の競争を中央に置き、上下左右から四つの圧力を矢印で示す。

中央と周囲は radial で固定し、矢印の向きを別に書きました。原図の左右の補助矢印を省きました。

矢印の太さに競争圧力の大きさは反映していません。

[Michael E. Porter / Harvard Business School · Competition and Antitrust](https://www.isc.hbs.edu/Documents/pdf/ABACompetitionandAntitrust011101.pdf#page=6)　PDF 6ページ「Five Forces Model」

### 12　PDCA の反復　B → B

四つの段階を円周に並べ、改善から計画に戻る流れを一周の円弧で示す。

orbit と4本の直線矢印で、反復する順序と戻り先を表しました。円周をたどる矢印は直線に置き換えています。

環状の太い矢印に沿ってラベルを並べるには、円弧状の図形と文字配置が必要です。

[ASQ · What is the Plan-Do-Check-Act (PDCA) Cycle?](https://asq.org/quality-resources/pdca-cycle)　Figure 1「Plan-do-check-act cycle」

### 13　ビジネスモデルの9区画　B → B

上段を5列に分けて2列だけを上下に分割し、下段は左右2区画で全幅を埋める。

区画の順序と分割を row、stack、compare で組み、検査サービスの仮説を入れました。費用と収入の幅は中身に応じて決まります。

上下段で共有できる列境界がありません。短い文に変えると下段が上段より狭くなることがあります。

[Alex Osterwalder / Strategyzer · What is a business model?](https://www.strategyzer.com/library/what-is-a-business-model)　冒頭の Business Model Canvas 図と9項目の説明

### 14　製造業のバリューチェーン　B → A

支援活動4本と主活動5区画を別々の枠でまとめ、両方が生む利益を右端に示す。

v0.6で見出しだけを置いた2群を、v0.7では zone で囲みます。利益の帯は一つの山形にしました。

上下の区画を貫く補助線や利益の帯に沿った斜めの文字は省略しています。

[MIT OpenCourseWare · DMK International (2) – Customer Segmentation and Customer Value Proposition](https://ocw.mit.edu/courses/15-904-strategic-management-ii-fall-2005/79babe0b6b5c50206a0bda471c518244_dm_csstd_dmk2_2b.pdf#page=19)　PDF 19ページ「The Value Chain」の Porter モデル

### 15　異物混入の特性要因図　C → C

水平の幹に斜めの大骨を合流させ、骨の途中に原因候補を小骨としてつなぐ。

製品への鉄分混入を分析する例から4分類と小骨を一つ選びました。合流点を pin として明示し、幹と斜線を分割してつないでいます。

線の途中を直接指定して別の線を接続できません。小骨を増やすたびに分岐点とラベルの位置を調整します。

[ASQ · What is a Fishbone Diagram? Ishikawa Cause & Effect Diagram](https://asq.org/quality-resources/fishbone)　Fishbone Diagram Example—Complex の鉄分混入例と、上部の作図手順

### 16　顧客の行動と感情の変化　D → D

行動と担当を段階ごとにそろえ、時間に沿って上下する感情曲線を自動で引く。

原図の3段階のひな型を、検査装置を導入する仮の事例に適用しました。行動、感情の言葉、担当は並びますが、感情の上下を示す曲線はありません。

感情値を座標に変換して曲線を生成する機能が必要です。静止図なら別のグラフを画像として挿入できます。

[Nielsen Norman Group · Journey Mapping 101](https://www.nngroup.com/articles/journey-mapping-101/)　Definition: Journey Map 節の3段階のひな型と感情曲線

## 工程・設計

### 17　作業分解図の枝を束ねる　B → A

3階層の親子関係を保ち、同じ親から出る線を途中まで1本にまとめる。

原図の第2階層から3項目を抜き出し、搭載機器の内訳を展開。v0.6の個別配線を、v0.7では親ごとに束ねた。

親子の意味は contains で明記する。工数の集計や項目番号の自動採番は対象外。

[NASA · Work Breakdown Structure (WBS) Handbook](https://www.nasa.gov/wp-content/uploads/2025/06/nasa-wbs-handbook.pdf#page=11)　PDF 11ページ、図2-2「WBS Levels Illustration」

### 18　受注から出荷までの担当レーン　B → A

顧客・販売・倉庫の3列を枠で区切り、注文の受け渡しと顧客への戻りを矢印でたどれるようにする。

原図の開始・終了記号を省き、最後の受け取りを作業として明示。v0.6の見出しと色分けに、v0.7では担当の境界が加わる。

同じ高さの箱が同時刻を示すわけではない。縦軸を時間に合わせる機能やUMLの同期規則は含まない。

[Sofia University / ICT-TEX · 7.4. UML Diagrams](https://platform.ict-tex.eu/pluginfile.php/508/mod_resource/content/8/ICT_7.4%20-UMLDiagrams_ress.pdf#page=11)　PDF 11ページ「Swimlanes (partitions)」の受注例

### 19　センサーを介した負帰還　A → A

目標値と測定値の比較位置を示し、制御対象の出力から偏差に戻る経路を閉じる。

MITの制御ブロック図をもとに、加算点を「偏差」、出力の取り出し点を「出力」と明記した。どちらの版でも矢印で閉路を作れる。

正負の記号はラベルで、数式として評価しない。伝達関数や応答の計算は制御系の解析ツールで行う。

[MIT OpenCourseWare · Lecture 12: Continuous-time feedback and control, part 1](https://ocw.mit.edu/courses/6-003-signals-and-systems-fall-2011/34a432915f7bc013d5d4436f1e7195d9_MIT6_003F11_lec12.pdf#page=3)　PDF 3ページ「Feedback and Control」の閉ループ図

### 20　注文管理のER図　B → B

顧客・注文・明細・配送先の関連を結び、両端の最小件数と最大件数を識別できるようにする。

原図の4エンティティと3つの関連を残した。線上の数字は左端と右端に対応し、「以上」は上限なしを示す。

多重度は線上の文字に限られる。端点記号や属性、主キーを構造として扱う場合は Mermaid の erDiagram が適する。

[Mermaid · Entity Relationship Diagrams](https://mermaid.js.org/syntax/entityRelationshipDiagram.html)　冒頭の「Order example」

### 21　工期の重なりを表すガント図　C → C

2系列の4作業を同じ日付軸に置き、開始時点と日数を棒の位置と長さで表す。

原図の開始日と期間を、1日あたり幅10に換算した。AとB、CとDを前後関係のある作業としてまとめ、工程名を記号に置き換えた。

日数を変えると棒の位置も手計算が必要。休日の除外や依存先の自動移動には Mermaid の gantt を使う。

[Mermaid · Gantt diagrams](https://mermaid.js.org/syntax/gantt.html)　冒頭の「A Gantt Diagram」の4作業

### 22　認証処理のシーケンス図　C → C

2本のライフラインを立て、2往復の要求と応答を時間順にずらして描く。

参加者を役割名に置き換えた。縦の細い長方形に時点ごとのピンを重ね、応答の矢印だけを破線にした。

時点が増えるとピンと線の再配置が必要。メッセージの順序や実行区間を保持する用途では Mermaid の sequenceDiagram が適する。

[PlantUML · Sequence Diagram syntax and features](https://plantuml.com/sequence-diagram)　Basic Examples の認証要求と応答の図

### 23　ラダー図の接点と表示灯　C → C

2本の母線、接点、表示灯を1段に配置し、配線の切れ目を識別できるようにする。

冒頭のスイッチとランプの図を抜粋。母線、接点、配線を細い矩形で描き、表示灯は丸に×を入れた。

記号には専用の接続点も論理属性もない。電気的な接続やPLCの動作検証には専用エディターを使う。

[All About Circuits · “Ladder” Diagrams](https://www.allaboutcircuits.com/textbook/digital/chpt-6/ladder-diagrams/)　冒頭の手動スイッチと表示灯の図

### 24　機械部品の分解図　D → D

後輪ハブを分解し、各部品の立体形状、軸上の位置、部品番号の対応を示す。

品番3〜6の構成関係だけを抜き出した。見えている親子図では、軸の向きや部品の形状を読み取れない。

CADで分解図を作り、書き出した画像にOrbfinで注釈を重ねる方法が適する。

[SHIMANO · Rear Wheel WH-S501-8D](https://si.shimano.com/ja/pdfs/ev/WH-S501-8D-2836/EV-WH-S501-8D-2836B.pdf#page=1)　PDF 1ページのハブ分解図と部品表、項目3〜6

## 資料・図解

### 25　補足付きの工程スライド　A → A

工程名を右向きの山形に入れ、各工程の下に説明を置き、進む順番も記録する。

SmartArt の二段構成を外観検査に応用しました。工程ごとに説明をまとめ、進行順を rel でも記録します。

列を並べ替えたら、対応する movesTo も更新します。矢印同士のかみ合わせは調整していません。

[Microsoft Support · All SmartArt graphics, described](https://support.microsoft.com/en-au/office/graphics-visuals/all-smartart-graphics-described)　Process の Basic Chevron Process

### 26　写真入りの横長カード　B → A

左の写真と右の見出し・説明・ボタンを一つの枠で囲み、内容に合わせて枠を伸縮させる。

米国政府のカード見本を、同梱のリング画像と検査案内に差し替えました。v0.6 の横並びに、v0.7 では見出し付きの外枠が加わります。

ボタンは図中の表現です。実際のページ遷移や画面幅別のレイアウト切り替えは扱いません。

[U.S. Web Design System · Card](https://designsystem.digital.gov/components/card/)　Flag layout card の Default flag

### 27　二つの目標と六つのタイル　B → A

六分野を上下三つずつに分け、各段の目標と対象範囲を見出しと囲みで示す。

ヘンケルの発表資料を要約しました。写真を文字のタイルに、中央の上下矢印を各段の見出しに置き換えました。v0.6 は色と並びで区別します。

別々の grid の列幅は連動しません。写真の上に大きな矢印を重ねる原図の演出は評価対象外です。

[Henkel / Dennis Bankmann · Accelerating a Circular Economy for Packaging and Consumer Goods](https://cdn.bdigital.org/PDF/Tech4Good19/Henkel_accelerating_a_circular_economy.pdf#page=3)　3ページの Six focal areas の写真パネル

### 28　三つの係数と計算結果　B → B

三つの割合の積が設備総合効率になることを、演算子と結果を含む一行の式で表す。

原図の式に架空の数値を添えました。項と記号を横に並べると、人には積と結果が読み取れます。

× と ＝ は文字で、数式の構造は残りません。数値を変えたときは外部で再計算します。

[Vorne / OEE.com · OEE Calculation: Definitions, Formulas, and Examples](https://www.oee.com/calculating-oee/)　Preferred OEE Calculation 節の式の図

### 29　十項目の早見ポスター　B → B

三列の紙面の左上に第1項、右上の二列分に題名を置き、下の九項目は三列ずつ揃える。

ユーザビリティの十原則を短く言い換え、独自の操作例を添えました。最上段だけ横並びにし、残りを三列の格子にします。

列をまたぐ指定がないため、最上段と下段の列境界は連動しません。項目番号と改行も手入力です。

[Nielsen Norman Group · Jakob’s Ten Usability Heuristics](https://media.nngroup.com/media/articles/attachments/Heuristic_Summary1_A4_compressed.pdf#page=1)　1ページの A4 版ポスター

### 30　取扱説明書の部品注釈　C → C

カメラのレンズ面と台座の小さなねじ二本を、周囲の部品と区別できる範囲で個別に示す。

Basler の部品指示図を参考に、別のカメラの同梱画像で二箇所を拡大しました。機種や部位は原図と異なります。

九分割だとねじ以外の部品も含むため、元画像に対する中心と範囲を手指定します。画像を替えたら再調整が必要です。

[Basler · User’s Manual for BIP2-XXXXc and BIP2-XXXXc-dn Models](https://assets-ctf.baslerweb.com/dg51pdwahxgw/78gvmoSH7TXe9i0ipSfHvm/31d7cb825c64a1e332e49fe88084f7c1/Manual_BIP2-640c.pdf#page=8)　PDF 8ページの図1、C マウントと CS マウントの接続部

### 31　二度の発散と収束　C → C

二つのひし形を一つの頂点で接し、発散・収束の四段階と三つの節目を対応させる。

Design Council のダブルダイヤモンドを、二つのひし形と三つの印に簡略化しました。工程名は各半分の下に配置しました。

頂点の共有や各工程の範囲を宣言できません。ひし形と工程名の位置を合わせ、節目の印を頂点に固定しています。

[Design Council · Innovation by design](https://www.designcouncil.org.uk/fileadmin/uploads/dc/Documents/innovation-by-design.pdf#page=15)　15ページの図2 The Design Council Double Diamond

### 32　斜辺に沿う文字の回り込み　D → D

左右の三角形の斜辺に合わせて本文の各行を折り返し、文章変更時も下ほど行幅が狭くなるようにする。

W3C の左右の手の図を三角形に置き換え、中央の本文と並べた部分例です。文字の入る領域は長方形のままです。

輪郭に合わせて行ごとの幅を計算する処理がありません。Web なら CSS の shape-outside で組版できます。

[W3C · CSS Shapes Module Level 1](https://www.w3.org/TR/css-shapes-1/)　左右の hand.svg と shape-outside を使う作例

## データ・空間

### 33　惑星を内側と外側に分類　B → A

8惑星を二つの名前付きの枠に分け、各枠で4個を整列する。

NASA の2群の写真一覧を同じ大きさの円に置き換えました。v0.6 の見出しと色分けに加え、zone で所属範囲を明示できます。

内外の分類と順序は作者が指定します。軌道や惑星の大小は示していません。

[NASA Science · About the Planets](https://science.nasa.gov/solar-system/planets/)　Inner Planets と Outer Planets の写真一覧

### 34　割合を点の数で示すワッフル図　B → B

同じ大きさの点を格子状に並べ、色の違いで比率を示す。

資料に掲載されたシリアの若者120人の調査から1項目を使用。100点中80点の表現を10点中8点に縮めました。

数値と着色は連動しません。割合を変えるときは、点の色と表示値の両方を直します。

[Koen Van den Eeckhout / Baryon · Turning research data into powerful visuals](https://baryon.be/files/workshop/dataviz-session1.pdf#page=148)　PDF 148ページのワッフル図、左端の80%

### 35　数値付きヒートマップ　B → B

野菜と農家を縦横に並べ、収穫量が多いほど色を濃くする。

原図の左上3行×3列を抜粋し、農家名を A〜C に置き換えました。値が同じマスは同じ色にしています。

数値から色を決める尺度と凡例を自動生成できません。値だけを直すと色との対応が崩れます。

[Matplotlib · Annotated heatmap](https://matplotlib.org/stable/gallery/images_contours_and_fields/image_annotated_heatmap.html)　A simple categorical heatmap 節の年間収穫量の図

### 36　取引量を面積で比べるツリーマップ　C → C

四つの数値に比例する面積で、長方形を隙間なく分割する。

Google の例の米州4か国を抽出。右列の合計51を手計算し、列幅と行高の比率で4面の面積を合わせました。色は区別用です。

数値を更新するたびに縦横の比を再計算します。自動分割や階層の掘り下げは未対応です。

[Google Charts · Treemaps](https://developers.google.com/chart/interactive/docs/gallery/treemap)　Example の America に属する4か国の取引量

### 37　7軸レーダー図の輪郭　C → C

中心からの距離が値に比例するよう7点を結び、50と100の目盛りを重ねる。

Chart.js の第1系列を使い、外枠、中間線、データの輪郭を多角形の頂点で示しました。

値を半径と頂点座標に変換する計算は Orbfin の外で行いました。軸の数や数値を変えると再計算が必要です。

[Chart.js · Radar Chart](https://www.chartjs.org/docs/latest/charts/radar.html)　冒頭のレーダー図、setup の第1系列

### 38　産業技術記念館の建物配置図　C → C

四つの建物と二つのゲートの位置関係を保ち、目的の建物を強調する。

館報の配置図にある主な建物を矩形に単純化し、トヨタグループ館を赤で示しました。縮尺や通路は省略しています。

建物の位置・幅・高さは手動です。実際の寸法や現在の見学経路はこの図から求められません。

[トヨタ産業技術記念館 · 館報 赤れんが vol.55](https://www.tcmit.org/wp-content/uploads/47c302264794b21f4d5970778c751d21.pdf#page=4)　PDF 4ページ、誌面3ページのトヨタグループ館の施設配置図

### 39　流量に比例する帯の分岐・合流　D → D

サンキー図で、各流量に応じた幅の帯を分岐・合流点で隙間なく積み上げる。

Plotly の6地点・6経路・流量を使用。太さを個別に指定した矢印で接続と大小を示せますが、分岐点で帯が連続しません。

流量に基づく帯幅・接続位置の計算と積み上げが必要です。正確な流量図には専用のチャート機能が適しています。

[Plotly · Sankey Diagram in Python](https://plotly.com/python/sankey-diagram/)　Basic Sankey Diagram の最初の6地点の例

### 40　円周上の移動を帯で結ぶ弦図　D → D

4分類の間の移動量を、始点と終点で幅の違う帯と同じ分類に戻る帯で示す。

D3 の髪色の例。4分類を円周に置き、分類をまたぐ12方向の値を rel に残しました。描画は6組の直線だけで、移動量を読み取れません。

円弧の長さと帯の両端の幅を値に対応させる機能がありません。同じ分類への自己接続も記述できません。

[D3 / Observable · d3-chord](https://d3js.org/d3-chord)　髪色の変化を示す4行4列の行列と弦図
