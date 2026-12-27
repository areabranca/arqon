param([string]$Assembly = (Join-Path $PSScriptRoot 'Arqon.Revit.dll'))
$ErrorActionPreference = 'Stop'
if (Get-Process Revit -ErrorAction SilentlyContinue) {throw 'Close Revit before installing.'}
if (!(Test-Path -LiteralPath $Assembly -PathType Leaf)) {throw 'Missing DLL. See README.md for source builds.'}
$folder = Join-Path $env:APPDATA 'Autodesk\Revit\Addins\2027'
$manifest = Join-Path $folder 'Arqon.addin'
$dir = Join-Path $folder 'Arqon-RC1810'
if ((Test-Path $manifest) -or (Test-Path $dir)) {throw 'Existing Arqon installation. Back it up and remove it first.'}
[xml]$xml=Get-Content -Raw (Join-Path $PSScriptRoot 'Arqon.addin')
New-Item -ItemType Directory -Path $dir | Out-Null
$dll=Join-Path $dir 'Arqon.Revit.dll'
Copy-Item -LiteralPath $Assembly -Destination $dll
foreach($command in $xml.RevitAddIns.AddIn) { $command.Assembly=$dll }
$xml.Save($manifest)
Write-Output "Installed for the current user at $manifest"
