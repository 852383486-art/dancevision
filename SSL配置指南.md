# HTTPS / SSL 证书配置指南

> 为什么要配？浏览器规定：**摄像头只能在 HTTPS 或 localhost 下使用**。
> 不配证书 → 学生能上传识别，但用不了实时识别。

---

## 先看结论：按你的情况选方案

| 你的部署方式 | 需要自己配证书吗 | 难度 |
|---|---|---|
| 对象存储（阿里云OSS/腾讯云COS） | ❌ 不用，自带 HTTPS | ⭐ 最简单 |
| GitHub Pages / Gitee Pages | ❌ 不用，自带 HTTPS | ⭐ 最简单 |
| 学校服务器 + 已有域名 | ✅ 需要配 | ⭐⭐ 中等 |
| 云服务器 + 宝塔面板 | ✅ 面板里一键申请 | ⭐⭐ 中等 |

**如果你的学校没有现成网站服务器，强烈建议直接用对象存储**，省掉所有证书麻烦。

---

## 方案 A：对象存储（推荐，无需配证书）

### 阿里云 OSS

1. 登录阿里云 → 对象存储 OSS → 创建 Bucket
   - 地域：选离学校近的
   - 读写权限：**公共读**
2. 上传 `web-static` 目录里的**全部文件**（保持目录结构）
3. Bucket 设置 → 静态页面 → 默认首页填 `index.html`
4. 拿到访问地址：`https://你的bucket名.oss-cn-地域.aliyuncs.com/index.html`
   - 阿里云 OSS 默认域名**自带 HTTPS**，可直接用
5. **设置 MIME 类型**：在 OSS 控制台为以下扩展名设置
   - `.mjs` → `text/javascript`
   - `.wasm` → `application/wasm`
   - `.task` → `application/octet-stream`

> 缺点：默认域名打开可能会下载而不是显示网页，建议绑定自定义域名（绑定后可申请免费证书）。

### 腾讯云 COS

流程类似：创建存储桶 → 开启静态网站 → 上传文件 → 默认域名自带 HTTPS。

---

## 方案 B：GitHub Pages / Gitee Pages（完全免费）

### GitHub Pages（自带 HTTPS，推荐）

1. 注册 GitHub 账号
2. 新建仓库，命名为 `dancevision`
3. 上传 `web-static` 里的全部文件到仓库根目录
4. 仓库 Settings → Pages → Source 选 `main` 分支 → Save
5. 等 1-2 分钟，访问 `https://你的用户名.github.io/dancevision/`

✅ GitHub Pages 自带 HTTPS，`mjs`/`wasm` 的 MIME 也默认正确，**什么都不用配**。

> 注意：国内访问 GitHub Pages 有时较慢或不稳定，课堂使用需提前测试。

---

## 方案 C：学校服务器 + 域名（自己配证书）

### 前提
- 有一个域名（学校一般有，如 `xxx.edu.cn`）
- 域名已解析到服务器 IP
- 服务器能开 80 和 443 端口

### 步骤一：安装 Nginx

**Ubuntu/Debian**：
```bash
sudo apt update
sudo apt install nginx -y
```

**CentOS/RHEL**：
```bash
sudo yum install nginx -y
```

### 步骤二：部署网站文件

```bash
# 创建目录
sudo mkdir -p /var/www/dancevision

# 上传 web-static 里的所有文件到这个目录
# （可以用 scp / WinSCP / 宝塔面板上传）

sudo chown -R www-data:www-data /var/www/dancevision
```

### 步骤三：配置 Nginx（先跑 HTTP）

创建 `/etc/nginx/conf.d/dancevision.conf`：

```nginx
server {
    listen 80;
    server_name dance.你的域名.com;   # 改成你的域名

    root /var/www/dancevision;
    index index.html;

    # ← 关键：MIME 类型，不配这个网页会白屏
    types {
        text/html               html htm;
        text/css                css;
        text/javascript         js mjs;
        application/wasm        wasm;
        application/octet-stream task;
        image/svg+xml           svg;
        image/png               png;
        image/jpeg              jpg jpeg;
    }

    location / {
        try_files $uri $uri/ =404;
    }
}
```

测试并重载：
```bash
sudo nginx -t
sudo systemctl reload nginx
```

此时用 `http://dance.你的域名.com` 应该能打开（实时识别不可用）。

