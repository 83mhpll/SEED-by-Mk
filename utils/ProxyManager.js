const fs = require('fs');
const path = require('path');
const axios = require('axios');
const { SocksProxyAgent } = require('socks-proxy-agent');
const crypto = require('crypto');

/**
 * Enhanced Proxy Management System with Wallet-to-Proxy Mapping
 * Features:
 * - Consistent wallet-to-proxy mapping
 * - Retry logic with proxy rotation on errors
 * - Dynamic mapping based on available proxies and wallets
 * - Health monitoring and blacklisting
 */
class ProxyManager {
    constructor() {
        this.proxyList = [];
        this.walletProxyMap = new Map(); // wallet -> proxy mapping
        this.proxyHealthMap = new Map(); // proxy -> health stats
        this.blacklistedProxies = new Set();
        this.proxyRetryMap = new Map(); // wallet -> retry count
        this.stats = {
            total: 0,
            valid: 0,
            invalid: 0,
            filtered: 0,
            blacklisted: 0,
            assignments: 0
        };
        this.loadProxies();
    }

    // Initialize proxy manager (async method for compatibility)
    async initialize() {
        // Proxies are already loaded in constructor
        // This method exists for API compatibility
        console.log(`📊 Proxy Manager initialized: ${this.stats.valid} valid proxies available`);
        return true;
    }

    loadProxies() {
        const proxyFile = path.join(__dirname, '..', 'proxy.txt');
        
        if (!fs.existsSync(proxyFile)) {
            console.log('❌ proxy.txt not found');
            return;
        }

        const content = fs.readFileSync(proxyFile, 'utf8');
        const lines = content.split('\n').map(line => line.trim()).filter(line => line);
        
        // Silent proxy processing
        
        for (const line of lines) {
            this.stats.total++;
            const proxy = this.parseProxy(line);
            
            if (proxy) {
                this.proxyList.push(proxy);
                this.stats.valid++;
                // Initialize health stats
                this.proxyHealthMap.set(proxy.id, {
                    successCount: 0,
                    failureCount: 0,
                    lastUsed: null,
                    lastSuccess: null,
                    consecutive_failures: 0
                });
            } else {
                this.stats.invalid++;
            }
        }

        console.log(`✅ Loaded ${this.stats.valid} valid proxies (${this.stats.invalid} invalid, ${this.stats.filtered} filtered)`);
    }

    parseProxy(line) {
        try {
            const cleanLine = line.trim();
            if (!cleanLine) return null;
            
            // Parse URL first to get port information
            const normalizedLine = cleanLine.startsWith('http') ? cleanLine : `http://${cleanLine}`;
            const url = new URL(normalizedLine);
            
            // Determine actual protocol based on port and URL format
            let protocol;
            let rawUrl;
            
            if (cleanLine.toLowerCase().startsWith('socks')) {
                protocol = 'socks5';
                rawUrl = cleanLine;
            } else {
                // All HTTP/HTTPS formatted proxies are HTTP proxies
                protocol = 'http';
                rawUrl = cleanLine;
            }
            
            // Create unique ID for proxy using the full raw string (includes session ID)
            const proxyId = crypto.createHash('md5').update(cleanLine).digest('hex').substring(0, 8);
            
            return {
                id: proxyId,
                protocol: protocol,
                host: url.hostname,
                port: parseInt(url.port),
                auth: url.username ? `${url.username}:${url.password}` : null,
                sessionId: url.username || 'no-session', // Extract session ID from username
                raw: rawUrl, // Use corrected URL format
                displayName: `${url.hostname}:${url.port}:${(url.username || 'no-session').substring(0, 8)}` // Unique display name (short)
            };
        } catch (error) {
            console.log(`❌ Invalid proxy format: ${line}`);
            return null;
        }
    }

