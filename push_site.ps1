param([Parameter(Mandatory=$true)][string]$Token, [string]$Repo = 'hank0408-07/fund-predict-dist')
# Push the whole static site to the target repo's main branch via GitHub Contents API
$ErrorActionPreference='Stop'
$repo=$Repo
$root=Split-Path -Parent $MyInvocation.MyCommand.Path
$files=@('index.html','app.html','my.html','outlook.html','rank.html','xhq.html','ai.html','crypto.html','weather.html','desktop.html','dsh-lab.html','transcribe.html','coi-sw.js','src/data.js','src/app.js','src/flowdata.js','src/realtime.js','src/style.css','src/pro.css','src/pro.js','src/guard.js','src/intro.js','src/search.js','src/futures.js','src/crypto.js','src/xhq-ai.js','src/lab.js')
$h=@{'User-Agent'='dsh-agent';'Authorization'=('Bearer '+$Token);'Accept'='application/vnd.github+json'}
foreach($path in $files){
  $local=Join-Path $root ($path -replace '/','\')
  if(-not (Test-Path $local)){ Write-Output ('SKIP missing local: '+$local); continue }
  $bytes=[IO.File]::ReadAllBytes($local)
  $b64=[Convert]::ToBase64String($bytes)
  $sha=$null
  try{ $sha=(Invoke-RestMethod -Uri "https://api.github.com/repos/$repo/contents/$path" -Headers $h).sha }catch{ $sha=$null }
  $msg='deploy: sync site to fund-predict-dist ('+$path+')'
  if($sha){ $body=@{message=$msg;content=$b64;sha=$sha}|ConvertTo-Json }
  else{ $body=@{message=$msg;content=$b64}|ConvertTo-Json }
  try{
    $r=Invoke-RestMethod -Method Put -Uri "https://api.github.com/repos/$repo/contents/$path" -Headers $h -Body $body
    Write-Output ('PUSHED '+$path+' commit='+$r.commit.sha)
  }catch{ Write-Output ('FAILED '+$path+' '+$_.Exception.Message) }
}
Write-Output 'DONE. GitHub Pages usually updates in 1-2 minutes.'