### 步骤四：申请免费证书（Let's Encrypt）

**方法 1：certbot 一键搞定（推荐）**

```bash
# 安装 certbot
sudo apt install certbot python3-certbot-nginx -y    # Ubuntu/Debian
# 或
sudo yum install certbot python3-certbot-nginx -y    # CentOS

# 自动申请证书并修改 Nginx 配置
sudo certbot --nginx -d dance.你的域名.com

# 按提示输入邮箱，同意条款，选择「重定向 HTTP 到 HTTPS」
```

certbot 会自动：
- 申请证书
- 修改 Nginx 配置加 443 端口和证书路径
- 配置 HTTP 自动跳转 HTTPS
- 设置证书自动续期（每 90 天）

验证续期：
```bash
sudo certbot renew --dry-run
```

**方法 2：手动配置（如果 certbot 不可用）**

申请证书：
```bash
sudo certbot certonly --webroot -w /var/www/dancevision -d dance.你的域名.com
```

证书路径：
- 证书：`/etc/letsencrypt/live/dance.你的域名.com/fullchain.pem`
- 私钥：`/etc/letsencrypt/live/dance.你的域名.com/privkey.pem`

修改 Nginx 配置：
```nginx
server {
    listen 80;
    server_name dance.你的域名.com;
    return 301 https://$host$request_uri;   # HTTP 自动跳转
}

server {
    listen 443 ssl;
    http2 on;
    server_name dance.你的域名.com;

    ssl_certificate     /etc/letsencrypt/live/dance.你的域名.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/dance.你的域名.com/privkey.pem;
    ssl_protocols       TLSv1.2 TLSv1.3;
    ssl_ciphers         HIGH:!aNULL:!MD5;

    root /var/www/dancevision;
    index index.html;

    types {
        text/html               html htm;
        text/css                css;
        text/javascript         js mjs;
        application/wasm        wasm;
        application/octet-stream task;
        image/svg+xml           svg;
        image/png               png;
        image/jpeg              jpg jpeg;
    }

    location / {
        try_files $uri $uri/ =404;
    }
}
```

重载：
```bash
sudo nginx -t && sudo systemctl reload nginx
```

---

## 方案 D：宝塔面板（适合不熟悉命令行的老师）

1. 服务器安装宝塔面板：`https://www.bt.cn`
2. 登录面板 → 网站 → 添加站点 → 填域名 → 自动创建
3. 把 `web-static` 文件上传到站点根目录
4. 站点设置 → **SSL** → 选择 **Let's Encrypt** → 勾选域名 → 申请
5. 开启「强制HTTPS」
6. 站点设置 → 配置文件，在 `server {}` 里加 MIME 配置（参考方案 C 第三步）

宝塔会自动处理证书申请和续期，全程点鼠标。

---

## 常见问题

**Q：申请证书时提示域名验证失败？**
- 确认域名已解析到服务器 IP（`ping 域名` 看看）
- 确认服务器 80 端口未被防火墙挡住
- 确认 Nginx 正在运行

**Q：配置完 HTTPS 后网页白屏？**
99% 是 MIME 类型没配对。打开浏览器 F12 → Console，如果看到
`Failed to load module script: Expected a JavaScript module script but the server responded with a MIME type of "text/plain"`
就是这个问题，回去补 `types { text/javascript js mjs; }` 配置。

**Q：实时识别提示无法打开摄像头？**
- 地址栏必须是 `https://`（有锁图标）
- 学生需要点浏览器弹窗里的「允许」
- 如果用了 `http://`，实时识别必然失败，这是浏览器限制

**Q：证书 90 天后过期怎么办？**
certbot 会自动续期。手动检查：`sudo certbot renew --dry-run`

**Q：没有域名怎么办？**
用方案 A 对象存储或方案 B GitHub Pages，它们自带 HTTPS 域名，不用自己配证书。

**Q：能不能用自签名证书？**
技术上可以，但学生浏览器会显示「不安全」警告，需要手动点「继续访问」，每台电脑都要点一次，体验很差，不推荐课堂使用。

---

## 最简单的选择（给赶时间的老师）

**没有服务器** → 用阿里云 OSS 对象存储，自带 HTTPS，半小时搞定
**有服务器但没有域名** → freenom 免费域名 / 学校信息中心申请二级域名
**有服务器有域名** → 装宝塔面板，点几下申请 Let's Encrypt
