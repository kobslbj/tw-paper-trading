# 儀表板（web/）

這個資料夾是一個網站，站名是「台股策略驗證」。它讀 repo 根目錄的 `data/`，列出每個策略走到哪一步，並把回測結果和模擬交易的紀錄畫出來。

- **總覽**（`/`）：一個策略一張卡片。每張只有階段、名稱、一句話的規則，和兩個數字：回測的年化報酬比「同一批股票一直持有」多或少多少、模擬交易到現在的報酬。整張卡片可以點。頂列只有站名。
- **回測頁**（`/backtests/<id>`）：還沒開始模擬交易的策略。盤中動能的頁面列出事前訂的失敗條件和每一項的結果。
- **每個策略五頁**（`/strategies/<id>/…`）：概況、績效、訊號、決定紀錄、規則說明。

現在只有一個策略（0050 量能規則）。站名寫在 `lib/site.ts`，策略清單寫在 `lib/strategies.ts`。

網站沒有資料庫，也沒有 API。每次 build 的時候讀一次 CSV，產生固定的 HTML。資料要更新，就重新 build 一次。

## 啟動

需要 Node.js 22 以上和 pnpm。

```bash
cd web
pnpm install
pnpm dev
```

打開 http://localhost:3000 。改任何檔案，瀏覽器會自動更新。

模擬帳戶剛開始的時候帳本是空的，圖上沒有東西可以看。用下面的指令改讀示範資料：

```bash
DATA_DIR=fixtures/demo pnpm dev         # 五個月，四次放量，有買有賣
DATA_DIR=fixtures/first-days pnpm dev   # 帳戶才開始兩天
```

讀示範資料時，每一頁上方會有一條黃色的提示。示範資料是假的價格。`fixtures/make_fixtures.py` 用真正的 Python 策略程式跑出這些檔案，所以欄位和格式跟真的 CSV 一樣。

## 檢查

送出修改之前跑這四項。GitHub Actions（`.github/workflows/web.yml`）在 `web/` 有變動時也跑同樣四項。

| 指令 | 檢查什麼 |
|---|---|
| `pnpm lint` | Biome 檢查寫法和排版。`pnpm format` 會自動修正能修的部分 |
| `pnpm typecheck` | TypeScript 檢查型別，不產生檔案 |
| `pnpm test` | Vitest 跑 `lib/*.test.ts` |
| `pnpm build` | Next.js 真的把每一頁產生出來。CSV 格式壞掉會在這一步失敗 |

`pnpm check` 會依序跑完四項。

## 資料怎麼從 CSV 走到畫面

以策略概況頁的資產曲線為例，資料經過五個步驟。

1. **讀檔。** `lib/load.ts` 的 `loadData(strategy)` 用 Node.js 的 `fs` 讀這個策略的三個 CSV。這段程式只在伺服器上跑，瀏覽器拿不到它。
2. **解析。** `lib/csv.ts` 把文字變成有型別的資料。例如 `ledger.csv` 的一列變成一個 `LedgerRow`。pandas 把布林值寫成 `True` 和 `False`，把沒有動作的那格留空，這些都在這裡處理。遇到看不懂的值就丟出錯誤，並且說出是哪個檔案的第幾行。
3. **計算。** `lib/metrics.ts` 算出報酬、drawdown、和一直持有的差距、成交量倍數。這些函式只接收資料、回傳結果，不讀檔也不碰畫面，所以可以單獨測試。
4. **組成圖表的描述。** `components/charts/account-chart.tsx` 把帳本轉成 `ChartSeries[]`：每條線叫什麼、用哪個顏色、有哪些點。這個元件也在伺服器上跑。
5. **畫出來。** `components/charts/time-chart.tsx` 開頭有 `"use client"`，所以它在瀏覽器裡跑。它收到上一步的描述，呼叫 lightweight-charts 畫在 canvas 上。

前四步在 build 時就做完了。瀏覽器只下載結果和第五步的程式。

### 伺服器元件和客戶端元件

Next.js 的元件預設在伺服器上跑，可以讀檔，但不能回應點擊，也不能用 `useState`。檔案開頭寫 `"use client"` 的元件才會送到瀏覽器。這個專案只有五個客戶端元件：

