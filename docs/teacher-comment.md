# AI 導師評語產生器

位置：導師後台 →「AI 導師評語產生器」。

## 設定

在 Vercel 專案的 Settings → Environment Variables 新增一筆（Production，勾選 Sensitive），再重新部署：

- `GEMINI_API_KEY`：Google Gemini，有免費額度，在 https://aistudio.google.com/apikey 建立。

預設使用 `gemini-flash-latest`（低思考量），25 秒沒有回覆、忙碌或不可用時改用 `gemini-flash-lite-latest`。需要時可用 `GEMINI_MODEL` 指定其他模型。金鑰不可寫進程式碼或 `NUXT_PUBLIC_` 開頭的變數。

未設定金鑰時，可用「全班一次產生」：複製全班提示詞到 ChatGPT 或 Gemini 網頁版，再把回覆整段貼回來分配。

## 隱私

- 學生名單上的姓名在瀏覽器中就會被換掉，不會送出；綽號無法辨識。
- Gemini 免費額度的內容可能用於改進產品並由真人審閱，請勿輸入個人隱私。
- 網站資料庫不儲存內容，只暫存在目前的瀏覽器分頁，登出或關閉分頁即清除。
