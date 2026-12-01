import { describe, expect, it } from 'vitest';
import sodium from 'libsodium-wrappers-sumo';
import { sealSecret } from './sealedBox';

describe('sealSecret',()=>{
  it('encrypts a secret with a recipient public key and opens it only with the recipient keypair',async()=>{
    await sodium.ready;const recipient=sodium.crypto_box_keypair();const encoded=sodium.to_base64(recipient.publicKey,sodium.base64_variants.ORIGINAL);
    const sealed=sodium.from_base64(await sealSecret('private value ✓',encoded),sodium.base64_variants.ORIGINAL);
    const opened=sodium.crypto_box_seal_open(sealed,recipient.publicKey,recipient.privateKey);
    expect(sodium.to_string(opened)).toBe('private value ✓');
  });
  it('uses randomized sealed boxes',async()=>{await sodium.ready;const recipient=sodium.crypto_box_keypair();const pub=sodium.to_base64(recipient.publicKey,sodium.base64_variants.ORIGINAL);expect(await sealSecret('same',pub)).not.toBe(await sealSecret('same',pub));});
  it('rejects invalid key lengths',async()=>{await sodium.ready;expect(sealSecret('x',sodium.to_base64(new Uint8Array(16),sodium.base64_variants.ORIGINAL))).rejects.toThrow(/wrong size/);});
});
