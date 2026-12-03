<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Function size (Vercel 250 MB limit)

Server code must never read `data/history/` or `public/data/history/` at request time — a dynamic
`path.join(cwd, 'data', 'history', date, file)` makes Turbopack trace the whole folder into the
function (deploys failed from 2026-12-01). Read the build-time summaries in `data/generated/`
instead (`scripts/build-history-summary.mjs`, readers in `lib/historySummary/`).
Before pushing any change that reads files: `npm run build && npm run check:fn-size`
(warns > 150 MB, fails > 200 MB).
