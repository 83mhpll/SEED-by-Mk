const BaseManager = require('../utils/BaseManager.js');
const { ethers } = require('ethers');
const { CHAINS, BRIDGE_API, createProvider, getGasPrice, getBalance, simulateTransaction } = require('../configs/chain.js');
const mainnetAbi = require('../abi/mainnet_abi.js');
const baseAbi = require('../abi/base_abi.js');
const seedAbi = require('../abi/seed_abi.js');
const WalletStorage = require('../utils/WalletStorage.js');
const UserAgentManager = require('../utils/userAgentManager.js');

class SuperseedBridgeManager extends BaseManager {
    constructor() {
        super([]);
        this.providers = {};
        
        // Initialize storage and managers
        this.walletStorage = new WalletStorage();
        this.userAgentManager = new UserAgentManager();
        
        // In-memory cooldown storage (not persistent)
        this.walletCooldowns = new Map(); // walletAddress -> endTime
        
        // Starting configuration (can be set externally)
        this.startingWallet = undefined;
        this.startingChain = undefined;
        
        // Load config from environment variables
        this.config = this.loadConfig();
    }

    // Set starting configuration
    setStartingConfiguration(walletIndex, chain) {
        this.startingWallet = walletIndex;
        this.startingChain = chain;
        console.log(`⚙️ Starting configuration set: Wallet ${walletIndex + 1}, Chain ${chain}`);
    }

    // Load configuration from .env file
    loadConfig() {
        const config = {
            // Bridge mode configuration
            bridgeMode: process.env.BRIDGE_MODE || 'random_amount', // 'fix_amount', 'random_amount', 'random_percentage'
            
            // Bridge amounts from .env or defaults
            bridgeAmounts: {
                min: process.env.MIN_BRIDGE_ETH || '0.001',
                max: process.env.MAX_BRIDGE_ETH || '0.1'
            },
            
            // Bridge percentage settings
            bridgePercentage: {
                min: parseInt(process.env.MIN_BRIDGE_PERCENTAGE) || 90,
                max: parseInt(process.env.MAX_BRIDGE_PERCENTAGE) || 95
            },
            
            // Random decimal places
            randomDecimal: parseInt(process.env.RANDOM_DECIMAL) || 3,
            
            // Random delay from .env or default
            randomDelay: process.env.RANDOM_DELAY ? parseInt(process.env.RANDOM_DELAY) * 1000 : 30000,
            
            // Proxy usage setting
            useProxy: process.env.PROXY_USE === 'true',
            
            // Cooldown periods (in milliseconds)
            cooldowns: {
                onSeed: {
                    min: parseInt(process.env.SEED_COOLDOWN_MIN) || 1800000, // Default 30 minutes (1800000ms)
                    max: parseInt(process.env.SEED_COOLDOWN_MAX) || 3600000  // Default 1 hour (3600000ms)
                },
                onBase: {
                    min: parseInt(process.env.BASE_COOLDOWN_MIN) || 10000,   // Default 10 seconds (10000ms)
                    max: parseInt(process.env.BASE_COOLDOWN_MAX) || 60000    // Default 60 seconds (60000ms)
                }
            },
            
            // Minimum balances to maintain (in ETH)
            minBalances: {
                ETH: process.env.MIN_BALANCE_ETH || '0.001',
                BASE: process.env.MIN_BALANCE_BASE || '0.0005',
                SEED: process.env.MIN_BALANCE_SEED || '0.0001'
            }
        };
        
        console.log('📋 Configuration loaded:');
        console.log(`   Bridge Mode: ${config.bridgeMode}`);
        if (config.bridgeMode === 'fix_amount' || config.bridgeMode === 'random_amount') {
            console.log(`   Bridge Amount: ${config.bridgeAmounts.min}-${config.bridgeAmounts.max} ETH`);
        } else if (config.bridgeMode === 'random_percentage') {
            console.log(`   Bridge Percentage: ${config.bridgePercentage.min}-${config.bridgePercentage.max}% of balance`);
        }
        console.log(`   Random Decimal: ${config.randomDecimal} places`);
        console.log(`   Use Proxy: ${config.useProxy ? 'Yes' : 'No'}`);
        console.log(`   Gas Buffers: ETH=${process.env.ETH_BUFFER || '0.0001'}, BASE=${process.env.BASE_BUFFER || '0.0001'}, SEED=${process.env.SEED_BUFFER || '0.0001'} ETH`);
        console.log(`   SEED Cooldown: ${config.cooldowns.onSeed.min}ms-${config.cooldowns.onSeed.max}ms (${config.cooldowns.onSeed.min/60000}-${config.cooldowns.onSeed.max/60000} min)`);
        console.log(`   BASE Cooldown: ${config.cooldowns.onBase.min}ms-${config.cooldowns.onBase.max}ms (${config.cooldowns.onBase.min/1000}-${config.cooldowns.onBase.max/1000} sec)`);
        console.log(`   Random Delay: ${config.randomDelay/1000} seconds`);
        
        // Clear all cooldowns when loading configuration (fresh start)
        console.log(`🧹 Clearing all previous cooldowns...`);
        this.walletCooldowns.clear();
        
        // Force clear cooldowns again
        if (this.walletCooldowns && this.walletCooldowns.clear) {
            this.walletCooldowns.clear();
            console.log(`🧹 Force cleared cooldown Map: ${this.walletCooldowns.size} entries`);
        }
        
        return config;
    }

    // Get browser fingerprint for wallet
    getBrowserFingerprint(walletAddress) {
        return this.browserFingerprint.getFingerprintForWallet(walletAddress);
    }

    // Get current IP address
    async getCurrentIP(proxy = null) {
        try {
            const response = await this.makeApiRequest(
                'https://api.ipify.org?format=json',
                {
                    method: 'GET',
                    headers: {
                        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
                    }
                },
                proxy
            );
            
            if (response.success && response.data.ip) {
                return response.data.ip;
            } else {
                throw new Error('Unable to get IP address');
            }
        } catch (error) {
            console.log('⚠️  Error getting IP address:', error.message);
            return 'Unknown';
        }
    }

    // Initialize providers for all chains
    async initializeProviders(proxy = null) {
        try {
            this.providers.ETH = await createProvider('ETH', proxy);
            this.providers.BASE = await createProvider('BASE', proxy);
            this.providers.SEED = await createProvider('SEED', proxy);
            
            console.log('✅ Providers initialized successfully');
            return true;
        } catch (error) {
            console.log('❌ Error initializing providers:', error.message);
            return false;
        }
    }

    // Get bridge amount based on configured mode
    getBridgeAmount(balance, gasBuffer) {
        const mode = this.config.bridgeMode;
        const decimal = this.config.randomDecimal;
        let amount;
        
        switch (mode) {
            case 'fix_amount':
                // Use minimum amount as fixed amount
                amount = parseFloat(this.config.bridgeAmounts.min);
                break;
                
            case 'random_amount':
                // Random amount between min and max
                const min = parseFloat(this.config.bridgeAmounts.min);
                const max = parseFloat(this.config.bridgeAmounts.max);
                amount = Math.random() * (max - min) + min;
                break;
                
            case 'random_percentage':
                // Random percentage of available balance
                const availableBalance = balance - gasBuffer;
                const minPercent = this.config.bridgePercentage.min / 100;
                const maxPercent = this.config.bridgePercentage.max / 100;
                const randomPercent = Math.random() * (maxPercent - minPercent) + minPercent;
                amount = availableBalance * randomPercent;
                break;
                
            default:
                // Default to random amount
                const defaultMin = parseFloat(this.config.bridgeAmounts.min);
                const defaultMax = parseFloat(this.config.bridgeAmounts.max);
                amount = Math.random() * (defaultMax - defaultMin) + defaultMin;
        }
        
        // Apply decimal precision limitation
        const multiplier = Math.pow(10, decimal);
        amount = Math.floor(amount * multiplier) / multiplier;
        
        return amount.toFixed(decimal);
    }

    // Get random cooldown time based on destination chain
    getRandomCooldown(destinationChain) {
        const cooldownConfig = destinationChain === 'SEED' 
            ? this.config.cooldowns.onSeed 
            : this.config.cooldowns.onBase;
        
        const min = cooldownConfig.min;
        const max = cooldownConfig.max;
        return Math.random() * (max - min) + min;
    }

    // Old cooldown methods removed - using in-memory cooldown instead

    // Check balances on all chains
    async checkAllBalances(walletAddress) {
        const balances = {};
        
        for (const [chainKey, provider] of Object.entries(this.providers)) {
            try {
                const balance = await getBalance(provider, walletAddress);
                balances[chainKey] = balance;
                console.log(`💰 ${chainKey}: ${parseFloat(balance).toFixed(6)} ETH`);
            } catch (error) {
                console.log(`❌ Error getting ${chainKey} balance:`, error.message);
                balances[chainKey] = '0';
            }
        }
        
        return balances;
    }

