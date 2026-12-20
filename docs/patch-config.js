// One entry per patch. from 'original' turns an unmodified disc into the current release; from 'release' updates the
// unmodified ISO of an earlier career release. The worker takes the entries whose source (inputBytes) or finished ISO
// (outputBytes) has the selected file's size and lets the CRC32 decide, because sizes repeat across releases (1.1 and
// 1.1.1 USA ISOs are both 1137475584 bytes). Update all fingerprints together when publishing a new release, and make
// an update patch from every earlier release ISO that a small patch can reach.
const CAREER_PATCHES = Object.freeze([
  Object.freeze({
    region: 'USA',
    version: '1.1.1',
    from: 'original',
    inputBytes: 1097826304,
    inputs: { '9613AC93': 'USA UMD v1.00', '1EADB6B4': 'USA UMD v2.00', '71DCC467': 'USA v2.00' },
    patchPath: 'patches/Gran-Turismo-PSP-Career-v1.1.1.xdelta',
    patchBytes: 40328602,
    patchSha256: '6b96ababeab8e693e024f796c72b9e240124f361f9d902df67fc48c941e28513',
    outputName: 'Gran-Turismo-PSP-Career-v1.1.1.iso',
    outputBytes: 1137475584,
    outputCrc32: '709DCC77'
  }),
  Object.freeze({
    region: 'Europe',
    version: '1.1.1',
    from: 'original',
    inputBytes: 1177026560,
    inputs: { 'DA79C7C1': 'Europe UMD v2.00' },
    patchPath: 'patches/Gran-Turismo-PSP-Career-v1.1.1-Europe.xdelta',
    patchBytes: 36163033,
    patchSha256: '8173ff20fb6c05a4ffc57103a0658cf2e06ebc6daf52baf37ffd850ad18bd2d7',
    outputName: 'Gran-Turismo-PSP-Career-v1.1.1-Europe.iso',
    outputBytes: 1222475776,
    outputCrc32: 'DE8DDC32'
  }),
  Object.freeze({
    region: 'USA',
    version: '1.1.1',
    from: 'release',
    inputBytes: 1137475584,
    inputs: { 'A034807E': 'Career 1.1 ISO (USA)' },
    patchPath: 'patches/Gran-Turismo-PSP-Career-v1.1-to-v1.1.1.xdelta',
    patchBytes: 18621251,
    patchSha256: '2eee2b93beddc7e9b3a4b32f04c7c0f9ce6efcaca4aa1fe3d166fd44cb46ab4d',
    outputName: 'Gran-Turismo-PSP-Career-v1.1.1.iso',
    outputBytes: 1137475584,
    outputCrc32: '709DCC77'
  })
]);

// Earlier release ISOs the installer recognises but cannot update with a small patch. Career 1.0.0 repacked GT.VOL, so only
// 15% of its sectors occur in 1.1.1 and the smallest xdelta to 1.1.1 is 882 MB (measured
// 2026-12-20 with a source window over the whole disc). Its players install from the original ISO instead.
const CAREER_OLD_RELEASES = Object.freeze([
  Object.freeze({ region: 'USA', version: '1.0.0', bytes: 1132199936, crc32: '5FCB3D96' })
]);
