# Usage:  .\tests\admin-api-tests.ps1 [-Base https://<deployment>.vercel.app]
param([string]$Base = '')

$ErrorActionPreference = 'Stop'
if (-not $Base) {
  $Base = if ($env:ROOVEKA_API_BASE) { $env:ROOVEKA_API_BASE } else { 'http://localhost:8000' }
}
$Base = $Base.TrimEnd('/')
Write-Host "Target: $Base" -ForegroundColor Cyan
$tmp = Join-Path $env:TEMP 'rooveka-api-test'
New-Item -ItemType Directory -Path $tmp -Force | Out-Null
$tok = '1'
$pass = 0; $fail = 0
function Check($cond, $label, $detail = '') {
  if ($cond) { $script:pass++; Write-Host "  PASS $label" -ForegroundColor Green }
  else { $script:fail++; Write-Host "  FAIL $label $detail" -ForegroundColor Red }
}
function Api([string]$Method, [string]$Path, [string]$BodyJson = $null, [string]$OutFile = "$tmp\r.json") {
  $args = @('-s', '-o', $OutFile, '-w', '%{http_code}', '-X', $Method, "$base$Path",
            '-H', 'Accept: application/json', '-H', "Authorization: Bearer $tok")
  if ($BodyJson) {
    $bf = "$tmp\body.json"
    [System.IO.File]::WriteAllText($bf, $BodyJson)
    $args += @('-H', 'Content-Type: application/json', '--data-binary', "@$bf")
  }
  $code = & curl.exe @args
  $raw = ''
  if (Test-Path $OutFile) { $raw = Get-Content $OutFile -Raw }
  $json = $null
  if ($raw) { $json = $raw | ConvertFrom-Json -ErrorAction SilentlyContinue }
  return @{ code = [int]$code; json = $json; raw = $raw }
}

Write-Host "`n== Create test product ==" -ForegroundColor Cyan
$sizesJson = '[{"label":"100g","price":199,"isPopular":true},{"label":"250g","price":399,"isPopular":false}]'
$sizesFile = "$tmp\sizes.json"
[System.IO.File]::WriteAllText($sizesFile, $sizesJson)
# PS 5.1 mangles embedded quotes in native args — send JSON sizes from a file (curl '<' = field value, not upload)
$uniq = 'zeta-' + (Get-Date -Format 'mmssff')
$createArgs = @('-s', '-o', "$tmp\create.json", '-w', '%{http_code}', '-X', 'POST',
  "$base/api/admin/products/create.php", '-H', "Authorization: Bearer $tok",
  '--form-string', 'name=Zeta Test Bar', '--form-string', "slug=$uniq",
  '--form-string', 'description=Temporary product for API verification',
  '--form-string', 'price=199', '--form-string', 'category_id=1', '--form-string', 'stock_quantity=25',
  '--form-string', "sku=$uniq", '--form-string', 'status=Active', '--form-string', 'tags=test',
  '-F', "sizes=<$sizesFile")
$code = & curl.exe @createArgs
$created = (Get-Content "$tmp\create.json" -Raw) | ConvertFrom-Json
Check ($code -eq 201 -and $created.productId) "create product 201" "(code $code, $(Get-Content "$tmp\create.json" -Raw))"
$testId = $created.productId
if (-not $testId) { Write-Host "Cannot continue without test product"; exit 1 }

Write-Host "`n== Single price update + history ==" -ForegroundColor Cyan
$r = Api PUT '/api/products.php' "{`"id`":`"$testId`",`"sizeLabel`":`"100g`",`"price`":189}"
Check ($r.code -eq 200 -and $r.json.newPrice -eq 189) "price 199 -> 189" $r.raw
$r = Api GET '/api/admin/prices.php'
$hist = @($r.json.history) | Where-Object { $_.productId -eq $testId }
Check (@($hist).Count -ge 1 -and $hist[0].oldPrice -eq 199 -and $hist[0].newPrice -eq 189) "history recorded (199->189)" ($hist[0] | ConvertTo-Json -Compress)

Write-Host "`n== Bulk +10% on test product ==" -ForegroundColor Cyan
$r = Api POST '/api/admin/prices.php' "{`"mode`":`"percent`",`"value`":10,`"productIds`":[`"$testId`"]}"
Check ($r.code -eq 200 -and $r.json.updated -eq 2) "bulk +10% updated 2 sizes" $r.raw
$r = Api GET '/api/admin/prices.php'
$prod = @($r.json.products) | Where-Object { $_.id -eq $testId }
$p100 = @($prod.sizes) | Where-Object { $_.label -eq '100g' }
$p250 = @($prod.sizes) | Where-Object { $_.label -eq '250g' }
Check ($p100.price -eq 207.9 -and $p250.price -eq 438.9) "prices now 207.90 / 438.90" "got $($p100.price) / $($p250.price)"

Write-Host "`n== Category update ==" -ForegroundColor Cyan
$r = Api PUT '/api/products.php' "{`"action`":`"update`",`"id`":`"$testId`",`"categoryId`":2,`"sku`":`"ZETA-TEST-2`"}"
Check ($r.code -eq 200) "action update categoryId+sku" $r.raw
$r = Api GET '/api/products.php?admin=1'
$prod = @($r.json) | Where-Object { $_.id -eq $testId }
Check ($prod.categoryId -eq 2 -and $prod.category -eq 'Hot Chocolate' -and $prod.sku -eq 'ZETA-TEST-2') "category synced + categoryId exposed" "cat=$($prod.category) id=$($prod.categoryId) sku=$($prod.sku)"

Write-Host "`n== Status toggle + delete guards ==" -ForegroundColor Cyan
$r = Api PUT '/api/products.php' "{`"id`":`"$testId`",`"status`":`"Inactive`"}"
Check ($r.code -eq 200) "deactivate" $r.raw
$r = Api DELETE '/api/products.php' "{`"id`":`"$testId`"}"
Check ($r.code -eq 200 -and $r.json.deleted -eq 1) "delete inactive product" $r.raw
$r = Api GET '/api/products.php?admin=1'
$gone = @($r.json) | Where-Object { $_.id -eq $testId }
Check ($null -eq $gone) "product gone from admin list" ""
$r = Api DELETE '/api/products.php' "{`"id`":`"does-not-exist`"}"
Check ($r.code -eq 404) "delete unknown -> 404" "(code $($r.code))"

Write-Host "`n== Inventory adjust ==" -ForegroundColor Cyan
$r = Api GET '/api/admin/inventory.php'
Check ($r.code -eq 200 -and $r.json.summary -and $r.json.summary.totalSold -ge 0) "inventory summary intact" $r.raw
$r = Api POST '/api/admin/inventory.php' "{`"itemId`":`"rooveka-70-dark`",`"itemType`":`"product`",`"stockQty`":99}"
Check ($r.code -eq 200 -and $r.json.item.stockQty -eq 99) "set stock 99 (unchanged)" $r.raw

Write-Host "`n== Guard: bulk price invalid ==" -ForegroundColor Cyan
$r = Api POST '/api/admin/prices.php' "{`"mode`":`"percent`",`"value`":150}"
Check ($r.code -eq 400) "percent >100 rejected" "(code $($r.code))"

Write-Host "`nRESULT: $pass passed, $fail failed" -ForegroundColor $(if ($fail -eq 0) { 'Green' } else { 'Red' })
exit $fail

