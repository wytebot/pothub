import sodium from 'libsodium-wrappers-sumo';

/** Client-side GitHub sealed-box encryption using libsodium. The recipient public key is obtained from GitHub; secret plaintext never leaves this function. */
export async function sealSecret(value:string,publicKeyBase64:string):Promise<string>{
  await sodium.ready;
  let recipient:Uint8Array;
  try{recipient=sodium.from_base64(publicKeyBase64,sodium.base64_variants.ORIGINAL);}catch{throw new Error('GitHub returned an unreadable environment public key. Try again.');}
  if(recipient.length!==sodium.crypto_box_PUBLICKEYBYTES)throw new Error('GitHub returned a public key of the wrong size. Try again.');
  const sealed=sodium.crypto_box_seal(value,recipient);
  return sodium.to_base64(sealed,sodium.base64_variants.ORIGINAL);
}
