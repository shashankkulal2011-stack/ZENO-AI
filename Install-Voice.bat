@echo off
rem Downloads the FREE offline wake-word engine (whisper.cpp + tiny English model, about 80 MB total) into .data\whisper
cd /d %~dp0
if not exist .data\whisper mkdir .data\whisper
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
 "$ErrorActionPreference='Stop'; $d='.data\whisper'; " ^
 "Write-Host 'Downloading whisper.cpp...'; Invoke-WebRequest -UseBasicParsing 'https://github.com/ggml-org/whisper.cpp/releases/latest/download/whisper-bin-x64.zip' -OutFile \"$d\w.zip\"; " ^
 "Expand-Archive -Force \"$d\w.zip\" $d; Remove-Item \"$d\w.zip\"; " ^
 "Get-ChildItem $d -Recurse -Include whisper-cli.exe,main.exe,*.dll | ForEach-Object { Copy-Item $_.FullName $d -Force -ErrorAction SilentlyContinue }; " ^
 "Write-Host 'Downloading tiny English model...'; Invoke-WebRequest -UseBasicParsing 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.en.bin' -OutFile \"$d\ggml-tiny.en.bin\"; Write-Host 'DONE'"
if errorlevel 1 (echo FAILED. Check your internet and try again. & pause & exit /b 1)
echo Voice engine installed. Restart ZENO, then turn on Wake word in Settings.
pause
