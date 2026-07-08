# DataCove — web

Next.js 15 (App Router) · React 19 · TypeScript · Tailwind CSS v4 · shadcn/ui.

```bash
npm install
cp .env.local.example .env.local
npm run dev            # http://localhost:3000
```

## Layout
- `app/` — routes (App Router). `app/globals.css` holds Tailwind v4 + theme tokens.
- `components/` — app components; `components/ui/` — shadcn/ui primitives.
- `lib/utils.ts` — `cn()` helper. `lib/api.ts` — backend client.

Add shadcn components: `npx shadcn@latest add button card input`.
