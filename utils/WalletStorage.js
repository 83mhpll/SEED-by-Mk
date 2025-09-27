const fs = require('fs');
const path = require('path');

class WalletStorage {
    constructor() {
        this.storageDir = path.join(process.cwd(), 'wallet_storage');
        this.ensureStorageDirectory();
    }

    // Ensure storage directory exists
    ensureStorageDirectory() {
        if (!fs.existsSync(this.storageDir)) {
            fs.mkdirSync(this.storageDir, { recursive: true });
            console.log('📁 Created wallet storage directory');
        }
    }

    // Get storage file path for wallet
    getWalletStoragePath(walletAddress) {
        const filename = `${walletAddress.toLowerCase()}.json`;
        return path.join(this.storageDir, filename);
    }

    // Load wallet data
    loadWalletData(walletAddress) {
        try {
            const filePath = this.getWalletStoragePath(walletAddress);
            if (fs.existsSync(filePath)) {
                const data = fs.readFileSync(filePath, 'utf8');
                return JSON.parse(data);
            }
        } catch (error) {
            console.log(`⚠️  Error loading wallet data for ${walletAddress.slice(0, 8)}...:`, error.message);
        }
        
        // Return default structure if file doesn't exist or error
        return {
            address: walletAddress,
            userAgent: null,
            proxy: null,
            fingerprint: null,
            chainPreference: null,
            lastBridgeDirection: null,

            ipAddresses: [],
            bridgeHistory: [],
            createdAt: Date.now(),
            updatedAt: Date.now()
        };
    }

    // Save wallet data
    saveWalletData(walletAddress, data) {
        try {
            const filePath = this.getWalletStoragePath(walletAddress);
            data.updatedAt = Date.now();
            fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
            return true;
        } catch (error) {
            console.log(`❌ Error saving wallet data for ${walletAddress.slice(0, 8)}...:`, error.message);
            return false;
        }
    }

    // Update specific field in wallet data
    updateWalletField(walletAddress, field, value) {
        const data = this.loadWalletData(walletAddress);
        data[field] = value;
        return this.saveWalletData(walletAddress, data);
    }

    // Get user agent for wallet
    getUserAgent(walletAddress) {
        const data = this.loadWalletData(walletAddress);
        return data.userAgent;
    }

    // Set user agent for wallet
    setUserAgent(walletAddress, userAgent) {
        return this.updateWalletField(walletAddress, 'userAgent', userAgent);
    }

    // Get proxy for wallet
    getProxy(walletAddress) {
        const data = this.loadWalletData(walletAddress);
        return data.proxy;
    }

    // Set proxy for wallet
    setProxy(walletAddress, proxy) {
        return this.updateWalletField(walletAddress, 'proxy', proxy);
    }

    // Get fingerprint for wallet
    getFingerprint(walletAddress) {
        const data = this.loadWalletData(walletAddress);
        return data.fingerprint;
    }

    // Set fingerprint for wallet
    setFingerprint(walletAddress, fingerprint) {
        return this.updateWalletField(walletAddress, 'fingerprint', fingerprint);
    }

    // Get chain preference for wallet
    getChainPreference(walletAddress) {
        const data = this.loadWalletData(walletAddress);
        return data.chainPreference;
    }

    // Set chain preference for wallet
    setChainPreference(walletAddress, chain) {
        return this.updateWalletField(walletAddress, 'chainPreference', chain);
    }

    // Get last bridge direction for wallet
    getLastBridgeDirection(walletAddress) {
        const data = this.loadWalletData(walletAddress);
        return data.lastBridgeDirection;
    }

    // Set last bridge direction for wallet
    setLastBridgeDirection(walletAddress, direction) {
        return this.updateWalletField(walletAddress, 'lastBridgeDirection', direction);
    }



    // Add IP address to history
    addIPAddress(walletAddress, ipAddress) {
        const data = this.loadWalletData(walletAddress);
        if (!data.ipAddresses) {
            data.ipAddresses = [];
        }
        
        const ipEntry = {
            ip: ipAddress,
            timestamp: Date.now()
        };
        
        // Keep only last 10 IP entries
        data.ipAddresses.push(ipEntry);
        if (data.ipAddresses.length > 10) {
            data.ipAddresses = data.ipAddresses.slice(-10);
        }
        
        return this.saveWalletData(walletAddress, data);
    }

    // Add bridge transaction to history
    addBridgeTransaction(walletAddress, bridgeInfo) {
        const data = this.loadWalletData(walletAddress);
        if (!data.bridgeHistory) {
            data.bridgeHistory = [];
        }
        
        const bridgeEntry = {
            from: bridgeInfo.from,
            to: bridgeInfo.to,
            amount: bridgeInfo.amount,
            txHash: bridgeInfo.txHash,
            timestamp: Date.now()
        };
        
        // Keep only last 20 bridge entries
        data.bridgeHistory.push(bridgeEntry);
        if (data.bridgeHistory.length > 20) {
            data.bridgeHistory = data.bridgeHistory.slice(-20);
        }
        
        return this.saveWalletData(walletAddress, data);
    }

    // Get all wallet addresses that have storage files
    getAllWalletAddresses() {
        try {
            const files = fs.readdirSync(this.storageDir);
            return files
                .filter(file => file.endsWith('.json'))
                .map(file => file.replace('.json', ''));
        } catch (error) {
            return [];
        }
    }

    // Get storage statistics
    getStorageStats() {
        const wallets = this.getAllWalletAddresses();
        let totalSize = 0;
        
        wallets.forEach(address => {
            try {
                const filePath = this.getWalletStoragePath(address);
                const stats = fs.statSync(filePath);
                totalSize += stats.size;
            } catch (error) {
                // Ignore errors
            }
        });
        
        return {
            totalWallets: wallets.length,
            totalSizeBytes: totalSize,
            totalSizeKB: Math.round(totalSize / 1024 * 100) / 100,
            storageDir: this.storageDir
        };
    }

    // Clean old data (optional maintenance)
    cleanOldData(daysOld = 30) {
        const cutoffTime = Date.now() - (daysOld * 24 * 60 * 60 * 1000);
        let cleaned = 0;
        
        this.getAllWalletAddresses().forEach(address => {
            const data = this.loadWalletData(address);
            if (data.updatedAt < cutoffTime) {
                try {
                    const filePath = this.getWalletStoragePath(address);
                    fs.unlinkSync(filePath);
                    cleaned++;
                } catch (error) {
                    // Ignore errors
                }
            }
        });
        
        if (cleaned > 0) {
            console.log(`🧹 Cleaned ${cleaned} old wallet storage files`);
        }
        
        return cleaned;
    }



    // Display storage info
    displayStorageInfo() {
        const stats = this.getStorageStats();
        console.log('\n📊 === WALLET STORAGE INFO ===');
        console.log(`📁 Storage Directory: ${stats.storageDir}`);
        console.log(`👛 Total Wallets: ${stats.totalWallets}`);
        console.log(`💾 Total Size: ${stats.totalSizeKB} KB`);
        console.log('=============================\n');
    }
}

module.exports = WalletStorage; 