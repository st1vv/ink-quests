import {
  dailyQuestsMessage,
  leaderboardMessage,
  escapeHtml,
  isInChat,
  parseCommand,
  untilReset,
  untilWeeklyReset,
  weeklyMissionsMessage,
} from './bot-messages';

describe('parseCommand', () => {
  it('reads a command and its argument', () => {
    expect(parseCommand('/start abc_-1', 'InkQuestsBot')).toEqual({
      command: 'start',
      arg: 'abc_-1',
    });
    expect(parseCommand('/links', 'InkQuestsBot')).toEqual({
      command: 'links',
      arg: '',
    });
  });

  it('takes commands naming this bot, ignoring case', () => {
    expect(parseCommand('/daily_quests@inkquestsbot', 'InkQuestsBot')).toEqual({
      command: 'daily_quests',
      arg: '',
    });
  });

  it('ignores commands for other bots and plain text', () => {
    expect(parseCommand('/links@OtherBot', 'InkQuestsBot')).toBeNull();
    expect(parseCommand('gm /links', 'InkQuestsBot')).toBeNull();
  });
});

describe('isInChat', () => {
  it('counts members, admins and restricted members only', () => {
    expect(isInChat({ status: 'member' })).toBe(true);
    expect(isInChat({ status: 'administrator' })).toBe(true);
    expect(isInChat({ status: 'creator' })).toBe(true);
    expect(isInChat({ status: 'restricted', is_member: true })).toBe(true);
    expect(isInChat({ status: 'restricted', is_member: false })).toBe(false);
    expect(isInChat({ status: 'left' })).toBe(false);
    expect(isInChat({ status: 'kicked' })).toBe(false);
  });
});

describe('messages', () => {
  it('escapes HTML', () => {
    expect(escapeHtml('<b>A & B</b>')).toBe('&lt;b&gt;A &amp; B&lt;/b&gt;');
  });

  it('counts down to 00:00 UTC', () => {
    expect(untilReset(new Date('2026-11-13T18:48:00Z'))).toBe('5h 12m');
    expect(untilReset(new Date('2026-11-13T23:59:30Z'))).toBe('1m');
  });

  it('lists the quests with their XP', () => {
    const text = dailyQuestsMessage(
      [
        { title: 'Say GM', points: 20 },
        { title: 'Swap <$5>', points: 40 },
      ],
      'https://inkquests.xyz',
      new Date('2026-11-13T18:48:00Z'),
    );
    expect(text).toContain('1. Say GM: <b>+20 XP</b>');
    expect(text).toContain('2. Swap &lt;$5&gt;: <b>+40 XP</b>');
    expect(text).toContain('New quests in 5h 12m');
  });

  it('says when there are none', () => {
    expect(dailyQuestsMessage([], 'https://inkquests.xyz', new Date())).toMatch(
      /^No daily quests/,
    );
  });
});

describe('leaderboardMessage', () => {
  const url = 'https://inkquests.xyz/leaderboard';
  const player = (rank: number, name: string | null, xp: number) => ({
    rank,
    name,
    address: '0x1234567890abcdef1234567890abcdef12345678',
    xp,
  });

  it('numbers the places, with the name or short address', () => {
    const text = leaderboardMessage(
      [player(1, 'Alice', 12500), player(2, null, 900), player(4, '<b>', 5)],
      url,
    );
    expect(text).toContain('1. Alice: <b>12,500 XP</b>');
    expect(text).toContain('2. 0x1234…5678: <b>900 XP</b>');
    expect(text).toContain('4. &lt;b&gt;: <b>5 XP</b>');
    expect(text).toContain(url);
  });

  it('says when the board is empty', () => {
    expect(leaderboardMessage([], url)).toMatch(/^Nobody has XP yet/);
  });
});

describe('weeklyMissionsMessage', () => {
  const resetsAt = '2026-12-07T00:00:00.000Z';

  it('counts down to Monday 00:00 UTC', () => {
    expect(untilWeeklyReset(resetsAt, new Date('2026-12-03T19:00:00Z'))).toBe(
      '3d 5h',
    );
    expect(untilWeeklyReset(resetsAt, new Date('2026-12-06T18:48:00Z'))).toBe(
      '5h 12m',
    );
    expect(untilWeeklyReset(resetsAt, new Date('2026-12-07T00:00:00Z'))).toBe(
      '1m',
    );
  });

  it('lists the missions with their names and XP', () => {
    const text = weeklyMissionsMessage(
      {
        resetsAt,
        missions: [
          {
            name: 'Onchain Master',
            title: 'Complete 6 onchain quests',
            points: 60,
          },
          { name: null, title: 'Invite <a> friend', points: 50 },
        ],
      },
      'https://inkquests.xyz',
      new Date('2026-12-03T19:00:00Z'),
    );
    expect(text).toContain(
      '1. <b>Onchain Master</b>: Complete 6 onchain quests: <b>+60 XP</b>',
    );
    expect(text).toContain('2. Invite &lt;a&gt; friend: <b>+50 XP</b>');
    expect(text).toContain('New missions in 3d 5h (Monday 00:00 UTC)');
  });

  it('says when there are none', () => {
    expect(
      weeklyMissionsMessage(
        { resetsAt, missions: [] },
        'https://inkquests.xyz',
        new Date(),
      ),
    ).toMatch(/^No weekly missions right now/);
  });
});
