import { getLandmarker } from './pose.js';
import { classify, CONNECTIONS } from './classify.js';

const $ = id => document.getElementById(id);
const PALETTE = ['#d4ff3f', '#22d3ee', '#a78bfa', '#fb923c', '#f472b6', '#4ade80', '#facc15', '#94a3b8', '#f87171'];
const FACE_SKIP = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 17, 18, 19, 20, 21, 22];

// ==================== 标签页切换 ====================
let currentView = 'upload';
$('tabUpload').onclick = () => switchView('upload');
$('tabLive').onclick = () => switchView('live');

function switchView(v) {
  if (currentView === 'live' && v !== 'live' && live.running) stopLive();
  currentView = v;
  $('viewUpload').style.display = v === 'upload' ? 'block' : 'none';
  $('viewLive').style.display = v === 'live' ? 'block' : 'none';
  $('tabUpload').classList.toggle('active', v === 'upload');
  $('tabLive').classList.toggle('active', v === 'live');
}

// ==================== 通用骨架绘制 ====================
function drawSkeleton(ctx, canvas, pts, opts = {}) {
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
  }
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!pts) return;

  const m = opts.map || { x: 0, y: 0, w: rect.width, h: rect.height };
  const toXY = p => [(m.x + p.x * m.w) * dpr, (m.y + p.y * m.h) * dpr];

  ctx.lineCap = 'round';
  ctx.strokeStyle = opts.color || 'rgba(212,255,63,.95)';
  ctx.lineWidth = (opts.lineWidth || 3) * dpr;
  ctx.shadowColor = 'rgba(212,255,63,.5)';
  ctx.shadowBlur = 6 * dpr;

  for (const [a, b] of CONNECTIONS) {
    if (!pts[a] || !pts[b]) continue;
    ctx.beginPath();
    ctx.moveTo(...toXY(pts[a]));
    ctx.lineTo(...toXY(pts[b]));
    ctx.stroke();
  }

  ctx.shadowBlur = 0;
  pts.forEach((p, i) => {
    if (FACE_SKIP.includes(i)) return;
    const [x, y] = toXY(p);
    ctx.beginPath();
    ctx.arc(x, y, (opts.dotR || 4) * dpr, 0, Math.PI * 2);
    ctx.fillStyle = '#0a0c10';
    ctx.fill();
    ctx.lineWidth = 2 * dpr;
    ctx.strokeStyle = opts.color || '#d4ff3f';
    ctx.stroke();
  });
}

// ==================== 上传识别 ====================
const up = {
  file: null, videoUrl: null, resultUrl: null,
  landmarks: [], segments: [], duration: 0, fps: 30
};

$('drop').onclick = () => $('video').click();
$('video').onchange = () => {
  const f = $('video').files[0];
  if (!f) return;
  up.file = f;
  $('drop').classList.add('ok');
  $('drop').querySelector('b').textContent = f.name;
  $('drop').querySelector('span').textContent = (f.size / 1048576).toFixed(1) + ' MB · 点击可更换';
};
$('drop').ondragover = e => { e.preventDefault(); $('drop').classList.add('ok'); };
$('drop').ondragleave = e => {
  if (!e.relatedTarget || !$('drop').contains(e.relatedTarget)) $('drop').classList.remove('ok');
};
$('drop').ondrop = e => { e.preventDefault(); $('video').files = e.dataTransfer.files; $('video').onchange(); };

function setProgress(pct, msg) {
  $('prog').style.display = 'block';
  $('barIn').style.width = pct + '%';
  if (msg) $('progMsg').textContent = msg;
}
function upErr(m) {
  $('err').textContent = m;
  $('err').style.display = m ? 'block' : 'none';
  $('goBtn').disabled = false;
  $('prog').style.display = 'none';
}

