param([Parameter(Mandatory)][string]$PlatformJar,[Parameter(Mandatory)][string]$Aapt2,[Parameter(Mandatory)][string]$DexJar,[Parameter(Mandatory)][string]$ApksigJar,[Parameter(Mandatory)][string]$JdkBin)
$ErrorActionPreference='Stop'
$source=Resolve-Path "$PSScriptRoot/../../host5/composition/android"
$root=Resolve-Path "$PSScriptRoot/../../../tests/artifacts/renewal44/graphics"
$out=New-Item -ItemType Directory "$root/probe-$([Guid]::NewGuid().ToString('N'))"
Copy-Item "$source/build.ps1","$source/SignTestApk.java","$PSScriptRoot/ProbeActivity.java" -Destination $out
(Get-Content "$source/AndroidManifest.xml" -Raw).Replace('org.dolui.host5.neutralprobe','org.dolui.renewal44.gfxprobe').Replace('Host5 Neutral Probe','SW 44 Graphics') | Set-Content -Encoding utf8 "$out/AndroidManifest.xml"
try {
 & "$out/build.ps1" @PSBoundParameters -Page "$root/index.html" -Output "$out/build"
} finally {
 if(Test-Path -LiteralPath "$out/build/key.p12"){Remove-Item -LiteralPath "$out/build/key.p12"}
}
