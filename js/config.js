// Cấu hình lưu trong trình duyệt (localStorage), gộp với cấu hình mặc định.
export const STORAGE_KEY = 'cems.config.v1';

export function mergeConfig(defaults, stored) {
  const c = structuredClone(defaults);
  if (!stored || typeof stored !== 'object') return c;
  for (const [k, v] of Object.entries(stored)) {
    if (!(k in defaults) || v === null || v === undefined) continue;
    if (k === 'sources') c.sources = { ...defaults.sources, ...v };
    else c[k] = v;
  }
  return c;
}

export function validateConfig(c) {
  if (!Array.isArray(c.rates) || c.rates.length < 1 || c.rates.some((n) => !Number.isFinite(Number(n)))) throw new Error('Cấu hình "rates" (mức tiền) không hợp lệ');
  if (!Array.isArray(c.rooms)) throw new Error('Cấu hình "rooms" (phòng) không hợp lệ');
  if (!Array.isArray(c.payDays)) throw new Error('Cấu hình "payDays" không hợp lệ');
  if (!/^\d{1,2}:\d{2}$/.test(String(c.afterHours))) throw new Error('Cấu hình "afterHours" không hợp lệ');
  return c;
}

export function parseConfigText(text, defaults) {
  let obj;
  try { obj = JSON.parse(text); } catch { throw new Error('File cấu hình không hợp lệ (không phải JSON).'); }
  return validateConfig(mergeConfig(defaults, obj));
}

export function loadConfig(defaults, storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    return raw ? validateConfig(mergeConfig(defaults, JSON.parse(raw))) : structuredClone(defaults);
  } catch {
    return structuredClone(defaults);
  }
}

export function saveConfig(cfg, storage = globalThis.localStorage) {
  storage?.setItem(STORAGE_KEY, JSON.stringify(cfg));
}
