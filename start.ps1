param([int]$Port=8000)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if (-not (Test-Path '.venv/Scripts/python.exe')) { python -m venv .venv }
$python = Join-Path $PSScriptRoot '.venv/Scripts/python.exe'
& $python -m pip install -r requirements.txt
if ($LASTEXITCODE -ne 0) { throw '依赖安装失败' }
if (-not $env:O4_RESET_TOKEN) { $env:O4_RESET_TOKEN = [guid]::NewGuid().ToString('N') }
if (-not $env:STYLE_SLOT_ADMIN_TOKEN) { $env:STYLE_SLOT_ADMIN_TOKEN = [guid]::NewGuid().ToString('N') }
& $python scripts/prepare_data.py
if ($LASTEXITCODE -ne 0) { throw '请先准备官方资料包，见 README' }
Write-Host '管理和 reset token 已从环境读取或为当前终端生成；请在此终端读取环境变量供本地联调。'
& $python -m backend.server --port $Port
