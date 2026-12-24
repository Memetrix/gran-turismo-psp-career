// One entry per patch. from 'original' turns an unmodified disc into the current release; from 'release' updates the
// unmodified ISO of an earlier career release. The worker takes the entries whose source (inputBytes) or finished ISO
// (outputBytes) has the selected file's size and lets the CRC32 decide, because sizes repeat across releases (1.1 and
// 1.1.1 USA ISOs are both 1137475584 bytes). Update all fingerprints together when publishing a new release, and make
// an update patch from every earlier release ISO that a small patch can reach.
const CAREER_PATCHES = Object.freeze([
  Object.freeze({
    region: 'USA',
    version: '1.2',
    from: 'original',
    inputBytes: 1097826304,
    inputs: { '9613AC93': 'USA UMD v1.00', '1EADB6B4': 'USA UMD v2.00', '71DCC467': 'USA v2.00' },
    patchPath: 'patches/Gran-Turismo-PSP-Career-v1.2.xdelta',
    patchBytes: 52973499,
    patchSha256: '8125d94aaf60d65272575599775f4178e5c17d3c75513d4e91860d79641e8cc6',
    outputName: 'Gran-Turismo-PSP-Career-v1.2.iso',
    outputBytes: 1152876544,
    outputCrc32: '5C3DC3FA'
  }),
  Object.freeze({
    region: 'Europe',
    version: '1.2',
    from: 'original',
    inputBytes: 1177026560,
    inputs: { 'DA79C7C1': 'Europe UMD v2.00' },
    patchPath: 'patches/Gran-Turismo-PSP-Career-v1.2-Europe.xdelta',
    patchBytes: 48948506,
    patchSha256: 'db4597dfa58de3cc63729f12998f1dcf972f1ee33b32f37e78d4ba3396cd2084',
    outputName: 'Gran-Turismo-PSP-Career-v1.2-Europe.iso',
    outputBytes: 1237614592,
    outputCrc32: '8B6C0FA2'
  }),
  Object.freeze({
    region: 'Russian',
    version: '1.2',
    from: 'original',
    inputBytes: 1095307264,
    inputs: { '14F55B46': 'Russian-localized UCES01245 v1.01' },
    patchPath: 'patches/Gran-Turismo-PSP-Career-v1.2-Russian.xdelta',
    patchBytes: 51279697,
    patchSha256: '2df90e6c3d8cad70906c049066f3c2182c3d704eac08b6f7ac6e39d5acc6a21c',
    outputName: 'Gran-Turismo-PSP-Career-v1.2-Russian.iso',
    outputBytes: 1148846080,
    outputCrc32: '521F8022'
  }),
  Object.freeze({
    region: 'USA',
    version: '1.2',
    from: 'release',
    inputBytes: 1137475584,
    inputs: { 'A034807E': 'Career 1.1 ISO (USA)' },
    patchPath: 'patches/Gran-Turismo-PSP-Career-v1.1-to-v1.2.xdelta',
    patchBytes: 36554112,
    patchSha256: 'f897129b77d297c23ce532da4c56a168473a493ac8d7ff621c86d18bdad47286',
    outputName: 'Gran-Turismo-PSP-Career-v1.2.iso',
    outputBytes: 1152876544,
    outputCrc32: '5C3DC3FA'
  }),
  Object.freeze({
    region: 'USA',
    version: '1.2',
    from: 'release',
    inputBytes: 1137475584,
    inputs: { '709DCC77': 'Career 1.1.1 ISO (USA)' },
    patchPath: 'patches/Gran-Turismo-PSP-Career-v1.1.1-to-v1.2.xdelta',
    patchBytes: 40260476,
    patchSha256: '4fc6814119f0ff03467ed8629edacfca6ee45a32b895d866a0da02e597c189d6',
    outputName: 'Gran-Turismo-PSP-Career-v1.2.iso',
    outputBytes: 1152876544,
    outputCrc32: '5C3DC3FA'
  }),
  Object.freeze({
    region: 'Europe',
    version: '1.2',
    from: 'release',
    inputBytes: 1222475776,
    inputs: { 'DE8DDC32': 'Career 1.1.1 ISO (Europe)' },
    patchPath: 'patches/Gran-Turismo-PSP-Career-EU-v1.1.1-to-v1.2.xdelta',
    patchBytes: 31403427,
    patchSha256: 'af211b5b1507c1c8f05cbf12d70c0c01ffb30ca5327d7339353ce27207a80fae',
    outputName: 'Gran-Turismo-PSP-Career-v1.2-Europe.iso',
    outputBytes: 1237614592,
    outputCrc32: '8B6C0FA2'
  })
]);

// Earlier release ISOs the installer recognises but cannot update with a small patch. Career 1.0.0 repacked GT.VOL, so only
// 15% of its sectors occur in 1.1.1 and the smallest xdelta to 1.1.1 is 882 MB (measured
// 2026-12-20 with a source window over the whole disc). Its players install from the original ISO instead.
const CAREER_OLD_RELEASES = Object.freeze([
  Object.freeze({ region: 'USA', version: '1.0.0', bytes: 1132199936, crc32: '5FCB3D96' })
]);