- `components/charts/time-chart.tsx`：圖表要用到瀏覽器的 canvas。
- `components/theme-toggle.tsx`：要回應點擊。
- `components/theme-provider.tsx`：要讀寫瀏覽器的 localStorage。
- `components/explain.tsx`：指標名稱的解釋框，要回應滑鼠和點擊。
- `components/nav-links.tsx`：要知道目前的網址，才能標出現在是哪一頁。頂列和策略頁的分頁都用它。

伺服器元件傳給客戶端元件的東西只能是單純的資料，不能是函式。所以圖表的數字格式用名字傳（`"money"`、`"percent"`），客戶端元件再依名字到 `lib/format.ts` 找對應的函式。

## 資料夾

```
web/
├── app/                    每個資料夾是一個網址
│   ├── layout.tsx          所有頁面共用的外框：頁首、頁尾、主題
│   ├── globals.css         顏色和字型。深色和淺色各一組
│   ├── page.tsx            /                    總覽：所有策略
│   ├── not-found.tsx       網址不存在時的畫面
│   ├── backtests/          還沒模擬交易的策略的回測頁
│   │   ├── intraday-momentum/page.tsx   盤中動能
│   │   └── [id]/page.tsx   lib/backtests.ts 裡列的回測
│   └── strategies/[id]/    [id] 是策略的代號，例如 0050-volume
│       ├── layout.tsx      策略名稱和五個分頁。決定要產生哪些策略的頁面
│       ├── page.tsx        /strategies/<id>            概況
│       ├── performance/    /strategies/<id>/performance  績效
│       ├── signals/        /strategies/<id>/signals    訊號
│       ├── decisions/      /strategies/<id>/decisions  決定紀錄
│       └── rules/          /strategies/<id>/rules      規則說明
├── components/
│   ├── charts/             time-chart 負責畫，另外三個負責準備資料。trade-bars 是純 HTML 的長條圖
│   ├── metric-list.tsx     一欄「名稱、數字」的清單
│   ├── month-heatmap.tsx   每月報酬的熱力圖：年 × 月
│   ├── explain.tsx         有虛線底線的名詞，滑過去或點一下會出現解釋
│   ├── ui/                 shadcn/ui 產生的元件（button、table、badge）
│   ├── panel.tsx           有標題列的方框，以及「還沒有資料」的畫面
│   └── stat.tsx            上方那排關鍵數字
├── lib/                    跟畫面無關的程式，和它們的測試
│   ├── types.ts            三種資料列的型別
│   ├── csv.ts              文字 → 有型別的資料
│   ├── metrics.ts          帳戶摘要、drawdown、訊號的計算
│   ├── performance.ts      Sharpe ratio、勝率、每月報酬、逐筆交易
│   ├── glossary.ts         每個指標的一句話解釋
│   ├── timing.ts           一筆決定是不是在收盤後才寫下的
│   ├── format.ts           數字怎麼寫成文字
│   ├── load.ts             讀檔
│   ├── site.ts             站名和說明文字
│   ├── strategies.ts       模擬交易中的策略清單
│   ├── pipeline.ts         全部策略和各自的階段。總覽從這裡來
│   ├── momentum-backtest.ts  讀盤中動能的回測結果
│   ├── backtests.ts        讀 Formo 安全邊際警報的回測結果
│   └── rule.ts             0050 量能規則的數字，抄自 src/paper_trader/config.py
└── fixtures/               示範資料和產生它的腳本
```

## 每個工具在做什麼

| 工具 | 用途 |
|---|---|
| Next.js（App Router） | 把 `app/` 裡的檔案變成網頁，決定哪些程式在伺服器跑、哪些在瀏覽器跑 |
| React | 用元件描述畫面。元件是一個回傳畫面的函式 |
| TypeScript（strict） | 在執行之前找出型別錯誤，例如把可能是 `null` 的值拿去做計算 |
| Tailwind CSS v4 | 用 class 名稱寫樣式，例如 `px-3` 是左右留白。顏色定義在 `globals.css` |
| shadcn/ui | 把元件的原始碼複製到 `components/ui/`。它不是安裝後看不到內容的套件，可以直接改 |
| lightweight-charts | TradingView 開源的金融圖表函式庫。圖表左下角的標誌是它的授權要求 |
| next-themes | 切換深色和淺色，並記住選擇 |
| Biome | 一個工具同時做 lint 和排版 |
| Vitest | 跑測試 |
| pnpm | 安裝套件。`pnpm-lock.yaml` 記錄每個套件的確切版本 |

