param([string]$Support = $env:AC_API_DEVKIT_DIR, [int]$DeveloperId = 1, [int]$LocalId = 1)
$ErrorActionPreference = 'Stop'
if ($env:OS -ne 'Windows_NT') { throw 'Windows x64 is required' }
if (!$Support) { throw 'Specify -Support with the DevKit 30.3000 root or Support folder.' }
if (Test-Path -LiteralPath (Join-Path $Support 'Support/Inc/ACAPinc.h')) { $Support = Join-Path $Support 'Support' }
$Support=(Resolve-Path -LiteralPath $Support).Path
foreach ($part in @('Inc/ACAPinc.h','../Examples/Element_Test/Tools/CMakeCommon.cmake','../VersionAndBuildNumber.txt')) {
    if (!(Test-Path -LiteralPath (Join-Path $Support $part))) { throw "Incomplete DevKit. Missing $part" }
}
$version=Get-Content -Raw (Join-Path $Support '../VersionAndBuildNumber.txt')
if ($version -notmatch 'API_MAINVERSION\s+"30"' -or $version -notmatch 'AC_BUILD_NUMBER\s+"3000"') { throw 'Expected DevKit 30.3000' }
if ($DeveloperId -lt 1 -or $LocalId -lt 1) { throw 'Use positive numeric IDs' }
if ($DeveloperId -eq 1 -or $LocalId -eq 1) { Write-Warning 'Development identifiers. Do not distribute this build.' }
foreach ($tool in @('node','cmake','python')) { Get-Command $tool -ErrorAction Stop | Out-Null }
$build=Join-Path $PSScriptRoot 'build'
cmake -S $PSScriptRoot -B $build -G 'Visual Studio 17 2022' -A x64 "-DAC_API_DEVKIT_DIR=$Support" "-DARQON_DEVELOPER=$DeveloperId" "-DARQON_LOCAL=$LocalId"
if ($LASTEXITCODE) {throw 'Configuration failed'}
cmake --build $build --config Release --clean-first
if ($LASTEXITCODE) {throw 'Compilation failed'}
$fixture=Join-Path $PSScriptRoot 'walls.json'
if (!(Test-Path $fixture)) {$fixture=Join-Path $PSScriptRoot '../../packages/bridge/walls.json'}
$result=Get-Content -Raw $fixture | & "$build/Release/wall_test.exe"
if ($LASTEXITCODE) {throw 'Wall exchange test failed'}
$apx=Join-Path $build 'Release/Arqon.apx'
$meta= & node "$PSScriptRoot/verify-apx.mjs" $apx
if ($LASTEXITCODE) {throw 'Invalid native build'}
$encoding=[Text.UTF8Encoding]::new($false)
[IO.File]::WriteAllText("$build/Release/build.json",$meta,$encoding)
[IO.File]::WriteAllText("$build/Release/wall-test.json",($result -join [Environment]::NewLine),$encoding)
Get-Item $apx
