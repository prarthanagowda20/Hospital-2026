$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$NodeDir = "C:\Users\WCT\AppData\Local\Programs\nodejs"
if (Test-Path $NodeDir) {
    $env:Path = "$NodeDir;" + $env:Path
}

Write-Host "Starting AegisMed 3D Smart Hospital Backend (FastAPI on :8000)..." -ForegroundColor Cyan
$BackendCmd = "cd `"$RootDir\backend`"; .\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000"
Start-Process powershell -ArgumentList "-NoExit", "-Command", $BackendCmd

Write-Host "Starting AegisMed 3D Smart Hospital Frontend (Vite on :5173)..." -ForegroundColor Green
$FrontendCmd = "`$env:Path = `"$NodeDir;`" + `$env:Path; cd `"$RootDir\frontend`"; npm.cmd run dev"
Start-Process powershell -ArgumentList "-NoExit", "-Command", $FrontendCmd

Write-Host "Launched! Open http://127.0.0.1:5173 in your browser." -ForegroundColor Yellow