    /**
     * Get consistent proxy for a wallet address
     * Each wallet gets mapped to a specific proxy and keeps using it
     * @param {string} walletAddress - Wallet address
     * @param {number} retryCount - Current retry attempt (0 for first attempt)
     * @returns {object|null} Proxy object or null
     */
    getProxyForWallet(walletAddress, retryCount = 0) {
        if (this.proxyList.length === 0) {
            return null;
        }

        // Create wallet key for mapping
        const walletKey = walletAddress.toLowerCase();
        
        // For first attempt (retryCount = 0), use consistent mapping
        if (retryCount === 0) {
            if (this.walletProxyMap.has(walletKey)) {
                const proxy = this.walletProxyMap.get(walletKey);
                // Check if proxy is still valid (not blacklisted)
                if (!this.blacklistedProxies.has(proxy.id)) {
                    this.updateProxyUsage(proxy.id);
                    return proxy;
                } else {
                    // Remove blacklisted proxy from mapping
                    this.walletProxyMap.delete(walletKey);
                }
            }
            
            // Assign new proxy for this wallet
            const proxy = this.assignProxyToWallet(walletAddress);
            if (proxy) {
                this.updateProxyUsage(proxy.id);
                return proxy;
            }
        } else {
            // For retries, get a different proxy
            const alternativeProxy = this.getAlternativeProxy(walletAddress, retryCount);
            if (alternativeProxy) {
                this.updateProxyUsage(alternativeProxy.id);
                return alternativeProxy;
            }
        }

        return null;
    }

    /**
     * Assign a unique proxy to a wallet (no duplicates)
     * @param {string} walletAddress - Wallet address
     * @returns {object|null} Assigned proxy or null
     */
    assignProxyToWallet(walletAddress) {
        const availableProxies = this.proxyList.filter(proxy => 
            !this.blacklistedProxies.has(proxy.id)
        );

        if (availableProxies.length === 0) {
            console.log('❌ No available proxies for assignment');
            return null;
        }

        // Get list of already used proxy IDs
        const usedProxyIds = new Set(
            Array.from(this.walletProxyMap.values()).map(proxy => proxy.id)
        );

        // Find unused proxies
        const unusedProxies = availableProxies.filter(proxy => 
            !usedProxyIds.has(proxy.id)
        );

        let assignedProxy;
        
        if (unusedProxies.length > 0) {
            // Use consistent hashing on unused proxies
            const hash = crypto.createHash('md5').update(walletAddress.toLowerCase()).digest('hex');
            const hashInt = parseInt(hash.substring(0, 8), 16);
            const proxyIndex = hashInt % unusedProxies.length;
            assignedProxy = unusedProxies[proxyIndex];
        } else {
            // All proxies are used, fallback to any available proxy
            const hash = crypto.createHash('md5').update(walletAddress.toLowerCase()).digest('hex');
            const hashInt = parseInt(hash.substring(0, 8), 16);
            const proxyIndex = hashInt % availableProxies.length;
            assignedProxy = availableProxies[proxyIndex];
        }
        
        this.walletProxyMap.set(walletAddress.toLowerCase(), assignedProxy);
        this.stats.assignments++;
        
        return assignedProxy;
    }

    /**
     * Get alternative proxy for retry attempts (ensuring no duplicates)
     * @param {string} walletAddress - Wallet address
     * @param {number} retryCount - Current retry count
     * @returns {object|null} Alternative proxy or null
     */
    getAlternativeProxy(walletAddress, retryCount) {
        const availableProxies = this.proxyList.filter(proxy => 
            !this.blacklistedProxies.has(proxy.id)
        );

        if (availableProxies.length === 0) {
            return null;
        }

        // Get current proxy for this wallet
        const currentProxy = this.walletProxyMap.get(walletAddress.toLowerCase());
        
        // Get list of already used proxy IDs (excluding current wallet's proxy)
        const usedProxyIds = new Set();
        for (const [wallet, proxy] of this.walletProxyMap.entries()) {
            if (wallet !== walletAddress.toLowerCase()) {
                usedProxyIds.add(proxy.id);
            }
        }

        // Find unused proxies (excluding current proxy)
        const unusedProxies = availableProxies.filter(proxy => 
            !usedProxyIds.has(proxy.id) && proxy.id !== currentProxy?.id
        );

        if (unusedProxies.length > 0) {
            // Use retry count for deterministic but different proxy selection from unused pool
            const hash = crypto.createHash('md5')
                .update(walletAddress.toLowerCase() + retryCount.toString())
                .digest('hex');
            const hashInt = parseInt(hash.substring(0, 8), 16);
            const proxyIndex = hashInt % unusedProxies.length;
            
            const newProxy = unusedProxies[proxyIndex];
            return newProxy;
        } else {
            // No unused proxies available, try any different proxy
            const differentProxies = availableProxies.filter(proxy => 
                proxy.id !== currentProxy?.id
            );
            
            if (differentProxies.length > 0) {
                const hash = crypto.createHash('md5')
                    .update(walletAddress.toLowerCase() + retryCount.toString())
                    .digest('hex');
                const hashInt = parseInt(hash.substring(0, 8), 16);
                const proxyIndex = hashInt % differentProxies.length;
                
                const newProxy = differentProxies[proxyIndex];
                return newProxy;
            }
        }
        
        // No alternative proxy available
        return null;
    }

