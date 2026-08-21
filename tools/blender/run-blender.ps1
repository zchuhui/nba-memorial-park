param(
    [Parameter(Mandatory = $true)]
    [string]$Script,
    [string[]]$Arguments = @()
)

$projectRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$vendorRoot = Join-Path $projectRoot "tools\vendor"
$blender = Join-Path $vendorRoot "blender-5.2.0-windows-x64\blender.exe"

if (-not (Test-Path -LiteralPath $blender)) {
    throw "Blender portable runtime is missing: $blender"
}

$env:BLENDER_USER_CONFIG = Join-Path $vendorRoot "blender-profile\config"
$env:BLENDER_USER_SCRIPTS = Join-Path $vendorRoot "blender-profile\scripts"
$env:BLENDER_USER_DATAFILES = Join-Path $vendorRoot "blender-profile\datafiles"
$env:BLENDER_USER_EXTENSIONS = Join-Path $vendorRoot "blender-profile\extensions"

$scriptPath = Resolve-Path (Join-Path $projectRoot $Script)
& $blender --background --python-exit-code 1 --python $scriptPath -- @Arguments
exit $LASTEXITCODE
