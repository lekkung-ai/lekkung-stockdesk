#!/usr/bin/env node
// Deploy watch (run by .github/workflows/deploy-watch.yml): is the Vercel deploy of main healthy?
// Read-only: only GET calls to the GitHub API, writes nothing to the repo.
//
// Exit 1 (job turns red, GitHub e-mails the owner) when
//   - the newest commit whose Vercel deploy has finished ended in failure/error, or
//   - there has been no successful Vercel deploy in the last MAX_AGE_HOURS (30) hours.
// A commit still pending (or with no Vercel status yet) is not a failure: the previous commit decides.
//
// Env: GITHUB_REPOSITORY (owner/name, set by Actions), GITHUB_TOKEN (optional locally; Actions sets it),
//      DEPLOY_WATCH_REF (branch or full SHA to start from, default "main" - lets a test point at an old commit),
//      GITHUB_STEP_SUMMARY (set by Actions: the job summary is written there, otherwise stdout).
import fs from 'node:fs';

export const MAX_AGE_HOURS = 30;
const VERCEL = /vercel/i;

/**
 * @typedef {{ state: string, at: number, description?: string }} VercelStatus  at = ms since epoch
 * @typedef {{ sha: string, subject?: string, vercel: VercelStatus | null }} CommitInfo  newest first
 */

/** Pure decision. `commits` newest first. */
export function evaluate(commits, nowMs, maxAgeHours = MAX_AGE_HOURS) {
  const reasons = [];
  const decided = commits.find(c => c.vercel && c.vercel.state !== 'pending') ?? null;
  if (decided && (decided.vercel.state === 'failure' || decided.vercel.state === 'error')) {
    reasons.push(`latest finished Vercel deploy ${decided.sha.slice(0, 8)} is ${decided.vercel.state}`);
  }
  const lastSuccess = commits.find(c => c.vercel && c.vercel.state === 'success') ?? null;
  if (!lastSuccess) {
    reasons.push(`no successful Vercel deploy in the last ${commits.length} commits`);
  } else if (nowMs - lastSuccess.vercel.at > maxAgeHours * 3600 * 1000) {
    const h = Math.floor((nowMs - lastSuccess.vercel.at) / 3600000);
    reasons.push(`no successful Vercel deploy for ${h} h (limit ${maxAgeHours} h)`);
  }
  return { ok: reasons.length === 0, reasons, head: commits[0] ?? null, decided, lastSuccess };
}

export function summaryMarkdown(result, nowMs) {
  const bkk = ms => new Date(ms + 7 * 3600000).toISOString().slice(0, 16).replace('T', ' ') + ' ICT';
  const short = c => (c ? `\`${c.sha.slice(0, 8)}\`` : '-');
  const lines = [
    `## Deploy watch: ${result.ok ? 'OK' : 'FAILED'}`,
    '',
    '| | |',
    '|---|---|',
    `| Latest commit | ${short(result.head)} · Vercel: ${result.head?.vercel?.state ?? 'no status yet'} |`,
    `| Latest finished deploy | ${short(result.decided)} · ${result.decided?.vercel.state ?? '-'} |`,
    `| Last successful deploy | ${short(result.lastSuccess)} · ${result.lastSuccess ? bkk(result.lastSuccess.vercel.at) : 'none found'} |`,
    `| Checked | ${bkk(nowMs)} |`,
  ];
  if (!result.ok) lines.push('', ...result.reasons.map(r => `- ${r}`));
  return lines.join('\n') + '\n';
}

async function gh(path) {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: {
      accept: 'application/vnd.github+json',
      'user-agent': 'deploy-watch',
      ...(process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
    },
  });
  if (!res.ok) throw new Error(`GitHub API ${path} -> ${res.status}`);
  return res.json();
}

/** Newest first; stops once both the latest finished deploy and the last success are known. */
async function collect(repo, ref) {
  const list = await gh(`/repos/${repo}/commits?sha=${encodeURIComponent(ref)}&per_page=40`);
  const commits = [];
  let decided = false;
  let success = false;
  for (const c of list) {
    const status = await gh(`/repos/${repo}/commits/${c.sha}/status`);
    const v = (status.statuses ?? []).find(s => VERCEL.test(s.context)) ?? null;
    commits.push({
      sha: c.sha,
      subject: String(c.commit?.message ?? '').split('\n')[0],
      vercel: v ? { state: v.state, at: Date.parse(v.updated_at ?? v.created_at), description: v.description } : null,
    });
    if (v && v.state !== 'pending') decided = true;
    if (v && v.state === 'success') success = true;
    if (decided && success) break;
  }
  return commits;
}

async function main() {
  const repo = process.env.GITHUB_REPOSITORY || 'lekkung-ai/lekkung-stockdesk';
  const ref = process.env.DEPLOY_WATCH_REF || 'main';
  const now = Date.now();
  const result = evaluate(await collect(repo, ref), now);
  const md = summaryMarkdown(result, now);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
  console.log(md);
  if (!result.ok) {
    for (const r of result.reasons) console.log(`::error title=Vercel deploy problem::${r}`);
    process.exit(1);
  }
}

import { fileURLToPath } from 'node:url';
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch(e => {
    console.log(`::error title=Deploy watch could not run::${e.message}`);
    process.exit(1);
  });
}
