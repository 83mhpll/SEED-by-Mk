const fs = require('fs');
const path = require('path');
const { ethers } = require('ethers');
const { createProvider, getGasPrice, getBalance, simulateTransaction } = require('./configs/chain');
const SwapManager = require('./utils/SwapManager');
const { DirectSwapManager } = require('./utils/DirectSwapManager');
// Removed unused imports
const { CHAINS } = require('./configs/chain');
const { PriceFetcher } = require('./utils/PriceFetcher');

// Load environment variables
require('dotenv').config({ path: '.env_swap_only' });

class SwapOnlyBot {
    constructor() {
        this.swapManager = null;
        this.directSwapManager = null;
        // Removed unused managers
        this.priceFetcher = null;
        this.isRunning = false;
        this.currentLoop = 0;
        this.maxLoops = parseInt(process.env.LOOP) || 10;
        this.autoStop = process.env.AUTO_STOP === 'true';
        this.autoSign = process.env.AUTO_SIGN_ENABLED === 'true';
        this.autoSignTimeout = parseInt(process.env.AUTO_SIGN_TIMEOUT) || 30000;
        this.autoSignMaxGasPrice = parseFloat(process.env.AUTO_SIGN_MAX_GAS_PRICE) || 10;
        
        // Cost tracking
        this.totalGasCostEth = 0;
        this.totalGasCostUsd = 0;
        this.totalGasCostThb = 0;
        this.totalSwaps = 0;
        
        // Swap settings
        this.suprPrice = parseFloat(process.env.SUPR_PRICE) || 434.46;
        this.suprAddress = process.env.SUPR_ADDRESS || '0x6EA1fFcbD7F5D210dB07D9E773862B0512fA219B';
        this.usdcAddress = process.env.USDC_ADDRESS || '0xC316C8252B5F2176d0135Ebb0999E99296998F2e';
        this.minSwapAmount = parseFloat(process.env.MIN_SWAP_AMOUNT) || 0.1;
        this.maxSwapAmount = parseFloat(process.env.MAX_SWAP_AMOUNT) || 1000000;
        this.flexibleAmount = process.env.FLEXIBLE_AMOUNT === 'true';
        this.usePercentage = process.env.USE_PERCENTAGE === 'true';
        this.swapPercentage = parseFloat(process.env.SWAP_PERCENTAGE) || 90;
        this.fixedSwapAmount = parseFloat(process.env.FIXED_SWAP_AMOUNT) || 1000;
        
        // Cooldown settings
        this.cooldownSeedMin = parseInt(process.env.COOLDOWN_SEED_MIN_MS) || 300000;
        this.cooldownSeedMax = parseInt(process.env.COOLDOWN_SEED_MAX_MS) || 600000;
        
        // Gas settings
        this.gasBuffer = parseFloat(process.env.SEED_BUFFER) || 0.0001;
        
            // Slippage Protection Settings - Ultra Ultra Low Risk
            this.slippageTolerance = parseFloat(process.env.SLIPPAGE_TOLERANCE) || 0.05;
            this.minOutputAmount = parseFloat(process.env.MIN_OUTPUT_AMOUNT) || 0;
            this.slippageProtection = process.env.SLIPPAGE_PROTECTION === 'true';
            
            // Price Impact Protection Settings
            this.priceImpactThreshold = parseFloat(process.env.PRICE_IMPACT_THRESHOLD) || 0.2;
            this.maxPriceImpact = parseFloat(process.env.MAX_PRICE_IMPACT) || 0.1;
            this.priceImpactProtection = process.env.PRICE_IMPACT_PROTECTION === 'true';
        
        // Statistics
        this.stats = {
            totalWallets: 0,
            successfulSwaps: 0,
            failedSwaps: 0,
            totalSwapped: 0,
            totalGasUsed: 0,
            startTime: null,
            endTime: null
        };
    }

    async initialize() {
        try {
            console.log('🚀 Initializing Swap Only Bot...');
            
            // Initialize components
            // Removed unused managers
            
            // Initialize swap manager
            this.swapManager = new SwapManager();
            await this.swapManager.initialize();
            
            // Initialize direct swap manager as fallback
            this.directSwapManager = new DirectSwapManager();
            await this.directSwapManager.initialize();
            
            // Initialize login manager
            // Removed login manager
            
            // Initialize price fetcher
            this.priceFetcher = new PriceFetcher();
            await this.priceFetcher.initialize();
            
            console.log('✅ Bot initialized successfully!');
            return true;
        } catch (error) {
            console.error('❌ Failed to initialize bot:', error.message);
            return false;
        }
    }

