import { describe, expect, it } from 'bun:test';
import { teamCrest } from './crest';

const competition = (teams: Record<string, string>) =>
  ({ ladder: { ladderPools: [{ teams: Object.entries(teams).map(([name, crest]) => ({ name, crest })) }] } }) as never;

describe('teamCrest', () => {
  const files = [
    competition({ 'Albany MD3': 'https://cdn.test/NonVideo/none.png' }),
    competition({ 'Albany WD1': 'https://cdn.test/ru/team/1.png' }),
  ];

  it("takes the first team with a crest of its own, not the CMS's placeholder", () => {
    expect(teamCrest(['Albany MD3', 'Albany WD1'], files)).toBe('https://cdn.test/ru/team/1.png');
  });

  it('is null when none has one', () => {
    expect(teamCrest(['Albany MD3', 'constructor'], files)).toBeNull();
    expect(teamCrest([], [])).toBeNull();
  });
});
