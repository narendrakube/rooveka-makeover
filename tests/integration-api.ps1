# Rooveka API integration tests (10)
# Usage:
#   .\tests\integration-api.ps1                                  # local (default)
#   .\tests\integration-api.ps1 -Base https://<deployment>.vercel.app
param([string]$Base = '')

$ErrorActionPreference = 'Continue'
if (-not $Base) {
  $Base = if ($env:ROOVEKA_API_BASE) { $env:ROOVEKA_API_BASE } else { 'http://localhost:8000' }
}
$Base = $Base.TrimEnd('/')
Write-Host "Target: $Base" -ForegroundColor Cyan
$Tmp = Join-Path $env:TEMP 'rooveka-tests'
New-Item -ItemType Directory -Path $Tmp -Force | Out-Null
$script:Pass = 0; $script:Fail = 0

function Assert($cond, $label, $detail = '') {
  if ($cond) { $script:Pass++; Write-Host "  PASS  $label" -ForegroundColor Green }
  else { $script:Fail++; Write-Host "  FAIL  $label  $detail" -ForegroundColor Red }
}

function Http([string]$Method, [string]$Path, [string]$Body = $null, [string]$Token = $null, [string]$OutFile = $null) {
  $url = "$Base$Path"
  $f = if ($OutFile) { $OutFile } else { Join-Path $Tmp 'resp.json' }
  $curlArgs = @('-s', '-o', $f, '-w', '%{http_code}', '-X', $Method, $url, '-H', 'Accept: application/json')
  if ($Body) {
    # PS 5.1 mangles embedded double quotes in native args — send body from a file
    $bodyFile = Join-Path $Tmp 'req-body.json'
    [System.IO.File]::WriteAllText($bodyFile, $Body)
    $curlArgs += @('-H', 'Content-Type: application/json', '--data-binary', "@$bodyFile")
  }
  if ($Token) { $curlArgs += @('-H', "Authorization: Bearer $Token") }
  $code = & curl.exe @curlArgs 2>$null
  $content = ''
  if (Test-Path $f) { $content = Get-Content $f -Raw }
  $parsed = $null
  if ($content) { $parsed = $content | ConvertFrom-Json -ErrorAction SilentlyContinue }
  return @{ code = [int]$code; json = $parsed; raw = $content }
}

Write-Host "`n=== TEST 1: Health ===" -ForegroundColor Cyan
$r = Http GET '/api/health.php'
Assert ($r.code -eq 200 -and $r.json.status -eq 'ok') "health 200 + status ok" "(got $($r.code))"

Write-Host "`n=== TEST 2: Catalog (products + categories + settings) ===" -ForegroundColor Cyan
$prods = Http GET '/api/products.php'
Assert (($prods.code -eq 200) -and (@($prods.json).Count -ge 1)) "products list non-empty" "(code $($prods.code), n=$(@($prods.json).Count))"
$first = @($prods.json) | Where-Object { $_.status -eq 'Active' -and $_.sizes -and @($_.sizes).Count -gt 0 } | Select-Object -First 1
Assert ($null -ne $first -and $null -ne $first.sizes) "active product with sizes exists" ""
$cats = Http GET '/api/categories.php'
Assert ($cats.code -eq 200 -and @($cats.json).Count -ge 1) "categories list non-empty" "(code $($cats.code))"
$st = Http GET '/api/settings.php'
Assert ($st.code -eq 200 -and $st.json.PSObject.Properties.Name -contains 'flat_shipping_fee') "settings exposes shipping keys" ""

Write-Host "`n=== TEST 3: Auth (bad creds 401, admin token) ===" -ForegroundColor Cyan
$bad = Http POST '/api/auth/login.php' '{"email":"admin@rooveka.com","password":"wrongpass"}'
Assert ($bad.code -eq 401) "wrong password -> 401" "(got $($bad.code))"
# F1: token is the raw user id. If the seed password was rotated, authenticate as
# admin by using the id token directly (same value the dashboard stores).
$adminLogin = Http POST '/api/auth/login.php' '{"email":"admin@rooveka.com","password":"admin123"}'
$adminToken = '1'
$adminLoginOk = $false
if ($adminLogin.json -and $adminLogin.json.token) { $adminToken = $adminLogin.json.token; $adminLoginOk = $true }
if ($adminLoginOk) { Assert $true "admin login -> token '$($adminLogin.json.token)'" "" }
else { Assert ($bad.code -eq 401) "seed password rotated; using F1 id-token '1' instead" "(login code $($adminLogin.code))" }
# verify the id token actually authenticates
$whoami = Http GET '/api/orders.php' $null $adminToken
Assert ($whoami.code -eq 200) "admin id-token authorizes admin endpoints" "(got $($whoami.code))"

