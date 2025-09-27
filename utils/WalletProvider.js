/**
 * Wallet Provider Simulation
 * Simulates top 5 most popular EVM wallet providers for realistic backend communication
 */
class WalletProvider {
    constructor() {
        this.providerCache = new Map();
        
        // Top 5 most popular EVM wallet providers
        this.providers = [
            {
                name: 'MetaMask',
                userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                providerInfo: {
                    isMetaMask: true,
                    chainId: '0x1',
                    networkVersion: '1',
                    selectedAddress: null
                },
                headers: {
                    'X-Wallet-Provider': 'MetaMask',
                    'X-Wallet-Version': '11.5.0',
                    'X-Injected': 'ethereum'
                },
                marketShare: 45, // 45% market share
                characteristics: {
                    supportsEIP1559: true,
                    supportsPersonalSign: true,
                    supportsTypedData: true
                }
            },
            {
                name: 'Trust Wallet',
                userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Mobile/15E148 Safari/604.1',
                providerInfo: {
                    isTrust: true,
                    chainId: '0x1',
                    networkVersion: '1',
                    selectedAddress: null
                },
                headers: {
                    'X-Wallet-Provider': 'Trust Wallet',
                    'X-Wallet-Version': '7.15.0',
                    'X-Mobile-Wallet': 'true'
                },
                marketShare: 25, // 25% market share
                characteristics: {
                    supportsEIP1559: true,
                    supportsPersonalSign: true,
                    supportsTypedData: true,
                    isMobile: true
                }
            },
            {
                name: 'Coinbase Wallet',
                userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                providerInfo: {
                    isCoinbaseWallet: true,
                    chainId: '0x1',
                    networkVersion: '1',
                    selectedAddress: null
                },
                headers: {
                    'X-Wallet-Provider': 'Coinbase Wallet',
                    'X-Wallet-Version': '3.74.0',
                    'X-Coinbase-Wallet': 'true'
                },
                marketShare: 15, // 15% market share
                characteristics: {
                    supportsEIP1559: true,
                    supportsPersonalSign: true,
                    supportsTypedData: true,
                    supportsCoinbaseFeatures: true
                }
            },
            {
                name: 'Phantom',
                userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',
                providerInfo: {
                    isPhantom: true,
                    chainId: '0x1',
                    networkVersion: '1',
                    selectedAddress: null
                },
                headers: {
                    'X-Wallet-Provider': 'Phantom',
                    'X-Wallet-Version': '23.12.0',
                    'X-Multi-Chain': 'true'
                },
                marketShare: 10, // 10% market share
                characteristics: {
                    supportsEIP1559: true,
                    supportsPersonalSign: true,
                    supportsTypedData: true,
                    supportsMultiChain: true,
                    supportsSolana: true
                }
            },
            {
                name: 'Rabby Wallet',
                userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/118.0.0.0 Safari/537.36',
                providerInfo: {
                    isRabby: true,
                    chainId: '0x1',
                    networkVersion: '1',
                    selectedAddress: null
                },
                headers: {
                    'X-Wallet-Provider': 'Rabby',
                    'X-Wallet-Version': '0.94.0',
                    'X-DeFi-Wallet': 'true'
                },
                marketShare: 5, // 5% market share
                characteristics: {
                    supportsEIP1559: true,
                    supportsPersonalSign: true,
                    supportsTypedData: true,
                    supportsDeFiFeatures: true,
                    supportsMultiChain: true
                }
            }
        ];
    }

    /**
     * Get consistent wallet provider for wallet address
     * @param {string} walletAddress - Wallet address
     * @returns {Object} Wallet provider info
     */
    getProviderForWallet(walletAddress) {
        if (this.providerCache.has(walletAddress)) {
            return this.providerCache.get(walletAddress);
        }

        const provider = this.selectProviderByAddress(walletAddress);
        
        // Customize provider info with wallet address
        const customizedProvider = {
            ...provider,
            providerInfo: {
                ...provider.providerInfo,
                selectedAddress: walletAddress.toLowerCase()
            }
        };

        this.providerCache.set(walletAddress, customizedProvider);
        console.log(`🔗 [${walletAddress.slice(0, 8)}...] Using ${provider.name} wallet provider`);
        
        return customizedProvider;
    }

