# SLA Monitoring Dashboard

A full-stack SLA monitoring dashboard that ingests messy multi-agent, multi-day
health-check CSV logs, cleans them in a stateless serverless function, persists
the result, and reports availability, incidents, latency and data quality.

**Status:** under construction.

- Upload UI + dashboard: Next.js (Vercel)
- Processing: AWS Lambda (Function URL)
- Storage: Neon Postgres

The full README (architecture, data findings, assumptions, live URL and redeploy
steps) is added as part of the final documentation commit.