    /**
     * Mark proxy as failed and potentially blacklist it
     * @param {string|object} proxy - Proxy object or ID
     * @param {string} reason - Failure reason
     */
    markProxyAsFailed(proxy, reason = 'Unknown') {
        const proxyId = typeof proxy === 'string' ? proxy : proxy.id;
        const proxyObj = typeof proxy === 'object' ? proxy : this.proxyList.find(p => p.id === proxyId);
        
        if (!this.proxyHealthMap.has(proxyId)) {
            return;
        }

        const health = this.proxyHealthMap.get(proxyId);
        health.failureCount++;
        health.consecutive_failures++;
        health.lastUsed = Date.now();

        // Blacklist proxy if it has too many consecutive failures
        if (health.consecutive_failures >= 3) {
            this.blacklistedProxies.add(proxyId);
            this.stats.blacklisted++;
            console.log(`🚫 Blacklisted proxy ${proxyObj?.host}:${proxyObj?.port} after ${health.consecutive_failures} consecutive failures (${reason})`);
            
            // Remove from wallet mappings
            for (const [walletKey, mappedProxy] of this.walletProxyMap.entries()) {
                if (mappedProxy.id === proxyId) {
                    this.walletProxyMap.delete(walletKey);
                    console.log(`🗑️ Removed proxy mapping for wallet ${walletKey.substring(0, 10)}...`);
                }
            }
        } else {
            console.log(`⚠️ Proxy ${proxyObj?.host}:${proxyObj?.port} failed (${health.consecutive_failures}/3 consecutive failures): ${reason}`);
        }
    }

    /**
     * Mark proxy as successful
     * @param {string|object} proxy - Proxy object or ID
     */
    markProxyAsSuccessful(proxy) {
        const proxyId = typeof proxy === 'string' ? proxy : proxy.id;
        
        if (!this.proxyHealthMap.has(proxyId)) {
            return;
        }

        const health = this.proxyHealthMap.get(proxyId);
        health.successCount++;
        health.consecutive_failures = 0; // Reset consecutive failures
        health.lastSuccess = Date.now();
        health.lastUsed = Date.now();
    }

    /**
     * Update proxy usage timestamp
     * @param {string} proxyId - Proxy ID
     */
    updateProxyUsage(proxyId) {
        if (this.proxyHealthMap.has(proxyId)) {
            this.proxyHealthMap.get(proxyId).lastUsed = Date.now();
        }
    }

    /**
     * Get proxy statistics
     * @returns {object} Statistics object
     */
    getStats() {
        const availableProxies = this.proxyList.length - this.blacklistedProxies.size;
        
        return {
            ...this.stats,
            available: availableProxies,
            blacklisted: this.blacklistedProxies.size,
            mapped_wallets: this.walletProxyMap.size,
            health_tracked: this.proxyHealthMap.size
        };
    }

    /**
     * Get proxy health information
     * @param {string} proxyId - Proxy ID
     * @returns {object|null} Health information or null
     */
    getProxyHealth(proxyId) {
        return this.proxyHealthMap.get(proxyId) || null;
    }

