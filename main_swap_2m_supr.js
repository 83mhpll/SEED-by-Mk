require('dotenv').config();
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { ethers } = require('ethers');
const SwapManager = require('./utils/SwapManager.js');
const SuperseedBridgeManager = require('./interact/SuperseedBridgeManager.js');
const ProxyManager = require('./utils/ProxyManager.js');
const LoginManager = require('./utils/LoginManager.js');

// Bot configuration for 2M SUPR swap mode
const CONFIG = {
    // Wallet processing settings
    batchSize: 1, // Process 1 wallet at a time for large amounts
    batchDelay: {
        min: 60000, // 1 minute between wallets
        max: 120000  // 2 minutes between wallets
    },
    
    // Main loop settings
    loopDelay: {
        min: 5 * 60 * 1000,  // 5 minutes between main loops
        max: 10 * 60 * 1000  // 10 minutes between main loops
    },
    
    // Error handling
    maxRetries: 3,
    retryDelay: 15000, // 15 seconds between retries
    
    // Logging
    enableDetailedLogging: true,
    
    // 2M SUPR swap settings
    swapSettings: {
        // Fixed amount for 2M SUPR swap
        fixedAmount: 2000000, // 2,000,000 SUPR
        useFixedAmount: true, // Use fixed amount instead of percentage
        
        // Alternative: percentage-based (if useFixedAmount = false)
        percentage: 90, // 90% of balance
        
        // Minimum balance required
        minBalance: 2000000, // Must have at least 2M SUPR
        
        // Gas optimization for large transactions
        gasOptimization: true,
        maxGasPrice: 5, // 5 gwei max for SEED
        gasLimit: 500000 // Higher gas limit for large swaps
    },
    
    // Gas optimization settings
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
            SEED: 5,    // 5 gwei max (optimized for large swaps)
            ARB: 10     // 10 gwei max
        },
        
        // Gas limit optimization for large transactions
        gasLimits: {
            swap: 500000,           // Higher limit for 2M SUPR swap
            bridge: 300000,         // Higher limit for large bridge
            approval: 100000        // Higher limit for large approval
        }
    }
};

class Superseed2MSUPRSwapBot {
    constructor() {
        this.swapManager = null;
        this.bridgeManager = null;
        this.proxyManager = null;
        this.loginManager = null;
        this.privateKeys = [];
        this.running = false;
        this.currentLoop = 0;
        this.stats = {
            totalProcessed: 0,
            successfulSwaps: 0,
            successfulBridges: 0,
            failedOperations: 0,
            walletsInCooldown: 0,
            startTime: Date.now(),
            totalSUPRSwapped: 0,
            totalUSDCReceived: 0
        };
    }

    // Load private keys from file
    loadPrivateKeys() {
        try {
            const keyFile = path.join(__dirname, 'privatekey.txt');
            if (!fs.existsSync(keyFile)) {
                throw new Error('privatekey.txt file not found');
            }
            
            const content = fs.readFileSync(keyFile, 'utf8');
            this.privateKeys = content
                .split('\n')
                .map(key => key.trim())
                .filter(key => key.length > 0)
                .filter(key => key.startsWith('0x'));
            
            if (this.privateKeys.length === 0) {
                throw new Error('No valid private keys found in privatekey.txt');
            }
            
            console.log(`📂 Loaded ${this.privateKeys.length} private keys from privatekey.txt`);
            return true;
        } catch (error) {
            console.log('❌ Error loading private keys:', error.message);
            return false;
        }
    }

    // Get optimized gas price for chain
    async getOptimizedGasPrice(chainKey, provider) {
        try {
            const feeData = await provider.getFeeData();
            const multiplier = 1.01; // 1% above current gas price
            const maxGasPrice = CONFIG.gasOptimization.maxGasPrice[chainKey] || 50;
            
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
            console.log(`❌ Error getting optimized gas price for ${chainKey}:`, error.message);
            throw error;
        }
    }

    // Get optimized gas limit for operation
    getOptimizedGasLimit(operation, chainKey) {
        const gasLimits = CONFIG.gasOptimization.gasLimits;
        const baseLimit = gasLimits[operation] || 200000;
        
        // Apply chain-specific adjustments
        const chainMultipliers = {
            ETH: 1.0,    // No adjustment
            BASE: 0.8,   // 20% reduction
            SEED: 0.7,   // 30% reduction
            ARB: 0.8     // 20% reduction
        };
        
        const multiplier = chainMultipliers[chainKey] || 1.0;
        return Math.floor(baseLimit * multiplier);
    }

