// Three beats per lesson. Each pair is a short heading and one precise visual instruction.
const chapters={};
function app(id,palette,translations) {
 let rows={};for(let [locale,line] of Object.entries(translations)){
  const parts=line.split('|'); if(parts.length!==6)throw Error(id+' '+locale);
  rows[locale]=[0,2,4].map(i=>({head:parts[i],line:parts[i+1]}));
 }
 chapters[id]={palette:palette.split(' '),rows};
}
app('junqi','194436 367256 ffce76 e5efe4',{
 en:'Find the engineer|Select the engineer. Check the empty camp on the next diagonal.|Enter the camp|Move in. An opposing piece cannot capture you inside an occupied camp.|Plan the exit|Trace the exit toward the railway. Is it still clear on your next turn?',
 'zh-Hans':'找到工兵|选中工兵，看看斜前方的行营里有没有棋子。|先进行营|移进空行营。只要工兵留在里面，对方就不能吃掉它。|找准出口|沿着连线找出通往铁路的出口。下一回合再看出口是否畅通。',
 'zh-Hant':'找到工兵|選取工兵，看看斜前方的行營裡有沒有棋子。|先進行營|移進空行營。只要工兵留在裡面，對方就不能吃掉它。|找準出口|沿著連線找出通往鐵路的出口。下一回合再看出口是否暢通。'});
app('jungletable','113d38 146458 fbd276 e6f3e8',{
 en:'Trace the jump|The tiger at A4 wants to reach D4. Check the two water squares in between.|A rat blocks the way|A rat on B4 stops the jump, even if the rat belongs to your side.|Try the next row|Move to A5. On your next turn, check the water and D5 before jumping.',
 'zh-Hans':'先看落脚点|虎想从 A4 跳到 D4。先看看中间两格水域。|一只鼠就能挡路|B4 的鼠挡住了路线。即使是自己一方的鼠，虎也跳不过去。|沿河走一格|先走到 A5。下回合检查两格水域和对岸的 D5，再决定要不要跳。',
 'zh-Hant':'先看落腳點|虎想從 A4 跳到 D4。先看看中間兩格水域。|一隻鼠就能擋路|B4 的鼠擋住了路線。即使是自己這邊的鼠，虎也跳不過去。|沿河走一格|先走到 A5。下一回合檢查兩格水域和對岸的 D5，再決定要不要跳。'});
app('tea-banqi','572b21 994b35 f4c583 f9efdc',{
 en:'Find a target|Look along a straight line from the cannon to a face-up enemy piece.|Count one screen|Ignore the empty square. The face-down piece is the only screen.|Make the capture|Jump over that one piece. A second screen would block the capture.',
 'zh-Hans':'先看目标|从炮沿直线看过去，最右边是一枚已经翻开的对方棋子。|数一数炮架|中间的空格不计。盖着的那枚暗子正好可以做炮架。|隔一子吃棋|跳过这枚暗子吃掉目标。假如中间再多一枚棋子，这步就不成立。',
 'zh-Hant':'先看目標|從炮沿直線看過去，最右邊是一枚已經翻開的對方棋子。|數一數炮架|中間的空格不計。蓋著的那枚暗子正好可以當炮架。|隔一子吃棋|跳過這枚暗子吃掉目標。假如中間再多一枚棋子，這步就不成立。'});
app('paperplanes','142f55 23599b fbbc54 eaf1fa',{
 en:'Start with a hit|The cross marks a body hit. Trace two possible wing directions through it.|Choose a test square|Check the square above the cross. Only one of these wing lines passes through it.|Use the miss|A dot means empty space. Drop the vertical wing line and check the other one.',
 'zh-Hans':'从一个叉开始|叉代表猜中了机身。把它当作机翼的一格，试着画出两种方向。|找能区分的格子|看看叉正上方的格子。两种假设里，只有竖着的机翼经过这里。|用空格排除|圆点表示猜空。划掉竖向的假设，再沿横向寻找机头的可能位置。',
 'zh-Hant':'從一個叉開始|叉代表猜中了機身。把它當作機翼的一格，試著畫出兩種方向。|找能區分的格子|看看叉正上方的格子。兩種假設裡，只有直向的機翼經過這裡。|用空格排除|圓點表示猜空。排除直向的假設，再沿橫向尋找機頭的可能位置。'});
