param([string]$Support = $env:AC_API_DEVKIT_DIR, [int]$DeveloperId = 1, [int]$LocalId = 1)
$ErrorActionPreference = 'Stop'
if (!$Support) { throw 'Specify -Support with the DevKit 30.3000 Support directory.' }
$Support=(Resolve-Path $Support).Path
$build=Join-Path $PSScriptRoot 'build'
cmake -S $PSScriptRoot -B $build -G 'Visual Studio 17 2022' -A x64 "-DAC_API_DEVKIT_DIR=$Support" "-DARQON_DEVELOPER=$DeveloperId" "-DARQON_LOCAL=$LocalId"
if ($LASTEXITCODE) {throw 'Configuration failed'}
cmake --build $build --config Release
if ($LASTEXITCODE) {throw 'Compilation failed'}
$fixture=Join-Path $PSScriptRoot 'walls.json'
if (!(Test-Path $fixture)) {$fixture=Join-Path $PSScriptRoot '../../packages/bridge/walls.json'}
Get-Content -Raw $fixture | & "$build/Release/wall_test.exe"
if ($LASTEXITCODE) {throw 'Wall exchange test failed'}
Get-Item "$build/Release/Arqon.apx"
