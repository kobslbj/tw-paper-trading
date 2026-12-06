/** One-sentence explanations shown when a metric's name is hovered or tapped. */
export const GLOSSARY = {
  annualizedReturn:
    "把目前的累計報酬換算成一年的速度，一年以 252 個交易日計。紀錄越短，這個數字越不可靠。",
  annualizedVolatility:
    "每日報酬的標準差換算成一年。數字越大，資產每天上下跳動得越厲害。",
  sharpe:
    "平均報酬除以波動，再換算成一年。意思是每承擔一單位波動換到多少報酬，無風險利率以 0 計。通常 1 以上算不錯。",
  sortino:
    "和 Sharpe ratio 類似，但只把虧損的日子算成風險。上漲造成的波動不扣分。",
  calmar:
    "年化報酬除以最大 drawdown。意思是每忍受 1% 的最深跌幅換到多少年報酬。",
  maxDrawdown:
    "資產從先前的最高點跌下來，跌得最深的那一次有多深。−10% 表示曾經比高點少一成。",
  longestDrawdown: "資產連續低於先前高點最久的一段，以交易日計。",
  winRate: "賣出後有賺錢的交易佔全部已賣出交易的比例。還持有的那一筆不算。",
  profitFactor:
    "所有賺錢交易賺的總額，除以所有賠錢交易賠的總額。大於 1 表示整體是賺的。",
  winLossRatio:
    "平均一筆賺多少，除以平均一筆賠多少。勝率低的策略要靠這個數字大才能賺錢。",
  expectancy:
    "把所有已賣出交易的損益平均。意思是照這個規則再做一筆，平均會賺或賠多少。",
  exposure: "收盤時手上有股票的天數比例。其餘的天數是空手，資金沒有在市場裡。",
  gap: "模擬帳戶的資產減掉「第一天買進後一直持有」的資產。負數表示這條規則輸給什麼都不做。",
  costs: "買賣時付的手續費，加上賣出時的證交稅。",
} as const;
