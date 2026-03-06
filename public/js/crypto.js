/**
 * Client-side encryption utilities using CryptoJS
 */
const Crypto = {
    /**
     * Encrypts data using AES-256
     * @param {Object|string} data - Data to encrypt
     * @param {string} key - Encryption key
     * @returns {string} Encrypted data
     */
    encrypt(data, key) {
        const strData = typeof data === 'string' ? data : JSON.stringify(data);
        return CryptoJS.AES.encrypt(strData, key).toString();
    },

    /**
     * Decrypts AES-256 encrypted data
     * @param {string} encryptedData - Encrypted data
     * @param {string} key - Decryption key
     * @returns {Object|string|null} Decrypted data or null if failed
     */
    decrypt(encryptedData, key) {
        try {
            const bytes = CryptoJS.AES.decrypt(encryptedData, key);
            const decrypted = bytes.toString(CryptoJS.enc.Utf8);
            if (!decrypted) return null;

            try {
                return JSON.parse(decrypted);
            } catch {
                return decrypted;
            }
        } catch (e) {
            return null;
        }
    },

    /**
     * Generates a random ID
     * @returns {string} Random ID
     */
    generateId() {
        return CryptoJS.lib.WordArray.random(16).toString();
    }
};

// Make Crypto available globally
window.Crypto = Crypto;