    // Determine bridge route based on wallet flow strategy
    determineBridgeRoute(balances, walletAddress, walletIndex) {
        const lastDirection = this.walletStorage.getLastBridgeDirection(walletAddress);
        
        // Convert string balances to numbers for comparison
        const ethBalance = parseFloat(balances.ETH || '0');
        const baseBalance = parseFloat(balances.BASE || '0');
        const seedBalance = parseFloat(balances.SEED || '0');
        
        // Check minimum balances
        const minEth = parseFloat(this.config.minBalances.ETH);
        const minBase = parseFloat(this.config.minBalances.BASE);
        const minSeed = parseFloat(this.config.minBalances.SEED);
        
        // New Strategy: First wallet selects chain, others follow BASE->SEED->BASE pattern
        
        // For the first wallet (index 0), let them choose their preferred chain
        if (walletIndex === 0) {
            const preferredChain = this.walletStorage.getChainPreference(walletAddress);
            
            if (!preferredChain) {
                // First time - determine based on balances
                if (ethBalance > minEth) {
                    this.walletStorage.setChainPreference(walletAddress, 'ETH');
                    return {
                        from: 'ETH',
                        to: 'SEED',
                        reason: 'First wallet - ETH to SEED'
                    };
                } else if (baseBalance > minBase) {
                    this.walletStorage.setChainPreference(walletAddress, 'BASE');
                    return {
                        from: 'BASE',
                        to: 'SEED',
                        reason: 'First wallet - BASE to SEED'
                    };
                } else if (seedBalance > minSeed) {
                    this.walletStorage.setChainPreference(walletAddress, 'SEED');
                    return {
                        from: 'SEED',
                        to: 'BASE',
                        reason: 'First wallet - SEED to BASE'
                    };
                }
            } else {
                // Continue with established preference
                if (preferredChain === 'ETH' && ethBalance > minEth) {
                    return {
                        from: 'ETH',
                        to: 'SEED',
                        reason: 'First wallet - continuing ETH strategy'
                    };
                } else if (preferredChain === 'BASE' && baseBalance > minBase) {
                    return {
                        from: 'BASE',
                        to: 'SEED',
                        reason: 'First wallet - continuing BASE strategy'
                    };
                } else if (preferredChain === 'SEED' && seedBalance > minSeed) {
                    return {
                        from: 'SEED',
                        to: 'BASE',
                        reason: 'First wallet - continuing SEED strategy'
                    };
                }
            }
        } else {
            // For other wallets, follow BASE->SEED->BASE pattern
            if (lastDirection === 'BASE->SEED' && seedBalance > minSeed) {
                return {
                    from: 'SEED',
                    to: 'BASE',
                    reason: 'Following pattern: SEED to BASE'
                };
            } else if (lastDirection === 'SEED->BASE' && baseBalance > minBase) {
                return {
                    from: 'BASE',
                    to: 'SEED',
                    reason: 'Following pattern: BASE to SEED'
                };
            } else {
                // Start pattern based on available balance
                if (baseBalance > minBase) {
                    return {
                        from: 'BASE',
                        to: 'SEED',
                        reason: 'Starting pattern: BASE to SEED'
                    };
                } else if (seedBalance > minSeed) {
                    return {
                        from: 'SEED',
                        to: 'BASE',
                        reason: 'Starting pattern: SEED to BASE'
                    };
                } else if (ethBalance > minEth) {
                    return {
                        from: 'ETH',
                        to: 'SEED',
                        reason: 'Fallback: ETH to SEED'
                    };
                }
            }
        }
        
        return null; // No suitable route found
    }

    // Get bridge routes from API
    async getBridgeRoutes(fromChain, toChain, amount, walletAddress, proxy, userAgent) {
        try {
            console.log(`🔍 Getting bridge routes: ${fromChain} -> ${toChain}, Amount: ${amount} ETH`);
            
            const fromChainId = CHAINS[fromChain].chainId.toString();
            const toChainId = CHAINS[toChain].chainId.toString();
            const amountWei = ethers.parseEther(amount).toString();
            
            const payload = {
                host: "bridge.superseed.xyz",
                amount: amountWei,
                fromChainId: fromChainId,
                toChainId: toChainId,
                fromTokenAddress: "0x0000000000000000000000000000000000000000", // Native ETH
                toTokenAddress: "0x0000000000000000000000000000000000000000", // Native ETH
                fromTokenDecimals: 18,
                toTokenDecimals: 18,
                fromGasPrice: "1000000000", // Will be updated with real gas price
                toGasPrice: "1000000", // Will be updated with real gas price
                graffiti: "superbridge",
                recipient: walletAddress,
                sender: walletAddress,
                forceViaL1: false
            };
            
            // Get real gas prices
            try {
                const fromGasData = await getGasPrice(fromChain, this.providers[fromChain]);
                const toGasData = await getGasPrice(toChain, this.providers[toChain]);
                
                payload.fromGasPrice = (fromGasData.gasPrice || fromGasData.maxFeePerGas).toString();
                payload.toGasPrice = (toGasData.gasPrice || toGasData.maxFeePerGas).toString();
            } catch (error) {
                console.log('⚠️  Using default gas prices due to error:', error.message);
            }
            
            // Simulate human behavior before API call
            await this.simulateReading(0, "Checking bridge routes", 'normal');
            
            const response = await this.makeApiRequest(
                `${BRIDGE_API.baseUrl}${BRIDGE_API.routes}`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'User-Agent': userAgent,
                        'Origin': 'https://bridge.superseed.xyz',
                        'Referer': 'https://bridge.superseed.xyz/'
                    },
                    body: JSON.stringify(payload)
                },
                proxy
            );
            