    // Initialize bot components
    async initialize() {
        try {
            console.log('🚀 Initializing Superseed 2M SUPR Swap Bot...');
            
            // Load private keys
            if (!this.loadPrivateKeys()) {
                return false;
            }
            
            // Initialize swap manager
            this.swapManager = new SwapManager();
            const swapInitialized = await this.swapManager.initialize();
            if (!swapInitialized) {
                throw new Error('Failed to initialize swap manager');
            }
            
            // Initialize bridge manager (reuse existing SuperseedBridgeManager)
            this.bridgeManager = new SuperseedBridgeManager();
            
            // Initialize proxy manager if proxy is enabled
            if (process.env.PROXY_USE === 'true') {
                this.proxyManager = new ProxyManager();
                await this.proxyManager.initialize();
                console.log('🔄 Proxy manager initialized');
            } else {
                this.proxyManager = null;
                console.log('🔗 Direct connection mode (no proxy)');
            }
            
            // Initialize login manager
            this.loginManager = new LoginManager();
            
            console.log('✅ Bot initialized successfully');
            return true;
        } catch (error) {
            console.log('❌ Error initializing bot:', error.message);
            return false;
        }
    }

    // Process single wallet: 2M SUPR → USDC → Bridge to ARB
    async processWallet(walletIndex, privateKey) {
        try {
            const wallet = new ethers.Wallet(privateKey);
            const walletAddress = wallet.address;
            
            console.log(`\n🎯 Processing wallet ${walletIndex + 1}: ${walletAddress.slice(0, 8)}...`);
            
            // Get proxy for this wallet
            let proxy = null;
            if (this.proxyManager) {
                proxy = this.proxyManager.getNextProxy(walletIndex);
                console.log(`🔄 Using proxy: ${proxy.host}:${proxy.port}`);
            }
            
            // Initialize bridge manager for this wallet
            if (!this.bridgeManager) {
                this.bridgeManager = new SuperseedBridgeManager();
                if (this.proxyManager) {
                    this.bridgeManager.proxyManager = this.proxyManager;
                }
            }
            
            // Step 1: Check SUPR balance
            console.log(`💰 Checking SUPR balance...`);
            const suprBalance = await this.swapManager.getTokenBalance(walletAddress, '0x6EA1fFcbD7F5D210dB07D9E773862B0512fA219B');
            
            if (!suprBalance || parseFloat(suprBalance.formatted) < CONFIG.swapSettings.minBalance) {
                console.log(`⚠️ Insufficient SUPR balance: ${suprBalance?.formatted || '0'} SUPR (Required: ${CONFIG.swapSettings.minBalance} SUPR)`);
                return {
                    success: false,
                    message: `Insufficient SUPR balance. Required: ${CONFIG.swapSettings.minBalance} SUPR`,
                    data: null
                };
            }
            
            console.log(`💰 SUPR Balance: ${suprBalance.formatted} SUPR`);
            
            // Step 2: Calculate swap amount
            let swapAmount;
            if (CONFIG.swapSettings.useFixedAmount) {
                // Use fixed amount (2M SUPR)
                swapAmount = CONFIG.swapSettings.fixedAmount;
                console.log(`💸 Fixed swap amount: ${swapAmount.toLocaleString()} SUPR`);
            } else {
                // Use percentage of balance
                swapAmount = parseFloat(suprBalance.formatted) * (CONFIG.swapSettings.percentage / 100);
                console.log(`💸 Percentage swap amount: ${swapAmount.toLocaleString()} SUPR (${CONFIG.swapSettings.percentage}%)`);
            }
            
            // Validate swap amount
            if (swapAmount > parseFloat(suprBalance.formatted)) {
                console.log(`⚠️ Swap amount (${swapAmount.toLocaleString()}) exceeds balance (${suprBalance.formatted})`);
                return {
                    success: false,
                    message: 'Swap amount exceeds balance',
                    data: null
                };
            }
            
            // Step 3: Execute 2M SUPR → USDC swap
            console.log(`\n🔄 Step 1: ${swapAmount.toLocaleString()} SUPR → USDC Swap`);
            const swapResult = await this.swapManager.swapSUPRToUSDC(privateKey, swapAmount);
            
            if (!swapResult.success) {
                console.log(`❌ Swap failed: ${swapResult.error}`);
                return {
                    success: false,
                    message: `Swap failed: ${swapResult.error}`,
                    data: swapResult
                };
            }
            
            console.log(`✅ Swap completed: ${swapResult.hash}`);
            
            // Wait for swap to settle
            console.log(`⏳ Waiting 30 seconds for large swap to settle...`);
            await new Promise(resolve => setTimeout(resolve, 30000));
            
            // Step 4: Check USDC balance after swap
            console.log(`💰 Checking USDC balance after swap...`);
            const usdcBalance = await this.swapManager.getTokenBalance(walletAddress, '0xC316C8252B5F2176d0135Ebb0999E99296998F2e');
            
            if (!usdcBalance || parseFloat(usdcBalance.formatted) < 100) {
                console.log(`⚠️ Insufficient USDC balance: ${usdcBalance?.formatted || '0'} USDC`);
                return {
                    success: false,
                    message: 'Insufficient USDC balance after swap',
                    data: null
                };
            }
            
            console.log(`💰 USDC Balance: ${usdcBalance.formatted} USDC`);
            
            // Step 5: Bridge USDC to ARB using existing bridge manager
            console.log(`\n🌉 Step 2: Bridge USDC to ARB`);
            const bridgeAmount = parseFloat(usdcBalance.formatted) * 0.95; // Use 95% of USDC
            console.log(`💸 Bridge amount: ${bridgeAmount.toLocaleString()} USDC`);
            
            // Use existing bridge functionality for SEED -> ARB
            const bridgeResult = await this.bridgeManager.processSingleBridge(
                walletIndex,
                privateKey,
                'SEED',
                'ARB',
                walletAddress // Bridge to same wallet on ARB
            );
            
            if (!bridgeResult.success) {
                console.log(`❌ Bridge failed: ${bridgeResult.error}`);
                return {
                    success: false,
                    message: `Bridge failed: ${bridgeResult.error}`,
                    data: bridgeResult
                };
            }
            
            console.log(`✅ Bridge completed: ${bridgeResult.data?.txHash || 'Unknown'}`);
            console.log(`🔗 ARB Explorer: https://arbiscan.io/tx/${bridgeResult.data?.txHash || 'Unknown'}`);
            
            // Update statistics
            this.stats.totalProcessed++;
            this.stats.successfulSwaps++;
            this.stats.successfulBridges++;
            this.stats.totalSUPRSwapped += swapAmount;
            this.stats.totalUSDCReceived += parseFloat(usdcBalance.formatted);
            
            return {
                success: true,
                message: '2M SUPR → USDC → ARB completed successfully',
                data: {
                    swap: swapResult,
                    bridge: bridgeResult,
                    swapAmount: swapAmount,
                    bridgeAmount: bridgeAmount,
                    txHash: bridgeResult.data?.txHash
                }
            };
            
        } catch (error) {
            console.log(`❌ Error processing wallet:`, error.message);
            this.stats.failedOperations++;
            return {
                success: false,
                message: `Error: ${error.message}`,
                data: null
            };
        }
    }