## 新增一個策略

1. 讓 Python 把新策略的三個 CSV 寫到 `data/<資料夾>/`（`prices_<代號>.csv`、`decisions.csv`、`ledger.csv`）。
2. 在 `lib/strategies.ts` 的 `STRATEGIES` 加一筆：`id`（出現在網址）、`name`、`summary`、`folder`（上一步的資料夾名稱）、`rule`。
3. 重新 build。總覽會多一張卡片，`/strategies/<id>` 底下的頁面也會產生。

只有回測、還沒模擬交易的策略不放在 `strategies.ts`。它的結果放在 `data/backtests/<id>/`，頁面放在 `app/backtests/`，再到 `lib/pipeline.ts` 的 `loadPipeline()` 加一筆。`pipeline.ts` 決定每個策略在哪個階段：`paper`（模擬交易中）、`passed`（回測通過）、`failed`（回測未通過）、`unjudged`（只有回測，事前沒有訂條件）。

總覽、概況和績效頁只讀 `ledger.csv`，任何策略都能用。**訊號、決定紀錄、規則說明三頁目前是照量能規則寫的**：它們畫成交量倍數，文字也在講這條規則。新策略如果不是量能規則，這三頁要另外寫，並在 `layout.tsx` 依策略決定顯示哪些分頁。

`DATA_DIR` 換掉的是整個 `data/` 資料夾，所以示範資料目前也只有一個策略。

## 股利和晚寫的決定

- **含息。** `ledger.csv` 有一欄 `dividend`，是那一天收到的現金股利。Python 在除息日把它加進現金，所以網頁上的資產、報酬、和一直持有的差距都已經含息。資產曲線上的「息」標在除息日。
- **收盤後才寫。** 一筆決定要在下一個交易日 13:30 收盤前寫下才算數。`lib/timing.ts` 比較 `recorded_at` 和那個時間，晚了的在決定紀錄頁標成「收盤後才寫」。

## 績效頁的數字

績效頁放的是交易員檢查一個策略時會看的東西，項目參考 midterm-frequency-trading-system 的策略細節頁和 QuantConnect 的結果頁。所有計算在 `lib/performance.ts`。

| 區塊 | 回答的問題 |
|---|---|
| 年化報酬、年化波動、Sharpe、Sortino、Calmar | 承擔一單位風險換到多少報酬 |
| 最大 drawdown、最長沒創新高的天數 | 最糟的時候有多糟、要忍多久 |
| 勝率、平均獲利、平均虧損、賺賠比、profit factor、期望值 | 錢是靠常贏賺的，還是靠贏得大賺的 |
| 實際和回測 | 上線之後有沒有偏離回測 |
| 每月報酬 | 哪幾個月贏、哪幾個月輸給一直持有 |
| 交易明細、手續費和稅 | 每一筆的進出價，以及成本吃掉多少 |

指標名稱有虛線底線的，滑過去或點一下會出現解釋。文字集中在 `lib/glossary.ts`。每月報酬的熱力圖和這個做法參考自 blave-agent 的回測頁。

三個定義要知道：

- **一筆交易**是一次買進到賣出。損益是賣出後的現金減掉買進前的現金，所以已經扣掉手續費和稅。
- **年化數字**用一年 252 個交易日換算，Sharpe ratio 的無風險利率以 0 計。紀錄不到 60 個交易日時顯示「—」，因為幾天的報酬換算成一年會大得沒有意義。
- **回測的數字**寫在 `lib/strategies.ts` 的 `backtest`，是從根目錄 README 的表格抄來的。

## 帳本是空的時候

每個元件都處理三種情況。

