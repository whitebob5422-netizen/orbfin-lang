// The words of the interface. English is the key, so another language only
// needs one more table.
const words={ja:{
  blue:'青',navy:'紺',mint:'緑',amber:'橙',red:'赤',purple:'紫',pink:'ピンク',gray:'灰',
  'A group cannot connect to a part inside it.':'囲みと、その中の部品はつなげません。','A picture is missing.':'画像が見つかりません。','A word':'ひとこと',
  Align:'揃え','Align left':'左揃え','Align center':'中央揃え','Align right':'右揃え','Add below':'下に追加','Add beside':'隣に追加','Add inside':'中に追加','Add next':'つなげて追加','Added a participant first.':'先に参加者を足しました。',
  'Also removed {n} attached annotations.':'付いていた注釈{n}件も消しました。','Also removed {n} connectors.':'つながる線{n}本も消しました。','Also removed {n} messages and notes.':'やり取りとメモ{n}件も消しました。','Also removed {n} relations.':'関係{n}本も消しました。',
  'An annotation cannot point at itself.':'注釈の相手を、その注釈自身にはできません。','Annotate here':'ここに注釈',Annotate:'注釈','Annotated picture…':'自分の画像に注釈を付ける…','Annotated picture':'画像の注釈',Annotation:'注釈','Automatic layout':'自動配置に戻す',
  Back:'戻る',Box:'箱','Change target':'相手を変える','Changed the target.':'注釈の相手を変えました。',Class:'クラス',Cloud:'雲',Color:'色',Column:'列を追加','Connected.':'つなぎました。','Choose a kind of figure':'図の種類を選んでください','Copied.':'コピーしました。','Copy source':'記法をコピー','Could not copy.':'コピーできませんでした。',
  'Save as a picture':'画像として保存','SVG (stays sharp)':'SVG(拡大しても鮮明)','PNG (opens anywhere)':'PNG(どこでも開ける)','The picture file could not be made.':'画像のファイルを作れませんでした。',
  Dashed:'点線','Delete figure':'図を削除',Delete:'削除',Detail:'拡大する所',Down:'下へ',Duplicate:'複製',Extend:'枝を伸ばす',Figure:'図形','Fit to content':'中身に合わせる',Group:'囲み',Icon:'アイコン','Insert between':'間に追加','Insert figure':'図を挿入','Insert another figure below':'下に別の図を挿入','It goes into this block, ready to edit with the mouse. You can also right-click here.':'選んだ図がここに入り、そのままマウスで編集できます。右クリックでも選べます。',Item:'項目',
  'Kind of shape':'形',Kind:'種別',Left:'左へ','Line {n}: ':'{n}行目: ',Line:'線',Look:'姿',Margin:'余白',Memo:'メモ','Mermaid diagram':'Mermaid の図',
  'Mermaid may not allow this name in this kind of diagram. Try letters and digits.':'この種類の図では、Mermaid の決まりで日本語の名前を使えないことがあります。英数字でお試しください。','Mermaid or Orbfin could not draw that, so nothing was changed.':'図として描けなくなるので、変えませんでした。',
  Message:'やり取り','New branch':'新しい枝','New card':'新しいカード','New cause':'新しい要因','New class':'新しいクラス','New commit':'新しい記録','New event':'新しい出来事','New figure':'新しい図','New field':'新しい欄','New file':'新しいファイル','New group':'新しい囲み','New item':'新しい項目','New message':'新しいやり取り','New month':'新しい月','New part':'新しい部品','New participant':'新しい参加者','New series':'新しい案','New set':'新しい集まり','New state':'新しい状態','New step':'新しい手順','New system':'新しいシステム','New table':'新しい表','New task':'新しい作業','New use case':'新しい用途',
  'No part {n} in this figure.':'相手「{n}」が、この図の中に見つかりません。',None:'なし',Order:'重なり',Ordinary:'ふつう','Original color':'元の色',Outline:'枠の形',Part:'部品',Participant:'参加者',Period:'時期',Person:'人',Picture:'画像','Picture…':'画像…',
  'Positions carry meaning in this kind of diagram, so parts stay in place. Annotations and pictures can move.':'この種類の図は、位置が順番や値を表すため動かせません。注釈と画像は動かせます。','Press a part. Esc cancels.':'部品の上を押してください。Esc でやめます。','Press the part or line to annotate. Esc cancels.':'注釈を付けたい部品か線を押してください。Esc でやめます。',
  'Press to add. Pull to a part to connect.':'押すと追加、別の部品まで引くと接続','Press what this annotation is about. Esc cancels.':'注釈を付ける相手を押してください。Esc でやめます。','Pull this end to another part.':'引くと、つなぐ相手を変えられます','Pull to a part to connect.':'別の部品まで引くとつながります。','Pull to a participant to add a message.':'相手まで引くと、やり取りを追加','Pull to move this end. Shift turns in steps of 15°.':'引いて端を動かす。Shift で15度ずつ','Pull to change the size.':'引いて大きさを変える','Pull to rotate. Shift turns in steps of 15°.':'引いて回す。Shift で15度ずつ。押すと角度を選べます',
  'Put a picture beside it…':'画像を添える…',Relation:'関係','Release over the part to connect.':'つなぐ相手の上で離してください。','Remove frame':'囲みを外す','Remove the small picture':'角の画像を外す','Removed, and joined the parts on both sides.':'削除して、前後をつなぎ直しました。','Replace picture…':'画像を替える…','Replaced the picture. Check where the annotations point.':'画像を替えました。注釈の位置を確かめてください。','Reset position':'位置を戻す','Returned to the automatic layout.':'自動配置に戻しました。',
  Reverse:'逆向き',Right:'右へ','Right-click the picture to annotate a point in it.':'画像の上で右クリックすると、画像の中にも注釈を付けられます。',Rotate:'回す',Selected:'選択中',Shape:'図形','Small picture on the corner…':'角に小さく載せる…',Source:'記法',Storage:'保存',Taller:'下を広げる','Taller at the top':'上を広げる',Text:'文字','That cannot be done here.':'この場所では、その操作はできません。','The figure is selected. Press again to delete it.':'図を選びました。もう一度押すと削除します。',
  'The source cannot be read. Showing the figure before the change.':'記法を読めないので、前の図を表示しています。','The source cannot be read.':'記法を読めません。','This figure is empty.':'この図はまだ空です。','The picture cannot go into this figure now.':'今はこの図に画像を入れられません。','Select a part of the diagram first, then paste the picture.':'先に図の部品を選んでから、画像を貼り付けてください。','This picture could not be read. Use PNG, JPEG or WebP.':'この画像は読めませんでした。PNG、JPEG、WebP を選んでください。',Up:'上へ',Wider:'右を広げる','Wider on the left':'左を広げる',Words:'文字','Write a note':'説明を書く',has:'持つ',newField:'新しい属性',newMethod:'新しい操作',uses:'使う',
  Attribute:'属性',Method:'操作',Association:'関連',Inheritance:'継承',Realization:'実現',Composition:'持つ(強い)',Aggregation:'持つ(弱い)',Dependency:'依存','Line only':'線だけ','Count at start':'元の数','Count at end':'先の数',
  Rectangle:'四角',Circle:'丸',Ellipse:'楕円',Diamond:'ひし形',Triangle:'三角','Straight line':'直線',Polygon:'多角形',Corners:'角の数',Cylinder:'円柱','Speech bubble':'吹き出し','Block arrow':'太い矢印',Star:'星',Rounded:'角丸',Database:'データベース',Hexagon:'六角形','Input and output':'入出力',Decision:'ひし形',
  Arrow:'矢印','Arrows at both ends':'両矢印','Dashed arrow':'点線の矢印','Thick arrow':'太い矢印','No arrowhead':'矢印なし',Solid:'実線','Dashed (reply)':'点線(返事)','Does not wait':'待たない',Lost:'届かない',Fill:'塗る','Bring forward':'前へ','Send backward':'後ろへ',
  'Note with a leader':'引き出し線と説明',Number:'番号',Frame:'囲み枠','Magnified detail':'拡大図',Connections:'つながり',Design:'設計',Planning:'計画',Thinking:'考える',Numbers:'数字','Shapes and sketches':'図形とポンチ絵'
}};
let currentLanguage='en';
function setLanguage(tag) {
  tag??=globalThis.document?.documentElement.lang||globalThis.navigator?.language||'en';
  currentLanguage=has(words,tag.split('-')[0].toLowerCase())?tag.split('-')[0].toLowerCase():'en';
}
const T=(key,n)=>(words[currentLanguage]?.[key]??key).replace('{n}',()=>n);
// Labels that a new part may carry, to find it in the redrawn diagram.
const newTexts=()=>Object.keys(words.ja).filter(k=>/^(New |Period$)/.test(k)).map(k=>T(k)).concat('New item','NewEvent');