    /**
     * Select provider based on wallet address (deterministic)
     * @param {string} walletAddress - Wallet address
     * @returns {Object} Selected provider
     */
    selectProviderByAddress(walletAddress) {
        // Create deterministic hash from wallet address
        const hash = this.hashString(walletAddress);
        
        // Use weighted random selection based on market share
        const random = (hash % 100) + 1; // 1-100
        let cumulativeShare = 0;
        
        for (const provider of this.providers) {
            cumulativeShare += provider.marketShare;
            if (random <= cumulativeShare) {
                return provider;
            }
        }
        
        // Fallback to MetaMask
        return this.providers[0];
    }

    /**
     * Hash string to number for deterministic selection
     */
    hashString(str) {
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash; // Convert to 32-bit integer
        }
        return Math.abs(hash);
    }

    /**
     * Get provider headers for HTTP requests
     * @param {string} walletAddress - Wallet address
     * @param {Object} additionalHeaders - Additional headers to merge
     * @returns {Object} Headers with wallet provider info
     */
    getProviderHeaders(walletAddress, additionalHeaders = {}) {
        const provider = this.getProviderForWallet(walletAddress);
        
        return {
            ...provider.headers,
            'User-Agent': provider.userAgent,
            'X-Wallet-Address': walletAddress.toLowerCase(),
            'X-Chain-Id': '1',
            'X-Network': 'mainnet',
            ...additionalHeaders
        };
    }

    /**
     * Get Web3 provider info for wallet
     * @param {string} walletAddress - Wallet address
     * @returns {Object} Web3 provider object
     */
    getWeb3Provider(walletAddress) {
        const provider = this.getProviderForWallet(walletAddress);
        
        return {
            ...provider.providerInfo,
            request: async (method, params) => {
                // Simulate provider request
                console.log(`🔧 [${provider.name}] ${method}:`, params);
                
                switch (method) {
                    case 'eth_requestAccounts':
                        return [walletAddress.toLowerCase()];
                    case 'eth_chainId':
                        return provider.providerInfo.chainId;
                    case 'eth_accounts':
                        return [walletAddress.toLowerCase()];
                    case 'personal_sign':
                        return '0x' + '0'.repeat(130); // Mock signature
                    default:
                        return null;
                }
            },
            ...provider.characteristics
        };
    }

    /**
     * Simulate wallet connection process
     * @param {string} walletAddress - Wallet address
     * @returns {Object} Connection result
     */
    async simulateWalletConnection(walletAddress) {
        const provider = this.getProviderForWallet(walletAddress);
        
        console.log(`🔗 Connecting to ${provider.name}...`);
        
        // Simulate connection delay
        await this.sleep(1000 + Math.random() * 2000);
        
        const connectionResult = {
            success: true,
            provider: provider.name,
            address: walletAddress.toLowerCase(),
            chainId: parseInt(provider.providerInfo.chainId, 16),
            network: 'mainnet',
            features: provider.characteristics
        };
        
        console.log(`✅ Connected to ${provider.name} with address ${walletAddress.slice(0, 8)}...`);
        
        return connectionResult;
    }

    /**
     * Get provider statistics
     * @returns {Object} Provider usage statistics
     */
    getProviderStats() {
        const stats = {
            totalWallets: this.providerCache.size,
            providers: {},
            marketDistribution: []
        };

        // Count usage per provider
        this.providerCache.forEach(provider => {
            if (!stats.providers[provider.name]) {
                stats.providers[provider.name] = 0;
            }
            stats.providers[provider.name]++;
        });

        // Calculate actual distribution
        Object.entries(stats.providers).forEach(([name, count]) => {
            const percentage = ((count / stats.totalWallets) * 100).toFixed(1);
            stats.marketDistribution.push({ provider: name, count, percentage });
        });

        return stats;
    }

    /**
     * Display provider statistics
     */
    displayStats() {
        const stats = this.getProviderStats();
        
        console.log('\n🔗 Wallet Provider Statistics:');
        console.log('='.repeat(60));
        console.log(`📱 Total wallets: ${stats.totalWallets}`);
        
        if (stats.totalWallets > 0) {
            console.log('📊 Provider distribution:');
            stats.marketDistribution.forEach(item => {
                console.log(`   ${item.provider}: ${item.count} (${item.percentage}%)`);
            });
        }
        
        console.log('\n🎯 Available providers:');
        this.providers.forEach(provider => {
            console.log(`   ${provider.name}: ${provider.marketShare}% market share`);
        });
    }

    /**
     * Sleep utility
     */
    async sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}

// Create singleton instance
const walletProvider = new WalletProvider();

module.exports = {
    WalletProvider,
    walletProvider
}; 