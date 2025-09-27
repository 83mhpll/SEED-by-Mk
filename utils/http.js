const axios = require('axios');
const { HttpsProxyAgent } = require('https-proxy-agent');
const { default: pRetry } = require('p-retry');
const CONFIG = require('../configs/config');
const UserAgentManager = require('./userAgentManager');

// Custom sleep function to replace delay package
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// Create global instance of UserAgentManager
const userAgentManager = new UserAgentManager();

/**
 * Get configured axios instance with proxy and user agent
 * @param {string|null} proxy - Proxy string (e.g., "http://user:pass@ip:port")
 * @param {string|null} userAgent - Custom user agent
 * @returns {axios.AxiosInstance} Configured axios instance
 */
function getApi(proxy = null, userAgent = null) {
    const config = {
        timeout: CONFIG.REQUEST_TIMEOUT,
        headers: {
            'User-Agent': userAgent,
            'Accept': 'application/json',
            'Content-Type': 'application/json'
        }
    };

    // Add proxy if provided
    if (proxy) {
        config.httpsAgent = new HttpsProxyAgent(proxy);
        config.httpAgent = new HttpsProxyAgent(proxy);
    }

    const instance = axios.create(config);

    // Add retry interceptor for requests
    instance.interceptors.request.use(async (config) => {
        return config;
    });

    // Add retry interceptor for responses
    instance.interceptors.response.use(
        (response) => response,
        async (error) => {
            // For rate limiting or forbidden errors, we'll let p-retry handle it
            if (error.response?.status === 429 || error.response?.status === 403) {
                await sleep(CONFIG.RETRY_DELAY);
            }
            throw error;
        }
    );

    return instance;
}

/**
 * Make HTTP request with retry logic
 * @param {Function} requestFn - Function that returns a promise (axios request)
 * @param {Object} options - Retry options
 * @returns {Promise} Request response
 */
async function makeRequestWithRetry(requestFn, options = {}) {
    const retryOptions = {
        retries: options.retries || CONFIG.RETRY_ATTEMPTS,
        onFailedAttempt: async (error) => {
            console.log(`🔄 Attempt ${error.attemptNumber} failed. ${error.retriesLeft} retries left.`);
            
            // For rate limiting, wait longer
            if (error.response?.status === 429) {
                const waitTime = Math.min(1000 * Math.pow(2, error.attemptNumber), 30000);
                console.log(`⏱️ Rate limited, waiting ${waitTime}ms...`);
                await sleep(waitTime);
            }
            
            // For other errors, shorter delay
            await sleep(CONFIG.RETRY_DELAY * error.attemptNumber);
        }
    };

    return pRetry(requestFn, retryOptions);
}

/**
 * Get user agent for wallet address (persistent)
 * @param {string} walletAddress - Wallet address
 * @returns {string} User agent string
 */
function getUserAgentForWallet(walletAddress) {
    return userAgentManager.getUserAgentForWallet(walletAddress);
}

/**
 * Get UserAgentManager instance
 * @returns {UserAgentManager} UserAgentManager instance
 */
function getUserAgentManager() {
    return userAgentManager;
}

module.exports = {
    getApi,
    makeRequestWithRetry,
    getUserAgentForWallet,
    getUserAgentManager
}; 