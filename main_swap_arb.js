require('dotenv').config();
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { ethers } = require('ethers');
const SwapManager = require('./utils/SwapManager.js');
const SuperseedBridgeManager = require('./interact/SuperseedBridgeManager.js');
const ProxyManager = require('./utils/ProxyManager.js');
const LoginManager = require('./utils/LoginManager.js');

// Bot configuration
const CONFIG = {
    // Wallet processing settings
    batchSize: 3, // Process wallets in batches of 3
    batchDelay: {
        min: 30000, // 30 seconds between batches
        max: 60000  // 60 seconds between batches
    },
    
    // Main loop settings
    loopDelay: {
        min: 2 * 60 * 1000,  // 2 minutes between main loops
        max: 5 * 60 * 1000   // 5 minutes between main loops
    },
    
    // Loop limit settings
    maxLoops: 10, // Stop after 10 loops
    autoStop: true, // Automatically stop after maxLoops
    
    // Error handling
    maxRetries: 3,
    retryDelay: 10000, // 10 seconds between retries
    
    // Logging
    enableDetailedLogging: true,
    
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
            SEED: 5,    // 5 gwei max
            ARB: 10     // 10 gwei max
        },
        
        // Gas limit optimization
        gasLimits: {
            swap: 300000,           // Optimized for swap operations
            bridge: 250000,         // Optimized for bridge operations
            approval: 50000         // Optimized for token approvals
        }
    },
    
    // Auto-sign settings
    autoSign: {
        enabled: true,              // Enable auto-signing
        skipConfirmation: true,     // Skip manual confirmation
        autoApprove: true,          // Auto-approve transactions
        maxGasPrice: 10,            // Max gas price for auto-sign (gwei)
        timeout: 30000              // Timeout for auto-sign (30 seconds)
    }
};

class SuperseedSwapArbBot {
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
            startTime: Date.now()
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
            console.log('🚀 Initializing Superseed Swap + ARB Bridge Bot...');
            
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

    // Process single wallet: SUPR → USDC → Bridge to BASE (flexible amount)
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
            
            if (!suprBalance || parseFloat(suprBalance.formatted) < 0.001) {
                console.log(`⚠️ Insufficient SUPR balance: ${suprBalance?.formatted || '0'} SUPR`);
                return {
                    success: false,
                    message: 'Insufficient SUPR balance',
                    data: null
                };
            }
            
            console.log(`💰 SUPR Balance: ${suprBalance.formatted} SUPR`);
            
            // Step 2: Calculate swap amount (flexible - use 90% of balance)
            const balance = parseFloat(suprBalance.formatted);
            const swapAmount = balance * 0.9; // Use 90% of balance (flexible amount)
            console.log(`💸 Swap amount: ${swapAmount.toFixed(6)} SUPR (90% of ${balance.toFixed(6)} SUPR)`);
            
            // Step 3: Execute SUPR → USDC swap
            console.log(`\n🔄 Step 1: SUPR → USDC Swap`);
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
            console.log(`⏳ Waiting 15 seconds for swap to settle...`);
            await new Promise(resolve => setTimeout(resolve, 15000));
            
            // Step 4: Check USDC balance after swap
            console.log(`💰 Checking USDC balance after swap...`);
            const usdcBalance = await this.swapManager.getTokenBalance(walletAddress, '0xC316C8252B5F2176d0135Ebb0999E99296998F2e');
            
            if (!usdcBalance || parseFloat(usdcBalance.formatted) < 0.1) {
                console.log(`⚠️ Insufficient USDC balance: ${usdcBalance?.formatted || '0'} USDC`);
                return {
                    success: false,
                    message: 'Insufficient USDC balance after swap',
                    data: null
                };
            }
            
            console.log(`💰 USDC Balance: ${usdcBalance.formatted} USDC`);
            
            // Step 5: Bridge USDC to BASE using existing bridge manager
            console.log(`\n🌉 Step 2: Bridge USDC to BASE`);
            const bridgeAmount = parseFloat(usdcBalance.formatted) * 0.95; // Use 95% of USDC
            console.log(`💸 Bridge amount: ${bridgeAmount.toFixed(6)} USDC`);
            
