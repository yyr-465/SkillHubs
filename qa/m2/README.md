# M2.2 Edge acceptance

Run from the SkillHub repository root on Windows with Node 22 and Microsoft Edge. The runner uses Vite preview under `/SkillHubs/` and a disposable Edge profile. Set `SKILLHUB_M2_EDGE` when Edge is installed outside the default Windows location.

```powershell
pnpm run build:web
node qa/m2/edge.mjs --screenshots dist-ssr/m22-acceptance/default
node qa/m1/edge.mjs
```

Build and check the translation-enabled variant in a separate PowerShell session.

```powershell
$env:VITE_TRANSLATION_API_URL = 'https://translation.example.invalid'
node node_modules/vite/bin/vite.js build --outDir dist-ssr/m22-translation
node qa/m2/edge.mjs --build dist-ssr/m22-translation --translation --screenshots dist-ssr/m22-acceptance/translation
```

The runner reads the frozen synthetic inventory and review actions directly. Edge opens the app's real file chooser, and DevTools supplies fixture files to the selected input and explicitly cancels that chooser in the cancellation case. Native keyboard events activate evidence, location, return, confirmation and clear controls. The four layout and locale combinations at 1440 px and 390 px each replay all seven decisions and verify the resulting suggestion.

An unblocked localhost fetch and reversible storage calls first verify the observers. Each subsequent observation window starts with the localized inventory page ready and ends after clearing it. The runner checks DevTools requests and storage mutations, records browser storage API access while calling the original APIs, and compares persisted storage before and after. The configured build also checks the translation action on the sample Catalog page after the inventory checks.

Other cases use temporary copies of the synthetic inventory. The real `File.arrayBuffer()` read is delayed and later released after clear or route exit. The browser history check navigates across documents and requires both the prior JavaScript marker and `pageshow.persisted` to report a cache restoration. A normal reload during history navigation is reported as `unverified` with Edge's reasons when available. The JSON output and optional screenshots contain only synthetic test evidence.

## M2.3 local real-manifest check

After building, run `node qa/m2/edge.mjs --real-manifest "$manifest"` on the Windows host with the path to your own exported V1 inventory. The check uses the local browser, verifies the overview counts, partial-scan indicator, retry requirement and a browser testing candidate, then opens its installation and returns to the review row. It clears the inventory before the privacy observation ends. A passing run exits 0 and reports `realTrial: "pass"`, with zero requests and storage operations during the observed flow. The runner rejects screenshots in this mode and reports counts without printing manifest metadata or locators. The user confirms whether a candidate is useful for the actual task and whether any unanswered requirement can be judged with the available scan.
