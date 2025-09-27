const { ethers } = require('ethers');

// Chain configurations
const CHAINS = {
    ETH: {
        chainId: 1,
        name: 'Ethereum',
        rpc: 'wss://ethereum-rpc.publicnode.com',
        httpRpc: 'https://ethereum-rpc.publicnode.com',
        explorer: 'https://etherscan.io',
        symbol: 'ETH',
        decimals: 18,
        optimismPortalAddress: '0x8b0576E39F1233679109F9b40cFcC2a7E0901Ede' // for Superseed deposits
    },
    BASE: {
        chainId: 8453,
        name: 'Base',
        rpc: [
            'https://mainnet.base.org',
            'https://base-rpc.publicnode.com', 
            'https://base.llamarpc.com',
            'https://base.blockpi.network/v1/rpc/public'
        ],
        explorer: 'https://basescan.org',
        symbol: 'ETH',
        decimals: 18,
        relayContract: '0xa5F565650890fBA1824Ee0F21EbBbF660a179934' // Relay bridge contract
    },
    SEED: {
        chainId: 5330,
        name: 'Superseed',
        rpc: 'https://mainnet.superseed.xyz',
        explorer: 'https://mainnet.superseed.xyz',
        symbol: 'ETH',
        decimals: 18,
        bridgeContract: '0x7F4babd2C7D35221e72Ab67Ea72Cba99573A0089'
    },
    ARB: {
        chainId: 42161,
        name: 'Arbitrum One',
        rpc: [
            'https://arb1.arbitrum.io/rpc',
            'https://arbitrum-rpc.publicnode.com',
            'https://arbitrum.blockpi.network/v1/rpc/public'
        ],
        explorer: 'https://arbiscan.io',
        symbol: 'ETH',
        decimals: 18,
        usdcAddress: '0xaf88d065e77c8cC2239327C5EDb3A9/86A5C0C4C0C4C0C4C0C4C0C4C0C4C0C4C0C4C0C4C' // USDC on ARB
    }
};

// Bridge API endpoints
const BRIDGE_API = {
    baseUrl: 'https://api.superbridge.app',
    routes: '/api/v2/bridge/routes',
    activity: '/api/v5/bridge/activity',
    relayIndex: 'https://api.relay.link/transactions/index'
};

// Gas settings
const GAS_SETTINGS = {
    // Dynamic gas price multipliers (optimized for cost efficiency)
    gasPriceMultiplier: {
        ETH: 1.02, // 2% above current gas price (reduced from 10%)
        BASE: 1.01, // 1% above current gas price (reduced from 5%)
        SEED: 1.01, // 1% above current gas price (reduced from 5%)
        ARB: 1.01  // 1% above current gas price (reduced from 5%)
    },
    
    // Gas limits for different operations (optimized for cost efficiency)
    gasLimits: {
        optimismDeposit: 150000, // Reduced from 200000
        relayBridge: 80000,      // Reduced from 100000
        transfer: 21000,
        swap: 300000,           // Optimized for swap operations
        bridge: 250000,         // Optimized for bridge operations
        approval: 50000         // Optimized for token approvals
    },
    
    // Gas optimization strategies
    gasOptimization: {
        // Use EIP-1559 when available (more cost efficient)
        preferEIP1559: true,
        
        // Dynamic gas limit adjustment based on network congestion
        dynamicGasLimit: true,
        
        // Gas price monitoring and adjustment
        gasPriceMonitoring: true,
        
        // Retry with lower gas price if transaction fails
        retryWithLowerGas: true,
        
        // Maximum gas price cap (in gwei)
        maxGasPrice: {
            ETH: 50,    // 50 gwei max
            BASE: 10,   // 10 gwei max
            SEED: 5,    // 5 gwei max
            ARB: 10     // 10 gwei max
        }
    }
};

// Bridge configurations are now managed via .env file

