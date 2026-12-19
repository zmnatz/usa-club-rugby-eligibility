#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createPublishedClient, httpReader } from '@zmnatz/usa-club-rugby-data';
import { fsReader } from '@zmnatz/usa-club-rugby-data/node';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { bundledReader } from './bundledReader.ts';
import { cachedReader } from './cachedReader.ts';
import { createMcpServer } from './server.ts';
import { fetchAs, userAgent } from './userAgent.ts';

const USAGE = `usa-club-rugby-mcp [options]

Serves USA Club Rugby NCS eligibility to an AI agent over MCP (stdio). Every tool is read-only.
The Locked Seasons come from this package; the current season is read from the deployed site.

Options
  --url <url>          Read the current season from this directory URL (default: the reference deployment)
  --local <dir>        Read everything from this directory instead, e.g. a checkout's public/data
  --no-bundled         Read the Locked Seasons from the site too
  --cache-dir <dir>    Keep downloaded files here between sessions (default: ~/.cache/usa-club-rugby-mcp)
  --no-cache           Download every file each session
`;

const { values } = parseArgs({
  options: {
    url: { type: 'string' },
    local: { type: 'string' },
    'no-bundled': { type: 'boolean', default: false },
    'cache-dir': { type: 'string' },
    'no-cache': { type: 'boolean', default: false },
    help: { type: 'boolean', short: 'h', default: false },
  },
});

if (values.help) {
  console.log(USAGE);
} else {
  const dataDir = fileURLToPath(new URL('../data', import.meta.url));
  // stdout carries the protocol, so a note about an unreachable site goes to stderr.
  const onStale = (file: string) => console.error(`Couldn't reach the site for ${file}; using the copy from an earlier session.`);
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  // Every request to the site says which package it is from (see userAgent.ts).
  const fetch = fetchAs(userAgent(version));
  const remote = values['no-cache']
    ? httpReader({ baseUrl: values.url, fetch })
    : cachedReader({ dir: values['cache-dir'], baseUrl: values.url, fetch, onStale });
  const read = values.local
    ? fsReader(values.local)
    : values['no-bundled']
      ? remote
      : bundledReader(dataDir, remote);
  // stdout carries the protocol, so nothing else may write to it.
  await createMcpServer(createPublishedClient({ read }), version).connect(new StdioServerTransport());
}
