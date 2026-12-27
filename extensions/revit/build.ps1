param([string]$RevitDir = "$env:ProgramFiles\Autodesk\Revit 2027")
$ErrorActionPreference='Stop'
foreach($name in 'RevitAPI.dll','RevitAPIUI.dll'){
  if (!(Test-Path (Join-Path $RevitDir $name))) {throw "Missing Revit 2027 reference $name"}
}
dotnet run --project "$PSScriptRoot/tests/Tests.csproj" -- "$PSScriptRoot/demo.json"
if($LASTEXITCODE){throw 'Profile tests failed'}
dotnet build "$PSScriptRoot/Arqon.Revit.csproj" -c Release "-p:RevitDir=$RevitDir"
if($LASTEXITCODE){throw 'Build failed'}
Get-Item "$PSScriptRoot/bin/Release/net10.0-windows/Arqon.Revit.dll"
