param(
    [ValidateSet("fast", "full")]
    [string]$Profile = "fast"
)

$ErrorActionPreference = "Stop"
$PSNativeCommandUseErrorActionPreference = $false

# Repo-internal verifier (S-VERIFY-01, Phase 3.9).
# Runs from the repository root, writes evidence under .local/harness/evidence.
$root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root

$stamp = Get-Date -Format "yyyyMMddTHHmmss"
$evidence = Join-Path $root (".local\harness\evidence\" + $stamp)
New-Item -ItemType Directory -Force -Path $evidence | Out-Null

$steps = @(
    [pscustomobject]@{ Name = "lint";                Cmd = "pnpm"; Args = @("run", "lint") },
    [pscustomobject]@{ Name = "test-readme";         Cmd = "pnpm"; Args = @("run", "test:readme") },
    [pscustomobject]@{ Name = "test-catalog";        Cmd = "pnpm"; Args = @("run", "test:catalog") },
    [pscustomobject]@{ Name = "test-worker";         Cmd = "pnpm"; Args = @("run", "test:worker") },
    [pscustomobject]@{ Name = "typecheck-worker";    Cmd = "pnpm"; Args = @("run", "typecheck:worker") },
    [pscustomobject]@{ Name = "test-inventory";      Cmd = "pnpm"; Args = @("run", "test:inventory") },
    [pscustomobject]@{ Name = "typecheck-inventory"; Cmd = "pnpm"; Args = @("run", "typecheck:inventory") },
    [pscustomobject]@{ Name = "web-regressions";     Cmd = "node"; Args = @("--test", "tests/web-regressions.test.ts", "tests/theme.test.ts") },
    [pscustomobject]@{ Name = "git-diff-check";      Cmd = "git";  Args = @("diff", "--check") }
)

if ($Profile -eq "full") {
    $steps += [pscustomobject]@{ Name = "build-web"; Cmd = "pnpm"; Args = @("run", "build:web") }
    $steps += [pscustomobject]@{ Name = "cargo-test"; Cmd = "cargo"; Args = @("test", "--manifest-path", "src-tauri/Cargo.toml") }
    $steps += [pscustomobject]@{ Name = "cargo-build"; Cmd = "cargo"; Args = @("build", "--manifest-path", "src-tauri/Cargo.toml") }
}

$catalogBefore = ""
if ($Profile -eq "full") {
    $catalogBefore = (git status --porcelain -- public/catalog 2>&1 | Out-String).Trim()
}

$started = (Get-Date).ToString("o")
$results = @()
$failed = $false

foreach ($step in $steps) {
    if ($failed) {
        $results += [pscustomobject]@{ name = $step.Name; status = "skipped"; exitCode = $null; durationMs = 0 }
        continue
    }

    Write-Host ("RUN " + $step.Name)
    $log = Join-Path $evidence ($step.Name + ".log")
    $t0 = Get-Date
    $cmdArgs = $step.Args
    $quoted = ($cmdArgs | ForEach-Object { if ($_ -match '\s') { '"' + $_ + '"' } else { $_ } }) -join ' '
    $cmdLine = $step.Cmd + ' ' + $quoted
    & cmd /c "$cmdLine > `"$log`" 2>&1"
    $code = $LASTEXITCODE
    if ($null -eq $code) { $code = 1 }
    $elapsed = [int]((Get-Date) - $t0).TotalMilliseconds
    $status = if ($code -eq 0) { "passed" } else { "failed" }
    $results += [pscustomobject]@{ name = $step.Name; status = $status; exitCode = $code; durationMs = $elapsed; log = $log }
    Write-Host ("{0} {1} ({2})" -f $(if ($code -eq 0) { "PASS" } else { "FAIL" }), $step.Name, $code)
    if ($code -ne 0) { $failed = $true }
}

$catalogChanged = $false
if ($Profile -eq "full" -and -not $failed) {
    $catalogAfter = (git status --porcelain -- public/catalog 2>&1 | Out-String).Trim()
    if ($catalogAfter -ne $catalogBefore) {
        $catalogChanged = $true
        $failed = $true
        Write-Host "FAIL catalog: build:web changed public/catalog; commit the regenerated snapshot or fix the source."
    }
}

$status = if ($failed) { "FAIL" } else { "PASS" }
$summary = [ordered]@{
    project = "SkillHub"
    profile = $Profile
    root = $root
    startedAt = $started
    finishedAt = (Get-Date).ToString("o")
    status = $status
    catalogChanged = $catalogChanged
    steps = $results
}
$summary | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path $evidence "verification.json") -Encoding utf8

Write-Host ("EVIDENCE " + $evidence)
if ($failed) {
    Write-Host "FAIL"
    exit 1
}
Write-Host "PASS"
exit 0
