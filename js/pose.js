// MediaPipe PoseLandmarker 封装（全部本地加载，不访问外网）
import { FilesetResolver, PoseLandmarker } from '../lib/vision_bundle.js';

let landmarker = null;
let loading = null;

export async function getLandmarker(onProgress) {
  if (landmarker) return landmarker;
  if (loading) return loading;

  loading = (async () => {
    onProgress && onProgress('加载识别引擎…');
    const fileset = await FilesetResolver.forVisionTasks('./lib/wasm');
    onProgress && onProgress('加载姿态模型…');
    landmarker = await PoseLandmarker.createFromOptions(fileset, {
      baseOptions: {
        modelAssetPath: './lib/pose_landmarker_lite.task',
        delegate: 'GPU'
      },
      runningMode: 'VIDEO',
      numPoses: 1,
      minPoseDetectionConfidence: 0.5,
      minPosePresenceConfidence: 0.5,
      minTrackingConfidence: 0.5
    });
    return landmarker;
  })();

  return loading;
}

export function detectForVideo(landmarker, videoEl, timestampMs) {
  try {
    return landmarker.detectForVideo(videoEl, timestampMs);
  } catch (e) {
    return { landmarks: [] };
  }
}
