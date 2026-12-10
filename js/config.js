// Cấu hình: mọi người dùng chung config/default.json (cập nhật bằng cách push lên GitHub).
// Trình duyệt chỉ lưu riêng: các cặp ghép tay của người dùng và bản nháp từ viết tắt của quản trị.
export const LOCAL_KEY = 'cems.local.v2';
const OLD_KEYS = ['cems.config.v1'];

/** Gộp cấu hình chung với phần lưu riêng trên máy. Cặp ghép = null nghĩa là đã bỏ trên máy này. */
export function buildConfig(defaults, local = {}) {
  const c = structuredClone(defaults);
  const aliases = { ...(defaults.aliases || {}) };
  for (const [k, v] of Object.entries(local.aliases || {})) {
    if (v === null) delete aliases[k];
    else aliases[k] = v;
  }
  c.aliases = aliases;
  if (local.abbreviations && typeof local.abbreviations === 'object') c.abbreviations = { ...local.abbreviations };
  return c;
}

export function loadLocal(storage = globalThis.localStorage) {
  try {
    for (const k of OLD_KEYS) storage?.removeItem(k);
    const raw = storage?.getItem(LOCAL_KEY);
    const v = raw ? JSON.parse(raw) : {};
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

export function saveLocal(local, storage = globalThis.localStorage) {
  storage?.setItem(LOCAL_KEY, JSON.stringify(local));
}

/** Nội dung file config/default.json mới để quản trị đưa lên GitHub. */
export function exportDefaultConfig(defaults, cfg) {
  return `${JSON.stringify({ ...defaults, abbreviations: cfg.abbreviations || {}, aliases: cfg.aliases || {} }, null, 2)}\n`;
}