$('goBtn').onclick = async () => {
  upErr('');
  if (!up.file) { upErr('请先选择要识别的视频'); return; }

  $('goBtn').disabled = true;
  $('result').style.display = 'none';
  setProgress(2, '准备中…');

  try {
    const lm = await getLandmarker(m => setProgress(8, m));

    // 1. 载入视频
    if (up.videoUrl) URL.revokeObjectURL(up.videoUrl);
    up.videoUrl = URL.createObjectURL(up.file);
    const v = document.createElement('video');
    v.src = up.videoUrl;
    v.muted = true;
    v.playsInline = true;
    await new Promise((res, rej) => {
      v.onloadedmetadata = res;
      v.onerror = () => rej(new Error('视频无法读取，请换 mp4 格式'));
    });

    up.duration = v.duration;
    up.fps = 30;
    const W = v.videoWidth, H = v.videoHeight;

    // 2. 抽帧识别
    setProgress(14, '逐帧识别中…');
    const frameCanvas = document.createElement('canvas');
    frameCanvas.width = W; frameCanvas.height = H;
    const fctx = frameCanvas.getContext('2d');

    const landmarks = [];
    const sampleStep = Math.max(1, Math.round((W > 720 ? 2 : 1)));
    const totalFrames = Math.max(1, Math.floor(v.duration * up.fps));
    let t = 0;

    for (let i = 0; i < totalFrames; i++) {
      const time = i / up.fps;
      v.currentTime = time;
      await new Promise(res => {
        const onSeek = () => { v.removeEventListener('seeked', onSeek); res(); };
        v.addEventListener('seeked', onSeek);
        setTimeout(res, 120);
      });
      fctx.drawImage(v, 0, 0, W, H);
      let res;
      try { res = lm.detectForVideo(frameCanvas, Math.round(time * 1000)); }
      catch (e) { res = { landmarks: [] }; }

      if (res.landmarks && res.landmarks.length) {
        const pts = res.landmarks[0];
        landmarks.push({ t: time, label: classify(pts), pts: pts.map(p => ({ x: p.x, y: p.y })) });
      } else {
        landmarks.push({ t: time, label: '未检测到人体', pts: null });
      }

      if (i % 3 === 0) {
        setProgress(14 + Math.round(70 * i / totalFrames),
          `逐帧识别中… ${i}/${totalFrames} 帧`);
        await new Promise(r => setTimeout(r, 0));
      }
    }

    up.landmarks = landmarks;

    // 3. 统计
    setProgress(88, '整理结果…');
    const segs = buildSegments(landmarks, up.fps);
    up.segments = segs;

    // 4. 展示
    showUploadResult(v, segs, landmarks);

    // 5. 生成标注视频（可选，耗时较长时跳过）
    setProgress(96, '生成标注视频…');
    try {
      up.resultUrl = await renderAnnotated(v, landmarks);
    } catch (e) {
      up.resultUrl = null;
    }

    setProgress(100, '完成');
    $('prog').style.display = 'none';
    $('goBtn').disabled = false;
    $('result').style.display = 'block';
    $('result').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (e) {
    upErr('处理失败：' + (e.message || e));
  }
};

function buildSegments(landmarks, fps) {
  const segs = [];
  if (!landmarks.length) return segs;
  let cur = landmarks[0].label, start = 0;
  for (let i = 1; i < landmarks.length; i++) {
    if (landmarks[i].label !== cur) {
      segs.push({ label: cur, start: landmarks[start].t, end: landmarks[i].t });
      cur = landmarks[i].label; start = i;
    }
  }
  segs.push({ label: cur, start: landmarks[start].t, end: landmarks[landmarks.length - 1].t + 1 / fps });
  return segs.filter(s => s.label !== '未检测到人体' && (s.end - s.start) >= 0.4);
}

function showUploadResult(videoEl, segs, landmarks) {
  // 统计
  const counts = {};
  segs.forEach(s => { counts[s.label] = (counts[s.label] || 0) + (s.end - s.start); });
  const total = Object.values(counts).reduce((a, b) => a + b, 0) || 1;
  const stats = Object.entries(counts)
    .map(([label, sec]) => ({ label, pct: +(sec / total * 100).toFixed(1) }))
    .sort((a, b) => b.pct - a.pct);

  const st = $('stats');
  st.innerHTML = '';
  st.innerHTML += `<div class="stat"><div class="num">${up.duration.toFixed(1)}<small>s</small></div><div class="lab">视频时长</div></div>`;
  st.innerHTML += `<div class="stat"><div class="num">${stats.length}</div><div class="lab">动作类别</div></div>`;
  stats.slice(0, 2).forEach((s, i) => {
    st.innerHTML += `<div class="stat${i === 0 ? ' hl' : ''}"><div class="num">${s.pct}<small>%</small></div><div class="lab">${s.label}</div></div>`;
  });

  // 视频
  const rv = $('resVideo');
  rv.src = up.videoUrl;

  // 播放时叠加骨架 + 标签
  const ov = $('overlay');
  const octx = ov.getContext('2d');
  const labelEl = $('resLabel');
  let rafId = null;

  function frame() {
    const t = rv.currentTime;
    // 找最近的关键帧
    let idx = Math.min(landmarks.length - 1, Math.round(t * up.fps));
    if (idx < 0) idx = 0;
    const item = landmarks[idx];

    if (item && item.pts) {
      labelEl.style.display = 'block';
      labelEl.textContent = item.label;
      const rect = ov.getBoundingClientRect();
      const scale = Math.min(rect.width / rv.videoWidth, rect.height / rv.videoHeight);
      const dw = rv.videoWidth * scale, dh = rv.videoHeight * scale;
      const map = { x: (rect.width - dw) / 2, y: (rect.height - dh) / 2, w: dw, h: dh };
      drawSkeleton(octx, ov, item.pts, { map, lineWidth: 2.5, dotR: 3.2 });
    } else {
      labelEl.style.display = 'none';
      const rect = ov.getBoundingClientRect();
      octx.clearRect(0, 0, ov.width, ov.height);
    }
    rafId = requestAnimationFrame(frame);
  }

  rv.onplay = () => { if (!rafId) frame(); };
  rv.onpause = () => { cancelAnimationFrame(rafId); rafId = null; };
  rv.onended = () => { cancelAnimationFrame(rafId); rafId = null; };
  rv.onseeked = () => {
    if (rv.paused) {
      cancelAnimationFrame(rafId); rafId = null;
      frame(); cancelAnimationFrame(rafId); rafId = null;
    }
  };

  // 时间轴
  drawTimeline(segs, up.duration);

  // 明细
  const labels = [...new Set(segs.map(s => s.label))];
  const colorOf = l => PALETTE[labels.indexOf(l) % PALETTE.length];
  $('segCount').textContent = segs.length + ' 段';
  $('segList').innerHTML = segs.length
    ? segs.map(s => `<div class="seg"><span class="dot" style="background:${colorOf(s.label)}"></span>
        <span class="t">${s.start.toFixed(1)} – ${s.end.toFixed(1)} s</span>
        <span class="l">${s.label}</span></div>`).join('')
    : '<div class="seg">未识别到有效动作片段</div>';
}

function drawTimeline(segs, duration) {
  const c = $('timeline'), ctx = c.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const W = c.offsetWidth, H = 96;
  c.width = W * dpr; c.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  const pad = 8, top = 46, barH = 30;
  const labels = [...new Set(segs.map(s => s.label))];
  const colorOf = l => PALETTE[labels.indexOf(l) % PALETTE.length];

  ctx.fillStyle = '#1a2029';
  roundRect(ctx, pad, top, W - 2 * pad, barH, 6);
  ctx.fill();

  segs.forEach(s => {
    const x1 = pad + (s.start / duration) * (W - 2 * pad);
    const x2 = pad + (s.end / duration) * (W - 2 * pad);
    ctx.fillStyle = colorOf(s.label);
    roundRect(ctx, x1, top, Math.max(3, x2 - x1 - 1), barH, 3);
    ctx.fill();
  });

  ctx.fillStyle = '#8b97a7';
  ctx.font = '11px -apple-system, "Microsoft YaHei", sans-serif';
  const step = Math.max(1, Math.round(duration / 8));
  for (let t = 0; t <= duration; t += step) {
    const x = pad + (t / duration) * (W - 2 * pad);
    ctx.fillText(t + 's', Math.min(x, W - 26), H - 8);
  }

  ctx.font = '12px -apple-system, "Microsoft YaHei", sans-serif';
  let lx = pad;
  labels.slice(0, 6).forEach((l, i) => {
    ctx.fillStyle = PALETTE[i % PALETTE.length];
    roundRect(ctx, lx, 12, 10, 10, 2);
    ctx.fill();
    ctx.fillStyle = '#c3ccd8';
    ctx.fillText(l, lx + 15, 21);
    lx += 24 + ctx.measureText(l).width;
  });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) { ctx.roundRect(x, y, w, h, r); return; }
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * 生成带骨架和标签的标注视频（逐帧绘制到 canvas 后录制）
 */
async function renderAnnotated(srcVideo, landmarks) {
  if (!window.MediaRecorder) throw new Error('浏览器不支持录制');

  const W = srcVideo.videoWidth, H = srcVideo.videoHeight;
  const cnv = document.createElement('canvas');
  cnv.width = W; cnv.height = H;
  const ctx = cnv.getContext('2d');

  const stream = cnv.captureStream(up.fps);
  let mime = 'video/webm;codecs=vp9';
  if (!MediaRecorder.isTypeSupported(mime)) mime = 'video/webm;codecs=vp8';
  if (!MediaRecorder.isTypeSupported(mime)) mime = 'video/webm';
  if (!MediaRecorder.isTypeSupported(mime)) throw new Error('浏览器不支持 webm 录制');

  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_000_000 });
  const chunks = [];
  rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };

  const done = new Promise(res => { rec.onstop = res; });
  rec.start(200);

  const v = document.createElement('video');
  v.src = srcVideo.src;
  v.muted = true;
  v.playsInline = true;
  await new Promise(r => { v.onloadeddata = r; });

  // 逐帧绘制并推进时间
  const step = 1 / up.fps;
  for (let t = 0; t < up.duration; t += step) {
    v.currentTime = t;
    await new Promise(res => {
      const onSeek = () => { v.removeEventListener('seeked', onSeek); res(); };
      v.addEventListener('seeked', onSeek);
      setTimeout(res, 80);
    });

    ctx.drawImage(v, 0, 0, W, H);

    const idx = Math.min(landmarks.length - 1, Math.round(t * up.fps));
    const item = landmarks[idx];

    // 顶栏
    const barH = Math.max(34, Math.min(64, Math.round(H * 0.09)));
    ctx.fillStyle = 'rgba(10,12,16,.88)';
    ctx.fillRect(0, 0, W, barH);

    if (item && item.pts) {
      // 骨架
      const fs = Math.max(16, Math.min(34, Math.round(W * 0.055)));
      ctx.fillStyle = '#d4ff3f';
      ctx.font = `700 ${fs}px "Microsoft YaHei", sans-serif`;
      ctx.textBaseline = 'middle';
      ctx.fillText(item.label, 16, barH / 2);

      ctx.strokeStyle = 'rgba(212,255,63,.95)';
      ctx.lineWidth = Math.max(2, W / 320);
      ctx.lineCap = 'round';
      for (const [a, b] of CONNECTIONS) {
        const pa = item.pts[a], pb = item.pts[b];
        if (!pa || !pb) continue;
        ctx.beginPath();
        ctx.moveTo(pa.x * W, pa.y * H);
        ctx.lineTo(pb.x * W, pb.y * H);
        ctx.stroke();
      }
      ctx.fillStyle = '#d4ff3f';
      item.pts.forEach((p, i) => {
        if (FACE_SKIP.includes(i)) return;
        ctx.beginPath();
        ctx.arc(p.x * W, p.y * H, Math.max(2.5, W / 200), 0, Math.PI * 2);
        ctx.fill();
      });
    } else {
      ctx.fillStyle = '#f87171';
      ctx.font = `700 ${Math.max(16, Math.min(34, Math.round(W * 0.055)))}px "Microsoft YaHei", sans-serif`;
      ctx.textBaseline = 'middle';
      ctx.fillText('未检测到人体', 16, barH / 2);
    }

    await new Promise(r => setTimeout(r, 1000 / up.fps));
  }

  rec.stop();
  await done;
  return URL.createObjectURL(new Blob(chunks, { type: 'video/webm' }));
}

