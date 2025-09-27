const chalk = require('chalk');
const { HttpsProxyAgent } = require('https-proxy-agent');
const { HttpProxyAgent } = require('http-proxy-agent');
const { ethers } = require('ethers');
const CookieManager = require('./CookieManager');
const ProxyManager = require('./ProxyManager');
const BrowserFingerprint = require('./BrowserFingerprint');
const UserAgentManager = require('./userAgentManager');

/**
 * Base class for all interact managers
 * Provides common functionality: proxy management, retry logic, error handling, user agents, and cookie management
 */
class BaseManager {
    constructor(privateKeys = []) {
        this.privateKeys = privateKeys;
        this.userAgentManager = new UserAgentManager();
        this.cookieManager = new CookieManager(); 
        this.proxyManager = new ProxyManager(); 
        this.failedProxies = new Set(); 
        this.browserFingerprint = new BrowserFingerprint();
        
        console.log(`✅ ${this.constructor.name} initialized`);
    }

    // Basic sleep function
    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    /**
     * Get next available proxy for wallet (using enhanced ProxyManager with wallet mapping)
     * @param {string} walletAddress - Wallet address
     * @param {number} retryCount - Number of retries
     * @returns {Promise<object|null>} Proxy object or null
     */
    async getProxyForWallet(walletAddress, retryCount = 0) {
        return this.proxyManager.getProxyForWallet(walletAddress, retryCount);
    }

    /**
     * Get next available proxy for wallet (using advanced ProxyManager)
     * @param {number} walletIndex - Index of wallet
     * @param {number} retryCount - Number of retries
     * @returns {Promise<object|null>} Proxy object or null
     */
    async getNextProxy(walletIndex, retryCount = 0) {
        // Convert wallet index to wallet address for consistent mapping
        const walletInfo = this.getWalletInfo(walletIndex);
        return this.proxyManager.getProxyForWallet(walletInfo.address, retryCount);
    }

    /**
     * Get proxy string for legacy compatibility
     * @param {number} walletIndex - Index of wallet
     * @param {number} retryCount - Number of retries
     * @returns {Promise<string|null>} Proxy URL string or null
     */
    async getNextProxyString(walletIndex, retryCount = 0) {
        const proxyObj = await this.proxyManager.getNextProxy();
        return proxyObj ? proxyObj.raw : null;
    }

    /**
     * Mark proxy as failed (with both object and string support)
     * @param {object|string} proxy - Proxy object or string
     * @param {string} reason - Failure reason
     */
    markProxyAsFailed(proxy, reason = 'Unknown') {
        this.proxyManager.markBadProxy(proxy);
    }

    /**
     * Mark proxy as successful (with both object and string support)
     * @param {object|string} proxy - Proxy object or string
     */
    markProxyAsSuccessful(proxy) {
        // ProxyManager doesn't track successful proxies, only bad ones
        // This is a no-op for now
    }

