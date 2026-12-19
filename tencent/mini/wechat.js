import { reject } from "../../server/http.js";

export async function exchangeCode(code, config = process.env, fetcher = fetch) {
  const appid = config.WECHAT_APPID;
  const secret = config.WECHAT_APP_SECRET;
  if (!/^wx[0-9a-f]{16}$/i.test(appid || "") || !secret) {
    reject(503, "微信登录尚未配置，请联系管理员。");
  }
  if (typeof code !== "string" || !/^[\w-]{5,256}$/.test(code)) {
    reject(400, "微信登录凭据无效，请重新登录。");
  }
  const url = new URL("https://api.weixin.qq.com/sns/jscode2session");
  url.search = new URLSearchParams({ appid, secret, js_code: code,
    grant_type: "authorization_code" }).toString();
  try {
    const response = await fetcher(url, { signal: AbortSignal.timeout(8000),
      redirect: "error" });
    if (!response.ok) throw Error("upstream");
    const value = await response.json();
    if (value.errcode || !/^[\w-]{10,128}$/.test(value.openid || "")) {
      reject(401, "微信登录已失效，请重试。");
    }
    // session_key and unionid are deliberately neither returned nor stored.
    return { appid, openid: value.openid };
  } catch (error) {
    if (error.status === 401) throw error;
    reject(503, "微信登录暂不可用，请稍后重试。");
  }
}
