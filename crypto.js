const CryptoJS = require('crypto-js');

/**
 * Encrypts data using AES-256
 * @param {string} data - Data to encrypt
 * @param {string} key - Encryption key (master password)
 * @returns {string} Encrypted data
 */
function encrypt(data, key) {
    return CryptoJS.AES.encrypt(data, key).toString();
}

/**
 * Decrypts AES-256 encrypted data
 * @param {string} encryptedData - Encrypted data
 * @param {string} key - Decryption key (master password)
 * @returns {string|null} Decrypted data or null if failed
 */
function decrypt(encryptedData, key) {
    try {
        const bytes = CryptoJS.AES.decrypt(encryptedData, key);
        const decrypted = bytes.toString(CryptoJS.enc.Utf8);
        return decrypted || null;
    } catch (e) {
        return null;
    }
}

/**
 * Hashes password using PBKDF2
 * @param {string} password - Password to hash
 * @param {string} salt - Salt for hashing
 * @returns {string} Hashed password
 */
function hashPassword(password, salt) {
    const key = CryptoJS.PBKDF2(password, salt, {
        keySize: 256 / 32,
        iterations: 10000
    });
    return key.toString();
}

/**
 * Generates a random salt
 * @returns {string} Random salt
 */
function generateSalt() {
    return CryptoJS.lib.WordArray.random(128 / 8).toString();
}

/**
 * Verifies password against stored hash
 * @param {string} password - Password to verify
 * @param {string} salt - Salt used for hashing
 * @param {string} storedHash - Stored hash to compare against
 * @returns {boolean} True if password matches
 */
function verifyPassword(password, salt, storedHash) {
    const hash = hashPassword(password, salt);
    return hash === storedHash;
}

module.exports = {
    encrypt,
    decrypt,
    hashPassword,
    generateSalt,
    verifyPassword
};