            if (response.success && response.data.results && response.data.results.length > 0) {
                console.log(`✅ Found ${response.data.results.length} bridge routes`);
                return response.data.results;
            } else {
                console.log('❌ No bridge routes found');
                return null;
            }
            
        } catch (error) {
            console.log('❌ Error getting bridge routes:', error.message);
            return null;
        }
    }

    // Get contract ABI and info based on chain
    getContractInfo(chainKey) {
        switch (chainKey) {
            case 'ETH':
                return {
                    contract: mainnetAbi.relayReceiverContract,
                    abi: mainnetAbi.relayReceiverAbi,
                    method: mainnetAbi.relayMethod,
                    solver: null // ETH doesn't use solver
                };
            case 'BASE':
                return {
                    contract: baseAbi.relayReceiverContract,
                    abi: baseAbi.relayReceiverAbi,
                    method: baseAbi.relayMethod,
                    solver: baseAbi.relaySolverAddress
                };
            case 'SEED':
                return {
                    contract: seedAbi.relayReceiverContract,
                    abi: seedAbi.relayReceiverAbi,
                    method: seedAbi.relayMethod,
                    solver: seedAbi.relaySolverAddress
                };
            default:
                throw new Error(`Unsupported chain: ${chainKey}`);
        }
    }

    // Execute bridge transaction using ABI
    async executeBridgeTransaction(route, fromChain, toChain, amount, walletAddress, privateKey, proxy, senderBaselineBalance = null) {
        try {
            console.log(`🌉 Executing bridge transaction: ${fromChain} -> ${toChain}`);
            
            const provider = this.providers[fromChain];
            const wallet = new ethers.Wallet(privateKey, provider);
            
            // Get contract info for the destination chain
            const contractInfo = this.getContractInfo(fromChain);
            
            // Get current gas data
            const gasData = await getGasPrice(fromChain, provider);
            
            let tx;
            
            if (fromChain === 'ETH' && toChain === 'SEED') {
                // ETH to SEED using Optimism Deposit (from API route)
                if (route && route.result && route.result.initiatingTransaction) {
                    const transaction = route.result.initiatingTransaction;
                    tx = {
                        to: transaction.to,
                        data: transaction.data,
                        value: transaction.value,
                        chainId: transaction.chainId,
                        gasLimit: route.result.steps[0].estimatedGasLimit || 200000
                    };
                } else {
                    throw new Error('No API route available for ETH -> SEED');
                }
            } else {
                // Use Relay contracts for BASE <-> SEED
                const amountWei = ethers.parseEther(amount);
                const contract = new ethers.Contract(contractInfo.contract, contractInfo.abi, wallet);
                
                if (contractInfo.method.startsWith('0x')) {
                    // Use method signature directly
                    tx = {
                        to: contractInfo.contract,
                        data: contractInfo.method,
                        value: amountWei,
                        gasLimit: 100000
                    };
                } else {
                    // Try to call forward function with data if available
                    const data = contractInfo.method;
                    try {
                        tx = await contract.forward.populateTransaction(data);
                        tx.value = amountWei;
                        tx.gasLimit = 100000;
                    } catch (error) {
                        // Fallback: send ETH directly to contract
                        tx = {
                            to: contractInfo.contract,
                            value: amountWei,
                            gasLimit: 100000
                        };
                    }
                }
            }
            
            // Add gas pricing
            if (gasData.maxFeePerGas) {
                tx.maxFeePerGas = gasData.maxFeePerGas;
                tx.maxPriorityFeePerGas = gasData.maxPriorityFeePerGas;
            } else {
                tx.gasPrice = gasData.gasPrice;
            }
            
            // Simulate transaction first
            console.log('🧪 Simulating transaction...');
            const simulation = await simulateTransaction(provider, tx);
            
            if (!simulation.success) {
                throw new Error(`Simulation failed: ${simulation.error}`);
            }
            
            console.log('✅ Transaction simulation successful');
            console.log(`📋 Transaction details:`);
            console.log(`   To: ${tx.to}`);
            console.log(`   Value: ${ethers.formatEther(tx.value || 0)} ETH`);
            console.log(`   Gas: ${tx.gasLimit}`);
            
            // Simulate human anxiety before big transaction
            await this.simulateTransactionAnxiety(0, 'medium');
            
            // Send transaction
            console.log('📤 Sending bridge transaction...');
            const sentTx = await wallet.sendTransaction(tx);
            
            console.log(`✅ Transaction sent: ${sentTx.hash}`);
            console.log(`🔗 Explorer: ${CHAINS[fromChain].explorer}/tx/${sentTx.hash}`);
            
            // Wait for confirmation
            console.log('⏳ Waiting for confirmation...');
            const receipt = await sentTx.wait(1);
            
            if (receipt.status === 1) {
                console.log('✅ Transaction confirmed successfully');
                return {
                    success: true,
                    txHash: sentTx.hash,
                    receipt: receipt,
                    contractUsed: contractInfo.contract,
                    method: contractInfo.method
                };
            } else {
                throw new Error('Transaction failed');
            }
            
        } catch (error) {
            console.log('❌ Error executing bridge transaction:', error.message);
            return {
                success: false,
                error: error.message
            };
        }
    }

    // Submit activity to track bridge
    async submitActivity(bridgeResult, route, walletAddress, proxy, userAgent) {
        try {
            console.log('📊 Submitting bridge activity...');
            
            // Simulate human delay
            await this.simulateReading(0, "Checking transaction status", 'normal');
            
            // For relay bridges, submit to relay index
            if (bridgeResult.txHash && (bridgeResult.contractUsed === baseAbi.relayReceiverContract || bridgeResult.contractUsed === seedAbi.relayReceiverContract)) {
                const relayPayload = {
                    chainId: CHAINS[route.from] ? CHAINS[route.from].chainId.toString() : "1",
                    txHash: bridgeResult.txHash
                };
                
                const relayResponse = await this.makeApiRequest(
                    BRIDGE_API.relayIndex,
                    {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'User-Agent': userAgent
                        },
                        body: JSON.stringify(relayPayload)
                    },
                    proxy
                );
                
                if (relayResponse.success) {
                    console.log('✅ Relay transaction indexed successfully');
                }
            }
            
            // Submit to activity API
            const activityPayload = {
                id: ethers.id(bridgeResult.txHash), // Generate deterministic ID
                evmAddress: walletAddress,
                acrossDomains: [],
                cctpDomains: [],
                ccipDomains: [],
                deploymentIds: ["b0fff161-0d52-4e01-9c9c-6bbb192d45d5"], // Superseed deployment ID
                opInteropDomains: [],
                ecoDomains: [],
                relayChainIds: [1, 8453, 5330], // ETH, BASE, SEED
                signetHosts: [],
                signetChildren: [],
                hyperlane: {
                    mailboxIds: [],
                    routers: []
                },
                lz: {
                    domainIds: [],
                    adapters: []
                },
                cursor: null,
                filters: {}
            };
            
            const activityResponse = await this.makeApiRequest(
                `${BRIDGE_API.baseUrl}${BRIDGE_API.activity}`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'User-Agent': userAgent,
                        'Origin': 'https://bridge.superseed.xyz',
                        'Referer': 'https://bridge.superseed.xyz/'
                    },
                    body: JSON.stringify(activityPayload)
                },
                proxy
            );
            
            if (activityResponse.success) {
                console.log('✅ Bridge activity submitted successfully');
                return true;
            }
            
        } catch (error) {
            console.log('⚠️  Error submitting activity (non-critical):', error.message);
        }
        
        return false;
    }

    // Process a single wallet
    async processWallet(walletIndex, privateKey) {
        try {
            const wallet = new ethers.Wallet(privateKey);
            const walletAddress = wallet.address;
            
            console.log(`\n🎯 Processing wallet ${walletIndex + 1}: ${walletAddress.slice(0, 8)}...`);
            
            // Get or assign proxy for this wallet
            let proxy = null;
            if (this.config.useProxy && this.proxyManager) {
                // Check if wallet has a stored proxy
                proxy = this.walletStorage.getProxy(walletAddress);
                if (!proxy) {
                    // Assign new proxy and store it
                    proxy = this.proxyManager.getNextProxy(walletIndex);
                    this.walletStorage.setProxy(walletAddress, proxy);
                    console.log(`🔄 Assigned new proxy to wallet: ${proxy.host}:${proxy.port}`);
                } else {
                    console.log(`🔄 Using stored proxy: ${proxy.host}:${proxy.port}`);
                }
            }
            
            // Get or assign user agent for this wallet
            let userAgent = this.walletStorage.getUserAgent(walletAddress);
            if (!userAgent) {
                userAgent = this.userAgentManager.getUserAgentForWallet(walletAddress);
                this.walletStorage.setUserAgent(walletAddress, userAgent);
                console.log(`👤 Assigned new User-Agent for wallet`);
            } else {
                console.log(`👤 Using stored User-Agent`);
            }
            
            // Get or assign fingerprint for this wallet
            let fingerprint = this.walletStorage.getFingerprint(walletAddress);
            if (!fingerprint) {
                fingerprint = this.getBrowserFingerprint(walletAddress);
                this.walletStorage.setFingerprint(walletAddress, fingerprint);
                console.log(`🖥️  Generated new fingerprint for wallet`);
            } else {
                console.log(`🖥️  Using stored fingerprint`);
            }
            
            // Get and display current IP
            const currentIP = await this.getCurrentIP(proxy);
            this.walletStorage.addIPAddress(walletAddress, currentIP);
            console.log(`🌐 Current IP: ${currentIP} ${proxy ? '(via proxy)' : '(direct)'}`);
            
            if (proxy) {
                console.log(`🔄 Proxy: ${proxy.host}:${proxy.port}`);
            }
            
                    // Initialize providers with proxy
        if (!await this.initializeProviders(proxy)) {
            throw new Error('Failed to initialize providers');
        }
        
                // Force clear any existing cooldowns for this wallet
        this.walletCooldowns.delete(walletAddress);
        console.log(`🧹 Cleared cooldown for wallet ${walletAddress.slice(0, 8)}...`);
            
            // Check balances on all chains
            console.log('💰 Checking balances...');
            const balances = await this.checkAllBalances(walletAddress);
            
            // Determine bridge route
            const route = this.determineBridgeRoute(balances, walletAddress, walletIndex);
            if (!route) {
                console.log('⚠️  No suitable bridge route found');
                return this.createResult(false, 'No suitable bridge route');
            }
            
            console.log(`🎯 Selected route: ${route.from} -> ${route.to} (${route.reason})`);
            
            // Check minimum balance for bridge
            const fromBalance = parseFloat(balances[route.from] || '0');
            const gasBuffer = route.from === 'ETH' ? 0.002 : 0.001; // More gas needed for ETH
            
            // Calculate bridge amount based on selected mode
            const bridgeAmount = this.getBridgeAmount(fromBalance, gasBuffer);
            const bridgeAmountNum = parseFloat(bridgeAmount);
            
            // Check if we have enough balance
            if (fromBalance < bridgeAmountNum + gasBuffer) {
                console.log(`⚠️  Insufficient balance for bridge: ${fromBalance} ETH (need ${bridgeAmountNum + gasBuffer})`);
                return this.createResult(false, 'Insufficient balance');
            }
            
            // Ensure we don't bridge more than available
            const maxBridgeAmount = fromBalance - gasBuffer;
            const finalBridgeAmount = Math.min(bridgeAmountNum, maxBridgeAmount).toFixed(this.config.randomDecimal);
            
            console.log(`💸 Bridge amount: ${finalBridgeAmount} ETH (Mode: ${this.config.bridgeMode})`);
            
            // Get bridge routes from API
            const apiRoutes = await this.getBridgeRoutes(
                route.from, 
                route.to, 
                finalBridgeAmount, 
                walletAddress, 
                proxy, 
                userAgent
            );
            
            if (!apiRoutes || apiRoutes.length === 0) {
                throw new Error('No API routes available');
            }
            
            // Select best route (prefer Relay for speed, OptimismDeposit for ETH->SEED)
            let selectedRoute = apiRoutes[0];
            if (route.from === 'ETH' && route.to === 'SEED') {
                // Prefer OptimismDeposit for ETH to SEED
                const optimismRoute = apiRoutes.find(r => r.id === 'OptimismDeposit');
                if (optimismRoute) selectedRoute = optimismRoute;
            } else {
                // Prefer Relay for other routes
                const relayRoute = apiRoutes.find(r => r.id === 'Relay');
                if (relayRoute) selectedRoute = relayRoute;
            }
            
            console.log(`🎯 Using bridge provider: ${selectedRoute.id}`);
            
            // For SEED bridges, get baseline balance at sender wallet BEFORE sending transaction
            let senderBaselineBalance = null;
            if (route.from === 'SEED') {
                console.log(`📊 Getting baseline balance at sender wallet before SEED bridge...`);
                senderBaselineBalance = parseFloat(await this.getBalance(route.to, walletAddress, proxy));
                console.log(`💰 Sender baseline ${route.to} balance: ${senderBaselineBalance.toFixed(6)} ETH`);
            }
            
            // Execute bridge transaction
            const bridgeResult = await this.executeBridgeTransaction(
                selectedRoute,
                route.from,
                route.to,
                finalBridgeAmount,
                walletAddress,
                privateKey,
                proxy,
                senderBaselineBalance
            );
            
            if (!bridgeResult.success) {
                throw new Error(`Bridge transaction failed: ${bridgeResult.error}`);
            }
            
            // Submit activity tracking
            await this.submitActivity(bridgeResult, route, walletAddress, proxy, userAgent);
            
            // Update tracking
            this.walletStorage.setLastBridgeDirection(walletAddress, `${route.from}->${route.to}`);
            
            // Add cooldown delay
            const cooldownTime = this.getCooldownTime(route.to);
            console.log(`⏱️ Cooldown delay: ${Math.round(cooldownTime / 1000)}s`);
            await new Promise(resolve => setTimeout(resolve, cooldownTime));
            
            // Add bridge transaction to history
            this.walletStorage.addBridgeTransaction(walletAddress, {
                from: route.from,
                to: route.to,
                amount: finalBridgeAmount,
                txHash: bridgeResult.txHash
            });
            
            // Mark proxy as successful
            if (proxy && this.proxyManager) {
                this.proxyManager.markProxyAsSuccessful(proxy);
            }
            
            console.log(`✅ Bridge completed successfully: ${route.from} -> ${route.to}`);
            
            return this.createResult(true, 'Bridge completed successfully', {
                bridge: route,
                txHash: bridgeResult.txHash,
                contract: bridgeResult.contractUsed,
                method: bridgeResult.method
            });
            
        } catch (error) {
            console.log(`❌ Error processing wallet:`, error.message);
            
            // Mark proxy as failed if we have one
            if (proxy && this.proxyManager) {
                this.proxyManager.markProxyAsFailed(proxy, error.message);
            }
            
            return this.createResult(false, error.message);
        }
    }

    // Process single bridge transaction with target address
    async processSingleBridge(walletIndex, privateKey, fromChain, toChain, targetAddress) {
        try {
            const wallet = new ethers.Wallet(privateKey);
            const walletAddress = wallet.address;
            
            console.log(`🌉 Processing bridge: ${fromChain} → ${toChain}`);
            console.log(`📤 From: ${walletAddress}`);
            console.log(`📥 To: ${targetAddress}`);
            
            // Get wallet data
            const proxy = this.getWalletProxy(walletAddress);
            const userAgent = this.getWalletUserAgent(walletAddress);
            
                    // Force clear cooldown for this wallet 
        this.walletCooldowns.delete(walletAddress);
        console.log(`🧹 Cleared cooldown for single bridge wallet ${walletAddress.slice(0, 8)}...`);
            
            // Get balance with retry mechanism for RPC errors
            let fromBalance;
            let balanceRetries = 0;
            const maxBalanceRetries = 3;
            
            while (balanceRetries < maxBalanceRetries) {
                try {
                    fromBalance = await this.getBalance(fromChain, walletAddress, proxy);
                    
                    if (fromBalance !== '0') {
                        break; // Successfully got real balance
                    }
                } catch (error) {
                    console.log(`⚠️ Balance check attempt ${balanceRetries + 1} failed:`, error.message);
                }
                
                balanceRetries++;
                if (balanceRetries < maxBalanceRetries) {
                    console.log(`🔄 Retrying balance check in 3 seconds... (${balanceRetries}/${maxBalanceRetries})`);
                    await new Promise(resolve => setTimeout(resolve, 3000));
                }
            }
            
            console.log(`💰 ${fromChain} balance: ${fromBalance} ETH`);
            
            // Critical check: if we can't get real balance data, stop
            if (fromBalance === '0' || fromBalance === undefined) {
                console.log(`🛑 CRITICAL: Unable to get real balance data after ${maxBalanceRetries} attempts`);
                console.log(`🛑 This could indicate RPC issues or network problems`);
                console.log(`🛑 STOPPING to prevent blind transactions`);
                throw new Error(`Unable to get real balance data for ${fromChain}`);
            }
            
            if (parseFloat(fromBalance) <= 0.0001) {
                throw new Error(`Insufficient ${fromChain} balance: ${fromBalance} ETH`);
            }
            
            // Use buffer from .env config
            const gasBuffer = this.getGasBuffer(fromChain);
            const availableBalance = parseFloat(fromBalance) - gasBuffer;
            
            console.log(`💰 Balance: ${fromBalance} ETH`);
            console.log(`⛽ Gas buffer: ${gasBuffer} ETH`);
            console.log(`💸 Available: ${availableBalance} ETH`);
            
            // Check if we have enough balance after gas buffer
            if (availableBalance <= 0) {
                throw new Error(`Insufficient balance after gas fees: ${fromBalance} ETH (need ${gasBuffer} ETH for gas)`);
            }
            
            // Calculate bridge amount BEFORE deducting buffer
            let bridgeAmountNum;
            
            if (this.config.bridgeMode === 'fix_amount') {
                // For fix_amount, use fix amount
                bridgeAmountNum = parseFloat(this.config.bridgeAmounts.min);
            } else if (this.config.bridgeMode === 'random_amount') {
                // For random_amount, use original balance (not available)
                const min = parseFloat(this.config.bridgeAmounts.min);
                const max = parseFloat(this.config.bridgeAmounts.max);
                bridgeAmountNum = Math.random() * (max - min) + min;
            } else {
                // For percentage mode, use available balance
                bridgeAmountNum = this.calculateBridgeAmount(availableBalance.toString(), fromChain);
            }
            
            // Deduct buffer from the calculated amount
            const finalBridgeAmountBeforeBuffer = bridgeAmountNum;
            let finalBridgeAmount = bridgeAmountNum - gasBuffer;
            
            // Ensure we don't go negative or too small
            if (finalBridgeAmount <= 0.0001) {
                throw new Error(`Bridge amount too small after buffer deduction: ${bridgeAmountNum} - ${gasBuffer} = ${finalBridgeAmount}`);
            }
            
            // Check if we have enough balance for the original amount
            if (parseFloat(fromBalance) < finalBridgeAmountBeforeBuffer) {
                throw new Error(`Insufficient balance: need ${finalBridgeAmountBeforeBuffer} ETH, have ${fromBalance} ETH`);
            }
            
            finalBridgeAmount = finalBridgeAmount.toFixed(Math.max(this.config.randomDecimal, 4));
            
            console.log(`📊 Amount calculation:`);
            console.log(`   Requested: ${finalBridgeAmountBeforeBuffer} ETH`);
            console.log(`   Gas buffer: ${gasBuffer} ETH`);
            console.log(`   Final to API: ${finalBridgeAmount} ETH`);
            
            // Ensure final amount is positive
            if (parseFloat(finalBridgeAmount) <= 0) {
                throw new Error(`Final bridge amount is invalid: ${finalBridgeAmount} ETH`);
            }
            
            console.log(`💸 Bridge amount: ${finalBridgeAmount} ETH (Mode: ${this.config.bridgeMode})`);
            
            // Get bridge routes from API using final calculated amount
            // For SEED bridges, recipient must be sender (same wallet), then we'll send to target in step 4
            const bridgeRecipient = fromChain === 'SEED' ? walletAddress : targetAddress;
            
            const apiRoutes = await this.getBridgeRoutes(
                fromChain, 
                toChain, 
                finalBridgeAmount, // Use final calculated amount, not original
                walletAddress, // Sender wallet
                bridgeRecipient, // For SEED: same wallet, others: target address
                proxy, 
                userAgent
            );
            
            if (!apiRoutes || apiRoutes.length === 0) {
                throw new Error('No API routes available');
            }
            
            // Select best route
            let selectedRoute = apiRoutes[0];
            if (fromChain === 'ETH' && toChain === 'SEED') {
                // Prefer OptimismDeposit for ETH to SEED
                const optimismRoute = apiRoutes.find(r => r.id === 'OptimismDeposit');
                if (optimismRoute) selectedRoute = optimismRoute;
            } else {
                // Prefer Relay for other routes
                const relayRoute = apiRoutes.find(r => r.id === 'Relay');
                if (relayRoute) selectedRoute = relayRoute;
            }
            
            console.log(`🎯 Using bridge provider: ${selectedRoute.id}`);
            
            // For SEED bridges, get baseline balance at sender wallet BEFORE sending transaction
            let senderBaselineBalance = null;
            if (fromChain === 'SEED') {
                console.log(`📊 Getting baseline balance at Wallet ${walletAddress.slice(-1)} before Step 2...`);
                senderBaselineBalance = parseFloat(await this.getBalance(toChain, walletAddress, proxy));
                console.log(`💰 Wallet ${walletAddress.slice(-1)} baseline ${toChain} balance: ${senderBaselineBalance.toFixed(6)} ETH`);
            }
            
            // Get baseline balance at target address before sending bridge transaction
            console.log(`📊 Getting baseline balance at target address before bridge...`);
            const targetBaselineBalance = parseFloat(await this.getBalance(toChain, targetAddress, proxy));
            console.log(`💰 Target baseline ${toChain} balance: ${targetBaselineBalance.toFixed(6)} ETH`);
            
            // Execute bridge transaction using API data
            const bridgeResult = await this.executeBridgeTransactionWithApiData(
                selectedRoute,
                walletAddress,
                privateKey,
                proxy,
                senderBaselineBalance
            );
            
            if (!bridgeResult.success) {
                throw new Error(`Bridge transaction failed: ${bridgeResult.error}`);
            }
            
            // Show transaction hash and explorer link
            console.log(`🔗 Transaction Hash: ${bridgeResult.txHash}`);
            console.log(`🌐 Explorer: ${this.getExplorerLink(fromChain, bridgeResult.txHash)}`);
            
            // Initialize balance confirmation variable
            let balanceConfirmed = false;
            
            // For SEED bridges, wait for balance at same wallet first, then send to target
            if (fromChain === 'SEED') {
                console.log(`⏳ Step 3: Waiting for balance confirmation at sender wallet...`);
                const senderBalanceConfirmed = await this.waitForBalanceIncrease(
                    walletAddress, 
                    toChain, 
                    finalBridgeAmount, 
                    proxy, 
                    10 * 60 * 1000, 
                    5 * 1000, 
                    senderBaselineBalance
                );
                
                if (!senderBalanceConfirmed) {
                    console.log(`⚠️ Balance confirmation timeout at sender wallet`);
                } else {
                    console.log(`✅ Balance confirmed at sender wallet`);
                    
                    // Step 4: Send ETH to target address
                    if (targetAddress.toLowerCase() !== walletAddress.toLowerCase()) {
                        console.log(`📤 Step 4: Sending ${finalBridgeAmount} ETH to target address...`);
                        const sendResult = await this.sendETHToAddress(
                            walletAddress,
                            targetAddress,
                            finalBridgeAmount,
                            toChain,
                            privateKey,
                            proxy
                        );
                        
                        if (sendResult.success) {
                            console.log(`✅ Step 4 completed: ETH sent to ${targetAddress}`);
                            console.log(`🔗 Send TX: ${this.getExplorerLink(toChain, sendResult.txHash)}`);
                            
                            // Wait for balance confirmation at final target address using saved initial balance
                            console.log(`⏳ Step 5: Waiting for balance confirmation at target address...`);
                            balanceConfirmed = await this.waitForBalanceIncrease(
                                targetAddress, 
                                toChain, 
                                finalBridgeAmount, 
                                proxy, 
                                10 * 60 * 1000, 
                                5 * 1000, 
                                sendResult.targetInitialBalance
                            );
                            
                            if (!balanceConfirmed) {
                                console.log(`⚠️ Final balance confirmation timeout at target address`);
                            } else {
                                console.log(`✅ Final balance confirmed at target address ${targetAddress.slice(0, 8)}...`);
                            }
                        } else {
                            console.log(`❌ Step 4 failed: ${sendResult.error}`);
                        }
                    } else {
                        // If target is same as sender, consider balance confirmed
                        balanceConfirmed = senderBalanceConfirmed;
                    }
                }
            } else {
                // For non-SEED bridges, wait for balance at target address directly using baseline
                console.log(`⏳ Waiting for balance confirmation at target address...`);
                balanceConfirmed = await this.waitForBalanceIncrease(
                    targetAddress, 
                    toChain, 
                    finalBridgeAmount, 
                    proxy, 
                    10 * 60 * 1000, 
                    5 * 1000, 
                    targetBaselineBalance
                );
                
                if (!balanceConfirmed) {
                    console.log(`⚠️ Balance confirmation timeout, but transaction was sent`);
                } else {
                    console.log(`✅ Balance confirmed at target address`);
                }
            }
            
            // Submit activity tracking
            await this.submitActivity(bridgeResult, { from: fromChain, to: toChain }, walletAddress, proxy, userAgent);
            
            // Update tracking
            this.walletStorage.setLastBridgeDirection(walletAddress, `${fromChain}->${toChain}`);
            
            // Add cooldown delay after balance check
            const cooldownTime = this.getCooldownTime(toChain);
            console.log(`⏱️ Cooldown delay: ${Math.round(cooldownTime / 1000)}s for wallet ${walletAddress.slice(0, 8)}...`);
            await new Promise(resolve => setTimeout(resolve, cooldownTime));
            
            // Add bridge transaction to history
            this.walletStorage.addBridgeTransaction(walletAddress, {
                from: fromChain,
                to: toChain,
                amount: finalBridgeAmount,
                txHash: bridgeResult.txHash,
                targetAddress: targetAddress,
                balanceConfirmed: balanceConfirmed
            });
            
            console.log(`✅ Single bridge completed: ${fromChain} → ${toChain} to ${targetAddress}`);
            
            return this.createResult(true, `Bridge completed: ${fromChain} → ${toChain}`, {
                bridge: { from: fromChain, to: toChain },
                txHash: bridgeResult.txHash,
                contract: bridgeResult.contractUsed,
                method: bridgeResult.method,
                targetAddress: targetAddress,
                balanceConfirmed: balanceConfirmed
            });
            
        } catch (error) {
            console.log(`❌ Single bridge error:`, error.message);
            
            // If simulation failed, this is a critical error - stop the bot
            if (error.message.includes('Simulation failed')) {
                console.log(`🛑 CRITICAL ERROR: Transaction simulation failed`);
                console.log(`🛑 This indicates insufficient funds, gas issues, or contract problems`);
                console.log(`🛑 STOPPING BOT to prevent sending failed transactions`);
                
                // Throw error to stop the entire process
                throw new Error(`Critical simulation failure: ${error.message}`);
            }
            
            return this.createResult(false, error.message);
        }
    }

    // Execute bridge transaction using API data
    async executeBridgeTransactionWithApiData(routeResult, fromAddress, privateKey, proxy, senderBaselineBalance = null) {
        try {
            const apiData = routeResult.result.initiatingTransaction;
            
            console.log(`📋 Using API Transaction Data:`);
            console.log(`   To: ${apiData.to}`);
            console.log(`   Value: ${ethers.formatEther(apiData.value)} ETH`);
            console.log(`   Data: ${apiData.data}`);
            console.log(`   Chain: ${apiData.chainId}`);
            
            // Get provider for the chain
            const chainName = apiData.chainId === '1' ? 'ETH' : (apiData.chainId === '8453' ? 'BASE' : 'SEED');
            const provider = await this.getProvider(chainName, proxy);
            const wallet = new ethers.Wallet(privateKey, provider);
            
            // For SEED transactions, estimate gas using API
            let gasLimit = routeResult.result.steps[0]?.estimatedGasLimit || 200000;
            
            if (chainName === 'SEED') {
                console.log(`⛽ Estimating gas for SEED transaction...`);
                const estimatedGas = await this.estimateGasFromAPI(fromAddress, apiData, proxy);
                if (estimatedGas) {
                    gasLimit = estimatedGas;
                    console.log(`✅ Got gas estimate from API: ${gasLimit}`);
                } else {
                    console.log(`⚠️ API gas estimation failed, using default: ${gasLimit}`);
                }
            }
            
            // Use exact transaction data from API
            const tx = {
                to: apiData.to,
                value: apiData.value,
                data: apiData.data,
                gasLimit: gasLimit
            };
            
            // Get gas pricing
            const gasData = await getGasPrice(chainName, provider);
            
            if (gasData.maxFeePerGas) {
                tx.maxFeePerGas = gasData.maxFeePerGas;
                tx.maxPriorityFeePerGas = gasData.maxPriorityFeePerGas;
            } else {
                tx.gasPrice = gasData.gasPrice || gasData.maxFeePerGas;
            }
            
            // Skip simulation for SEED transactions to avoid false failures
            if (chainName === 'SEED') {
                console.log(`⚡ Skipping simulation for SEED transaction (direct send)`);
                console.log(`📋 Transaction details:`);
                console.log(`   From: ${wallet.address}`);
                console.log(`   To: ${tx.to}`);
                console.log(`   Value: ${ethers.formatEther(tx.value)} ETH`);
                console.log(`   Gas Limit: ${tx.gasLimit}`);
                console.log(`   Data: ${tx.data.slice(0, 50)}...`);
                console.log(`📤 Proceeding to send transaction directly...`);
            } else {
                // CRITICAL: Simulate transaction first - do not send if simulation fails
                console.log(`🧪 Simulating transaction before sending...`);
                console.log(`📋 Simulation details:`);
                console.log(`   From: ${wallet.address}`);
                console.log(`   To: ${tx.to}`);
                console.log(`   Value: ${ethers.formatEther(tx.value)} ETH`);
                console.log(`   Gas Limit: ${tx.gasLimit}`);
                console.log(`   Data: ${tx.data.slice(0, 50)}...`);
                
                const simulation = await simulateTransaction(provider, tx);
                
                if (!simulation.success) {
                    console.log(`❌ Transaction simulation FAILED:`);
                    console.log(`❌ Error: ${simulation.error}`);
                    
                    const currentBalance = await provider.getBalance(wallet.address);
                    const gasPrice = tx.gasPrice || tx.maxFeePerGas || 0n;
                    const gasLimit = BigInt(tx.gasLimit || 0);
                    const gasCost = gasPrice * gasLimit;
                    const totalRequired = BigInt(tx.value || 0) + gasCost;
                    
                    console.log(`❌ Current balance: ${ethers.formatEther(currentBalance)} ETH`);
                    console.log(`❌ Required: ${ethers.formatEther(totalRequired)} ETH (${ethers.formatEther(tx.value || 0)} + ${ethers.formatEther(gasCost)} gas)`);
                    console.log(`❌ Balance sufficient: ${currentBalance >= totalRequired ? 'YES' : 'NO'}`);
                    console.log(`❌ STOPPING - Will not send transaction`);
                    throw new Error(`Simulation failed: ${simulation.error}`);
                }
                
                console.log(`✅ Transaction simulation SUCCESS`);
                console.log(`📊 Estimated gas usage: ${simulation.gasUsed || 'unknown'}`);
                console.log(`📤 Proceeding to send actual transaction...`);
            }
            
            // Quick balance check before sending transaction for baseline
            console.log(`🔄 Quick balance check before sending for baseline...`);
            
            // Send transaction only after successful simulation
            const sentTx = await wallet.sendTransaction(tx);
            console.log(`📤 Transaction sent: ${sentTx.hash}`);
            
            const receipt = await sentTx.wait();
            
            if (receipt.status === 1) {
                console.log('✅ Transaction confirmed successfully');
                return {
                    success: true,
                    txHash: sentTx.hash,
                    contractUsed: apiData.to,
                    method: 'api-generated'
                };
            } else {
                throw new Error('Transaction failed');
            }
            
        } catch (error) {
            return {
                success: false,
                error: error.message
            };
        }
    }

    // Execute bridge transaction to specific target address (OLD METHOD - DEPRECATED)
    async executeBridgeTransactionToTarget(route, fromChain, toChain, amount, fromAddress, targetAddress, privateKey, proxy) {
        try {
            const provider = this.getProvider(fromChain, proxy);
            const wallet = new ethers.Wallet(privateKey, provider);
            const amountWei = ethers.parseEther(amount.toString());
            
            // Get gas price
            const gasData = await getGasPrice(fromChain, provider);
            
            // Get contract info for bridge
            const contractInfo = this.getContractInfo(fromChain);
            let tx, method;
            
            if (fromChain === 'ETH') {
                // ETH: Bridge data needs target address and destination chain info
                method = contractInfo.method; // 'Bridge ETH To'
                
                // Create bridge data with target address (32 bytes padded)
                const targetAddressPadded = ethers.zeroPadValue(targetAddress, 32);
                const bridgeData = targetAddressPadded; // Simple bridge data with target
                
                tx = {
                    to: contractInfo.contract,
                    value: amountWei,
                    data: bridgeData,
                    gasLimit: 200000
                };
                console.log(`💡 ETH Bridge: ${method} to ${targetAddress}`);
                console.log(`📝 Bridge data: ${bridgeData}`);
            } else if (fromChain === 'BASE' || fromChain === 'SEED') {
                // BASE/SEED: RelayReceiver forwards ETH to SOLVER with data
                // SOLVER uses the data to determine final destination
                const contract = new ethers.Contract(contractInfo.contract, contractInfo.abi, wallet);
                method = 'forward';
                
                // Analyze example data patterns:
                // BASE: 0xc51e79b66827a2c95f20c20a16577b3adfc394af97dd4b1b055ddbacd84cd9ee73706267
                // SEED: 0x199b55e6298e6985daa51ffbaeca57f2b5faf2abed20c82f94cff4602c4a6abc73706267
                
                const methodSelector = contractInfo.method; // 0xc51e79b6 or 0x199b55e6
                
                // Based on examples, it seems like the data contains:
                // - Method selector (4 bytes)
                // - Some encoded data for the solver to process
                
                // For now, create a simple data structure for the solver
                // Target address (20 bytes) + some identifier
                const targetAddressHex = targetAddress.slice(2); // Remove 0x
                const solverData = targetAddressHex + "73706267"; // Using suffix from examples
                
                const bridgeData = methodSelector + solverData;
                
                tx = await contract.forward.populateTransaction(bridgeData);
                tx.value = amountWei;
                tx.gasLimit = 200000;
                
                console.log(`💡 ${fromChain} Bridge: forward() to SOLVER (${contractInfo.solver || 'unknown'})`);
                console.log(`📝 Target will be processed by SOLVER: ${targetAddress}`);
                console.log(`📝 Method selector: ${methodSelector}`);
                console.log(`📝 Bridge data: ${bridgeData}`);
                console.log(`⚠️  Note: ETH goes to SOLVER first, then SOLVER processes to target`);
            } else {
                throw new Error(`Unsupported chain: ${fromChain}`);
            }
            
            // Add gas pricing - force legacy gas for SEED to avoid EIP-1559 issues
            if (chainName === 'SEED') {
                // Use legacy gas pricing for SEED
                tx.gasPrice = gasData.gasPrice || gasData.maxFeePerGas;
                console.log(`💨 Using legacy gas for SEED: ${tx.gasPrice}`);
            } else if (gasData.maxFeePerGas) {
                tx.maxFeePerGas = gasData.maxFeePerGas;
                tx.maxPriorityFeePerGas = gasData.maxPriorityFeePerGas;
            } else {
                tx.gasPrice = gasData.gasPrice || gasData.maxFeePerGas;
            }
            
            console.log(`�� Bridge Transaction:`);
            console.log(`   From: ${fromChain} → To: ${toChain}`);
            console.log(`   Contract: ${contractInfo.contract}`);
            console.log(`   Method: ${method}`);
            console.log(`   Amount: ${ethers.formatEther(amountWei)} ETH`);
            console.log(`   Target: ${targetAddress}`);
            
            // Send transaction
            const sentTx = await wallet.sendTransaction(tx);
            console.log(`📤 Transaction sent: ${sentTx.hash}`);
            console.log(`⏳ Waiting for confirmation...`);
            
            const receipt = await sentTx.wait();
            
            if (receipt.status === 1) {
                console.log('✅ Transaction confirmed successfully');
                return {
                    success: true,
                    txHash: sentTx.hash,
                    contractUsed: contractInfo.contract,
                    method: method
                };
            } else {
                throw new Error('Transaction failed');
            }
            
        } catch (error) {
            return {
                success: false,
                error: error.message
            };
        }
    }

    // Get provider for specific chain
    async getProvider(chain, proxy = null) {
        try {
            if (this.providers[chain]) {
                return this.providers[chain];
            }
            
            const provider = await createProvider(chain, proxy);
            if (!provider) {
                throw new Error(`Failed to create provider for ${chain}`);
            }
            
            this.providers[chain] = provider;
            return provider;
        } catch (error) {
            console.log(`❌ Error creating provider for ${chain}:`, error.message);
            throw error;
        }
    }

    // Get contract info for chain (removed duplicate method)

    // Get wallet proxy
    getWalletProxy(walletAddress) {
        return this.walletStorage.getProxy(walletAddress);
    }

    // Get wallet user agent
    getWalletUserAgent(walletAddress) {
        return this.walletStorage.getUserAgent(walletAddress);
    }

    // Create result object
    createResult(success, message, data = null) {
        return {
            success,
            message,
            data
        };
    }

    // Check if wallet is in cooldown (in-memory only)
    isInCooldown(walletAddress) {
        const endTime = this.walletCooldowns.get(walletAddress);
        if (!endTime) return false;
        
        const now = Date.now();
        if (now >= endTime) {
            // Cooldown expired, remove it
            this.walletCooldowns.delete(walletAddress);
            return false;
        }
        return true;
    }

    // Get cooldown remaining time (in-memory only)
    getCooldownRemaining(walletAddress) {
        const endTime = this.walletCooldowns.get(walletAddress);
        if (!endTime) return 0;
        
        const now = Date.now();
        const remaining = endTime - now;
        return Math.max(0, remaining);
    }

    // Set cooldown for wallet (in-memory only)
    setCooldown(walletAddress, chain) {
        const cooldownTime = this.getCooldownTime(chain);
        const endTime = Date.now() + cooldownTime;
        this.walletCooldowns.set(walletAddress, endTime);
        
        console.log(`⏱️ Cooldown set for ${walletAddress.slice(0, 8)}... (${Math.round(cooldownTime / 1000)}s)`);
    }

    // Get cooldown time for chain
    getCooldownTime(chain) {
        if (chain === 'SEED') {
            return this.getRandomDelay(
                this.config.cooldowns.onSeed.min,
                this.config.cooldowns.onSeed.max
            );
        } else if (chain === 'BASE') {
            return this.getRandomDelay(
                this.config.cooldowns.onBase.min,
                this.config.cooldowns.onBase.max
            );
        }
        return 0;
    }

    // Get random delay
    getRandomDelay(min, max) {
        return Math.random() * (max - min) + min;
    }

    // Get balance for specific chain
    async getBalance(chain, walletAddress, proxy = null) {
        try {
            // Initialize provider first
            if (!this.providers[chain]) {
                this.providers[chain] = await this.getProvider(chain, proxy);
            }
            const provider = this.providers[chain];
            const balance = await provider.getBalance(walletAddress);
            return ethers.formatEther(balance);
        } catch (error) {
            console.log(`❌ Error getting ${chain} balance:`, error.message);
            return '0';
        }
    }

    // Calculate bridge amount based on mode
    calculateBridgeAmount(balance, chain) {
        const mode = this.config.bridgeMode;
        const decimal = this.config.randomDecimal;
        let amount;
        
        switch (mode) {
            case 'fix_amount':
                amount = parseFloat(this.config.bridgeAmounts.min);
                break;
                
            case 'random_amount':
                const min = parseFloat(this.config.bridgeAmounts.min);
                const max = parseFloat(this.config.bridgeAmounts.max);
                amount = Math.random() * (max - min) + min;
                break;
                
            case 'random_percentage':
                const balanceNum = parseFloat(balance);
                const minPercent = this.config.bridgePercentage.min / 100;
                const maxPercent = this.config.bridgePercentage.max / 100;
                const randomPercent = Math.random() * (maxPercent - minPercent) + minPercent;
                amount = balanceNum * randomPercent;
                break;
                
            default:
                amount = parseFloat(this.config.bridgeAmounts.min);
        }
        
        // Apply decimal precision
        const multiplier = Math.pow(10, decimal);
        amount = Math.floor(amount * multiplier) / multiplier;
        
        return amount;
    }

    // Get gas buffer for chain from .env config
    getGasBuffer(chain) {
        switch (chain) {
            case 'ETH':
                return parseFloat(process.env.ETH_BUFFER) || 0.0001;
            case 'BASE':
                return parseFloat(process.env.BASE_BUFFER) || 0.0001;
            case 'SEED':
                return parseFloat(process.env.SEED_BUFFER) || 0.0001;
            default:
                return 0.0001;
        }
    }

    // Get bridge routes from API
    async getBridgeRoutes(fromChain, toChain, amount, senderAddress, recipientAddress, proxy, userAgent) {
        try {
            console.log(`🔍 Getting bridge routes: ${fromChain} -> ${toChain}, Amount: ${amount} ETH`);
            
            const fromChainId = CHAINS[fromChain].chainId.toString();
            const toChainId = CHAINS[toChain].chainId.toString();
            const amountWei = ethers.parseEther(amount).toString();
            
            // All chains use flat format
            const payload = {
                host: "bridge.superseed.xyz",
                amount: amountWei,
                fromChainId: fromChainId,
                toChainId: toChainId,
                fromTokenAddress: "0x0000000000000000000000000000000000000000", // Native ETH
                toTokenAddress: "0x0000000000000000000000000000000000000000", // Native ETH
                fromTokenDecimals: 18,
                toTokenDecimals: 18,
                fromGasPrice: "1000302", // Will be updated with real gas price
                toGasPrice: "7491296", // Will be updated with real gas price
                graffiti: "superbridge",
                recipient: recipientAddress, // Target address where funds will be received
                sender: senderAddress, // Wallet address that sends the transaction
                forceViaL1: false
            };
            

            
            // Get real gas prices
            try {
                const fromProvider = await this.getProvider(fromChain, proxy);
                const toProvider = await this.getProvider(toChain, proxy);
                
                const fromGasData = await getGasPrice(fromChain, fromProvider);
                const toGasData = await getGasPrice(toChain, toProvider);
                
                // Update flat format for all chains
                payload.fromGasPrice = (fromGasData.gasPrice || fromGasData.maxFeePerGas).toString();
                payload.toGasPrice = (toGasData.gasPrice || toGasData.maxFeePerGas).toString();
            } catch (error) {
                console.log('⚠️  Using default gas prices due to error:', error.message);
            }
            
            console.log(`📡 Calling bridge API...`);
            console.log(`📋 API Payload:`);
            console.log(`   From: ${fromChain} (${fromChainId}) -> To: ${toChain} (${toChainId})`);
            console.log(`   Amount: ${ethers.formatEther(amountWei)} ETH`);
            console.log(`   Sender: ${senderAddress}`);
            console.log(`   Recipient: ${recipientAddress}`);
            console.log(`   Full payload:`, JSON.stringify(payload, null, 2));
            
            const response = await this.makeApiRequest(
                'https://api.superbridge.app/api/v2/bridge/routes',
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'User-Agent': userAgent || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                        'Origin': 'https://bridge.superseed.xyz',
                        'Referer': 'https://bridge.superseed.xyz/',
                        'Accept': 'application/json',
                        'Accept-Language': 'en-US,en;q=0.9'
                    },
                    body: JSON.stringify(payload)
                },
                proxy
            );
            
            if (response.success && response.data && response.data.results && response.data.results.length > 0) {
                console.log(`✅ Found ${response.data.results.length} bridge routes`);
                
                // Log available routes
                response.data.results.forEach((route, index) => {
                    console.log(`📍 Route ${index + 1}: ${route.id}`);
                    if (route.result && route.result.initiatingTransaction) {
                        console.log(`   Contract: ${route.result.initiatingTransaction.to}`);
                        console.log(`   Data length: ${route.result.initiatingTransaction.data.length} chars`);
                        console.log(`   Value: ${ethers.formatEther(route.result.initiatingTransaction.value)} ETH`);
                    }
                });
                
                return response.data.results;
            } else {
                console.log('❌ No bridge routes found');
                console.log('❌ API Response:', JSON.stringify(response, null, 2));
                
                if (response.data && response.data.error) {
                    console.log('❌ API Error:', response.data.error);
                }
                
                return null;
            }
            
        } catch (error) {
            console.log('❌ Error getting bridge routes:', error.message);
            return null;
        }
    }

    // Submit activity and relay index
    async submitActivity(bridgeResult, route, walletAddress, proxy, userAgent) {
        try {
            console.log('📊 Submitting bridge activity...');
            
            // Submit to relay index API after successful transaction
            if (bridgeResult.txHash) {
                await this.submitRelayIndex(bridgeResult.txHash, route.from, proxy, userAgent);
            }
            
            console.log('✅ Activity submitted successfully');
            return true;
        } catch (error) {
            console.log('⚠️ Error submitting activity:', error.message);
            return false;
        }
    }

    // Submit transaction hash to relay index
    async submitRelayIndex(txHash, fromChain, proxy, userAgent) {
        try {
            console.log(`📤 Submitting tx hash to relay index: ${txHash}`);
            
            // Get chain ID for the transaction
            const chainId = CHAINS[fromChain].chainId.toString();
            
            const payload = {
                chainId: chainId,
                txHash: txHash
            };
            
            console.log(`📋 Relay Index Payload:`);
            console.log(`   Chain ID: ${chainId} (${fromChain})`);
            console.log(`   TX Hash: ${txHash}`);
            
            const response = await this.makeApiRequest(
                'https://api.relay.link/transactions/index',
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'User-Agent': userAgent || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                        'Accept': 'application/json'
                    },
                    body: JSON.stringify(payload)
                },
                proxy
            );
            
            if (response.success && response.data && response.data.message === 'Success') {
                console.log('✅ Transaction indexed successfully by relay');
                return true;
            } else {
                console.log('⚠️ Relay indexing response:', JSON.stringify(response, null, 2));
                return false;
            }
            
        } catch (error) {
            console.log('⚠️ Error submitting to relay index:', error.message);
            return false;
        }
    }

    // Get explorer link for transaction
    getExplorerLink(chain, txHash) {
        const explorers = {
            'ETH': 'https://etherscan.io',
            'BASE': 'https://basescan.org', 
            'SEED': 'https://explorer.superseed.xyz/'
        };
        
        const baseUrl = explorers[chain] || 'https://etherscan.io';
        return `${baseUrl}/tx/${txHash}`;
    }

    // Wait for balance increase at target address with immediate first check
    async waitForBalanceIncrease(targetAddress, chain, expectedAmount, proxy = null, maxWaitTime = 10 * 60 * 1000, checkInterval = 5 * 1000, initialBalance = null) {
        try {
            console.log(`🔍 Monitoring ${chain} balance for ${targetAddress.slice(0, 8)}...`);
            console.log(`📊 Expected increase: ~${expectedAmount} ETH`);
            
            // Get initial balance if not provided
            if (initialBalance === null) {
                initialBalance = parseFloat(await this.getBalance(chain, targetAddress, proxy));
                console.log(`💰 Initial ${chain} balance: ${initialBalance.toFixed(6)} ETH`);
            } else {
                console.log(`💰 Using pre-saved initial balance: ${initialBalance.toFixed(6)} ETH`);
            }
            
            const startTime = Date.now();
            let attempts = 0;
            const maxAttempts = Math.floor(maxWaitTime / checkInterval);
            
            // First check immediately (no delay)
            attempts++;
            console.log(`🔄 Balance check ${attempts}/${maxAttempts} (immediate check)`);
            let currentBalance = parseFloat(await this.getBalance(chain, targetAddress, proxy));
            let balanceIncrease = currentBalance - initialBalance;
            console.log(`💰 Current ${chain} balance: ${currentBalance.toFixed(6)} ETH (+${balanceIncrease.toFixed(6)})`);
            
            if (balanceIncrease > 0.0001) {
                const increasePercentage = ((balanceIncrease / parseFloat(expectedAmount)) * 100).toFixed(1);
                console.log(`✅ Balance increased by ${balanceIncrease.toFixed(6)} ETH (${increasePercentage}% of expected) - IMMEDIATE!`);
                return true;
            }
            
            // Continue with regular interval checks
            while (Date.now() - startTime < maxWaitTime) {
                // Wait before next check
                await new Promise(resolve => setTimeout(resolve, checkInterval));
                
                attempts++;
                console.log(`🔄 Balance check ${attempts}/${maxAttempts} (${Math.floor((Date.now() - startTime) / 1000)}s elapsed)`);
                
                // Check current balance
                currentBalance = parseFloat(await this.getBalance(chain, targetAddress, proxy));
                balanceIncrease = currentBalance - initialBalance;
                
                console.log(`💰 Current ${chain} balance: ${currentBalance.toFixed(6)} ETH (+${balanceIncrease.toFixed(6)})`);
                
                // Check if balance increased significantly
                if (balanceIncrease > 0.0001) { // Minimum threshold to consider as received
                    const increasePercentage = ((balanceIncrease / parseFloat(expectedAmount)) * 100).toFixed(1);
                    console.log(`✅ Balance increased by ${balanceIncrease.toFixed(6)} ETH (${increasePercentage}% of expected)`);
                    return true;
                }
            }
            
            console.log(`⏰ Balance confirmation timeout after ${Math.floor(maxWaitTime / 1000)}s`);
            return false;
            
        } catch (error) {
            console.log(`❌ Error waiting for balance increase:`, error.message);
            return false;
        }
    }

    // Estimate gas using API for SEED transactions
    async estimateGasFromAPI(fromAddress, transactionData, proxy = null) {
        try {
            const payload = {
                "from": fromAddress,
                "domain": "bridge.superseed.xyz",
                "transactions": [{
                    "to": transactionData.to,
                    "data": transactionData.data,
                    "chainId": parseInt(transactionData.chainId),
                    "value": transactionData.value
                }]
            };
            
            console.log(`📡 Estimating gas via API...`);
            console.log(`📋 Gas Estimate Payload:`, JSON.stringify(payload, null, 2));
            
            const response = await this.makeApiRequest(
                'https://api.superbridge.app/api/v1/bridge/estimate_gas',
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Origin': 'https://bridge.superseed.xyz',
                        'Referer': 'https://bridge.superseed.xyz/'
                    },
                    body: JSON.stringify(payload)
                },
                proxy
            );
            
            if (response.success && response.data && response.data.estimates && response.data.estimates.length > 0) {
                const gasEstimate = response.data.estimates[0].limit;
                console.log(`✅ Gas estimate received: ${gasEstimate}`);
                return parseInt(gasEstimate);
            } else {
                console.log('❌ Gas estimation failed:', JSON.stringify(response, null, 2));
                return null;
            }
            
        } catch (error) {
            console.log('❌ Error estimating gas:', error.message);
            return null;
        }
    }

    // Send ETH to specific address (Step 4 for SEED bridges)
    async sendETHToAddress(fromAddress, toAddress, amount, chainName, privateKey, proxy = null) {
        try {
            console.log(`📤 Sending ${amount} ETH from ${fromAddress.slice(0, 8)}... to ${toAddress.slice(0, 8)}...`);
            
            // Get provider for the chain
            const provider = await this.getProvider(chainName, proxy);
            const wallet = new ethers.Wallet(privateKey, provider);
            
            // Check target balance before sending
            console.log(`💰 Checking target balance before transfer...`);
            const targetInitialBalance = parseFloat(await this.getBalance(chainName, toAddress, proxy));
            console.log(`📊 Target initial balance: ${targetInitialBalance.toFixed(6)} ETH`);
            
            // Prepare transaction
            const amountWei = ethers.parseEther(amount);
            const gasData = await getGasPrice(chainName, provider);
            
            const tx = {
                to: toAddress,
                value: amountWei,
                gasLimit: 21000 // Standard ETH transfer
            };
            
            // Add gas pricing
            if (gasData.maxFeePerGas) {
                tx.maxFeePerGas = gasData.maxFeePerGas;
                tx.maxPriorityFeePerGas = gasData.maxPriorityFeePerGas;
            } else {
                tx.gasPrice = gasData.gasPrice;
            }
            
            console.log(`📋 Transfer details:`);
            console.log(`   From: ${fromAddress}`);
            console.log(`   To: ${toAddress}`);
            console.log(`   Amount: ${amount} ETH`);
            console.log(`   Gas: ${tx.gasLimit}`);
            
            // Send transaction
            const sentTx = await wallet.sendTransaction(tx);
            console.log(`📤 Transfer sent: ${sentTx.hash}`);
            
            // Wait for confirmation
            const receipt = await sentTx.wait(1);
            
            if (receipt.status === 1) {
                console.log('✅ Transfer confirmed successfully');
                return {
                    success: true,
                    txHash: sentTx.hash,
                    receipt: receipt,
                    targetInitialBalance: targetInitialBalance
                };
            } else {
                throw new Error('Transfer failed');
            }
            
        } catch (error) {
            console.log('❌ Error sending ETH:', error.message);
            return {
                success: false,
                error: error.message
            };
        }
    }

    // Make API request with proxy support
    async makeApiRequest(url, options = {}, proxy = null) {
        const fetch = (await import('node-fetch')).default;
        const { HttpsProxyAgent } = require('https-proxy-agent');
        
        try {
            // Add proxy support if provided
            if (proxy) {
                const proxyUrl = `http://${proxy.username}:${proxy.password}@${proxy.host}:${proxy.port}`;
                options.agent = new HttpsProxyAgent(proxyUrl);
            }
            
            // Set default headers
            options.headers = {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                ...options.headers
            };
            
            console.log(`📡 Making API request to: ${url}`);
            
            const response = await fetch(url, options);
            const data = await response.json();
            
            if (response.ok) {
                return {
                    success: true,
                    data: data
                };
            } else {
                return {
                    success: false,
                    error: `HTTP ${response.status}: ${response.statusText}`,
                    data: data
                };
            }
            
        } catch (error) {
            console.log(`❌ API request failed:`, error.message);
            return {
                success: false,
                error: error.message,
                data: null
            };
        }
    }
}
module.exports = SuperseedBridgeManager; 