// Create provider instances with fallback RPC support
async function createProvider(chainKey, proxy = null) {
    const chain = CHAINS[chainKey];
    if (!chain) {
        throw new Error(`Chain ${chainKey} not found`);
    }
    
    // Get RPC URLs (single string or array)
    let rpcUrls = Array.isArray(chain.rpc) ? chain.rpc : [chain.rpc];
    
    // Convert WebSocket to HTTP URLs
    rpcUrls = rpcUrls.map(url => {
        if (url.startsWith('wss://')) {
            return chain.httpRpc || url.replace('wss://', 'https://');
        }
        return url;
    });
    
    // Try each RPC URL until one works
    for (let i = 0; i < rpcUrls.length; i++) {
        const rpcUrl = rpcUrls[i];
        console.log(`🔄 Trying RPC ${i + 1}/${rpcUrls.length} for ${chainKey}: ${rpcUrl}`);
        
        try {
            // Create provider with proxy if provided
            if (proxy) {
                const { HttpsProxyAgent } = require('https-proxy-agent');
                const fetch = (await import('node-fetch')).default;
                
                // Create proxy agent
                const proxyUrl = `http://${proxy.username}:${proxy.password}@${proxy.host}:${proxy.port}`;
                const agent = new HttpsProxyAgent(proxyUrl);
                
                // Create custom fetch with proxy
                const fetchRequest = new ethers.FetchRequest(rpcUrl);
                fetchRequest.setHeader('User-Agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36');
                
                // Set custom fetch function with proxy
                fetchRequest.getUrlFunc = async (req) => {
                    const response = await fetch(req.url, {
                        method: req.method || 'POST',
                        headers: req.headers,
                        body: req.body,
                        agent: agent
                    });
                    
                    return {
                        statusCode: response.status,
                        statusMessage: response.statusText,
                        body: await response.arrayBuffer(),
                        headers: Object.fromEntries(response.headers.entries())
                    };
                };
                
                // Create provider with custom fetch
                const provider = new ethers.JsonRpcProvider(fetchRequest);
                // Test connection
                await provider.getNetwork();
                console.log(`✅ Connected to ${chainKey} via ${rpcUrl} (with proxy ${proxy.host}:${proxy.port})`);
                return provider;
            } else {
                const provider = new ethers.JsonRpcProvider(rpcUrl);
                // Test connection
                await provider.getNetwork();
                console.log(`✅ Connected to ${chainKey} via ${rpcUrl}`);
                return provider;
            }
        } catch (error) {
            console.log(`❌ RPC ${rpcUrl} failed: ${error.message}`);
            if (i === rpcUrls.length - 1) {
                throw new Error(`All RPC endpoints failed for ${chainKey}`);
            }
            continue;
        }
    }
}

// Get gas price with dynamic adjustment (optimized for cost efficiency)
async function getGasPrice(chainKey, provider) {
    try {
        const feeData = await provider.getFeeData();
        const multiplier = GAS_SETTINGS.gasPriceMultiplier[chainKey] || 1.01;
        const maxGasPrice = GAS_SETTINGS.gasOptimization.maxGasPrice[chainKey] || 50;
        
        if (feeData.maxFeePerGas && feeData.maxPriorityFeePerGas) {
            // EIP-1559 gas price (more cost efficient)
            const adjustedMaxFee = feeData.maxFeePerGas * BigInt(Math.floor(multiplier * 100)) / 100n;
            const adjustedPriorityFee = feeData.maxPriorityFeePerGas * BigInt(Math.floor(multiplier * 100)) / 100n;
            
            // Apply gas price cap
            const maxFeeInGwei = BigInt(maxGasPrice) * 1000000000n; // Convert to wei
            const finalMaxFee = adjustedMaxFee > maxFeeInGwei ? maxFeeInGwei : adjustedMaxFee;
            
            return {
                maxFeePerGas: finalMaxFee,
                maxPriorityFeePerGas: adjustedPriorityFee,
                gasPrice: null
            };
        } else {
            // Legacy gas price
            const adjustedGasPrice = feeData.gasPrice * BigInt(Math.floor(multiplier * 100)) / 100n;
            
            // Apply gas price cap
            const maxGasPriceInWei = BigInt(maxGasPrice) * 1000000000n; // Convert to wei
            const finalGasPrice = adjustedGasPrice > maxGasPriceInWei ? maxGasPriceInWei : adjustedGasPrice;
            
            return {
                maxFeePerGas: null,
                maxPriorityFeePerGas: null,
                gasPrice: finalGasPrice
            };
        }
    } catch (error) {
        console.log(`❌ Error getting gas price for ${chainKey}:`, error.message);
        throw error;
    }
}

// Get current ETH balance
async function getBalance(provider, address) {
    try {
        const balance = await provider.getBalance(address);
        return ethers.formatEther(balance);
    } catch (error) {
        console.log(`❌ Error getting balance:`, error.message);
        throw error;
    }
}

// Check if transaction will succeed (simulate)
async function simulateTransaction(provider, transaction) {
    try {
        // Estimate gas first
        const gasEstimate = await provider.estimateGas(transaction);
        
        // Check if gas estimate is reasonable
        if (gasEstimate > 500000n) {
            throw new Error('Gas estimate too high, transaction may fail');
        }
        
        // Call the transaction to simulate
        await provider.call(transaction);
        
        return {
            success: true,
            gasEstimate
        };
    } catch (error) {
        return {
            success: false,
            error: error.message,
            gasEstimate: null
        };
    }
}

module.exports = {
    CHAINS,
    BRIDGE_API,
    GAS_SETTINGS,
    createProvider,
    getGasPrice,
    getBalance,
    simulateTransaction
};
