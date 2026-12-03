// 动作分类规则（与 Python 后端 classify() 等价）
const LM = {
  l_sh: 11, r_sh: 12, l_el: 13, r_el: 14, l_wr: 15, r_wr: 16,
  l_hip: 23, r_hip: 24, l_kn: 25, r_kn: 26, l_an: 27, r_an: 28
};

function angle(a, b, c) {
  const ba = [a.x - b.x, a.y - b.y];
  const bc = [c.x - b.x, c.y - b.y];
  const n = Math.hypot(...ba) * Math.hypot(...bc);
  if (n < 1e-8) return 180;
  const cos = (ba[0] * bc[0] + ba[1] * bc[1]) / n;
  return Math.acos(Math.max(-1, Math.min(1, cos))) * 180 / Math.PI;
}

/**
 * @param {Array} landmarks MediaPipe 33 点，每点 {x,y,z,visibility}
 * @returns {string} 动作名
 */
export function classify(landmarks) {
  const p = {};
  for (const [k, i] of Object.entries(LM)) {
    p[k] = { x: landmarks[i].x, y: landmarks[i].y };
  }

  const shY = (p.l_sh.y + p.r_sh.y) / 2;
  const hipY = (p.l_hip.y + p.r_hip.y) / 2;
  const shW = Math.abs(p.l_sh.x - p.r_sh.x) + 1e-6;
  const hipW = Math.abs(p.l_hip.x - p.r_hip.x) + 1e-6;

  const elL = angle(p.l_sh, p.l_el, p.l_wr);
  const elR = angle(p.r_sh, p.r_el, p.r_wr);
  const knL = angle(p.l_hip, p.l_kn, p.l_an);
  const knR = angle(p.r_hip, p.r_kn, p.r_an);

  const wrUpL = p.l_wr.y < shY - 0.04;
  const wrUpR = p.r_wr.y < shY - 0.04;
  const wrDownL = p.l_wr.y > hipY;
  const wrDownR = p.r_wr.y > hipY;
  const wideL = p.l_wr.x < p.l_sh.x - 0.6 * shW;
  const wideR = p.r_wr.x > p.r_sh.x + 0.6 * shW;

  const anSep = Math.abs(p.l_an.x - p.r_an.x);
  const kneeLow = Math.min(knL, knR) < 125;
  const bothKneeLow = knL < 125 && knR < 125;
  const bodyH = Math.max(0.01, p.l_an.y - shY);

  if (wrUpL && wrUpR) return '双臂上举';
  if (wrUpL || wrUpR) return '单臂上举';
  if (wideL && wideR && !(wrDownL && wrDownR) && elL > 130 && elR > 130) return '双臂侧展';
  if (elL < 95 && elR < 95 && !(wrDownL && wrDownR)) return '屈臂动作';
  if (bothKneeLow && hipY > shY + 0.45 * bodyH) return '下蹲';
  if (kneeLow && anSep > 1.6 * hipW) return '弓步/分腿';
  if (anSep < 0.9 * hipW && kneeLow) return '并腿屈膝';
  if (!wrDownL && !wrDownR && elL < 140 && elR < 140) return '摆臂动作';
  return '站立/行进';
}

// MediaPipe Pose 33 点连接关系
export const CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 7], [0, 4], [4, 5], [5, 6], [6, 8],
  [9, 10], [11, 12], [11, 13], [13, 15], [15, 17], [15, 19], [15, 21], [17, 19],
  [12, 14], [14, 16], [16, 18], [16, 20], [18, 20],
  [11, 23], [12, 24], [23, 24], [23, 25], [24, 26], [25, 27], [26, 28],
  [27, 29], [28, 30], [29, 31], [30, 32], [27, 31], [28, 32]
];