            // Use existing bridge functionality for SEED -> BASE
            const bridgeResult = await this.bridgeManager.processSingleBridge(
                walletIndex,
                privateKey,
                'SEED',
                'BASE',
                walletAddress // Bridge to same wallet on BASE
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
            console.log(`🔗 BASE Explorer: https://basescan.org/tx/${bridgeResult.data?.txHash || 'Unknown'}`);
            
            // Update statistics
            this.stats.totalProcessed++;
            this.stats.successfulSwaps++;
            this.stats.successfulBridges++;
            
            return {
                success: true,
                message: 'SUPR → USDC → BASE completed successfully',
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
                message: error.message,
                data: null
            };
        }
    }

    // Process wallets in batches
    async processWalletBatch(startIndex, batchSize) {
        const batch = this.privateKeys.slice(startIndex, startIndex + batchSize);
        const results = [];
        
        console.log(`\n🎯 Processing batch ${Math.floor(startIndex / batchSize) + 1}: wallets ${startIndex + 1}-${startIndex + batch.length}`);
        
        for (let i = 0; i < batch.length; i++) {
            const walletIndex = startIndex + i;
            const privateKey = batch[i];
            
            try {
                console.log(`\n--- Processing wallet ${walletIndex + 1}/${this.privateKeys.length} ---`);
                
                const result = await this.processWallet(walletIndex, privateKey);
                results.push(result);
                
                // Update statistics
                if (result.success) {
                    console.log(`✅ Wallet ${walletIndex + 1} processed successfully`);
                } else {
                    console.log(`❌ Wallet ${walletIndex + 1} failed: ${result.message}`);
                }
                
                // Add delay between wallets in same batch
                if (i < batch.length - 1) {
                    const walletDelay = this.getRandomDelay(10000, 30000); // 10-30 seconds
                    console.log(`⏳ Waiting ${Math.round(walletDelay / 1000)}s before next wallet...`);
                    await new Promise(resolve => setTimeout(resolve, walletDelay));
                }
                
            } catch (error) {
                console.log(`❌ Critical error processing wallet ${walletIndex + 1}:`, error.message);
                this.stats.failedOperations++;
                results.push({
                    success: false,
                    message: error.message,
                    data: null
                });
            }
        }
        
        return results;
    }

    // Main processing loop
    async runMainLoop() {
        try {
            this.currentLoop++;
            console.log(`\n🔄 === STARTING LOOP ${this.currentLoop} ===`);
            
            // Reset cooldown counter
            this.stats.walletsInCooldown = 0;
            
            // Create wallet order (shuffled)
            const totalWallets = this.privateKeys.length;
            const walletIndices = this.createWalletOrder(totalWallets);
            const batchSize = CONFIG.batchSize;
            
            console.log(`🎲 Wallet processing order: [${walletIndices.map(i => i + 1).join(', ')}]`);
            
            for (let i = 0; i < totalWallets; i += batchSize) {
                if (!this.running) {
                    console.log('🛑 Bot stopped, breaking loop');
                    break;
                }
                
                // Get batch of wallet indices
                const batchIndices = walletIndices.slice(i, i + batchSize);
                
                // Process batch
                await this.processWalletBatch(i, batchSize);
                
                // Add delay between batches (except for last batch)
                if (i + batchSize < totalWallets) {
                    const batchDelay = this.getRandomDelay(CONFIG.batchDelay.min, CONFIG.batchDelay.max);
                    console.log(`\n⏳ Batch delay: ${Math.round(batchDelay / 1000)}s before next batch...`);
                    await new Promise(resolve => setTimeout(resolve, batchDelay));
                }
            }
            
            // Display statistics after each loop
            this.displayStats();
            
            console.log(`✅ Loop ${this.currentLoop} completed`);
            
        } catch (error) {
            console.log(`❌ Error in main loop ${this.currentLoop}:`, error.message);
        }
    }

    // Create wallet order (shuffled)
    createWalletOrder(totalWallets) {
        let indices = Array.from({length: totalWallets}, (_, i) => i);
        
        // Fisher-Yates shuffle
        for (let i = indices.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [indices[i], indices[j]] = [indices[j], indices[i]];
        }
        
        return indices;
    }

    // Get random delay within range
    getRandomDelay(min, max) {
        return Math.random() * (max - min) + min;
    }

    // Display current statistics
    displayStats() {
        const runTime = Date.now() - this.stats.startTime;
        const runTimeMinutes = Math.round(runTime / 60000);
        const successRate = this.stats.totalProcessed > 0 
            ? Math.round((this.stats.successfulSwaps / this.stats.totalProcessed) * 100) 
            : 0;
        
        console.log('\n📊 === BOT STATISTICS ===');
        console.log(`⏱️  Runtime: ${runTimeMinutes} minutes`);
        console.log(`🔄 Loop: ${this.currentLoop}`);
        console.log(`📝 Total Processed: ${this.stats.totalProcessed}`);
        console.log(`✅ Successful Swaps: ${this.stats.successfulSwaps}`);
        console.log(`🌉 Successful Bridges: ${this.stats.successfulBridges}`);
        console.log(`❌ Failed Operations: ${this.stats.failedOperations}`);
        console.log(`📈 Success Rate: ${successRate}%`);
        console.log(`🔗 Connection Mode: ${process.env.PROXY_USE === 'true' ? 'Proxy' : 'Direct'}`);
        console.log('========================\n');
    }

    // Start the bot
    async start() {
        if (this.running) {
            console.log('⚠️  Bot is already running');
            return;
        }
        
        console.log('🎯 Starting Superseed Swap + ARB Bridge Bot...');
        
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
        console.log(`📊 Configuration:`);
        console.log(`   - Wallets: ${this.privateKeys.length}`);
        console.log(`   - Batch Size: ${CONFIG.batchSize}`);
        console.log(`   - Use Proxy: ${process.env.PROXY_USE === 'true' ? 'Yes' : 'No'}`);
        console.log(`   - Process: SUPR → USDC → Bridge to ARB`);
        console.log(`   - Max Loops: ${CONFIG.maxLoops} (Auto-stop enabled)`);
        console.log(`   - Auto-sign: ${CONFIG.autoSign.enabled ? 'Enabled' : 'Disabled'}`);
        console.log(`   - Auto-sign timeout: ${CONFIG.autoSign.timeout / 1000} seconds`);
        
        // Get max loops from config (10 loops)
        const maxLoops = CONFIG.maxLoops;
        
        // Main loop
        while (this.running && this.currentLoop < maxLoops) {
            try {
                await this.runMainLoop();
                
                // Check if we've reached the loop limit
                if (this.currentLoop >= maxLoops) {
                    console.log(`\n🏁 Reached maximum loops (${maxLoops}). Stopping bot...`);
                    this.running = false;
                    break;
                }
                
                if (this.running) {
                    // Wait before next loop
                    const loopDelay = this.getRandomDelay(CONFIG.loopDelay.min, CONFIG.loopDelay.max);
                    console.log(`\n⏳ Next loop in ${Math.round(loopDelay / 60000)} minutes...`);
                    
                    // Countdown display
                    const countdownInterval = 30000; // Update every 30 seconds
                    let remainingTime = loopDelay;
                    
                    while (remainingTime > 0 && this.running) {
                        const minutes = Math.round(remainingTime / 60000);
                        if (minutes > 0) {
                            console.log(`⏳ Next loop in ${minutes} minutes...`);
                        }
                        
                        const waitTime = Math.min(countdownInterval, remainingTime);
                        await new Promise(resolve => setTimeout(resolve, waitTime));
                        remainingTime -= waitTime;
                    }
                }
                
            } catch (error) {
                console.log('❌ Critical error in main loop:', error.message);
                console.log('⏳ Waiting 5 minutes before retry...');
                await new Promise(resolve => setTimeout(resolve, 5 * 60 * 1000));
            }
        }
        
        console.log('🛑 Bot stopped');
    }

    // Stop the bot
    stop() {
        console.log('🛑 Stopping bot...');
        this.running = false;
    }

    // Show help
    showHelp() {
        console.log('\n🤖 === SUPERSEED SWAP + BASE BRIDGE BOT ===');
        console.log('Automated bot for SUPR → USDC swap + Bridge to BASE');
        console.log('\nProcess flow:');
        console.log('  1. Check SUPR balance on SEED network');
        console.log('  2. Swap SUPR → USDC (90% of balance)');
        console.log('  3. Bridge USDC to BASE network (95% of USDC)');
        
        console.log('\nFeatures:');
        console.log('  • Smart balance checking');
        console.log('  • Automatic gas optimization');
        console.log('  • Transaction simulation');
        console.log('  • Proxy rotation support');
        console.log('  • Human-like behavior patterns');
        console.log('  • Batch processing');
        
        console.log('\nFiles required:');
        console.log('  • privatekey.txt - Private keys (one per line)');
        console.log('  • proxy.txt - Proxy list (optional)');
        console.log('  • .env - Configuration file');
        
        console.log('\nUsage:');
        console.log('  node main_swap_arb.js');
        console.log('================================\n');
    }

    // Show interactive menu
    async showMenu() {
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });

        console.log('\n🎯 === MAIN MENU ===');
        console.log('1. 🚀 Start Bot (SUPR → USDC → ARB)');
        console.log('2. 📊 View Wallet Info');
        console.log('3. 🔧 View Current Config');
        console.log('4. ❌ Exit Program');
        console.log('=====================\n');

        return new Promise((resolve) => {
            rl.question('🔥 Select option (1-4): ', (answer) => {
                rl.close();
                resolve(answer.trim());
            });
        });
    }

    // Show wallet information
    async showWalletInfo() {
        console.log('\n📊 === WALLET INFORMATION ===');
        
        try {
            this.loadPrivateKeys();
            console.log(`📂 Total Wallets: ${this.privateKeys.length}`);
            
            // Show each wallet info
            for (let i = 0; i < this.privateKeys.length; i++) {
                const wallet = new ethers.Wallet(this.privateKeys[i]);
                console.log(`\n🔑 Wallet ${i + 1}:`);
                console.log(`  Address: ${wallet.address}`);
            }
        } catch (error) {
            console.log(`❌ Error loading wallet info: ${error.message}`);
        }
        
        console.log('\n==========================');
        await this.waitForEnter();
    }

    // Show current settings
    async showSettings() {
        console.log('\n📋 === CURRENT CONFIGURATION ===');
        console.log(`Proxy Use: ${process.env.PROXY_USE || 'false'}`);
        console.log(`Batch Size: ${CONFIG.batchSize}`);
        console.log(`Loop Delay: ${CONFIG.loopDelay.min/60000}-${CONFIG.loopDelay.max/60000} minutes`);
        console.log(`Max Retries: ${CONFIG.maxRetries}`);
        console.log('===============================');
        await this.waitForEnter();
    }

    // Wait for user to press Enter
    async waitForEnter() {
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });

        return new Promise((resolve) => {
            rl.question('\n👉 Press Enter to continue...', () => {
                rl.close();
                resolve();
            });
        });
    }
}