    // Process wallets in batches
    async processBatch(walletIndices) {
        console.log(`\n🔄 Processing batch of ${walletIndices.length} wallets...`);
        
        const results = [];
        for (let i = 0; i < walletIndices.length; i++) {
            const walletIndex = walletIndices[i];
            const privateKey = this.privateKeys[walletIndex];
            
            if (!privateKey) {
                console.log(`⚠️ No private key found for wallet ${walletIndex + 1}`);
                continue;
            }
            
            console.log(`\n📋 Processing wallet ${walletIndex + 1}/${this.privateKeys.length}`);
            
            try {
                const result = await this.processWallet(walletIndex, privateKey);
                results.push({
                    walletIndex: walletIndex + 1,
                    success: result.success,
                    message: result.message,
                    data: result.data
                });
                
                if (result.success) {
                    console.log(`✅ Wallet ${walletIndex + 1} processed successfully`);
                } else {
                    console.log(`❌ Wallet ${walletIndex + 1} failed: ${result.message}`);
                }
                
                // Delay between wallets in batch
                if (i < walletIndices.length - 1) {
                    const delay = CONFIG.batchDelay.min + Math.random() * (CONFIG.batchDelay.max - CONFIG.batchDelay.min);
                    console.log(`⏳ Waiting ${Math.round(delay / 1000)} seconds before next wallet...`);
                    await new Promise(resolve => setTimeout(resolve, delay));
                }
                
            } catch (error) {
                console.log(`❌ Error processing wallet ${walletIndex + 1}:`, error.message);
                results.push({
                    walletIndex: walletIndex + 1,
                    success: false,
                    message: `Error: ${error.message}`,
                    data: null
                });
            }
        }
        
        return results;
    }

    // Display statistics
    displayStats() {
        const runtime = Date.now() - this.stats.startTime;
        const runtimeMinutes = Math.floor(runtime / 60000);
        const runtimeSeconds = Math.floor((runtime % 60000) / 1000);
        
        console.log('\n📊 === BOT STATISTICS ===');
        console.log(`⏱️  Runtime: ${runtimeMinutes}m ${runtimeSeconds}s`);
        console.log(`🔄 Loop: ${this.currentLoop}`);
        console.log(`👛 Wallets processed: ${this.stats.totalProcessed}`);
        console.log(`✅ Successful swaps: ${this.stats.successfulSwaps}`);
        console.log(`🌉 Successful bridges: ${this.stats.successfulBridges}`);
        console.log(`❌ Failed operations: ${this.stats.failedOperations}`);
        console.log(`💰 Total SUPR swapped: ${this.stats.totalSUPRSwapped.toLocaleString()} SUPR`);
        console.log(`💰 Total USDC received: ${this.stats.totalUSDCReceived.toLocaleString()} USDC`);
        console.log(`📈 Success rate: ${this.stats.totalProcessed > 0 ? Math.round((this.stats.successfulSwaps / this.stats.totalProcessed) * 100) : 0}%`);
        console.log('========================\n');
    }