- **沒有資料。** `summarize()` 回傳 `null`，關鍵數字顯示「—」，圖表的位置說明帳戶哪一天開始。真實資料在 2026-12-07 之前就是這個狀態。
- **只有幾筆。** 一個點畫不出線，所以少於 8 個點時，圖表在每個點上加圓點。少於 5 天時，圖表下方會多一行說明。
- **成交量倍數還算不出來。** 倍數需要前 20 個交易日的成交量。不足的那幾天是 `null`，圖上不畫，表格顯示「—」。

## 兩個要知道的重複

`lib/rule.ts` 的數字和 `lib/metrics.ts` 的 `volumeSignals()` 都是照 Python 程式抄的，因為網頁沒辦法直接呼叫 Python。每天實際執行、寫下決定的是 Python。如果你改了 `src/paper_trader/config.py`，也要改 `lib/rule.ts`。

`lib/metrics.test.ts` 裡有一個測試，拿 Python 寫下的 111 筆倍數和網頁算的逐筆比對，兩邊不一致就會失敗。

Python 會調整股票分割之前的成交量（0050 在 2025-06-18 一股拆四股）。網頁沒有做這件事，因為價量檔從 2026-09 開始，用不到。

## 顏色

漲用紅色、跌用綠色，這是台股的習慣。要改成綠漲紅跌，把 `app/globals.css` 裡 `--chart-up` 和 `--chart-down` 的值對調，深色和淺色各一處。

介面的顏色沒有色調：深色是純黑的頁面配 `#0e0e0e` 的方框，淺色是 `#fafafa` 的頁面配白色的方框。邊框是半透明的白或黑，所以疊在任何底色上都看得見。顏色只留給有意義的東西：漲、跌、訊號、模擬帳戶的線。

圖表用的顏色一定要寫成 hex（`#f0616d`），不能用 `oklch()`。原因是 lightweight-charts 畫在 canvas 上，看不懂 `oklch()`。

## 和 midterm-frequency-trading-system 的差別

那個專案是同一位作者之前寫的 Next.js + shadcn 交易系統前端。新版沿用了它的幾個做法：總覽列出每個策略再點進細節（`/strategies/[id]`）、`app/` 放頁面、`components/` 依用途分資料夾、數字用等寬數字並依正負上色、深淺色切換用 next-themes。

| | 舊版 | 新版 | 原因 |
|---|---|---|---|
| 資料來源 | 假資料直接寫在圖表元件裡 | 元件只收 props，資料從 CSV 來 | 同一個元件才能畫真實資料、示範資料和空資料 |
| 圖表元件 | 四個圖表都是 `"use client"`，各自包含資料、設定和畫法 | 一個客戶端元件負責畫，伺服器元件準備資料 | 送到瀏覽器的程式比較少，圖表函式庫的用法只出現在一個檔案 |
| 圖表函式庫 | recharts | lightweight-charts | 它是為價格時間序列做的，內建上下兩格共用時間軸、十字游標和買賣標記 |
| 導覽 | 寬 256px 的側欄，六頁裡有幾頁是空的 | 高 56px 的頂列，每一頁都有內容 | 把寬度留給圖表。空的頁面不放 |
| 策略 | 總覽、策略清單、策略細節三層，資料是寫死的兩個假策略 | 總覽直接列出每個策略的一列，點進去是該策略的五頁 | 策略不多，清單和總覽合成一頁就夠 |
| 版面元件 | shadcn 的 `Card`，標題和內容都有大留白 | 自己寫的 `Panel`，16px 圓角、1px 邊框、高 48px 的標題列，內容貼齊邊框 | 表格和圖表可以用滿方框的寬度 |
| 主題切換 | 下拉選單，三個選項 | 一個按鈕，兩個狀態 | 少裝一個下拉選單元件 |
| 空資料 | 顯示 `$0.00` 或佔位文字 | 顯示「—」並說明什麼時候會有資料 | `0` 和「還沒有」是兩件事 |
| 數字格式 | 每個元件自己 `toFixed` | 集中在 `lib/format.ts` | 同一種數字在每一頁長得一樣 |
| 檢查 | ESLint，沒有測試 | Biome、tsc、Vitest、build，CI 自動跑 | 計算錯了要能在看到畫面之前發現 |

## 部署

這個專案還沒有部署。部署時要注意一件事：網站讀的是 `web/` 外面的 `../data`，所以部署平台要能拿到整個 repo，不能只拿 `web/`。