    loadWallets() {
        try {
            const fs = require('fs');
            if (fs.existsSync('privatekey.txt')) {
                const content = fs.readFileSync('privatekey.txt', 'utf8');
                const privateKeys = content.split('\n')
                    .map(line => line.trim())
                    .filter(line => line && line.startsWith('0x'));
                
                const wallets = privateKeys.map(privateKey => {
                    const wallet = new ethers.Wallet(privateKey);
                    return {
                        address: wallet.address,
                        privateKey: privateKey
                    };
                });
                
                console.log(`✅ Loaded ${wallets.length} wallets`);
                return wallets;
            } else {
                console.log('❌ privatekey.txt not found!');
                return [];
            }
        } catch (error) {
            console.error('❌ Error loading wallets:', error.message);
            return [];
        }
    }

    async getOptimizedGasPrice(chainId) {
        try {
            const chain = CHAINS[chainId];
            if (!chain) throw new Error(`Chain ${chainId} not found`);

            // Get gas price from provider with multiple fallbacks
            let gasPrice;
            try {
                const provider = await createProvider(chainId);
                
                // Try multiple methods to get gas price
                try {
                    const feeData = await provider.getFeeData();
                    if (feeData.gasPrice) {
                        gasPrice = feeData.gasPrice;
                    } else if (feeData.maxFeePerGas) {
                        gasPrice = feeData.maxFeePerGas;
                    } else {
                        throw new Error('No gas price in fee data');
                    }
                } catch (feeError) {
                    console.log('⚠️ getFeeData failed, trying getGasPrice...');
                    try {
                        gasPrice = await provider.getGasPrice();
                    } catch (gasError) {
                        console.log('⚠️ getGasPrice failed, using fallback...');
                        gasPrice = ethers.parseUnits('0.0001', 'gwei'); // Ultra ultra ultra low fallback for maximum efficiency
                    }
                }
            } catch (providerError) {
                console.log('⚠️ Provider error, using minimal fallback gas price');
                gasPrice = ethers.parseUnits('0.0001', 'gwei'); // Ultra ultra ultra low fallback
            }

            // Use minimal multiplier for maximum efficiency
            const multiplier = 1.0000001; // 0.00001% above current price
            const maxGasPrice = 0.001; // Cap at 0.001 gwei for maximum efficiency

            // Convert multiplier to BigInt
            const multiplierBigInt = BigInt(Math.floor(multiplier * 1000));
            let optimizedGasPrice = (gasPrice * multiplierBigInt) / 1000n;

            // Apply gas price cap
            const maxGasPriceWei = ethers.parseUnits(maxGasPrice.toString(), 'gwei');
            if (optimizedGasPrice > maxGasPriceWei) {
                optimizedGasPrice = maxGasPriceWei;
            }

            console.log(`⛽ Optimized gas price: ${ethers.formatUnits(optimizedGasPrice, 'gwei')} gwei`);
            return optimizedGasPrice;
        } catch (error) {
            console.error('❌ Error getting optimized gas price:', error.message);
            return ethers.parseUnits('0.0001', 'gwei'); // Ultra ultra ultra low fallback
        }
    }

    async getOptimizedGasLimit(chainId, operation) {
        try {
            const chain = CHAINS[chainId];
            if (!chain) return null;
            
            const gasLimits = chain.gasLimits || {};
            const operationLimit = gasLimits[operation];
            
            if (operationLimit) {
                return operationLimit;
            }
            
            return null;
        } catch (error) {
            console.error('❌ Error getting optimized gas limit:', error.message);
            return null;
        }
    }

