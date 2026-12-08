// Ghép lịch thi (Google Sheet) với các nhóm môn thi đọc từ PDF.
import { normalizeText, similarity } from './util.js';

/** Thay các từ viết tắt bằng dạng đầy đủ (so theo dạng đã bỏ dấu). */
export function expandAbbr(s, abbreviations = {}) {
  const dict = new Map(Object.entries(abbreviations).map(([k, v]) => [normalizeText(k), normalizeText(v)]));
  return normalizeText(s)
    .split(' ')
    .map((t) => dict.get(t) ?? t)
    .join(' ');
}

export const aliasKey = (g) => [normalizeText(g.subject), normalizeText(g.doiTuong), String(g.lan).trim()].join('|');
export const scheduleKey = (s) => [normalizeText(s.subject), normalizeText(`${s.khoi} ${s.doiTuong}`), String(s.lan).trim()].join('|');

const AUTO_MIN = 0.55;
const AUTO_MARGIN = 0.15;
const REVIEW_MIN = 0.3;

function score(s, g, abbr) {
  const subj = similarity(expandAbbr(s.subject, abbr), expandAbbr(g.subject, abbr));
  const gd = expandAbbr(g.doiTuong, abbr);
  const obj = Math.max(
    similarity(expandAbbr(s.doiTuong, abbr), gd),
    similarity(expandAbbr(`${s.khoi} ${s.doiTuong}`, abbr), gd)
  );
  const lan = String(s.lan).trim() === String(g.lan).trim() ? 1 : 0;
  return 0.6 * subj + 0.3 * obj + 0.1 * lan;
}

/**
 * @returns {Array<{schedule, group, score, status:'auto'|'review'|'missing-pdf'|'unmatched-pdf', candidates?}>}
 */
export function matchSchedule(schedule, groups, cfg = {}) {
  const abbr = cfg.abbreviations || {};
  const aliases = cfg.aliases || {};
  const pairs = [];
  for (const s of schedule) {
    for (const g of groups) {
      if (s.time !== g.time) continue;
      const forced = aliases[aliasKey(g)] === scheduleKey(s);
      pairs.push({ s, g, score: forced ? 2 : score(s, g, abbr), forced });
    }
  }
  const bestOther = (p) => {
    let m = 0;
    for (const q of pairs) if (q !== p && (q.s === p.s || q.g === p.g) && !q.forced) m = Math.max(m, q.score);
    return m;
  };
  pairs.sort((a, b) => b.score - a.score);
  const usedS = new Set();
  const usedG = new Set();
  const results = [];
  for (const p of pairs) {
    if (usedS.has(p.s) || usedG.has(p.g) || p.score < REVIEW_MIN) continue;
    usedS.add(p.s);
    usedG.add(p.g);
    const auto = p.forced || (p.score >= AUTO_MIN && p.score - bestOther(p) >= AUTO_MARGIN);
    results.push({ schedule: p.s, group: p.g, score: Math.min(p.score, 1), status: auto ? 'auto' : 'review' });
  }
  for (const s of schedule) if (!usedS.has(s)) results.push({ schedule: s, group: null, score: 0, status: 'missing-pdf' });
  for (const g of groups) if (!usedG.has(g)) results.push({ schedule: null, group: g, score: 0, status: 'unmatched-pdf' });
  return results.sort((a, b) => {
    const ta = (a.schedule || a.group).time || '';
    const tb = (b.schedule || b.group).time || '';
    return ta.localeCompare(tb);
  });
}

/** Dòng báo cáo: khối/đối tượng/tên môn từ lịch (nếu có), số liệu từ PDF. */
export function buildReportLines(results) {
  return results
    .map(({ schedule: s, group: g }) => ({
      time: (s || g).time,
      subject: s ? s.subject : g.subject,
      khoi: s ? s.khoi : '',
      doiTuong: s ? s.doiTuong : g.doiTuong,
      lan: s ? s.lan : g.lan,
      rooms: g ? g.rooms : [],
      count: g ? g.count : null,
      kddk: g ? g.kddk : null,
    }))
    .sort((a, b) => (a.time || '').localeCompare(b.time || ''));
}