// Main execution
async function main() {
    const bot = new SuperseedSwapArbBot();
    
    // Handle command line arguments
    const args = process.argv.slice(2);
    if (args.includes('--help') || args.includes('-h')) {
        bot.showHelp();
        return;
    }
    
    // Handle graceful shutdown
    process.on('SIGINT', () => {
        console.log('\n🛑 Received shutdown signal...');
        bot.stop();
        process.exit(0);
    });
    
    // Show help and interactive menu loop
    bot.showHelp();
    
    // Menu loop
    while (true) {
        const choice = await bot.showMenu();
        
        // Handle user choice
        switch (choice) {
            case '1':
                console.log('🚀 Starting SUPR → USDC → ARB Bot...');
                console.log('🔄 Starting in 3 seconds... (Press Ctrl+C to cancel)');
                await new Promise(resolve => setTimeout(resolve, 3000));
                await bot.start();
                break;
                
            case '2':
                await bot.showWalletInfo();
                break;
                
            case '3':
                await bot.showSettings();
                break;
                
            case '4':
                console.log('👋 Exiting program...');
                process.exit(0);
                break;
                
            default:
                console.log('❌ Invalid option. Please select 1-4');
                break;
        }
    }
}

// Error handling
process.on('unhandledRejection', (reason, promise) => {
    console.log('❌ Unhandled Rejection at:', promise, 'reason:', reason);
});

process.on('uncaughtException', (error) => {
    console.log('❌ Uncaught Exception:', error);
    process.exit(1);
});

// Start the bot
if (require.main === module) {
    main().catch(console.error);
}

module.exports = SuperseedSwapArbBot;