    async processWallet(wallet, loopNumber) {
        try {
            console.log(`\n🔄 Processing wallet ${wallet.address} (Loop ${loopNumber})`);
            
            // Update SUPR price if available
            if (this.priceFetcher && loopNumber === 1) {
                try {
                    const currentPrice = await this.priceFetcher.getSUPRPrice();
                    console.log(`💰 Updated SUPR Price: $${currentPrice}`);
                } catch (error) {
                    console.log(`💰 Using cached SUPR Price: $${this.suprPrice}`);
                }
            }
            
            // Get SEED network provider
            const seedProvider = createProvider('SEED');
            const seedWallet = new ethers.Wallet(wallet.privateKey, seedProvider);
            
            // Check SUPR balance
            const suprBalance = await this.swapManager.getTokenBalance(seedWallet.address, this.suprAddress);
            if (!suprBalance) {
                console.log('❌ Failed to get SUPR balance');
                return { success: false, reason: 'Failed to get balance' };
            }
            
            console.log(`💰 SUPR Balance: ${suprBalance.formatted} ${suprBalance.symbol}`);
            
            if (parseFloat(suprBalance.formatted) <= 0) {
                console.log('⚠️ No SUPR balance, skipping...');
                return { success: false, reason: 'No SUPR balance' };
            }
            
            // Calculate swap amount
            let swapAmount;
            const balanceNum = parseFloat(suprBalance.formatted);
            
            if (this.flexibleAmount && this.usePercentage) {
                swapAmount = balanceNum * (this.swapPercentage / 100);
            } else if (this.flexibleAmount && !this.usePercentage) {
                swapAmount = Math.min(balanceNum, this.maxSwapAmount);
            } else {
                swapAmount = this.fixedSwapAmount;
            }
            
            // Validate swap amount
            if (swapAmount < this.minSwapAmount) {
                console.log(`⚠️ Swap amount ${swapAmount} is below minimum ${this.minSwapAmount}`);
                return { success: false, reason: 'Amount too small' };
            }
            
            if (swapAmount > balanceNum) {
                console.log(`⚠️ Swap amount ${swapAmount} exceeds balance ${balanceNum}`);
                return { success: false, reason: 'Insufficient balance' };
            }
            
            console.log(`💱 Swapping ${swapAmount} SUPR to USDC`);
            
            // Get optimized gas settings
            const gasPrice = await this.getOptimizedGasPrice('SEED');
            const gasLimit = await this.getOptimizedGasLimit('SEED', 'swap');
            
            console.log(`⛽ Gas Price: ${ethers.formatUnits(gasPrice, 'gwei')} gwei`);
            if (gasLimit) {
                console.log(`⛽ Gas Limit: ${gasLimit}`);
            }
            
            // Prepare swap options with protection
            let swapOptions = {};
            
            if (this.slippageProtection) {
                console.log(`🛡️ Slippage Protection: ${this.slippageTolerance}% tolerance (Ultra Ultra Low Risk)`);
                swapOptions.slippageTolerance = this.slippageTolerance;
                swapOptions.minOutputAmount = this.minOutputAmount;
            }
            
            if (this.priceImpactProtection) {
                console.log(`⚠️ Price Impact Protection: Max ${this.maxPriceImpact}% (Ultra Ultra Low Risk)`);
                swapOptions.maxPriceImpact = this.maxPriceImpact;
                swapOptions.priceImpactThreshold = this.priceImpactThreshold;
            }
            
            // Perform swap using direct method with protection
            const swapResult = await this.directSwapManager.swapSUPRToUSDC(
                wallet.privateKey,
                swapAmount,
                swapOptions
            );
            
            if (swapResult.success) {
                // Track costs
                this.totalSwaps++;
                this.totalGasCostEth += parseFloat(swapResult.gasCostEth || 0);
                this.totalGasCostUsd += parseFloat(swapResult.gasCostUsd || 0);
                this.totalGasCostThb += parseFloat(swapResult.gasCostThb || 0);
                
                console.log(`✅ Swap successful! Hash: ${swapResult.hash}`);
                console.log(`💰 Swapped: ${swapResult.amountIn} SUPR → ${swapResult.amountOut} USDC`);
                console.log(`⛽ Gas Used: ${swapResult.gasUsed} gas`);
                console.log(`💰 Gas Cost: ${swapResult.gasCostEth} ETH`);
                console.log(`💵 Gas Cost: $${swapResult.gasCostUsd.toFixed(4)} USD`);
                console.log(`🇹🇭 Gas Cost: ฿${swapResult.gasCostThb.toFixed(2)} THB`);
                
                // Update statistics
                this.stats.successfulSwaps++;
                this.stats.totalSwapped += swapResult.amountIn;
                this.stats.totalGasUsed += parseFloat(swapResult.gasUsed);
                
                return { 
                    success: true, 
                    txHash: swapResult.txHash,
                    amountIn: swapResult.amountIn,
                    amountOut: swapResult.amountOut,
                    gasUsed: swapResult.gasUsed
                };
            } else {
                console.log(`❌ Swap failed: ${swapResult.error}`);
                this.stats.failedSwaps++;
                
                // Track failed swap costs (0)
                this.totalSwaps++;
                this.totalGasCostEth += 0;
                this.totalGasCostUsd += 0;
                this.totalGasCostThb += 0;
                
                return { success: false, reason: swapResult.error };
            }
            
        } catch (error) {
            console.error(`❌ Error processing wallet ${wallet.address}:`, error.message);
            this.stats.failedSwaps++;
            
            // Track error costs (0)
            this.totalSwaps++;
            this.totalGasCostEth += 0;
            this.totalGasCostUsd += 0;
            this.totalGasCostThb += 0;
            
            return { success: false, reason: error.message };
        }
    }

