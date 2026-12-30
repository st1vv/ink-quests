import { whitelistBody } from './whitelist-input';

const COMMENT = 'https://x.com/alice/status/123';
// Vitalik's address, with its checksum casing.
const ADDRESS = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045';

describe('whitelistBody', () => {
  const parse = (body: unknown) => whitelistBody.safeParse(body);

  it('takes a comment and a wallet, stored lowercased', () => {
    expect(
      parse({ commentUrl: ` ${COMMENT} `, address: ADDRESS }).data,
    ).toEqual({ commentUrl: COMMENT, address: ADDRESS.toLowerCase() });
  });

  it('needs both of them', () => {
    expect(parse({ address: ADDRESS }).success).toBe(false);
    expect(parse({ commentUrl: COMMENT }).success).toBe(false);
    expect(parse({ commentUrl: ' ', address: ADDRESS }).success).toBe(false);
  });

  it('turns away wrong, mistyped and zero addresses', () => {
    for (const address of [
      'alice.eth',
      ADDRESS.slice(0, -1),
      ADDRESS.replace('dA6', 'da6'), // breaks the checksum
      `0x${'0'.repeat(40)}`,
    ]) {
      expect(parse({ commentUrl: COMMENT, address }).success).toBe(false);
    }
  });

  it('takes an empty GTD code as none', () => {
    const body = { commentUrl: COMMENT, address: ADDRESS };
    expect(parse({ ...body, gtdCode: '  ' }).data?.gtdCode).toBeUndefined();
    expect(parse({ ...body, gtdCode: 'GTD-7K2M-X9QD' }).data?.gtdCode).toBe(
      'GTD-7K2M-X9QD',
    );
  });
});
