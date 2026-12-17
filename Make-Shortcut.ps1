param([string]$Root)
$Root = (Resolve-Path $Root).Path
$exe = Join-Path $Root 'node_modules\electron\dist\electron.exe'
if (-not (Test-Path $exe)) { Write-Host 'electron.exe not found. Run Zeno.bat once first.'; exit 1 }
$lnkPath = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Zeno.lnk'
$ws = New-Object -ComObject WScript.Shell
$lnk = $ws.CreateShortcut($lnkPath)
$lnk.TargetPath = $exe
$lnk.Arguments = '"' + $Root + '"'
$lnk.WorkingDirectory = $Root
$lnk.IconLocation = (Join-Path $Root 'assets\zeno.ico')
$lnk.Description = 'Zeno AI'
$lnk.Save()
Write-Host "Created $lnkPath"
