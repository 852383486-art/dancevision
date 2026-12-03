# -*- coding: utf-8 -*-
# 一键发布到 GitHub Pages
# 用法：双击「发布到GitHub.bat」

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Write-Host '============================================' -ForegroundColor Cyan
Write-Host '  发布到 GitHub Pages' -ForegroundColor Cyan
Write-Host '============================================' -ForegroundColor Cyan
Write-Host ''

# ---------- 1. 收集信息 ----------
$user = Read-Host 'GitHub 用户名'
if ([string]::IsNullOrWhiteSpace($user)) {
    Write-Host '用户名不能为空' -ForegroundColor Red
    pause; exit 1
}

$repo = Read-Host '仓库名（直接回车用 dancevision）'
if ([string]::IsNullOrWhiteSpace($repo)) { $repo = 'dancevision' }

Write-Host ''
Write-Host '需要 Personal Access Token（访问令牌）：' -ForegroundColor Yellow
Write-Host '  1. 打开 https://github.com/settings/tokens'
Write-Host '  2. Generate new token (classic)'
Write-Host '  3. 勾选 repo 权限，有效期选 30 天'
Write-Host '  4. 生成后复制，粘贴到下面（输入时不会显示）'
Write-Host ''
$sec = Read-Host 'Personal Access Token' -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
$token = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)

if ([string]::IsNullOrWhiteSpace($token)) {
    Write-Host '令牌不能为空' -ForegroundColor Red
    pause; exit 1
}

$headers = @{
    'Authorization' = "token $token"
    'Accept'        = 'application/vnd.github+json'
    'User-Agent'    = 'dancevision-deploy'
}

# ---------- 2. 创建仓库 ----------
Write-Host ''
Write-Host '[1/4] 创建 GitHub 仓库…' -ForegroundColor Cyan
try {
    $body = @{
        name        = $repo
        description = '舞蹈动作识别工具（浏览器端 MediaPipe）'
        public      = $true
        has_issues  = $false
        has_wiki    = $false
    } | ConvertTo-Json

    Invoke-RestMethod -Uri 'https://api.github.com/user/repos' -Method Post `
        -Headers $headers -Body $body -ContentType 'application/json' | Out-Null
    Write-Host '  仓库创建成功' -ForegroundColor Green
}
catch {
    $msg = $_.Exception.Message
    if ($msg -match '422') {
        Write-Host '  仓库已存在，继续使用现有仓库' -ForegroundColor Yellow
    }
    else {
        Write-Host "  创建失败：$msg" -ForegroundColor Red
        Write-Host '  请检查：用户名是否正确、令牌是否有 repo 权限' -ForegroundColor Red
        pause; exit 1
    }
}

# ---------- 3. 提交并推送 ----------
Write-Host '[2/4] 提交代码…' -ForegroundColor Cyan
Set-Location $PSScriptRoot

if (-not (Test-Path '.git')) {
    git init | Out-Null
    git branch -M main 2>$null
}

git config user.name $user
git config user.email "$user@users.noreply.github.com"
git add -A
git commit -m 'DanceVision web app' 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) { Write-Host '  （无新增改动）' -ForegroundColor DarkGray }

Write-Host '[3/4] 推送到 GitHub…' -ForegroundColor Cyan
$b64 = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes("x-access-token:$token"))

git remote remove origin 2>$null | Out-Null
git remote add origin "https://github.com/$user/$repo.git"

# 用 extraheader 认证，令牌不会写入 .git/config
git -c "http.extraheader=AUTHORIZATION: basic $b64" push -u origin main 2>&1 | Out-Null

if ($LASTEXITCODE -ne 0) {
    Write-Host ''
    Write-Host '  推送失败。常见原因：' -ForegroundColor Red
    Write-Host '  · 令牌权限不足（需要 repo 权限）' -ForegroundColor Red
    Write-Host '  · 网络无法访问 github.com' -ForegroundColor Red
    pause; exit 1
}
Write-Host '  推送成功' -ForegroundColor Green

# ---------- 4. 开启 Pages ----------
Write-Host '[4/4] 开启 GitHub Pages…' -ForegroundColor Cyan
try {
    $pb = @{ source = @{ branch = 'main'; path = '/' } } | ConvertTo-Json
    Invoke-RestMethod -Uri "https://api.github.com/repos/$user/$repo/pages" -Method Post `
        -Headers $headers -Body $pb -ContentType 'application/json' | Out-Null
    Write-Host '  Pages 已开启' -ForegroundColor Green
}
catch {
    Write-Host '  自动开启失败，请手动操作：' -ForegroundColor Yellow
    Write-Host "  https://github.com/$user/$repo/settings/pages" -ForegroundColor Yellow
    Write-Host '  Source 选 main 分支 / root 目录，然后 Save' -ForegroundColor Yellow
}

Write-Host ''
Write-Host '============================================' -ForegroundColor Green
Write-Host '  发布完成！' -ForegroundColor Green
Write-Host ''
Write-Host "  访问地址（首次需等 1-2 分钟构建）：" -ForegroundColor White
Write-Host "  https://$user.github.io/$repo/" -ForegroundColor Cyan
Write-Host ''
Write-Host '  把这个地址添加到学习通即可。' -ForegroundColor White
Write-Host '  建议配置自定义域名或测试访问速度。' -ForegroundColor White
Write-Host '============================================' -ForegroundColor Green
Write-Host ''
Write-Host '提示：令牌用完可在 https://github.com/settings/tokens 删除' -ForegroundColor DarkGray
pause