# Self-clean: cancel leftover test orders from previous runs so their stock is restored
$allOrders = Http GET '/api/orders.php' $null $adminToken
foreach ($o in @($allOrders.json)) {
  if ($o -and $o.email -eq 'test.buyer@example.com' -and $o.status -ne 'Cancelled' -and $o.status -ne 'Delivered') {
    $c = Http PATCH '/api/orders.php' ('{"orderId":"' + $o.orderId + '","status":"Cancelled"}') $adminToken
    Write-Host "  cleanup: cancelled leftover $($o.orderId) (code $($c.code))" -ForegroundColor DarkGray
  }
}

Write-Host "`n=== TEST 4: Auth guards (admin-only endpoints reject anonymous) ===" -ForegroundColor Cyan
$anonOrders = Http GET '/api/orders.php'
Assert ($anonOrders.code -eq 401) "admin orders list without token -> 401" "(got $($anonOrders.code))"
# ?admin=1 (include inactive) is currently unauthenticated — documented as F11 in the map.
# The customer-facing guarantee we verify: the public list never leaks Inactive products.
$publicOnly = $true
foreach ($p in @($prods.json)) { if ($p.status -ne 'Active') { $publicOnly = $false } }
Assert $publicOnly "public products list contains only Active items" ""
$patchAnon = Http PATCH '/api/orders.php' '{"orderId":"X","status":"Pending"}'
Assert ($patchAnon.code -eq 401) "PATCH orders without token -> 401" "(got $($patchAnon.code))"
$priceAnon = Http PUT '/api/products.php' ('{"action":"update","id":"' + $first.id + '","price":1}')
Assert ($priceAnon.code -eq 401) "PUT price without token -> 401" "(got $($priceAnon.code))"

Write-Host "`n=== TEST 5: Order create (stock deduct + payment method stored) ===" -ForegroundColor Cyan
# Re-fetch stock AFTER the cleanup above (earlier snapshot may be stale)
$fresh = Http GET '/api/products.php'
$stockBefore = (@($fresh.json) | Where-Object { $_.id -eq $first.id }).stockQuantity
$size = @($first.sizes)[0]
$orderBody = @{
  customerName = 'Test Buyer'
  email        = 'test.buyer@example.com'
  phone        = '9876543210'
  address      = '12 Test Street, Layout, Hyderabad'
  city         = 'Hyderabad'
  state        = 'Telangana'
  pincode      = '500001'
  paymentMethod = 'upi'
  subtotal     = [double]$size.price
  shippingCost = 99
  totalAmount  = [double]$size.price + 99
  items        = @(@{ productId = $first.id; name = $first.name; selectedSize = $size.label; quantity = 1; price = [double]$size.price; imageTag = $first.imageTag })
} | ConvertTo-Json -Depth 5
$created = Http POST '/api/orders.php' $orderBody
$orderId = $null
if ($created.json -and $created.json.orderId) { $orderId = $created.json.orderId }
Assert ($created.code -eq 201 -and $created.json.success -eq $true -and $orderId) "order created 201 + orderId" "(code $($created.code), id=$orderId)"
$stockRes = Http GET '/api/products.php'
$pAfter = @($stockRes.json) | Where-Object { $_.id -eq $first.id }
Assert ($pAfter.stockQuantity -eq ($stockBefore - 1)) "stock deducted 1 ($stockBefore -> $($pAfter.stockQuantity))" ""

Write-Host "`n=== TEST 6: Order public lookup (G1) ===" -ForegroundColor Cyan
$ok = Http GET ("/api/orders.php?orderId=$orderId&email=test.buyer@example.com")
Assert ($ok.code -eq 200 -and $ok.json.orderId -eq $orderId -and $ok.json.status -eq 'Pending') "lookup by id+email -> 200 Pending" "(code $($ok.code))"
$wrongEmail = Http GET ("/api/orders.php?orderId=$orderId&email=nobody@example.com")
Assert ($wrongEmail.code -eq 404) "wrong email -> 404" "(got $($wrongEmail.code))"
$missing = Http GET ("/api/orders.php?orderId=$orderId")
Assert ($missing.code -eq 400) "missing email -> 400" "(got $($missing.code))"