    /**
     * Retry mechanism with proxy rotation
     * @param {Function} operation - Async operation to retry
     * @param {number|string} walletIndexOrAddress - Wallet index or address for proxy selection
     * @param {number} maxRetries - Maximum retry attempts
     * @param {Object} options - Additional options
     */
    async retryWithProxyRotation(operation, walletIndexOrAddress, maxRetries = 3, options = {}) {
        let lastError;
        let walletAddress;
        
        // Handle both wallet index and wallet address
        if (typeof walletIndexOrAddress === 'number') {
            const walletInfo = this.getWalletInfo(walletIndexOrAddress);
            walletAddress = walletInfo.address;
        } else {
            walletAddress = walletIndexOrAddress;
        }
        
        for (let retryCount = 0; retryCount < maxRetries; retryCount++) {
            try {
                const proxyObj = await this.getProxyForWallet(walletAddress, retryCount);
                
                if (proxyObj) {
                    console.log(chalk.blue(`🔄 Retry ${retryCount + 1}/${maxRetries} with proxy: ${proxyObj.host}:${proxyObj.port}`));
                } else {
                    console.log(chalk.yellow(`🔄 Retry ${retryCount + 1}/${maxRetries} without proxy`));
                }
                
                const result = await operation(proxyObj, retryCount);
                
                // Mark successful proxy
                if (proxyObj) {
                    this.markProxyAsSuccessful(proxyObj);
                }
                
                return result;
                
            } catch (error) {
                lastError = error;
                
                // Get the proxy that was used for this attempt
                const proxyObj = await this.getProxyForWallet(walletAddress, retryCount);
                
                // Check if it's a proxy-related error
                if (error.message.includes('ERR_TUNNEL_CONNECTION_FAILED') ||
                    error.message.includes('ECONN') ||
                    error.message.includes('timeout') ||
                    error.message.includes('ECONNRESET') ||
                    error.message.includes('ECONNREFUSED') ||
                    error.code === 'ECONNREFUSED' ||
                    error.code === 'ECONNRESET' ||
                    error.code === 'ETIMEDOUT') {
                    
                    if (proxyObj) {
                        console.log(chalk.red(`❌ Proxy failed: ${proxyObj.host}:${proxyObj.port} - ${error.message}`));
                        this.markProxyAsFailed(proxyObj, error.message);
                    }
                } else {
                    // Non-proxy error, don't blame the proxy
                    console.log(chalk.yellow(`⚠️ Operation failed (not proxy related): ${error.message}`));
                }
                
                if (retryCount === maxRetries - 1) {
                    throw lastError;
                }
                
                // Wait before retry with increasing delay
                const delay = getRandomDelay(1000 + (retryCount * 1000), 3000 + (retryCount * 2000));
                console.log(chalk.gray(`⏳ Waiting ${delay}ms before retry...`));
                await sleep(delay);
            }
        }
        
        throw lastError;
    }

    /**
     * Get wallet info by index
     */
    getWalletInfo(index) {
        if (index < 0 || index >= this.privateKeys.length) {
            throw new Error(`Invalid wallet index: ${index}`);
        }
        
        const privateKey = this.privateKeys[index];
        const wallet = new ethers.Wallet(privateKey);
        const walletAddress = wallet.address;
        
        return {
            index,
            privateKey,
            address: walletAddress,
            shortAddress: `${walletAddress.substring(0, 6)}...${walletAddress.substring(38)}`
        };
    }

    /**
     * Wait with human-like delay
     */
    async humanDelay(min = 1000, max = 3000) {
        const delay = getRandomDelay(min, max);
        console.log(chalk.gray(`⏳ Waiting ${delay}ms...`));
        await sleep(delay);
    }

    /**
     * Get user agent for wallet
     */
    getUserAgent(walletAddress) {
        return this.userAgentManager.getUserAgentForWallet(walletAddress);
    }

    /**
     * Get user agent for wallet address
     * @param {string} walletAddress - Wallet address
     * @returns {string} User agent string
     */
    getUserAgentForAddress(walletAddress) {
        // Get base user agent
        const baseUserAgent = this.userAgentManager.getUserAgentForWallet(walletAddress);
        
        // Get browser fingerprint for consistency
        const fingerprint = this.browserFingerprint.getFingerprintForWallet(walletAddress);
        
        // Ensure user agent matches fingerprint platform
        if (fingerprint.platform === 'MacIntel' && !baseUserAgent.includes('Mac')) {
            return baseUserAgent.replace(/Windows NT [\d.]+/, 'Intel Mac OS X 10_15_7');
        } else if (fingerprint.platform === 'Win32' && !baseUserAgent.includes('Windows')) {
            return baseUserAgent.replace(/Intel Mac OS X [\d_]+/, 'Windows NT 10.0; Win64; x64');
        }
        
        return baseUserAgent;
    }

    /**
     * Clean up resources
     */
    async cleanup() {
        try {
            // Clear any cached data
            this.failedProxies.clear();
            
            console.log(chalk.green('✅ BaseManager cleanup completed'));
        } catch (error) {
            console.log(chalk.yellow(`⚠️ Cleanup warning: ${error.message}`));
        }
    }

    /**
     * Display statistics
     */
    displayStats() {
        console.log('\n📊 BaseManager Statistics:');
        console.log('='.repeat(50));
        console.log(`👛 Total wallets: ${this.privateKeys.length}`);
        console.log(`❌ Legacy failed proxies: ${this.failedProxies.size}`);
        
        // Display proxy manager stats
        const stats = this.proxyManager.getStats();
        console.log(`🌐 Proxy stats: ${stats.working} working, ${stats.blacklisted} blacklisted`);
    }

