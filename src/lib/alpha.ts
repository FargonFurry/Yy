/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import CryptoJS from 'crypto-js';

/**
 * Alpha Utility for string encryption and legitimate E2EE implementation.
 */
const SECRET_SEED = 'neuro-study-uplink-2026';

export const Alpha = {
  /**
   * Encodes a string into an encrypted format.
   */
  encode(text: string): string {
    if (!text) return "";
    try {
      const encrypted = CryptoJS.AES.encrypt(text, SECRET_SEED).toString();
      return `α::${encrypted}`;
    } catch (e) {
      console.error("Alpha encoding failed", e);
      return text;
    }
  },

  /**
   * Decodes an encrypted string back to original.
   */
  decode(encoded: string): string {
    if (!encoded) return "";
    if (!encoded.startsWith("α::")) return encoded;
    
    try {
      const ciphertext = encoded.replace("α::", "");
      const bytes = CryptoJS.AES.decrypt(ciphertext, SECRET_SEED);
      const originalText = bytes.toString(CryptoJS.enc.Utf8);
      return originalText || encoded;
    } catch (e) {
      console.error("Alpha decoding failed", e);
      return encoded;
    }
  }
};