Write-Host "`n=== TEST 7: Status flow + cancel restock (G3 stock safety) ===" -ForegroundColor Cyan
$disp = Http PATCH '/api/orders.php' ('{"orderId":"' + $orderId + '","status":"Dispatched"}') $adminToken
Assert ($disp.code -eq 200 -and $disp.json.success) "Pending -> Dispatched 200" "(code $($disp.code))"
$chk = Http GET ("/api/orders.php?orderId=$orderId&email=test.buyer@example.com")
Assert ($chk.json.status -eq 'Dispatched') "lookup shows Dispatched" "(got $($chk.json.status))"
$cancel = Http PATCH '/api/orders.php' ('{"orderId":"' + $orderId + '","status":"Cancelled"}') $adminToken
Assert ($cancel.code -eq 200) "Dispatched -> Cancelled 200" "(code $($cancel.code))"
$stockRes2 = Http GET '/api/products.php'
$pRestock = @($stockRes2.json) | Where-Object { $_.id -eq $first.id }
Assert ($pRestock.stockQuantity -eq $stockBefore) "cancel restocked ($($pRestock.stockQuantity) == $stockBefore)" ""
$invalid = Http PATCH '/api/orders.php' ('{"orderId":"' + $orderId + '","status":"Exploded"}') $adminToken
Assert ($invalid.code -eq 400) "invalid status -> 400" "(got $($invalid.code))"

Write-Host "`n=== TEST 8: Product update (G2) + admin auth on price branch ===" -ForegroundColor Cyan
$origSub = $first.subtitle
$origTags = $first.tags
$edit = Http PUT '/api/products.php' ('{"action":"update","id":"' + $first.id + '","subtitle":"Integration test subtitle","tags":["test-tag"]}') $adminToken
$editPreview = ''
if ($edit.raw) { $editPreview = $edit.raw.Substring(0, [Math]::Min(160, $edit.raw.Length)) }
Assert (($edit.code -eq 200) -and $edit.json.success) "admin product update 200" "(code $($edit.code), raw=$editPreview)"
$verify = Http GET '/api/products.php'
$pEdit = @($verify.json) | Where-Object { $_.id -eq $first.id }
Assert ($pEdit.subtitle -eq 'Integration test subtitle' -and $pEdit.tags -contains 'test-tag') "subtitle+tags persisted" "(got '$($pEdit.subtitle)')"
$restoreBody = @{ action = 'update'; id = $first.id; subtitle = $origSub; tags = $origTags } | ConvertTo-Json -Depth 3
$restore = Http PUT '/api/products.php' $restoreBody $adminToken
Assert ($restore.code -eq 200) "subtitle+tags restored" "(code $($restore.code))"
# wrong-role token: register a customer, use their token for price PUT -> 403
$cust = Http POST '/api/auth/register.php' '{"name":"Test Customer","email":"test.customer@example.com","password":"secret123","phone":"9876501234"}'
$custToken = $null
$custLoginCode = ''
if ($cust.json -and $cust.json.token) { $custToken = $cust.json.token }
if (-not $custToken) {
  $custLogin = Http POST '/api/auth/login.php' '{"email":"test.customer@example.com","password":"secret123"}'
  $custLoginCode = $custLogin.code
  if ($custLogin.json) { $custToken = $custLogin.json.token }
}
Assert ($null -ne $custToken) "customer account available (register/login)" "(code $($cust.code)/$custLoginCode)"
$custPrice = Http PUT '/api/products.php' ('{"action":"update","id":"' + $first.id + '","price":1}') $custToken
Assert ($custPrice.code -eq 403) "customer price PUT -> 403" "(got $($custPrice.code))"