// ==================== 实时识别 ====================
const live = {
  running: false, stream: null, rafId: null, lm: null,
  lastDetect: 0, detectCount: 0, lastCountTs: 0,
  targetPts: null, viewPts: null, history: []
};

$('startBtn').onclick = async () => {
  $('liveErr').style.display = 'none';
  try {
    live.lm = await getLandmarker(m => { $('liveLabel').style.display = 'block'; $('liveLabel').textContent = m; });

    live.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 } },
      audio: false
    });
    $('cam').srcObject = live.stream;

    $('idle').style.display = 'none';
    $('liveLabel').style.display = 'block';
    $('liveLabel').textContent = '识别中…';
    $('startBtn').disabled = true;
    $('stopBtn').disabled = false;
    live.running = true;
    live.history = [];
    live.lastCountTs = performance.now();
    live.detectCount = 0;
    renderHistory();
    liveLoop();
  } catch (e) {
    $('liveErr').textContent = '无法开启：' + (e.message || e.name) +
      '（摄像头需要 https 或 localhost 访问）';
    $('liveErr').style.display = 'block';
  }
};

$('stopBtn').onclick = () => stopLive();

function stopLive() {
  live.running = false;
  cancelAnimationFrame(live.rafId);
  if (live.stream) live.stream.getTracks().forEach(t => t.stop());
  live.stream = null;
  $('cam').srcObject = null;
  $('idle').style.display = 'grid';
  $('liveLabel').style.display = 'none';
  $('startBtn').disabled = false;
  $('stopBtn').disabled = true;
  $('mFps').textContent = '--';
  $('mRate').textContent = '--';
  live.targetPts = null; live.viewPts = null;
  const c = $('liveOverlay');
  c.getContext('2d').clearRect(0, 0, c.width, c.height);
}

