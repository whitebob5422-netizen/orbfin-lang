// The words of the add-in. English is the key.
const ja={
  'Start a figure':'図を作る','Choose a figure…':'図の種類を選ぶ…','Annotate a picture…':'写真に注釈を付ける…','Annotate the selected shape or picture':'スライドで選んだ図や写真に注釈を付ける',
  'You can also paste Mermaid text or a picture here. To edit a figure on a slide, select it.':'Mermaid の記法や画像をここに貼り付けても始められます。スライドに入れた図は、選ぶとここで編集できます。',
  'New figure':'新しい図','Large window':'大きく編集',Close:'閉じる',Done:'完了',Cancel:'やめる',
  'Insert as shapes':'図形として入れる','Insert as a picture':'画像として入れる',Update:'スライドの図を更新','Update as a picture':'画像にして更新','Update as shapes':'図形にして更新','Save as a PowerPoint file':'PowerPoint ファイルに保存',
  'Put it on a new slide':'新しいスライドに入れる','Use the colors of the slide':'スライドの配色に合わせる',
  'Inserted. Select the figure to edit it again.':'スライドに入れました。図を選ぶと、また編集できます。','Updated the figure on the slide.':'スライドの図を更新しました。',
  'You edited this figure in PowerPoint. An update replaces those edits.':'この図は PowerPoint でも手直しされています。更新すると、その手直しは消えます。','Replace them':'更新する','Keep them':'やめる',
  'Another figure is selected. This one has changes that are not on the slide yet.':'別の図が選ばれました。いまの図には、スライドに入れていない変更があります。','Open the selected one':'選んだ図を開く',
  'This figure has changes that are not on the slide yet.':'いまの図には、スライドに入れていない変更があります。','Discard them':'変更を捨てる',
  'Select one shape or picture on the slide first.':'先に、スライドの図や写真を1つ選んでください。','This text is not a figure that Mermaid or orbfin can draw.':'貼り付けた文字は、Mermaid や orbfin の図として読めませんでした。',
  'Fix the figure first. It cannot be drawn now.':'いまの記法では図を描けません。先に直してください。','Working…':'処理しています…','That did not work: ':'うまくいきませんでした: ',
  'Choose a slide first.':'先にスライドを選んでください。','This PowerPoint cannot take shapes. Insert the figure as a picture.':'この PowerPoint では図形として入れられません。画像として入れてください。',
  'The figure is no longer on this slide.':'元の図がこのスライドに見つかりません。「新しい図」にせず続けるには、図を選び直してください。','PowerPoint did not take the figure.':'PowerPoint が図を受け取りませんでした。',
  'PowerPoint could not redraw this slide, so it was left as it is.':'このスライドは描き直せなかったため、元のままにしました。','This slide could not be read.':'このスライドを読めませんでした。',
  'This PowerPoint is too old for this add-in. Update it, or use PowerPoint on the web.':'この PowerPoint は古く、アドインが動きません。更新するか、Web 版の PowerPoint をお使いください。',Picture:'画像'
};
let language='en';
export const setWords=tag=>{language=/^ja/i.test(tag??'')?'ja':'en';document.documentElement.lang=language;return language};
export const W=key=>language==='ja'?ja[key]??key:key;