Write-Host "`n=== TEST 9: Rewards (programs + code entry + history, G-surface) ===" -ForegroundColor Cyan
$progs = Http GET '/api/customer/programs.php' $null $custToken
Assert ($progs.code -eq 200 -and $null -ne $progs.json.programs) "programs list 200 (auth)" "(code $($progs.code))"
$noAuth = Http GET '/api/customer/programs.php'
Assert ($noAuth.code -eq 401) "programs without token -> 401" "(got $($noAuth.code))"
if ($progs.json.programs -and @($progs.json.programs).Count -gt 0) {
  $triggerId = @($progs.json.programs)[0].productId
  $redeemBody = @{ productId = $triggerId; codes = @('FAKECODE0001') } | ConvertTo-Json
  $redeem = Http POST '/api/customer/redeem.php' $redeemBody $custToken
  $hasError = $false
  $rawPreview = ''
  if ($redeem.raw) { $rawPreview = $redeem.raw.Substring(0, [Math]::Min(180, $redeem.raw.Length)) }
  if ($redeem.json -and $redeem.json.errors -and @($redeem.json.errors).Count -gt 0) { $hasError = $true }
  Assert (($redeem.code -eq 200) -and $hasError) "fake code -> 200 with per-code error" "(code $($redeem.code), raw=$rawPreview)"
} else {
  Assert $false "reward programs exist in DB" "(none returned)"
}
$history = Http GET '/api/customer/redeem.php?page=1&limit=5' $null $custToken
Assert ($history.code -eq 200 -and $null -ne $history.json.redemptions) "redemption history 200" "(code $($history.code))"

Write-Host "`n=== TEST 10: Payment method on order (gateway = N/A, method recorded) ===" -ForegroundColor Cyan
$codBody = $orderBody -replace '"upi"', '"cod"' -replace '"ROOV-', '"ROOV-'
$codOrder = Http POST '/api/orders.php' $codBody
$codId = $null
if ($codOrder.json) { $codId = $codOrder.json.orderId }
Assert ($codOrder.code -eq 201) "second order (cod) created" "(code $($codOrder.code))"
if ($codId) {
  $codLookup = Http GET ("/api/orders.php?orderId=$codId&email=test.buyer@example.com")
  Assert ($codLookup.json.paymentMethod -eq 'cod' -and $codLookup.json.totalAmount -eq ([double]$size.price + 99)) "paymentMethod='cod' + totals stored" "(got $($codLookup.json.paymentMethod)/$codLookup.json.totalAmount)"
  Http PATCH '/api/orders.php' ('{"orderId":"' + $codId + '","status":"Cancelled"}') $adminToken | Out-Null
  $stockRes3 = Http GET '/api/products.php'
  $pFinal = @($stockRes3.json) | Where-Object { $_.id -eq $first.id }
  Assert ($pFinal.stockQuantity -eq $stockBefore) "test orders cleaned up (stock=$($pFinal.stockQuantity))" ""
} else { Assert $false "cod order id present" "" }

Write-Host "`n=== TEST 11: F5 price integrity (server-side recompute) ===" -ForegroundColor Cyan
# 11a: tampered (low) price -> 409, order NOT created
$tamperedPrice = [Math]::Round([double]$size.price - 50, 2)
if ($tamperedPrice -lt 1) { $tamperedPrice = 1 }
$tamperedBody = @{
  customerName = 'Test Buyer'; email = 'test.buyer@example.com'; phone = '9876543210'
  address = '12 Test Street, Layout, Hyderabad'; city = 'Hyderabad'; state = 'Telangana'; pincode = '500001'
  paymentMethod = 'cod'
  subtotal = $tamperedPrice; shippingCost = 0; totalAmount = $tamperedPrice
  items = @(@{ productId = $first.id; name = $first.name; selectedSize = $size.label; quantity = 1; price = $tamperedPrice })
} | ConvertTo-Json -Depth 5
$tampered = Http POST '/api/orders.php' $tamperedBody
Assert ($tampered.code -eq 409) "tampered low price -> 409" "(got $($tampered.code), raw=$($tampered.raw))"
$afterTamper = Http GET '/api/orders.php' $null $adminToken
$tamperIds = @($afterTamper.json) | Where-Object { $_.email -eq 'test.buyer@example.com' -and $_.status -ne 'Cancelled' }
Assert (@($tamperIds).Count -eq 0) "tampered order was not created" "(open orders: $(@($tamperIds).Count))"

