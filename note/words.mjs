const ja={
  'Write here, or right-click to insert a figure or a table':'ここに文章を書くか、右クリックで図や表を挿入',
  'Insert table':'表を挿入',Format:'書式',Paragraph:'段落',Bold:'太字',Italic:'斜体','Strike through':'取り消し線',Code:'コード',Link:'リンク',
  'Heading 1':'見出し1','Heading 2':'見出し2','Heading 3':'見出し3','Bullet list':'箇条書き','Numbered list':'番号付きリスト','Task list':'チェックリスト',Quote:'引用','Plain text':'本文',
  Cut:'切り取り',Copy:'コピー',Paste:'貼り付け','There is no text or picture to paste.':'貼り付けられる文字や画像がありません。','Select all':'すべて選択','Annotate this picture':'この画像に注釈を付ける','Picture not found: ':'画像が見つかりません: ',
  'Add row above':'上に行を追加','Add row below':'下に行を追加','Add column before':'左に列を追加','Add column after':'右に列を追加','Delete row':'行を削除','Delete column':'列を削除','Delete table':'表を削除',
  'Align column':'列の揃え',Left:'左',Center:'中央',Right:'右','Add row':'行を追加','Add column':'列を追加',Column:'列','No heading for this link.':'このリンクの先の見出しが見つかりません。','This picture could not be read.':'この画像は読めませんでした。',
  'Look of the video':'動画の表示','Pull to change the size':'引いて大きさを変える','Change look':'表示を変える','Link and thumbnail':'リンクとサムネイル','Thumbnail only':'サムネイルだけ','Link only':'リンクだけ',
  'Copy code':'コードをコピー',Copied:'コピーしました',Done:'済み',Table:'表',Text:'文章'
};
let japanese=false;
export const setWords=locale=>{japanese=locale==='ja'};
export const w=key=>japanese?ja[key]??key:key;
// The search panel and other parts of CodeMirror.
export const phrases=()=>japanese?{Find:'検索',Replace:'置換',next:'次へ',previous:'前へ',all:'すべて','match case':'大文字と小文字を区別',regexp:'正規表現','by word':'単語単位',replace:'置換','replace all':'すべて置換',close:'閉じる','current match':'現在の一致','on line':'行','replaced $ matches':'$件を置換しました','replaced match on line $':'$行目を置換しました',Completions:'候補','Control character':'制御文字','Selection deleted':'選択した部分を削除しました'}:{};