    async run() {
        try {
            console.log('🚀 Starting Swap Only Bot...');
            this.isRunning = true;
            this.stats.startTime = new Date();
            
            // Load wallets
            const wallets = this.loadWallets();
            if (wallets.length === 0) {
                console.log('❌ No wallets found!');
                return;
            }
            
            this.stats.totalWallets = wallets.length;
            console.log(`📊 Loaded ${wallets.length} wallets`);
            
        // Process wallets in loops
        for (let loop = 1; loop <= this.maxLoops; loop++) {
            if (!this.isRunning) break;
            
            console.log(`\n🔄 Starting Loop ${loop}/${this.maxLoops}`);
            this.currentLoop = loop;
            
            // Process wallets in batches (2 at a time)
            const batchSize = parseInt(process.env.BATCH_SIZE) || 2;
            for (let i = 0; i < wallets.length; i += batchSize) {
                if (!this.isRunning) break;
                
                const batch = wallets.slice(i, i + batchSize);
                console.log(`\n🔄 Processing batch ${Math.floor(i / batchSize) + 1} (${batch.length} wallets)`);
                
                // Process batch in parallel
                const batchPromises = batch.map(async (wallet) => {
                    try {
                        return await this.processWallet(wallet, loop);
                    } catch (error) {
                        console.error(`❌ Error in wallet ${wallet.address}:`, error.message);
                        return { success: false, reason: error.message };
                    }
                });
                
                // Wait for all wallets in batch to complete
                const batchResults = await Promise.all(batchPromises);
                
                // Log batch results
                const successful = batchResults.filter(r => r.success).length;
                const failed = batchResults.filter(r => !r.success).length;
                console.log(`✅ Batch completed: ${successful} successful, ${failed} failed`);
            }
                
                // Loop completed
                console.log(`✅ Loop ${loop} completed`);
                
                // Auto-stop if enabled
                if (this.autoStop && loop >= this.maxLoops) {
                    console.log('🛑 Auto-stop enabled, stopping bot...');
                    break;
                }
            }
            
            // Bot completed
            this.isRunning = false;
            this.stats.endTime = new Date();
            this.showFinalStats();
            
        } catch (error) {
            console.error('❌ Bot error:', error.message);
            this.isRunning = false;
        }
    }

