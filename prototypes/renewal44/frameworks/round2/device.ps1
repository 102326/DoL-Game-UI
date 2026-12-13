param([Parameter(Mandatory)][string]$Adb,[Parameter(Mandatory)][string]$Serial,[Parameter(Mandatory)][string]$Sha256)
$ErrorActionPreference='Stop'
$pkg='org.dolui.renewal44.svprobe'
$out=(Resolve-Path "$PSScriptRoot/../../../../tests/artifacts/renewal44/frameworks/round2").Path
$apk=Join-Path $out 'round2.apk'
$log=Join-Path $out 'device.jsonl'
if(Test-Path -LiteralPath $log){throw 'Existing device record. Keep it intact.'}
if((Get-FileHash -LiteralPath $apk).Hash -ne $Sha256){throw 'APK identity mismatch'}
function Assert-IdleTablet {
 $power=& $Adb -s $Serial shell dumpsys power
 $screen=& $Adb -s $Serial shell dumpsys window policy
 $focus=& $Adb -s $Serial shell dumpsys window | Select-String 'mCurrentFocus='
 if(!($power -match 'mWakefulness=Awake') -or !($screen -match '^\s*showing=false') -or "$focus" -notmatch 'com.miui.home/'){throw 'Tablet locked or busy'}
}
function Assert-Absent {
 $result=& $Adb -s $Serial shell pm list packages -u $pkg
 if($LASTEXITCODE -ne 0 -or $result){throw 'Package occupied or device unavailable'}
}
Assert-IdleTablet
Assert-Absent
if((& $Adb -s $Serial shell am get-current-user) -ne '0'){throw 'Unexpected user'}
$provider=(& $Adb -s $Serial shell dumpsys webviewupdate | Select-String 'Current WebView package').Line.Trim()
$installed=& $Adb -s $Serial install --user 0 -R $apk
if($LASTEXITCODE -ne 0 -or $installed -notcontains 'Success'){throw "Install stopped: $installed"}
try{
 Assert-IdleTablet
 $path=(& $Adb -s $Serial shell pm path $pkg) -replace '^package:',''
 if(!$path -or ((& $Adb -s $Serial shell sha256sum $path) -split ' ')[0] -ne $Sha256){throw 'Device hash mismatch'}
 @{apk=$Sha256;provider=$provider;html=(Get-FileHash "$out/index.html").Hash} | ConvertTo-Json -Compress | Set-Content -Encoding utf8 $log
 Assert-IdleTablet
 & $Adb -s $Serial shell am start -W -n "$pkg/.ProbeActivity" | Select-String 'Status:'
 $appId=& $Adb -s $Serial shell pidof $pkg
 if(!$appId -or $appId -notmatch '^\d+$'){throw 'No owned process'}
 $seen=0
 for($i=0;$i -lt 65;$i++){
 Start-Sleep -Milliseconds 750
 $lines=@(& $Adb -s $Serial logcat -d "--pid=$appId" -v raw -s 'Host5Probe:I' | Where-Object {$_ -match '^SW41 \{'})
 foreach($line in ($lines | Select-Object -Skip $seen)){
 $json=$line.Substring(5)
 $json | Add-Content -Encoding utf8 $log
 $json.Substring(0,[Math]::Min(88,$json.Length))
 $record=$json|ConvertFrom-Json
 $seen++
 if($record.error){throw $record.error}
 if($record.done){return}
 }
 $fg=& $Adb -s $Serial shell dumpsys window | Select-String 'mCurrentFocus='
 if("$fg" -notmatch [regex]::Escape($pkg)){throw 'Foreground changed'}
 }
 throw 'No completion signal'
}finally{
 & $Adb -s $Serial shell am force-stop $pkg
 & $Adb -s $Serial uninstall $pkg
 Assert-Absent
 if((& $Adb -s $Serial shell pidof $pkg)){throw 'Process remains'}
 'Verified package and process absent. No forwarding used.'
}
