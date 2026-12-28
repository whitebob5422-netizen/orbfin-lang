# 公開図から構成した作例

初期表示は出典をもとにした再構成です。実験には独自の変更も含みます。

## 01　RabbitMQ でログを振り分ける

[RabbitMQ · RabbitMQ tutorial – Routing](https://www.rabbitmq.com/tutorials/tutorial-four-python#putting-it-all-together)

「Putting it all together」直下の接続図

原図の自動生成キュー名を Q1・Q2 に短縮し、7本の接続を保ちました。警告キーは原図で warn、本文の実行例で warning です。変更例では本文に合わせます。

実験「Q1 にも警告を送る」

同じ2点を結ぶ3本の線に、それぞれの配送条件を書きます。Q2 を選ぶと関連する線が残ります。

## 02　工場の設備とアプリからクラウドへ

[AWS · Guidance for Manufacturing on AWS](https://docs.aws.amazon.com/solutions/manufacturing-on-aws/downloads/smart-manufacturing-on-aws.pdf#page=1)

PDF 1ページ目、手順 1・4・6

設備の例と本文の送信先から構成した一例です。PLC とカメラを Siemens に割り当て、送信可能な3経路を個別に描きました。クラウド内の分析系は省略しました。

実験「生産機械を追加」

PLC とカメラをエッジ端末にまとめ、そこから3方向へ分岐します。S3 には工場アプリからもファイルが届きます。

## 03　2つのゾーンをまたぐ負荷分散

[AWS · How Elastic Load Balancing works](https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html#cross-zone-load-balancing)

Cross-zone load balancing 節の有効時と無効時の2図

2台と8台のターゲットをゾーン単位でまとめ、DNS 参照を省略しました。比率は原図のラウンドロビンの例に限った値で、コード中の数値は固定です。

実験「ゾーン間転送をオフ」

実線は同じゾーン、破線は別ゾーンへの転送です。交差部は接続点ではありません。

## 04　Azure のワーカーと共有キャッシュ

[Microsoft Learn · Web-Queue-Worker architecture style](https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/web-queue-worker#web-queue-worker-on-app-service)

「Web-Queue-Worker on App Service」の構成図

Web アプリ以降に絞り、静的コンテンツの配信系を省略しました。DB から Redis を経る読み出しを論理経路で示します。変更例は比較用の仮定です。

実験「キャッシュを外す」

2つのデータベースから Redis に集約し、破線でワーカーへの戻りを示しました。変更例ではキャッシュを外して往復を1本で表します。

## 05　ネット銀行の接続をたどる

[Simon Brown · C4 model · Container diagram](https://c4model.com/diagrams/container#example)

Example の Internet Banking System 図（CC BY 4.0）

8要素と9本の接続を保ち、枠や技術説明を省いて日本語で再構成。外部システムは橙で表しました。変更例は独自の仮定です。出典の利用条件は https://creativecommons.org/licenses/by/4.0/ を参照してください。

実験「メール系統を外す」

バックエンドを選ぶと、画面からの入力と4つの接続先を確認できます。メール通知は破線で利用者に戻ります。

## 06　URL ごとに接続先を変える

[Kubernetes · Ingress](https://kubernetes.io/docs/concepts/services-networking/ingress/#simple-fanout)

Simple fanout 節の Ingress Fan Out 図と直下の設定例

Ingress とロードバランサーの働きを1箱で表し、パスとポートは掲載例の値を使用。/news は実験用に追加した架空の経路です。

実験「/news を追加」

ラベル付きの矢印3本が振り分け規則です。サービスを追加すると、転送先が一列に並び直します。

## 07　複数の DB がひとつのストレージを共有

[AWS · Amazon Aurora DB clusters](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/Aurora.Overview.html)

冒頭の Aurora DB クラスター構成図

Writer と Reader がボリュームを共有する関係だけを抽出。DB の台数は説明用で、クライアント、ゾーン、内部の複製を省略しています。

実験「Reader を追加」

矢印はアクセス要求の向きです。Reader を増やしても、接続先は共通のままです。

## 08　同じ注文通知を2系統に配信

[AWS · What is Amazon SNS?](https://docs.aws.amazon.com/sns/latest/dg/welcome.html#SNSFanoutScenario)

「Application integration」にある Fanout の図

送信元を注文アプリとし、キューと EC2 に用途を記載しました。矢印は通知の流れです。変更例では本文にあるテスト環境の案を追加しました。

実験「テスト系を追加」

SNS が同じ注文通知をそれぞれのキューに配ります。テスト用のキューと受け手を追加すると、配信先が3つに増えます。

## 09　ブローカー経由で3者に配信する

[Microsoft · Publisher-Subscriber pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/publisher-subscriber#solution)

Solution 節の論理構成図

出力チャネル群を原図のように1箱で表し、各購読者を A〜C としました。実装上の購読フィルターは省略しています。

実験「縦に配置」

direction を1か所変えると、同じ6本の接続を保ったまま図の向きが変わります。

## 10　コンテナと仮想マシンの違い

[Docker · What is a Container?](https://www.docker.com/resources/what-container/)

「Comparing Containers and Virtual Machines」の2図

共有する層は横長の枠で、各アプリ専用の層は独立した枠で示しました。比較しやすいようアプリを双方3個にそろえています。

実験「アプリ D を追加」

compare で左右を比較します。アプリ D を追加すると、仮想マシン側ではゲスト OS の枠も一つ増えます。

## 11　二本脚で空を飛べる生き物

[Wikipedia · Venn diagram](https://en.wikipedia.org/wiki/Venn_diagram#Example)

「Example」の二本脚の動物と飛行できる動物の図

重なりに入るオウムを代表例として表示しました。どちらの条件にも当てはまらない生き物は省いています。

実験「ペンギンと蚊を追加」

venn の二つの集合が重なる場所に intersection を置きます。片方の条件だけを満たす例も加えられます。

## 12　市場成長率とシェアによる事業分類

[Boston Consulting Group · What Is the Growth Share Matrix?](https://www.bcg.com/about/overview/our-history/growth-share-matrix)

「What Is the Growth Share Matrix?」のスライド1枚目

二つの軸と四つの分類を残し、原図のシンボルを日本語の名称に置き換えました。

実験「横軸を逆にする」

matrix の4枠は左上、右上、左下、右下の順です。横軸の向きを変えるときは左右の分類も入れ替えます。

## 13　自動テストのピラミッド

[Ham Vocke / martinfowler.com · The Practical Test Pyramid](https://martinfowler.com/articles/practical-test-pyramid.html#TheTestPyramid)

Figure 2「The Test Pyramid」と直後の3層の説明

Mike Cohn の3層を日本語で整理しました。段の幅はテストの実数を表しません。検査アプリの例は独自に加えたものです。

実験「検査アプリの例を追加」

pyramid は上から順に tier を並べます。各段に検査アプリでのテスト例を加えて、図の幅の変化を確認できます。

## 14　クリーンアーキテクチャの4層

[Robert C. Martin · The Clean Architecture](https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html)

冒頭の同心円図と「The Dependency Rule」

内側のエンティティを「業務ルール」、最外層を「外部基盤」と略記。右下の制御フロー図は省き、依存方向を rel で記録しました。

実験「各層に具体例を追加」

rings に外側から順に4層を書きます。内側への依存は rel で別に記録し、「構造」で確認できます。

## 15　商談が進む五つの段階

[Microsoft Learn · Create and use funnel charts in Power BI](https://learn.microsoft.com/en-us/power-bi/visuals/power-bi-visualization-funnel-charts#create-a-basic-funnel-chart)

「Create a basic funnel chart」手順4の商談件数のグラフ

元の商談件数と転換率を省き、段階の順序を示す概念図にしました。幅は件数に比例しません。

実験「提案を2段階に分ける」

funnel は上から順に stage を並べます。提案段階を二つに分けた場合の配置を試せます。

## 16　統治を中心に置いた6つの機能

[NIST · サイバーセキュリティフレームワーク 2.0](https://tsapps.nist.gov/publication/get_pdf.cfm?pub_id=959118#page=10)

PDF 10ページ・図2「CSF の機能」

内周の統治を中心に移し、外周の5機能を線で結びました。線は機能間の関わりを表し、実行順は示しません。

実験「英語も表示」

radial の先頭が中心です。英語を併記すると、周りの箱と線もラベルに合わせて広がります。

## 17　新月から始まる月の満ち欠け

[NASA Science / JPL-Caltech · Moon Phases](https://science.nasa.gov/moon/moon-phases/)

冒頭・太陽と月の位置と地球からの見え方を示す図

地球や太陽の位置を省き、8つの月相を時間順に再配置しました。明暗の変化を色の濃さで示しています。

実験「主な4つに絞る」

orbit は先頭を上に置き、時計回りに並べます。主要な4つに絞ると隣り合う月の間隔が変わります。

## 18　3種類の炭素の原子核

[College of Charleston / George Chartas · Light and Matter](https://chartasg.people.charleston.edu/chartas/Teaching_files/ch5_spring2025_v1.pdf#page=53)

PDF 53ページ・「Atomic Terminology」の炭素同位体の図

3種の原子核を平面の粒子群にしました。陽子と中性子の個数を保ち、粒子の位置と大きさは模式的に示します。

実験「炭素12と14を比較」

cluster で粒子をまとめ、row で原子核を並べます。各グループに赤い陽子が6個ずつあります。

## 19　電磁波を波長の長い順に並べる

[NASA Glenn Research Center · Powered and Pumped Up](https://www.nasa.gov/wp-content/uploads/2024/01/edc-03-powered-and-pumped-up-facilitators-presentation-glenn-edc-508.pdf#page=32)

PDF 32ページ・「Electromagnetic Radiation and Waves」

7区分の順を保ち、周波数の目盛りと用途のイラストを省略しました。各箱の幅は波長帯の広さを表しません。

実験「可視光の周辺に絞る」

row は左から右へ記述順に配置します。可視光とその両隣だけを抜き出してみましょう。

## 20　OSI参照モデルの7階層

[Cloudflare · OSI参照モデルとは？](https://www.cloudflare.com/ja-jp/learning/ddos/glossary/open-systems-interconnection-model-osi/)

「OSI参照モデルとは？」の直下にある階層図

第7層から第1層までを帯で表しました。配色と役割の短い説明は作例用に付けています。

実験「各層の役割を追加」

stack で各層を縦に積み、役割を示す別の stack を横に並べます。構造では各層と説明の対応を確認できます。

## 21　SDGsの17テーマを一覧にする

[VITO / 国連地域開発センター掲載 · Clean Technology as Enabler for Circular Economy in Europe](https://uncrd.un.org/sites/default/files/8th-3r_ms-5-p3.pdf#page=2)

PDF 2ページ・17目標を6列に配置した図

番号と並びは原図通りです。公式のアイコンとロゴは使わず、各目標を独自の短い見出しと配色で示しました。

実験「3列で表示」

grid の cols を6から3に変えるだけで、同じ順番のまま縦長の図に組み替えられます。

## 22　製造と管理の現場にある7つのムダ

[厚生労働省委託事業 / 西岡靖之 · IoTによるシステム開発入門](https://www.mhlw.go.jp/content/11800000/000701096.pdf#page=9)

PDF 9ページ・「現場がかかえる7つのムダ（モノと情報）」

左右のリストを上下2組に再配置し、人物の絵と矢印を省きました。切り替え後の製造現場の具体例は独自の例です。

実験「製造側を具体例に」

wrap は各項目の幅から改行場所を決めます。製造側だけを具体例に変えると、管理側も下へ移動します。

## 23　空撮写真から走行跡を拡大する

[NASA/JPL-Caltech · First Aerial Color Image of Mars](https://science.nasa.gov/resource/first-aerial-color-image-of-mars/)

原写真と走行跡の拡大を含む Figure A（PIA24593）

NASA/JPL-Caltech の原写真を縮小・JPEG化して使用。拡大対象を右上の区画に広げ、接続線と日本語の説明を追加しました。撮影日は2021年4月22日です。

実験「影も拡大」

region=ne は写真の右上、s は下中央です。写真の枠と拡大図、引き出し線がまとめて配置されます。

## 24　岩場の小さな機体を丸で囲む

[NASA/JPL-Caltech/ASU/MSSS · Ingenuity at ‘Airfield J’](https://science.nasa.gov/resource/ingenuity-at-airfield-j/)

1枚目の写真と位置を示す Figure 2（PIA25021）

撮影画像の中央に機体があるという解説に合わせ、Orbfin で円とラベルを重ねました。機体を自動検出したものではありません。画像提供 NASA/JPL-Caltech/ASU/MSSS。

実験「中央を拡大」

同じ写真を使って overlay の丸印から annotate の拡大図へ切り替えられます。