    showFinalStats() {
        const duration = this.stats.endTime - this.stats.startTime;
        const durationMinutes = Math.round(duration / 60000);
        
        console.log('\n📊 Final Statistics:');
        console.log(`⏱️ Duration: ${durationMinutes} minutes`);
        console.log(`🔄 Total Loops: ${this.currentLoop}`);
        console.log(`👛 Total Wallets: ${this.stats.totalWallets}`);
        console.log(`✅ Successful Swaps: ${this.stats.successfulSwaps}`);
        console.log(`❌ Failed Swaps: ${this.stats.failedSwaps}`);
        console.log(`💰 Total Swapped: ${this.stats.totalSwapped.toFixed(2)} SUPR`);
        console.log(`⛽ Total Gas Used: ${this.stats.totalGasUsed.toFixed(6)} ETH`);
        
        // Cost Statistics
        console.log('\n💰 Cost Analysis:');
        console.log(`🔄 Total Swaps: ${this.totalSwaps}`);
        console.log(`⛽ Total Gas Cost: ${this.totalGasCostEth.toFixed(8)} ETH`);
        console.log(`💵 Total Gas Cost: $${this.totalGasCostUsd.toFixed(4)} USD`);
        console.log(`🇹🇭 Total Gas Cost: ฿${this.totalGasCostThb.toFixed(2)} THB`);
        
        if (this.totalSwaps > 0) {
            const avgCostEth = this.totalGasCostEth / this.totalSwaps;
            const avgCostUsd = this.totalGasCostUsd / this.totalSwaps;
            const avgCostThb = this.totalGasCostThb / this.totalSwaps;
            
            console.log(`\n📊 Average Cost per Swap:`);
            console.log(`⛽ Average Gas Cost: ${avgCostEth.toFixed(8)} ETH`);
            console.log(`💵 Average Gas Cost: $${avgCostUsd.toFixed(4)} USD`);
            console.log(`🇹🇭 Average Gas Cost: ฿${avgCostThb.toFixed(2)} THB`);
        }
        
        if (this.stats.successfulSwaps > 0) {
            const successRate = (this.stats.successfulSwaps / (this.stats.successfulSwaps + this.stats.failedSwaps)) * 100;
            console.log(`📈 Success Rate: ${successRate.toFixed(2)}%`);
        }
    }

    async showHelp() {
        console.log('\n🤖 Swap Only Bot - Help');
        console.log('═══════════════════════════════════════');
        
        // Get current SUPR price
        let currentPrice = this.suprPrice;
        if (this.priceFetcher) {
            try {
                currentPrice = await this.priceFetcher.getSUPRPrice();
                console.log(`💰 Current SUPR Price: $${currentPrice}`);
            } catch (error) {
                console.log(`💰 SUPR Price: $${currentPrice} (cached)`);
            }
        } else {
            console.log(`💰 SUPR Price: $${currentPrice}`);
        }
        
        console.log('📋 Configuration:');
        console.log(`   • Min Swap: ${this.minSwapAmount} SUPR`);
        console.log(`   • Max Swap: ${this.maxSwapAmount} SUPR`);
        console.log(`   • Flexible Amount: ${this.flexibleAmount ? 'Yes' : 'No'}`);
        console.log(`   • Use Percentage: ${this.usePercentage ? 'Yes' : 'No'}`);
        console.log(`   • Swap Percentage: ${this.swapPercentage}%`);
        console.log(`   • Fixed Amount: ${this.fixedSwapAmount} SUPR`);
        console.log(`   • Max Loops: ${this.maxLoops}`);
        console.log(`   • Auto-stop: ${this.autoStop ? 'Yes' : 'No'}`);
        console.log(`   • Auto-sign: ${this.autoSign ? 'Yes' : 'No'}`);
        console.log('\n🔄 Process:');
        console.log('   1. Load wallets from privatekey.txt');
        console.log('   2. Check SUPR balance on SEED network');
        console.log('   3. Calculate swap amount (flexible)');
        console.log('   4. Swap SUPR → USDC on SEED network (2 wallets at once)');
        console.log('   5. Repeat for all wallets in batches');
        console.log('   6. Auto-stop after max loops');
        console.log('\n⚡ Features:');
        console.log('   • Flexible swap amounts');
        console.log('   • Auto-sign transactions');
        console.log('   • Gas optimization');
        console.log('   • Parallel processing (2 wallets at once)');
        console.log('   • No delays/cooldowns');
        console.log('   • Error handling');
        console.log('   • Statistics tracking');
        console.log('   • Auto price updates');
    }

    stop() {
        console.log('🛑 Stopping bot...');
        this.isRunning = false;
    }
}

// Main execution
async function main() {
    const bot = new SwapOnlyBot();
    
    // Initialize bot first
    const initialized = await bot.initialize();
    if (!initialized) {
        console.log('❌ Failed to initialize bot');
        return;
    }
    
    // Show help with current price
    await bot.showHelp();
    
    // Handle process signals
    process.on('SIGINT', () => {
        console.log('\n🛑 Received SIGINT, stopping bot...');
        bot.stop();
        process.exit(0);
    });
    
    process.on('SIGTERM', () => {
        console.log('\n🛑 Received SIGTERM, stopping bot...');
        bot.stop();
        process.exit(0);
    });
    
    // Start bot
    await bot.run();
}

// Run if called directly
if (require.main === module) {
    main().catch(console.error);
}

module.exports = SwapOnlyBot;