app('picpuzzle','302b60 5651ac ffd577 f0effc',{
 en:'Find the gap|The center is empty. Tile 8 sits on a diagonal, so it cannot slide in yet.|Slide 5 up|Move the tile below the gap into the center. The empty space moves down.|Slide 8 left|The gap is now beside 8. Slide it left to finish with the gap at bottom right.',
 'zh-Hans':'找到空格|空格在中心，8 和它斜着相邻，还不能直接滑过去。|把 5 向上移|将空格下方的 5 移到中间。空格就到了最下面一行。|把 8 向左移|现在空格和 8 紧挨着。将 8 左移一格，右下角留空，拼图完成。',
 'zh-Hant':'找到空格|空格在中央，8 和它斜著相鄰，還不能直接滑過去。|把 5 往上移|將空格下方的 5 移到中央。空格就到了最下面一排。|把 8 往左移|現在空格和 8 緊挨著。將 8 左移一格，右下角留空，拼圖完成。'});
app('returnpocket','443529 875238 f7c069 faf2e0',{
 en:'Keep the receipt|A jacket cost €89.90 on October 6. Add the date, price and receipt together.|Mark the deadline|The seller gives October 25 as the last day. Check if the parcel must arrive by then.|Match the refund|Keep proof of return. Compare the amount credited with the receipt and any agreed deductions.',
 'zh-Hans':'把收据放在一起|10 月 6 日买了一件 89.90 欧元的外套。把日期、金额和小票存入同一条记录。|记下退货期限|商家给出的截止日是 10 月 25 日。先确认以寄出日还是签收日为准。|核对退款|退回后留好凭证。到账时，将实际收到的金额与小票及约定的扣款逐项核对。',
 'zh-Hant':'把收據放在一起|10 月 6 日買了一件 89.90 歐元的外套。把日期、金額和收據存入同一筆紀錄。|記下退貨期限|商家給的截止日是 10 月 25 日。先確認以寄出日還是簽收日為準。|核對退款|退回後保留憑證。收到退款時，將實收金額與收據及約定的扣款逐項核對。'});
app('amaodash','142c44 0a5d74 85e5c8 e6f3f6',{
 en:'Compare two days|Use demo data. Compare estimated earnings across two complete days.|Look at each app|App A grew from $8 to $12. App B fell from $10 to $6.|Why is it still $18?|The $4 rise cancels out the $4 fall. Check the largest changes first.',
 'zh-Hans':'比较两个完整日|在演示模式下，用同一时间范围查看两款应用的预估收入。|逐款对照|应用 A 从 8 美元升到 12 美元，应用 B 从 10 美元降到 6 美元。|为何仍是 18 美元？|一涨一跌各 4 美元，正好抵消。排查时先看各款应用的差额。',
 'zh-Hant':'比較兩個完整日|在示範模式下，用相同的日期範圍查看兩款應用程式的預估收益。|逐一對照|應用程式 A 從 8 美元升到 12 美元，應用程式 B 從 10 美元降到 6 美元。|為何仍是 18 美元？|一升一降各 4 美元，正好抵銷。檢查時先看各款應用程式的差額。'});
app('apkmanager','242c50 3b5096 f7c882 e9edf9',{
 en:'Back up one app|Select an installed app and export a backup. Keep any split APKs together.|Compare the files|Check the package name and version on both phones. A familiar icon alone is not enough.|Check the certificate|Compare the signing certificates. Use the original app to transfer messages or progress.',
 'zh-Hans':'备份一个应用|从已安装列表选中应用，导出备份。若有多个拆分包，要一起保存。|核对包名和版本|在新旧手机上对照包名和版本。只凭相同的应用图标，容易选错安装包。|再看签名证书|比较两边的签名证书。聊天记录和游戏进度还要通过原应用迁移。',
 'zh-Hant':'備份一個應用程式|從已安裝清單選取應用程式，匯出備份。若有多個拆分檔案，請一併保存。|核對套件名稱和版本|在新舊手機上對照套件名稱和版本。只看相同的圖示，容易選錯安裝檔。|再看簽章憑證|比較兩邊的簽章憑證。聊天記錄和遊戲進度還要透過原本的應用程式移轉。'});
