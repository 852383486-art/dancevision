# DanceVision 纯前端版 · 部署说明

**无需服务器、无需安装任何软件**。整个应用就是一堆静态文件，放到任何能托管网页的地方即可使用。
所有识别计算都在用户的浏览器里完成，视频不会上传到任何服务器。

---

## 一、包含内容

```
web-static/
├── index.html                    ← 主页面（上传识别 + 实时识别）
├── js/
│   ├── app.js                    ← 应用逻辑
│   ├── pose.js                   ← MediaPipe 加载封装
│   └── classify.js               ← 动作分类规则
├── lib/
│   ├── vision_bundle.mjs         ← MediaPipe JS 库
│   ├── pose_landmarker_lite.task ← 姿态模型（5.8MB）
│   └── wasm/                     ← WASM 推理引擎（19MB）
└── serve.py                      ← 仅本地预览用，部署时不需要
```

总共约 24 MB。

---

## 二、部署方式（任选一种）

### 方式 1：学校服务器 / 任何 Web 服务器（推荐）

把 `web-static` 整个目录上传到服务器网站根目录即可。

**重要**：服务器必须正确设置 MIME 类型，否则浏览器会拒绝加载：

| 扩展名 | Content-Type |
|---|---|
| `.mjs` | `text/javascript` |
| `.js` | `text/javascript` |
| `.wasm` | `application/wasm` |
| `.task` | `application/octet-stream` |

**Nginx 配置示例**：
```nginx
location /dancevision/ {
    alias /var/www/dancevision/;
    types {
        text/javascript mjs js;
        application/wasm wasm;
        application/octet-stream task;
    }
}
```

**Apache**（`.htaccess`）：
```apache
AddType text/javascript .mjs
AddType application/wasm .wasm
AddType application/octet-stream .task
```

### 方式 2：对象存储（阿里云 OSS / 腾讯云 COS）

1. 新建存储桶，开启「静态网站托管」
2. 上传 `web-static` 全部文件
3. 设置 MIME 类型（同上表）
4. 把访问域名填到学习通

### 方式 3：GitHub Pages / Gitee Pages

1. 新建仓库，上传 `web-static` 内容
2. 开启 Pages 功能
3. 访问 `https://用户名.github.io/仓库名/`

> GitHub Pages 默认已支持 `.mjs` 和 `.wasm`，无需额外配置。

---

## 三、接入学习通

部署完成后，得到一个网址（例如 `https://xxx.edu.cn/dancevision/`）：

**方式 A：网页链接**
学习通 → 课程 → 章节 → 添加活动 → 「网页链接」→ 粘贴地址

**方式 B：内嵌 iframe**
学习通 → 添加活动 → 「图文/富文本」→ 源码模式粘贴：
```html
<iframe src="https://xxx.edu.cn/dancevision/" 
        style="width:100%;height:800px;border:0"></iframe>
```

> ⚠️ 学习通可能限制 iframe 嵌入外部域名，若显示空白，改用方式 A。

---

## 四、摄像头功能的重要说明

**浏览器安全策略要求：摄像头只能在 HTTPS 或 localhost 下使用。**

- ✅ `https://` 网站 → 实时识别可用
- ✅ 学生自己电脑上双击打开本地文件 → 需用 `serve.py` 起本地服务（`http://127.0.0.1` 算安全上下文）
- ❌ `http://` 公网地址 → 实时识别不可用，但**上传识别完全正常**

**建议**：部署时配置 SSL 证书（免费 Let's Encrypt 即可），否则学生只能使用上传识别。

---

## 五、本地预览（测试用）

如果只是想在自己电脑上先看看效果：

```bash
# 在 web-static 目录下
python serve.py
```

然后浏览器打开 `http://127.0.0.1:8090`

> 注意：不能直接双击 `index.html`，因为 ES module 和 WASM 需要 http 协议。

---

## 六、性能参考

| 设备 | 上传识别速度 | 实时识别帧率 |
|---|---|---|
| 普通笔记本（i5） | 约 1:1.5（10秒视频约15秒） | 8–12 次/秒 |
| 高性能台式机 | 约 1:1 | 15–20 次/秒 |
| 手机浏览器 | 较慢，建议用上传识别 | 3–6 次/秒 |

首次打开需要下载约 25 MB 资源（模型 + WASM），之后浏览器会缓存。

---

## 七、可识别的动作

双臂上举、单臂上举、双臂侧展、屈臂动作、摆臂动作、下蹲、弓步/分腿、并腿屈膝、站立/行进。

判定规则在 `js/classify.js` 中，可直接修改阈值调整灵敏度。