const cam = $('cam');
const liveOv = $('liveOverlay');
const liveCtx = liveOv.getContext('2d');

function liveLoop() {
  if (!live.running) return;

  const now = performance.now();

  // 限制识别频率约 8 次/秒
  if (now - live.lastDetect > 125 && cam.videoWidth) {
    live.lastDetect = now;
    try {
      const res = live.lm.detectForVideo(cam, now);
      if (res.landmarks && res.landmarks.length) {
        const pts = res.landmarks[0];
        const label = classify(pts);
        live.targetPts = pts.map(p => ({ x: p.x, y: p.y }));
        if (!live.viewPts) live.viewPts = live.targetPts.map(p => ({ x: p.x, y: p.y }));

        $('liveLabel').textContent = label;
        $('liveLabel').style.borderColor = 'rgba(212,255,63,.45)';
        $('liveLabel').style.color = 'var(--lime)';
        pushHistory(label);
      } else {
        live.targetPts = null;
        live.viewPts = null;
        $('liveLabel').textContent = '未检测到人体';
        $('liveLabel').style.borderColor = 'rgba(248,113,113,.5)';
        $('liveLabel').style.color = 'var(--red)';
      }
      live.detectCount++;
    } catch (e) { /* ignore */ }
  }

  // 骨架插值
  if (live.viewPts && live.targetPts) {
    live.viewPts.forEach((p, i) => {
      const t = live.targetPts[i];
      if (!t) return;
      p.x += (t.x - p.x) * 0.45;
      p.y += (t.y - p.y) * 0.45;
    });
    const rect = liveOv.getBoundingClientRect();
    const scale = Math.min(rect.width / cam.videoWidth, rect.height / cam.videoHeight);
    const dw = cam.videoWidth * scale, dh = cam.videoHeight * scale;
    const map = { x: (rect.width - dw) / 2, y: (rect.height - dh) / 2, w: dw, h: dh };
    drawSkeleton(liveCtx, liveOv, live.viewPts, { map, lineWidth: 3, dotR: 4 });
  }

  // 统计
  if (now - live.lastCountTs > 1000) {
    $('mRate').textContent = live.detectCount;
    live.detectCount = 0;
    live.lastCountTs = now;
  }
  $('mFps').textContent = '~8';

  live.rafId = requestAnimationFrame(liveLoop);
}

function pushHistory(label) {
  const h = live.history;
  if (h.length && h[h.length - 1].label === label) h[h.length - 1].count++;
  else { h.push({ label, count: 1 }); if (h.length > 8) h.shift(); }
  renderHistory();
}

let lastRender = 0;
function renderHistory() {
  const now = Date.now();
  if (now - lastRender < 400) return;
  lastRender = now;
  const el = $('history');
  if (!live.history.length) { el.innerHTML = '<span class="chip">暂无记录</span>'; return; }
  el.innerHTML = live.history.map((h, i) =>
    `<span class="chip${i === live.history.length - 1 ? ' now' : ''}">${h.label}${h.count > 1 ? ' ×' + h.count : ''}</span>`
  ).reverse().join('');
}

window.addEventListener('beforeunload', () => { if (live.running) stopLive(); });
