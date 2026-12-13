param(
 [Parameter(Mandatory)][string]$PlatformJar,
 [Parameter(Mandatory)][string]$Aapt2,
 [Parameter(Mandatory)][string]$DexJar,
 [Parameter(Mandatory)][string]$ApksigJar,
 [Parameter(Mandatory)][string]$JdkBin
)
$ErrorActionPreference='Stop'
$root=(Resolve-Path "$PSScriptRoot/../../../..").Path
$out=(Resolve-Path "$root/tests/artifacts/renewal44/frameworks/round2").Path
$shell="$root/prototypes/host5/composition/android"
$copy=Join-Path $out ("shell-"+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $copy | Out-Null
foreach($file in 'AndroidManifest.xml','ProbeActivity.java','SignTestApk.java','build.ps1'){
 $text=[IO.File]::ReadAllText("$shell/$file").Replace('org.dolui.host5.neutralprobe','org.dolui.renewal44.svprobe').Replace('Host5 Neutral Probe','Renewal44 Neutral Probe')
 [IO.File]::WriteAllText("$copy/$file",$text)
}
try{
 & "$copy/build.ps1" @PSBoundParameters -Page "$out/index.html" -Output "$copy/build"
 & $Aapt2 dump badging "$copy/build/probe.apk" | Select-String '^package:|^uses-permission:|^launchable-activity:'
 Move-Item -LiteralPath "$copy/build/probe.apk" -Destination "$out/round2.apk"
}finally{
 if((Split-Path (Resolve-Path -LiteralPath $copy).Path -Parent) -ne $out -or (Split-Path $copy -Leaf) -notmatch '^shell-[0-9a-f]{32}$'){throw 'Unexpected output path'}
 Remove-Item -LiteralPath $copy -Recurse -Force
}
