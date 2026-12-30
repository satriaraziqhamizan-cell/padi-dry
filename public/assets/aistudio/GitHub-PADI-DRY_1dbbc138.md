# Siapkan PADI-DRY CONTROL untuk GitHub dan GitHub Pages

Terapkan persis 5 perubahan ini. Jangan ubah hal lain.

## 1. `package.json`
Ubah versi `esbuild` di `devDependencies` menjadi `"^0.28.0"`. Tanpa ini `npm install` gagal (ERESOLVE).

## 2. `src/App.tsx`
Ganti `<BrowserRouter>` dengan:

```tsx
<BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '') || '/'}>
```

## 3. `src/pages/LoginPage.tsx`
Ganti `src="/assets/aistudio/Solar_Rice_Drying_Emblem_40cc4861.png"` dengan:

```tsx
src={`${import.meta.env.BASE_URL}assets/aistudio/Solar_Rice_Drying_Emblem_40cc4861.png`}
```

## 4. `.gitignore`
Tambahkan baris:

```text
.aistudio/
```

## 5. Buat file `.github/workflows/deploy.yml`

```yaml
name: Deploy ke GitHub Pages
on:
  push:
    branches: [main]
  workflow_dispatch:
permissions:
  contents: read
  pages: write
  id-token: write
jobs:
  deploy:
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm install
      - run: npx vite build --base=/${{ github.event.repository.name }}/
      - run: cp dist/index.html dist/404.html
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist
      - id: deployment
        uses: actions/deploy-pages@v4
```