    // Main processing loop
    async processLoop() {
        try {
            console.log(`\n🔄 Starting processing loop ${this.currentLoop + 1}...`);
            
            // Process wallets in batches
            const totalWallets = this.privateKeys.length;
            const batchSize = CONFIG.batchSize;
            
            for (let i = 0; i < totalWallets; i += batchSize) {
                const batchIndices = [];
                for (let j = i; j < Math.min(i + batchSize, totalWallets); j++) {
                    batchIndices.push(j);
                }
                
                const batchResults = await this.processBatch(batchIndices);
                
                // Display batch results
                const successful = batchResults.filter(r => r.success).length;
                const failed = batchResults.filter(r => !r.success).length;
                console.log(`📊 Batch completed: ${successful} successful, ${failed} failed`);
                
                // Delay between batches
                if (i + batchSize < totalWallets) {
                    const delay = CONFIG.batchDelay.min + Math.random() * (CONFIG.batchDelay.max - CONFIG.batchDelay.min);
                    console.log(`⏳ Waiting ${Math.round(delay / 1000)} seconds before next batch...`);
                    await new Promise(resolve => setTimeout(resolve, delay));
                }
            }
            
            this.currentLoop++;
            this.displayStats();
            
        } catch (error) {
            console.log(`❌ Error in processing loop:`, error.message);
        }
    }

    // Start the bot
    async start() {
        try {
            console.log('\n🤖 === SUPERSEED 2M SUPR SWAP BOT ===');
            console.log('🎯 Mode: 2M SUPR → USDC → ARB Bridge');
            console.log('💰 Fixed amount: 2,000,000 SUPR per wallet');
            console.log('🌐 Network: SEED → ARB');
            console.log('⛽ Gas optimization: Enabled');
            console.log('=====================================\n');
            
            // Initialize if not already done
            if (!this.swapManager || !this.bridgeManager) {
                if (!await this.initialize()) {
                    console.log('❌ Failed to initialize bot');
                    return;
                }
            }
            
            this.running = true;
            this.stats.startTime = Date.now();
            
            console.log('🚀 Bot started successfully!');
            console.log(`📋 Processing ${this.privateKeys.length} wallets...`);
            console.log(`💰 Fixed swap amount: ${CONFIG.swapSettings.fixedAmount.toLocaleString()} SUPR`);
            console.log(`⛽ Gas optimization: ${CONFIG.gasOptimization.preferEIP1559 ? 'Enabled' : 'Disabled'}`);
            console.log(`🔄 Batch size: ${CONFIG.batchSize}`);
            console.log(`⏳ Batch delay: ${CONFIG.batchDelay.min / 1000}-${CONFIG.batchDelay.max / 1000} seconds\n');
            
            // Start processing loop
            while (this.running) {
                await this.processLoop();
                
                if (this.running) {
                    const delay = CONFIG.loopDelay.min + Math.random() * (CONFIG.loopDelay.max - CONFIG.loopDelay.min);
                    console.log(`⏳ Waiting ${Math.round(delay / 1000)} seconds before next loop...`);
                    await new Promise(resolve => setTimeout(resolve, delay));
                }
            }
            
        } catch (error) {
            console.log(`❌ Error starting bot:`, error.message);
        }
    }

    // Stop the bot
    stop() {
        console.log('\n🛑 Stopping bot...');
        this.running = false;
        this.displayStats();
        console.log('✅ Bot stopped successfully');
    }
}

// Main execution
async function main() {
    const bot = new Superseed2MSUPRSwapBot();
    
    // Handle graceful shutdown
    process.on('SIGINT', () => {
        console.log('\n🛑 Bot interrupted by user');
        bot.stop();
        process.exit(0);
    });
    
    process.on('SIGTERM', () => {
        console.log('\n🛑 Bot terminated');
        bot.stop();
        process.exit(0);
    });
    
    try {
        await bot.start();
    } catch (error) {
        console.log(`❌ Bot execution failed: ${error.message}`);
        process.exit(1);
    }
}

// Start the bot
if (require.main === module) {
    main().catch(console.error);
}

module.exports = Superseed2MSUPRSwapBot;
