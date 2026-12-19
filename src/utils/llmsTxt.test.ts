import { describe, expect, it } from 'bun:test';
import { llmsTxt, MCP_COMMAND, mcpRemoteCommand } from './llmsTxt';

describe('llmsTxt', () => {
  const text = llmsTxt('https://example.test');
  const lines = text.split('\n');

  it('follows the llms.txt layout: a title, a summary quote, then sections of links', () => {
    expect(lines[0]).toBe('# USA Club Rugby NCS Eligibility');
    expect(lines[2]).toMatch(/^> /);
    expect(lines.filter((line) => line.startsWith('## '))).toEqual(['## Ask, rather than crawl', '## Pages', '## Optional']);
    expect(text.endsWith('\n')).toBe(true);
  });

  it('says the site is a guide, not the official count', () => {
    expect(text).toContain('A guide, not an official tool');
  });

  it('tells agents to ask the user to add the MCP server, with the local package preferred', () => {
    expect(MCP_COMMAND).toBe('claude mcp add usa-club-rugby -- npx -y @zmnatz/usa-club-rugby-mcp');
    expect(text).toContain(`**Local (preferred):** \`${MCP_COMMAND}\``);
    expect(text.indexOf('**Local (preferred)')).toBeLessThan(text.indexOf('**Remote:**'));
  });

  it('offers the hosted server by its address, with its setup page', () => {
    expect(mcpRemoteCommand('https://example.test')).toBe(
      'claude mcp add --transport http usa-club-rugby https://example.test/mcp/',
    );
    expect(text).toContain('**Remote:** https://example.test/mcp/');
    expect(text).toContain('[Setup steps](https://example.test/assistants/)');
  });

  it('links pages absolutely with an origin, with the trailing slash the site uses', () => {
    expect(text).toContain('[Competitions](https://example.test/competitions/)');
    expect(text).toContain('[Past seasons](https://example.test/season/)');
    expect(text).toContain('[Methodology](https://example.test/methodology/)');
    expect(text).toContain('[Clubs](https://example.test/):');
  });

  it('links by path without an origin', () => {
    const bare = llmsTxt('');
    expect(bare).toContain('[Competitions](/competitions/)');
    expect(bare).not.toContain('https://example.test');
    expect(bare).toContain('**Remote:** /mcp/');
  });

  it('names no club, union or season', () => {
    expect(text).not.toMatch(/nova|rocky|potomac|2025-26|2026-27/i);
  });
});
