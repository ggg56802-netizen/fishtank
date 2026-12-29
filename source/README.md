# 雙人水族箱：原始碼

- 網站：https://ggg56802-netizen.github.io/fishtank/
- 根目錄的 `index.html` 是打包後的成品（GitHub Pages 直接提供）。
- 修改請改 `source/src/` 裡的檔案，然後執行 `python3 source/build.py` 重新產生根目錄的 `index.html`。

| 檔案 | 內容 |
|---|---|
| `constants.js` | 魚與海洋生物、裝飾、燈光、資源設定 |
| `simulation.js` | 遊戲邏輯（移動、成長、變異、掉落物、商店、離線補算） |
| `renderer.js` | Canvas 繪圖（生物、裝飾、特效、觀察鏡頭） |
| `engine.js` | 主機選舉、狀態同步、自動存檔 |
| `net.js` | Supabase Realtime 與 rooms 資料表 |
| `app.js` | 介面：大廳、商店、觀察與取名、邀請 |
| `index.html` | 頁面版型與樣式（打包時把 JS 塞進去） |

後端：Supabase `public.rooms`（id text、state jsonb），需授權 anon 的 select/insert/update。
