const fs = require('fs');
const path = require('path');

class UserAgentManager {
    constructor() {
        this.userAgentFile = path.join(process.cwd(), 'userAgents.json');
        this.userAgents = this.loadUserAgents();
        
        // Realistic modern user agents
        this.realisticUserAgents = [
            // Chrome Windows
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/118.0.0.0 Safari/537.36',
            'Mozilla/5.0 (Windows NT 11.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Mozilla/5.0 (Windows NT 11.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36',
            'Mozilla/5.0 (Windows NT 11.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
            'Mozilla/5.0 (Windows NT 11.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36',
            'Mozilla/5.0 (Windows NT 11.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
            'Mozilla/5.0 (Windows NT 11.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            'Mozilla/5.0 (Windows NT 11.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36',
            'Mozilla/5.0 (Windows NT 11.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36',
            'Mozilla/5.0 (Windows NT 11.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
            'Mozilla/5.0 (Windows NT 11.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36',
            'Mozilla/5.0 (Windows NT 11.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36',
            
            // Chrome Mac
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_14_6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            
            // Firefox Windows
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:120.0) Gecko/20100101 Firefox/120.0',
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:119.0) Gecko/20100101 Firefox/119.0',
            'Mozilla/5.0 (Windows NT 11.0; Win64; x64; rv:120.0) Gecko/20100101 Firefox/120.0',
            
            // Firefox Mac
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:120.0) Gecko/20100101 Firefox/120.0',
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:119.0) Gecko/20100101 Firefox/119.0',
            
            // Safari Mac
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Safari/605.1.15',
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_14_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Safari/605.1.15',
            
            // Edge Windows
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0',
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36 Edg/119.0.0.0',
            'Mozilla/5.0 (Windows NT 11.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0',
            
            // Chrome Linux
            'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',
            
            // Firefox Linux
            'Mozilla/5.0 (X11; Linux x86_64; rv:120.0) Gecko/20100101 Firefox/120.0',
            'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:120.0) Gecko/20100101 Firefox/120.0'
        ];
    }

    /**
     * Load user agents from file
     * @returns {Object} User agent mapping
     */
    loadUserAgents() {
        try {
            if (fs.existsSync(this.userAgentFile)) {
                const data = fs.readFileSync(this.userAgentFile, 'utf8');
                return JSON.parse(data);
            }
        } catch (error) {
            console.log(`⚠️ Could not load user agents: ${error.message}`);
        }
        return {};
    }

    /**
     * Save user agents to file
     */
    saveUserAgents() {
        try {
            fs.writeFileSync(this.userAgentFile, JSON.stringify(this.userAgents, null, 2));
        } catch (error) {
            console.log(`⚠️ Could not save user agents: ${error.message}`);
        }
    }

    /**
     * Generate realistic user agent
     * @returns {string} Realistic user agent string
     */
    generateRealisticUserAgent() {
        const randomIndex = Math.floor(Math.random() * this.realisticUserAgents.length);
        return this.realisticUserAgents[randomIndex];
    }

    /**
     * Get user agent for wallet address
     * @param {string} walletAddress - Wallet address
     * @returns {string} User agent string
     */
    getUserAgentForWallet(walletAddress) {
        // If user agent exists for this wallet, use it
        if (this.userAgents[walletAddress]) {
            return this.userAgents[walletAddress];
        }

        // Generate new realistic user agent and save it
        const newUserAgent = this.generateRealisticUserAgent();
        this.userAgents[walletAddress] = newUserAgent;
        this.saveUserAgents();
        
        console.log(`🆕 Generated new User-Agent for ${String(walletAddress).slice(0, 8)}...`);
        return newUserAgent;
    }

    /**
     * Get all saved user agents
     * @returns {Object} All user agent mappings
     */
    getAllUserAgents() {
        return this.userAgents;
    }

    /**
     * Delete user agent for specific wallet
     * @param {string} walletAddress - Wallet address
     */
    deleteUserAgent(walletAddress) {
        if (this.userAgents[walletAddress]) {
            delete this.userAgents[walletAddress];
            this.saveUserAgents();
            console.log(`🗑️ Deleted User-Agent for ${String(walletAddress).slice(0, 8)}...`);
        }
    }

    /**
     * Clear all user agents
     */
    clearAllUserAgents() {
        this.userAgents = {};
        this.saveUserAgents();
        console.log(`🗑️ Cleared all User-Agent mappings`);
    }

    /**
     * Get statistics
     * @returns {Object} Statistics about saved user agents
     */
    getStats() {
        const totalWallets = Object.keys(this.userAgents).length;
        const uniqueUserAgents = new Set(Object.values(this.userAgents)).size;
        
        return {
            totalWallets,
            uniqueUserAgents,
            fileExists: fs.existsSync(this.userAgentFile)
        };
    }

    /**
     * Display user agent mappings
     */
    displayMappings() {
        console.log('\n📋 User Agent Mappings:');
        console.log('='.repeat(80));
        
        if (Object.keys(this.userAgents).length === 0) {
            console.log('No user agent mappings found.');
            return;
        }

        Object.entries(this.userAgents).forEach(([address, userAgent]) => {
            console.log(`${address.slice(0, 10)}... → ${userAgent.slice(0, 50)}...`);
        });
        
        const stats = this.getStats();
        console.log('='.repeat(80));
        console.log(`📊 Stats: ${stats.totalWallets} wallets, ${stats.uniqueUserAgents} unique User-Agents`);
    }
}

module.exports = UserAgentManager; 