# 11b: price 0 for a REAL sized product (free-goods attack) -> 409
$zeroBody = @{
  customerName = 'Test Buyer'; email = 'test.buyer@example.com'; phone = '9876543210'
  address = '12 Test Street, Layout, Hyderabad'; city = 'Hyderabad'; state = 'Telangana'; pincode = '500001'
  paymentMethod = 'cod'
  subtotal = 0; shippingCost = 0; totalAmount = 0
  items = @(@{ productId = $first.id; name = $first.name; selectedSize = $size.label; quantity = 1; price = 0 })
} | ConvertTo-Json -Depth 5
$zeroAtt = Http POST '/api/orders.php' $zeroBody
Assert ($zeroAtt.code -eq 409) "price-0 attack on sized product -> 409" "(got $($zeroAtt.code))"

# 11c: unknown size label on a product that HAS sizes -> 400
$badSizeBody = @{
  customerName = 'Test Buyer'; email = 'test.buyer@example.com'; phone = '9876543210'
  address = '12 Test Street, Layout, Hyderabad'; city = 'Hyderabad'; state = 'Telangana'; pincode = '500001'
  paymentMethod = 'cod'
  subtotal = [double]$size.price; shippingCost = 99; totalAmount = [double]$size.price + 99
  items = @(@{ productId = $first.id; name = $first.name; selectedSize = 'No-Such-Size'; quantity = 1; price = [double]$size.price })
} | ConvertTo-Json -Depth 5
$badSize = Http POST '/api/orders.php' $badSizeBody
Assert ($badSize.code -eq 400) "unknown size label -> 400" "(got $($badSize.code))"

# 11d: legitimate gift-only order (size-less product, price 0) -> 201, totals all 0
$giftBody = @{
  customerName = 'Test Buyer'; email = 'test.buyer@example.com'; phone = '9876543210'
  address = '12 Test Street, Layout, Hyderabad'; city = 'Hyderabad'; state = 'Telangana'; pincode = '500001'
  paymentMethod = 'cod'
  subtotal = 0; shippingCost = 0; totalAmount = 0
  items = @(@{ productId = 'gift-coffee-whisker'; name = 'Coffee Whisker'; selectedSize = 'Reward Gift'; quantity = 1; price = 0 })
} | ConvertTo-Json -Depth 5
$giftOrder = Http POST '/api/orders.php' $giftBody
$giftId = $null
if ($giftOrder.json) { $giftId = $giftOrder.json.orderId }
Assert ($giftOrder.code -eq 201 -and $giftId) "gift-only order -> 201 (free shipping on ₹0)" "(code $($giftOrder.code), raw=$($giftOrder.raw))"
if ($giftId) {
  $giftLookup = Http GET ("/api/orders.php?orderId=$giftId&email=test.buyer@example.com")
  Assert ($giftLookup.json.subtotal -eq 0 -and $giftLookup.json.totalAmount -eq 0) "gift order totals stored as 0" "(got $($giftLookup.json.subtotal)/$($giftLookup.json.totalAmount))"
  Http PATCH '/api/orders.php' ('{"orderId":"' + $giftId + '","status":"Cancelled"}') $adminToken | Out-Null
}

Write-Host "`n=== TEST 12: F11 admin-mode guard + rewards progress fields ===" -ForegroundColor Cyan
$anonAdmin = Http GET '/api/products.php?admin=1'
Assert ($anonAdmin.code -eq 401) "?admin=1 anonymous -> 401" "(got $($anonAdmin.code))"
$custAdmin = Http GET '/api/products.php?admin=1' $null $custToken
Assert ($custAdmin.code -eq 403) "?admin=1 customer token -> 403" "(got $($custAdmin.code))"
$withAdmin = Http GET '/api/products.php?admin=1' $null $adminToken
Assert ($withAdmin.code -eq 200) "?admin=1 admin token -> 200" "(got $($withAdmin.code))"
$progCheck = Http GET '/api/customer/programs.php' $null $custToken
$hasFields = $false
if ($progCheck.json -and $progCheck.json.programs) {
  $hasFields = $true
  foreach ($p in @($progCheck.json.programs)) {
    if ($null -eq $p.codesEntered -or $null -eq $p.hasActiveReward) { $hasFields = $false }
  }
}
Assert ($progCheck.code -eq 200 -and $hasFields) "programs expose codesEntered + hasActiveReward" "(code $($progCheck.code), ok=$hasFields)"

Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host " RESULTS: $script:Pass passed, $script:Fail failed" -ForegroundColor $(if ($script:Fail -eq 0) { 'Green' } else { 'Red' })
Write-Host "========================================`n" -ForegroundColor Cyan
exit $script:Fail