app('rideledger','173854 236986 fdc56b e6f2f6',{
 en:'Read the 0/1 count|In this indoor workout, equipment data is required. Heart rate alone leaves the count at zero.|Connect the trainer|Open the device list and connect a compatible FTMS trainer. Return to setup and look for 1/1.|Check the readings|Pedal briefly. Confirm the live readings respond before starting the recording.',
 'zh-Hans':'看懂器械栏的 0/1|这次室内训练需要器械数据。只连上心率带，器械仍然显示 0/1。|连接骑行台|在设备列表连接兼容的 FTMS 骑行台，回到训练页，确认器械显示 1/1。|检查实时读数|轻踩踏板，看到实时读数随动作变化后，再开始记录本次训练。',
 'zh-Hant':'看懂器材欄的 0/1|這次室內訓練需要器材資料。只連上心率帶，器材仍然顯示 0/1。|連接訓練台|在裝置清單連接相容的 FTMS 訓練台，回到訓練頁面，確認器材顯示 1/1。|檢查即時讀數|輕踩踏板，看到即時讀數隨動作變化後，再開始記錄這次訓練。'});
module.exports=chapters;
app('gomoku','473022 91512e f6ca7c fbf0d8',{
 'zh-Hans':'白棋已经连四|左端被黑棋挡住。沿着这排白子，看向右边的空位。|沿斜线检查|从空位往左上角数，四颗黑子已经连在一起。|落一子做两件事|在两条线的交点落黑子。白棋两头都被封住，黑棋斜着连成五子。',
 'zh-Hant':'白棋已經連四|左端被黑棋擋住。沿著這排白子，看向右邊的空位。|沿斜線檢查|從空位往左上角數，四顆黑子已經連在一起。|一手棋做兩件事|在兩條線的交點下黑子。白棋兩端都被封住，黑棋斜著連成五子。',
 vi:'Trắng đã có bốn quân|Đầu bên trái đã bị chặn. Hãy tìm ô trống ở đầu bên phải.|Nhìn theo đường chéo|Từ ô trống, đếm ngược lên phía trái. Có bốn quân đen liền nhau.|Một nước, hai mục tiêu|Đặt quân đen ở giao điểm để chặn Trắng và tạo thành hàng chéo năm quân.'});
app('gopad','183d3c 476653 e6bd79 edeeda',{
 'zh-Hans':'只数相邻的空点|看 D4 的白子。它的左、右、下方都有黑子，斜角不算气。|找到最后一口气|只剩上方的 D5。暂停一下，猜猜黑棋下在哪里能提子。|退一步再验证|黑棋落在 D5，白子被提走。在复盘里回退一手，重新数一遍。',
 'zh-Hant':'只數相鄰的空點|看 D4 的白子。它的左、右、下方都有黑子，斜角不算氣。|找到最後一口氣|只剩上方的 D5。先暫停，猜猜黑棋下在哪裡能提子。|退一手再驗證|黑棋下在 D5，白子被提走。在覆盤中退回一手，重新數一遍。',
 ja:'上下左右を確認|D4の白石に注目。左と右と下には黒石があります。斜めの空点は数えません。|残る空点は一つ|白石の真上にあるD5だけが空いています。黒はどこに打てば白石を取れるでしょうか。|一手戻って確かめる|黒がD5に打つと白石が取れます。棋譜を一手戻し、空点をもう一度数えましょう。'});
app('paperfold-studio','423747 885366 f0bd76 f9eee3',{
 'zh-Hant':'辨認口袋開口|跟著書角課程摺到右側紙尖要塞入的步驟。先找出兩層紙之間的縫隙。|把紙尖送進夾層|從側面看，讓右側紙尖穿進開口。先不要把口袋壓扁。|壓平後試套書頁|紙尖藏好再壓平摺痕。把書籤套上書角，確認紙尖沒有勾住書頁。'});