    /**
     * Get HTTP client with proxy configuration
     * @param {object} proxyObj - Proxy object
     * @returns {object} HTTP client configuration
     */
    getHttpClientConfig(proxyObj) {
        const config = {
            timeout: 30000,
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36', // Default user agent
                'Accept': 'application/json',
                'Accept-Language': 'en-US,en;q=0.9'
            }
        };

        if (proxyObj) {
            let proxyUrl = proxyObj.raw;
            
            // Ensure proper protocol for HTTP clients
            if (proxyObj.protocol === 'socks5') {
                // Some HTTP clients don't support SOCKS5, so we'll use HTTP as fallback
                console.log(chalk.yellow('⚠️ Converting SOCKS5 to HTTP for legacy client compatibility'));
                proxyUrl = proxyUrl.replace('socks5://', 'http://');
            }
            
            config.httpsAgent = new HttpsProxyAgent(proxyUrl);
            config.httpAgent = new HttpProxyAgent(proxyUrl);
        }

        return config;
    }

    /**
     * Legacy proxy support - get proxy string
     * @deprecated Use getNextProxy() which returns proxy objects
     */
    getNextProxyLegacy(walletIndex, retryCount = 0) {
        console.log(chalk.yellow('⚠️ Using legacy proxy method - consider upgrading to getNextProxy()'));
        return getProxyForWallet((walletIndex + retryCount) % 52000);
    }

    /**
     * Create enhanced request with retry logic and realistic timing
     * @param {object} options - Request options
     * @param {number} walletIndex - Wallet index for proxy selection
     * @param {number} maxRetries - Maximum retries
     */
    async enhancedRequest(options, walletIndex, maxRetries = 3) {
        const wallet = this.getWalletInfo(walletIndex);
        
        return await this.retryWithProxyRotation(async (proxyObj, retryCount) => {
            // Apply basic delay before request
            if (retryCount > 0) {
                await this.sleep(Math.random() * 2000 + 1000); // 1-3 seconds
            }
            
            // Build request config
            const config = {
                ...this.getHttpClientConfig(proxyObj),
                ...options
            };
            
            // Update user agent for this wallet
            config.headers['User-Agent'] = this.getUserAgentForAddress(wallet.address);
            
            // Add fingerprint headers
            const fingerprint = this.browserFingerprint.getFingerprintForWallet(wallet.address);
            Object.assign(config.headers, fingerprint.headers);
            
            // Execute request
            const axios = require('axios');
            return await axios(config);
            
        }, walletIndex, maxRetries);
    }

    /**
     * Display batch operation summary
     * @param {Array} results - Array of operation results
     * @param {number} startTime - Operation start time
     * @param {string} operationName - Name of the operation
     * @param {Object} additionalStats - Additional statistics to display
     */
    displayBatchSummary(results, startTime, operationName, additionalStats = {}) {
        const totalTime = ((Date.now() - startTime) / 1000).toFixed(1);
        const successCount = results.filter(r => r.success).length;
        const failureCount = results.filter(r => !r.success).length;
        
        console.log('\n' + '='.repeat(60));
        console.log(chalk.blue.bold(`📊 ${operationName} SUMMARY`));
        console.log('='.repeat(60));
        console.log(`⏱️  Total Time: ${totalTime}s`);
        console.log(`✅ Successful: ${successCount}/${results.length}`);
        console.log(`❌ Failed: ${failureCount}/${results.length}`);
        console.log(`📈 Success Rate: ${((successCount / results.length) * 100).toFixed(1)}%`);
        
        // Display additional statistics
        Object.entries(additionalStats).forEach(([key, value]) => {
            console.log(`${key}: ${value}`);
        });
        
        console.log('='.repeat(60));
        
        // Display failed wallets if any
        if (failureCount > 0) {
            console.log(chalk.red('\n❌ Failed Wallets:'));
            results.filter(r => !r.success).forEach(r => {
                console.log(chalk.red(`  - Wallet ${r.walletIndex}: ${r.error || 'Unknown error'}`));
            });
        }
    }
}

module.exports = BaseManager;