# Ayaz (241925) – launch and submit

Use the extracted Palimpsest directory, not the outer archive.
Local development:

    npm.cmd ci
    npm.cmd run build
    npm.cmd test
    npm.cmd start

Open http://localhost:3000. The three local role credentials are role-local: curator-local, examiner-local, historian-local. Use independent browser profiles but the same folio ID.

Docker (separate Compose project and ports):

    node scripts/setup.cjs
    docker build -t palimpsest-ayaz:local .
    docker compose up -d --no-build --wait
    docker compose ps

App http://localhost:18082 | Grafana http://localhost:13101 | Prometheus http://localhost:19091. Credentials are generated privately in .env; never commit or submit .env. Use admin for Grafana with the generated password.
In a second PowerShell terminal:
    $env:BASE_URL="http://127.0.0.1:18082"
    node --env-file=.env scripts/rehearsal.cjs
    node --env-file=.env scripts/field.cjs data/hearing.json ayaz-hearing
    node --env-file=.env scripts/load.cjs

Verify Docker status, actual login, rehearsal and monitoring on the exam PC. Cloud local test results do not establish Docker/PostgreSQL/Redis success.
GitHub account: Ayaz241925. Use the account's own authenticated session only. Create a repository under this user, retain starter baseline and corrected release. The history bundle allows cloning this independent version before setting the new origin. Submit roll-number ZIP with report PDF, observed evidence, source and repo/release reference. Exclude .env, node_modules, dist, public generated bundle, SQLite database and credentials.
