# MonyGist 0.16.16

- Replaced every remaining native browser `<select>` (Vercel value type, GitHub repository and environment, Cloud Agent provider) with the app's own Select menu; Select gained a `disabled` prop.
- Vercel Backend: new Redeploy button (api/vercel/redeploy) that rebuilds the latest ready production deployment so changed variables take effect.
- Vercel Backend: stale errors are cleared when opening Add/Import; adding a variable whose name already exists now updates it instead of failing.