    /**
     * Reset proxy health (remove from blacklist)
     * @param {string} proxyId - Proxy ID
     */
    resetProxyHealth(proxyId) {
        if (this.proxyHealthMap.has(proxyId)) {
            const health = this.proxyHealthMap.get(proxyId);
            health.consecutive_failures = 0;
            health.failureCount = 0;
            this.blacklistedProxies.delete(proxyId);
            console.log(`🔄 Reset health for proxy ${proxyId}`);
        }
    }

    /**
     * Clear all proxy mappings and reassign with unique distribution
     */
    reassignAllProxiesUnique() {
        console.log('🔄 Reassigning all proxies with unique distribution...');
        
        // Clear existing mappings
        const walletAddresses = Array.from(this.walletProxyMap.keys());
        this.walletProxyMap.clear();
        
        // Get available proxies
        const availableProxies = this.proxyList.filter(proxy => 
            !this.blacklistedProxies.has(proxy.id)
        );
        
        console.log(`📊 Reassigning ${walletAddresses.length} wallets to ${availableProxies.length} available proxies`);
        
        // Reassign each wallet
        for (const walletAddress of walletAddresses) {
            this.assignProxyToWallet(walletAddress);
        }
        
        console.log('✅ Proxy reassignment completed');
        this.displayMappingInfo();
    }

    /**
     * Display proxy mapping information with duplicate detection
     */
    displayMappingInfo() {
        console.log('\n📊 Proxy Mapping Information:');
        console.log('='.repeat(60));
        console.log(`🌐 Total Proxies: ${this.proxyList.length}`);
        console.log(`✅ Available Proxies: ${this.proxyList.length - this.blacklistedProxies.size}`);
        console.log(`🚫 Blacklisted Proxies: ${this.blacklistedProxies.size}`);
        console.log(`👛 Mapped Wallets: ${this.walletProxyMap.size}`);
        console.log(`📋 Total Assignments: ${this.stats.assignments}`);
        
        // Check for duplicates
        const proxyUsage = new Map();
        for (const [wallet, proxy] of this.walletProxyMap.entries()) {
            if (!proxyUsage.has(proxy.id)) {
                proxyUsage.set(proxy.id, []);
            }
            proxyUsage.get(proxy.id).push(wallet);
        }
        
        let duplicateCount = 0;
        let uniqueCount = 0;
        
        console.log('\n🔍 Proxy Usage Analysis:');
        for (const [proxyId, wallets] of proxyUsage.entries()) {
            const proxy = this.proxyList.find(p => p.id === proxyId);
            const proxyInfo = proxy ? `${proxy.host}:${proxy.port}` : 'Unknown';
            
            if (wallets.length > 1) {
                console.log(`❌ DUPLICATE: ${proxyInfo} (${proxyId}) → ${wallets.length} wallets`);
                duplicateCount++;
            } else {
                uniqueCount++;
            }
        }
        
        console.log('\n📈 Summary:');
        console.log(`✅ Unique assignments: ${uniqueCount}`);
        console.log(`❌ Duplicate assignments: ${duplicateCount}`);
        if (uniqueCount + duplicateCount > 0) {
            console.log(`📊 Efficiency: ${((uniqueCount / (uniqueCount + duplicateCount)) * 100).toFixed(1)}%`);
        }
        
        console.log('='.repeat(60));
    }

    /**
     * Legacy compatibility methods
     */
    async getNextProxy() {
        // For legacy compatibility, return a random available proxy
        const availableProxies = this.proxyList.filter(proxy => 
            !this.blacklistedProxies.has(proxy.id)
        );
        
        if (availableProxies.length === 0) {
            throw new Error('No available proxies');
        }
        
        const randomIndex = Math.floor(Math.random() * availableProxies.length);
        return availableProxies[randomIndex];
    }

    markBadProxy(proxy) {
        this.markProxyAsFailed(proxy, 'Marked as bad');
    }

    getProxy() {
        return this.getNextProxy();
    }

    async getWorkingProxy() {
        return await this.getNextProxy();
    }
}

module.exports = ProxyManager; 